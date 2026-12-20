from datetime import datetime

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .weather_service import MAX_CHECKPOINTS, analyze_route_weather


@api_view(["POST"])
def route_weather_analysis(request):
    checkpoints = request.data.get("checkpoints")

    if not isinstance(checkpoints, list) or not checkpoints:
        return Response(
            {"error": "Provide a non-empty checkpoints array."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if len(checkpoints) > MAX_CHECKPOINTS:
        return Response(
            {"error": f"A maximum of {MAX_CHECKPOINTS} checkpoints is supported per request."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    required_fields = [
        "latitude",
        "longitude",
        "estimated_arrival",
    ]

    for index, checkpoint in enumerate(checkpoints):
        if not isinstance(checkpoint, dict):
            return Response(
                {"error": f"Checkpoint {index + 1} must be an object."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        missing = [
            field for field in required_fields
            if field not in checkpoint
        ]

        if missing:
            return Response(
                {
                    "error": f"Checkpoint {index + 1} is missing fields.",
                    "missing_fields": missing,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            latitude = float(checkpoint["latitude"])
            longitude = float(checkpoint["longitude"])
            arrival = datetime.fromisoformat(
                str(checkpoint["estimated_arrival"]).replace("Z", "+00:00")
            )

            if not -90 <= latitude <= 90:
                raise ValueError("Latitude must be between -90 and 90.")

            if not -180 <= longitude <= 180:
                raise ValueError("Longitude must be between -180 and 180.")

            if arrival.tzinfo is None:
                raise ValueError("estimated_arrival must include a timezone.")

        except (TypeError, ValueError) as exc:
            return Response(
                {
                    "error": f"Invalid checkpoint {index + 1}: {exc}"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

    try:
        load_weight_lb = request.data.get("load_weight_lb")
        result = analyze_route_weather(checkpoints, load_weight_lb)

        response_status = (
            status.HTTP_200_OK
            if result["successful_checkpoints"] == len(checkpoints)
            else status.HTTP_207_MULTI_STATUS
        )

        return Response(result, status=response_status)

    except Exception as exc:
        return Response(
            {
                "error": "Weather analysis failed.",
                "detail": str(exc),
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )
