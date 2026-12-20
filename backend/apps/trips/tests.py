
from django.urls import reverse
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from unittest.mock import patch

from .models import Checkpoint, Route, Trip
from .persistence_views import (
    calculate_risk_miles,
    classify_wind,
    classify_rain,
    classify_snow,
    rank_routes,
)


ANALYSIS_RESULT = {
    "average_risk_score": 8,
    "checkpoints": [
        {
            "sequence": 1,
            "distance_from_origin_miles": 0,
            "latitude": 40.7128,
            "longitude": -74.006,
            "estimated_arrival": "2026-12-20T08:00:00Z",
            "risk": {
                "level": "LOW",
                "score": 8,
                "factors": [],
                "recommendation": "Conditions are suitable for travel.",
            },
            "weather": {
                "temperature_c": 5,
                "precipitation_mm": 0,
                "snowfall_cm": 0,
                "wind_speed_kmh": 12,
                "visibility_m": 10000,
                "weather_code": 1,
                "forecast_time": "2026-12-20T08:00:00Z",
            },
            "forecast_hours": [
                {
                    "hour": 0,
                    "forecast_time": "2026-12-20T08:00:00Z",
                    "wind_mph": 7.46,
                    "rain_in_per_hour": 0,
                    "snow_in_per_hour": 0,
                    "risk": {
                        "score": 8,
                        "level": "LOW",
                        "factors": [],
                        "recommendation": "Conditions are suitable for travel.",
                    },
                }
            ],
            "source": "Open-Meteo",
        },
        {
            "sequence": 2,
            "distance_from_origin_miles": 25,
            "latitude": 42.3601,
            "longitude": -71.0589,
            "estimated_arrival": "2026-12-20T08:20:00Z",
            "risk": {
                "level": "LOW",
                "score": 8,
                "factors": [],
                "recommendation": "Conditions are suitable for travel.",
            },
            "weather": {
                "temperature_c": 5,
                "precipitation_mm": 0,
                "snowfall_cm": 0,
                "wind_speed_kmh": 12,
                "visibility_m": 10000,
                "weather_code": 1,
                "forecast_time": "2026-12-20T08:00:00Z",
            },
            "forecast_hours": [],
            "source": "Open-Meteo",
        },
    ],
}


class TripAPITestCase(APITestCase):

    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="driver",
            email="driver@example.com",
            password="SecurePass!248",
        )
        self.client.force_authenticate(user=self.user)
        self.trip_data = {
            "origin": "New York",
            "destination": "Boston",
            "origin_latitude": "40.7128000",
            "origin_longitude": "-74.0060000",
            "destination_latitude": "42.3601000",
            "destination_longitude": "-71.0589000",
            "departure_time": "2026-12-20T08:00:00Z",
            "load_weight_lb": "35000.00",
            "checkpoint_interval_miles": 25,
        }

    def test_health_check(self):
        response = self.client.get(
            reverse("health-check")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["status"],
            "healthy"
        )

    def test_create_trip(self):
        response = self.client.post(
            reverse("trip-list-create"),
            self.trip_data,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED
        )

        self.assertEqual(Trip.objects.count(), 1)

    def test_reject_zero_load_weight(self):
        invalid_data = self.trip_data.copy()
        invalid_data["load_weight_lb"] = "0"

        response = self.client.post(
            reverse("trip-list-create"),
            invalid_data,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_reject_invalid_checkpoint_interval(self):
        invalid_data = self.trip_data.copy()
        invalid_data["checkpoint_interval_miles"] = 15

        response = self.client.post(
            reverse("trip-list-create"),
            invalid_data,
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_list_trips(self):
        Trip.objects.create(**self.trip_data, owner=self.user)

        response = self.client.get(
            reverse("trip-list-create")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(len(response.data), 1)

    def test_retrieve_trip(self):
        trip = Trip.objects.create(**self.trip_data, owner=self.user)

        response = self.client.get(
            reverse("trip-detail", args=[trip.id])
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(response.data["origin"], "New York")

    def test_delete_trip(self):
        trip = Trip.objects.create(**self.trip_data, owner=self.user)

        response = self.client.delete(
            reverse("trip-delete", args=[trip.id])
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_204_NO_CONTENT
        )

        self.assertFalse(
            Trip.objects.filter(id=trip.id).exists()
        )

    def test_create_trip_is_owned_by_authenticated_user(self):
        response = self.client.post(
            reverse("trip-list-create"),
            self.trip_data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Trip.objects.get(pk=response.data["id"]).owner, self.user)

    def test_trip_list_only_contains_current_users_trips(self):
        other_user = get_user_model().objects.create_user(
            username="other",
            email="other@example.com",
            password="SecurePass!248",
        )
        Trip.objects.create(**self.trip_data, owner=other_user)
        Trip.objects.create(**self.trip_data, owner=self.user)

        response = self.client.get(reverse("trip-list-create"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_cannot_read_another_users_trip(self):
        other_user = get_user_model().objects.create_user(
            username="other",
            email="other@example.com",
            password="SecurePass!248",
        )
        trip = Trip.objects.create(**self.trip_data, owner=other_user)

        response = self.client.get(reverse("trip-detail", args=[trip.id]))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_trip_endpoints_require_authentication(self):
        self.client.force_authenticate(user=None)

        response = self.client.get(reverse("trip-list-create"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch("apps.trips.persistence_views.analyze_route_weather")
    def test_analysis_is_saved_and_completes_trip(self, analyze_weather):
        trip = Trip.objects.create(
            **self.trip_data,
            owner=self.user,
            expected_route_count=1,
        )
        analyze_weather.return_value = ANALYSIS_RESULT
        payload = {
            "trip_id": trip.id,
            "route": {
                "provider_route_id": "route-1",
                "name": "Fastest",
                "distance_miles": 25,
                "duration_seconds": 14400,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-74.006, 40.7128], [-71.0589, 42.3601]],
                },
            },
            "checkpoints": [
                {
                    "sequence": 1,
                    "distance_from_origin_miles": 0,
                    "latitude": 40.7128,
                    "longitude": -74.006,
                    "estimated_arrival": "2026-12-20T08:00:00Z",
                },
                {
                    "sequence": 2,
                    "distance_from_origin_miles": 25,
                    "latitude": 42.3601,
                    "longitude": -71.0589,
                    "estimated_arrival": "2026-12-20T08:20:00Z",
                },
            ],
        }

        response = self.client.post(
            reverse("save-route-weather-analysis"),
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        trip.refresh_from_db()
        route = Route.objects.get(trip=trip)
        checkpoint = Checkpoint.objects.get(route=route, sequence=1)
        observation = checkpoint.weather_observations.get()
        self.assertEqual(trip.status, Trip.Status.COMPLETED)
        self.assertTrue(route.is_recommended)
        self.assertEqual(checkpoint.forecast_hours, ANALYSIS_RESULT["checkpoints"][0]["forecast_hours"])
        self.assertEqual(observation.weather_code, 1)

        saved_trip = self.client.get(reverse("trip-detail", args=[trip.id]))
        self.assertEqual(saved_trip.status_code, status.HTTP_200_OK)
        saved_checkpoint = saved_trip.data["routes"][0]["checkpoints"][0]
        self.assertEqual(saved_checkpoint["forecast_hours"], ANALYSIS_RESULT["checkpoints"][0]["forecast_hours"])
        self.assertEqual(saved_checkpoint["weather_observations"][0]["weather_code"], 1)

    def test_analysis_cannot_write_to_another_users_trip(self):
        other_user = get_user_model().objects.create_user(
            username="other",
            email="other@example.com",
            password="SecurePass!248",
        )
        trip = Trip.objects.create(**self.trip_data, owner=other_user)
        response = self.client.post(
            reverse("save-route-weather-analysis"),
            {
                "trip_id": trip.id,
                "route": {
                    "distance_miles": 25,
                    "duration_seconds": 14400,
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[-74.006, 40.7128], [-71.0589, 42.3601]],
                    },
                },
                "checkpoints": [{
                    "sequence": 1,
                    "distance_from_origin_miles": 0,
                    "latitude": 40.7128,
                    "longitude": -74.006,
                    "estimated_arrival": "2026-12-20T08:00:00Z",
                }, {
                    "sequence": 2,
                    "distance_from_origin_miles": 25,
                    "latitude": 42.3601,
                    "longitude": -71.0589,
                    "estimated_arrival": "2026-12-20T08:20:00Z",
                }],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    @patch("apps.trips.persistence_views.analyze_route_weather")
    def test_partial_weather_does_not_save_or_complete_route(self, analyze_weather):
        trip = Trip.objects.create(
            **self.trip_data,
            owner=self.user,
            expected_route_count=1,
        )
        partial_analysis = {
            **ANALYSIS_RESULT,
            "checkpoints": ANALYSIS_RESULT["checkpoints"][:1],
            "total_checkpoints": 2,
            "successful_checkpoints": 1,
            "failed_checkpoints": 1,
        }
        analyze_weather.return_value = partial_analysis
        response = self.client.post(
            reverse("save-route-weather-analysis"),
            {
                "trip_id": trip.id,
                "route": {
                    "provider_route_id": "route-1",
                    "name": "Fastest",
                    "distance_miles": 25,
                    "duration_seconds": 14400,
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[-74.006, 40.7128], [-71.0589, 42.3601]],
                    },
                },
                "checkpoints": [
                    {
                        "sequence": 1,
                        "distance_from_origin_miles": 0,
                        "latitude": 40.7128,
                        "longitude": -74.006,
                        "estimated_arrival": "2026-12-20T08:00:00Z",
                    },
                    {
                        "sequence": 2,
                        "distance_from_origin_miles": 25,
                        "latitude": 42.3601,
                        "longitude": -71.0589,
                        "estimated_arrival": "2026-12-20T08:20:00Z",
                    },
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        trip.refresh_from_db()
        self.assertEqual(trip.status, Trip.Status.FAILED)
        self.assertFalse(Route.objects.filter(trip=trip).exists())

    def test_risk_miles_use_checkpoint_segments_not_checkpoint_counts(self):
        checkpoints = [
            {"distance_from_origin_miles": 0, "risk": {"level": "SEVERE"}},
            {"distance_from_origin_miles": 10, "risk": {"level": "HIGH"}},
            {"distance_from_origin_miles": 20, "risk": {"level": "LOW"}},
            {"distance_from_origin_miles": 30, "risk": {"level": "NO_TRAVEL"}},
            {"distance_from_origin_miles": 35, "risk": {"level": "LOW"}},
        ]

        self.assertEqual(calculate_risk_miles(35, checkpoints), (15, 10))


class AccountAPITestCase(APITestCase):
    def test_register_login_and_logout(self):
        registration = self.client.post(
            reverse("auth-register"),
            {
                "username": "newdriver",
                "email": "newdriver@example.com",
                "password": "SecurePass!248",
            },
            format="json",
        )
        self.assertEqual(registration.status_code, status.HTTP_201_CREATED)
        token = registration.data["token"]

        login = self.client.post(
            reverse("auth-login"),
            {"identifier": "newdriver@example.com", "password": "SecurePass!248"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(login.data["token"], token)

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        current_user = self.client.get(reverse("auth-current-user"))
        self.assertEqual(current_user.status_code, status.HTTP_200_OK)
        self.assertEqual(current_user.data["username"], "newdriver")

        logout = self.client.post(reverse("auth-logout"))
        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)

        revoked = self.client.get(reverse("auth-current-user"))
        self.assertEqual(revoked.status_code, status.HTTP_401_UNAUTHORIZED)


class RiskRuleTestCase(APITestCase):
    def test_wind_load_rules(self):
        self.assertEqual(classify_wind(24.9, 50000), "LOW")
        self.assertEqual(classify_wind(34, 50000), "MODERATE")
        self.assertEqual(classify_wind(35, 30000), "HIGH")
        self.assertEqual(classify_wind(35, 50000), "SEVERE")
        self.assertEqual(classify_wind(45, 30000), "SEVERE")
        self.assertEqual(classify_wind(45, 40000), "NO_TRAVEL")
        self.assertEqual(classify_wind(55, 10000), "NO_TRAVEL")

    def test_rain_thresholds(self):
        self.assertEqual(classify_rain(0.09), "LOW")
        self.assertEqual(classify_rain(0.10), "MODERATE")
        self.assertEqual(classify_rain(0.25), "HIGH")
        self.assertEqual(classify_rain(0.50), "SEVERE")
        self.assertEqual(classify_rain(1.01), "NO_TRAVEL")

    def test_snow_thresholds(self):
        self.assertEqual(classify_snow(0.49), "LOW")
        self.assertEqual(classify_snow(0.5), "MODERATE")
        self.assertEqual(classify_snow(1), "HIGH")
        self.assertEqual(classify_snow(2), "SEVERE")
        self.assertEqual(classify_snow(3.01), "NO_TRAVEL")
class RouteRankingTestCase(APITestCase):

    def create_route(
        self,
        name,
        severe,
        high,
        average,
        duration,
    ):
        return Route(
            name=name,
            severe_miles=severe,
            high_miles=high,
            average_risk_score=average,
            duration_seconds=duration,
        )

    def test_fewest_severe_miles_has_first_priority(self):
        safer = self.create_route(
            "Safer", 2, 20, 80, 20000
        )
        faster = self.create_route(
            "Faster", 5, 0, 20, 10000
        )

        ranked = rank_routes([faster, safer])

        self.assertEqual(ranked[0].name, "Safer")

    def test_fewest_high_miles_has_second_priority(self):
        safer = self.create_route(
            "Safer", 0, 2, 80, 20000
        )
        faster = self.create_route(
            "Faster", 0, 5, 20, 10000
        )

        ranked = rank_routes([faster, safer])

        self.assertEqual(ranked[0].name, "Safer")

    def test_lowest_average_risk_has_third_priority(self):
        safer = self.create_route(
            "Safer", 0, 0, 20, 20000
        )
        faster = self.create_route(
            "Faster", 0, 0, 50, 10000
        )

        ranked = rank_routes([faster, safer])

        self.assertEqual(ranked[0].name, "Safer")

    def test_shortest_duration_breaks_final_tie(self):
        faster = self.create_route(
            "Faster", 0, 0, 20, 10000
        )
        slower = self.create_route(
            "Slower", 0, 0, 20, 20000
        )

        ranked = rank_routes([slower, faster])

        self.assertEqual(ranked[0].name, "Faster")