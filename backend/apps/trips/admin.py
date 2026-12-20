
from django.contrib import admin

from .models import (
    Trip,
    Route,
    Checkpoint,
    WeatherObservation,
)


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "origin",
        "destination",
        "load_weight_lb",
        "status",
        "departure_time",
    )
    list_filter = ("status", "created_at")
    search_fields = ("origin", "destination")


@admin.register(Route)
class RouteAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "trip",
        "distance_miles",
        "is_recommended",
    )
    list_filter = ("is_recommended",)


@admin.register(Checkpoint)
class CheckpointAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "route",
        "sequence",
        "distance_from_origin_miles",
        "risk_level",
    )
    list_filter = ("risk_level",)


@admin.register(WeatherObservation)
class WeatherObservationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "checkpoint",
        "forecast_time",
        "wind_speed_mph",
        "overall_risk",
    )
    list_filter = ("overall_risk",)
