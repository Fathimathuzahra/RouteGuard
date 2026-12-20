import logging
import math
from decimal import Decimal
from django.db import transaction
from django.utils.dateparse import parse_datetime
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .models import Trip, Route, Checkpoint, WeatherObservation
from .weather_service import MAX_CHECKPOINTS, analyze_route_weather


logger = logging.getLogger(__name__)


def decimal_value(value, places="0.01"):
    return Decimal(str(value)).quantize(Decimal(places))


def classify_wind(mph, load_lbs):
    mph = float(mph)
    load_lbs = float(load_lbs)
    if mph >= 55:
        return "NO_TRAVEL"
    if mph >= 45:
        return "NO_TRAVEL" if load_lbs > 30000 else "SEVERE"
    if mph >= 35:
        return "SEVERE" if load_lbs > 40000 else "HIGH"
    if mph >= 25:
        return "MODERATE"
    return "LOW"


def classify_rain(in_per_hour):
    rain = float(in_per_hour)
    if rain > 1:
        return "NO_TRAVEL"
    if rain >= 0.50:
        return "SEVERE"
    if rain >= 0.25:
        return "HIGH"
    if rain >= 0.10:
        return "MODERATE"
    return "LOW"


def classify_snow(in_per_hour):
    snow = float(in_per_hour)
    if snow > 3:
        return "NO_TRAVEL"
    if snow >= 2:
        return "SEVERE"
    if snow >= 1:
        return "HIGH"
    if snow >= 0.5:
        return "MODERATE"
    return "LOW"


def calculate_risk_miles(route_distance, checkpoints):
    severe_miles = 0.0
    high_miles = 0.0
    ordered = sorted(
        checkpoints,
        key=lambda item: float(item["distance_from_origin_miles"]),
    )

    for index, checkpoint in enumerate(ordered):
        start = float(checkpoint["distance_from_origin_miles"])
        end = (
            float(ordered[index + 1]["distance_from_origin_miles"])
            if index + 1 < len(ordered)
            else float(route_distance)
        )
        segment_miles = max(0.0, end - start)
        level = checkpoint["risk"]["level"]

        if level in ("SEVERE", "NO_TRAVEL"):
            severe_miles += segment_miles
        elif level == "HIGH":
            high_miles += segment_miles

    return severe_miles, high_miles
def rank_routes(routes):
    """
    Rank routes by the assignment's safety and travel-time priorities.
    """
    return sorted(
        routes,
        key=lambda candidate: (
            float(candidate.severe_miles),
            float(candidate.high_miles),
            float(candidate.average_risk_score or 0),
            candidate.duration_seconds,
        ),
    )

@api_view(["POST"])
def save_route_weather_analysis(request):
    """
    Analyze and persist one selected route and its weather checkpoints.

    Required:
      trip_id
      route: {
        provider_route_id, name, distance_miles,
        duration_seconds, geometry
      }
      checkpoints: [...]
    """

    trip_id = request.data.get("trip_id")
    route_data = request.data.get("route")
    checkpoints = request.data.get("checkpoints")

    if not trip_id or not isinstance(route_data, dict):
        return Response(
            {"error": "trip_id and route are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not isinstance(checkpoints, list) or not checkpoints:
        return Response(
            {"error": "At least one checkpoint is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if len(checkpoints) > MAX_CHECKPOINTS:
        return Response(
            {"error": f"A maximum of {MAX_CHECKPOINTS} checkpoints is supported."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        trip = Trip.objects.get(pk=trip_id, owner=request.user)
    except Trip.DoesNotExist:
        return Response(
            {"error": "Trip not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        distance = float(route_data["distance_miles"])
        duration = int(route_data["duration_seconds"])
        geometry = route_data["geometry"]

        if distance <= 0 or duration <= 0:
            raise ValueError("Route distance and duration must be positive.")

        if not isinstance(geometry, dict) or geometry.get("type") != "LineString":
            raise ValueError("A valid GeoJSON LineString geometry is required.")

        if not isinstance(geometry.get("coordinates"), list):
            raise ValueError("Route geometry coordinates are required.")

        checkpoint_distances = []
        for index, checkpoint in enumerate(checkpoints):
            if not isinstance(checkpoint, dict):
                raise ValueError("Invalid checkpoint entry.")

            latitude = float(checkpoint["latitude"])
            longitude = float(checkpoint["longitude"])
            distance_from_origin = float(checkpoint["distance_from_origin_miles"])
            sequence = int(checkpoint["sequence"])

            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                raise ValueError("Checkpoint coordinates are outside valid bounds.")

            if not math.isfinite(distance_from_origin):
                raise ValueError("Checkpoint distance must be a finite number.")

            if sequence != index + 1:
                raise ValueError("Checkpoint sequence numbers must be consecutive and start at 1.")

            if parse_datetime(checkpoint["estimated_arrival"]) is None:
                raise ValueError("Invalid checkpoint estimated_arrival.")
            checkpoint_distances.append(distance_from_origin)

        if abs(checkpoint_distances[0]) > 0.01:
            raise ValueError("Weather sampling must include the route origin.")

        if abs(checkpoint_distances[-1] - distance) > 0.1:
            raise ValueError("Weather sampling must include the route destination.")

        for start, end in zip(checkpoint_distances, checkpoint_distances[1:]):
            if end <= start or end - start > trip.checkpoint_interval_miles + 0.1:
                raise ValueError(
                    "Checkpoint distances must increase and respect the selected sampling interval."
                )

        trip.status = Trip.Status.PROCESSING
        trip.save(update_fields=["status", "updated_at"])
        analysis = analyze_route_weather(checkpoints, trip.load_weight_lb)

    except (KeyError, TypeError, ValueError) as exc:
        return Response(
            {"error": str(exc)},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except Exception:
        logger.exception("Weather provider failed for trip %s.", trip_id)
        trip.status = Trip.Status.FAILED
        trip.save(update_fields=["status", "updated_at"])
        return Response(
            {"error": "Weather provider could not complete the analysis. Retry this saved trip later."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    successful = analysis.get("checkpoints", [])

    if (
        len(successful) != len(checkpoints)
        or int(analysis.get("failed_checkpoints", 0)) > 0
    ):
        trip.status = Trip.Status.FAILED
        trip.save(update_fields=["status", "updated_at"])
        return Response(
            {
                "error": (
                    f"Weather analysis is incomplete: "
                    f"{len(successful)} of {len(checkpoints)} checkpoints succeeded. "
                    "No partial route was saved; retry the trip."
                ),
                "analysis": analysis,
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )

    try:
        with transaction.atomic():
            # Replace the previous analysis for this trip.
            provider_route_id = str(route_data.get("provider_route_id", ""))
            route, _ = Route.objects.update_or_create(
                trip=trip,
                provider_route_id=provider_route_id,
                defaults={
                    "name": str(route_data.get("name", "Selected Route"))[:100],
                    "distance_miles": decimal_value(distance),
                    "duration_seconds": duration,
                    "geometry": geometry,
                    "average_risk_score": decimal_value(
                        analysis.get("average_risk_score", 0)
                    ),
                    "is_recommended": False,
                },
            )
            route.checkpoints.all().delete()

            severe_miles, high_miles = calculate_risk_miles(distance, successful)
            route.severe_miles = decimal_value(severe_miles)
            route.high_miles = decimal_value(high_miles)
            route.save(update_fields=["severe_miles", "high_miles"])

            saved_checkpoints = []

            for item in successful:
                checkpoint = Checkpoint.objects.create(
                    route=route,
                    sequence=item["sequence"],
                    distance_from_origin_miles=decimal_value(
                        item["distance_from_origin_miles"]
                    ),
                    latitude=decimal_value(item["latitude"], "0.0000001"),
                    longitude=decimal_value(item["longitude"], "0.0000001"),
                    estimated_arrival=parse_datetime(
                        item["estimated_arrival"]
                    ),
                    risk_level=item["risk"]["level"],
                    risk_score=item["risk"]["score"],
                    risk_factors=item["risk"]["factors"],
                    risk_recommendation=item["risk"]["recommendation"],
                    forecast_hours=item.get("forecast_hours", []),
                )

                weather = item["weather"]
                risk = item["risk"]

                wind_kmh = float(weather["wind_speed_kmh"])
                rain_mm = float(weather["precipitation_mm"])
                snow_cm = float(weather["snowfall_cm"])

                WeatherObservation.objects.create(
                    checkpoint=checkpoint,
                    forecast_time=parse_datetime(
                        weather["forecast_time"]
                    ),
                    wind_speed_mph=decimal_value(
                        wind_kmh / 1.609344
                    ),
                    rain_inches_per_hour=decimal_value(
                        rain_mm / 25.4,
                        "0.0001",
                    ),
                    snow_inches_per_hour=decimal_value(
                        snow_cm / 2.54,
                        "0.0001",
                    ),
                    temperature_c=decimal_value(
                        weather["temperature_c"]
                    ),
                    visibility_m=int(weather["visibility_m"]),
                    weather_code=int(weather["weather_code"]),
                    wind_risk=classify_wind(wind_kmh / 1.609344, trip.load_weight_lb),
                    rain_risk=classify_rain(rain_mm / 25.4),
                    snow_risk=classify_snow(snow_cm / 2.54),
                    overall_risk=risk["level"],
                    source=item.get("source", "Open-Meteo")[:50],
                )

                saved_checkpoints.append(checkpoint.sequence)

            routes = list(trip.routes.all())

            if routes:
                ranked = rank_routes(routes)
                trip.routes.update(is_recommended=False)
                ranked[0].is_recommended = True
                ranked[0].save(update_fields=["is_recommended"])

            trip.status = (
                Trip.Status.COMPLETED
                if len(routes) >= trip.expected_route_count
                else Trip.Status.PROCESSING
            )
            trip.save(update_fields=["status", "updated_at"])

        return Response(
            {
                "message": "Route weather analysis saved successfully.",
                "trip_id": trip.id,
                "route_id": route.id,
                "saved_checkpoints": saved_checkpoints,
                "analysis": analysis,
            },
            status=status.HTTP_201_CREATED,
        )

    except Exception:
        logger.exception("Could not persist route analysis for trip %s.", trip_id)
        trip.status = Trip.Status.FAILED
        trip.save(update_fields=["status", "updated_at"])
        return Response(
            {"error": "The weather analysis could not be saved."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
