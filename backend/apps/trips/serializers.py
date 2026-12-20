
from rest_framework import serializers

from .models import (
    Trip,
    Route,
    Checkpoint,
    WeatherObservation,
)


class WeatherObservationSerializer(serializers.ModelSerializer):

    class Meta:
        model = WeatherObservation
        fields = "__all__"


class CheckpointSerializer(serializers.ModelSerializer):

    weather_observations = WeatherObservationSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Checkpoint
        fields = "__all__"


class RouteSerializer(serializers.ModelSerializer):

    checkpoints = CheckpointSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Route
        fields = "__all__"


class TripSerializer(serializers.ModelSerializer):

    routes = RouteSerializer(
        many=True,
        read_only=True
    )


    class Meta:
        model = Trip
        fields = "__all__"

        read_only_fields = [
            "owner",
            "id",
            "status",
            "created_at",
            "updated_at",
        ]


    def validate_load_weight_lb(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Load weight must be greater than zero."
            )

        if value > 1000000:
            raise serializers.ValidationError(
                "Load weight exceeds the supported application limit."
            )

        return value

    def validate_checkpoint_interval_miles(self, value):
        if value not in [10, 25, 50]:
            raise serializers.ValidationError(
                "Checkpoint interval must be 10, 25, or 50 miles."
            )

        return value

    def validate_expected_route_count(self, value):
        if value < 1 or value > 3:
            raise serializers.ValidationError(
                "Expected route count must be between 1 and 3."
            )
        return value


class TripListSerializer(serializers.ModelSerializer):
    routes_count = serializers.SerializerMethodField()

    class Meta:
        model = Trip
        fields = [
            "id",
            "origin",
            "destination",
            "departure_time",
            "load_weight_lb",
            "checkpoint_interval_miles",
            "expected_route_count",
            "status",
            "routes_count",
            "created_at",
        ]
        read_only_fields = fields

    def get_routes_count(self, obj):
        return obj.routes.count()
