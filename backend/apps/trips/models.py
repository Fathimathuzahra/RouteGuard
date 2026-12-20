
from django.db import models
from django.conf import settings


class Trip(models.Model):

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PROCESSING = "PROCESSING", "Processing"
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="trips",
        null=True,
        blank=True,
    )

    origin = models.CharField(max_length=255)
    destination = models.CharField(max_length=255)

    origin_latitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )
    origin_longitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )

    destination_latitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )
    destination_longitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )

    departure_time = models.DateTimeField()

    load_weight_lb = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    checkpoint_interval_miles = models.PositiveSmallIntegerField(
        default=25
    )

    expected_route_count = models.PositiveSmallIntegerField(default=3)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.origin} → {self.destination}"


class Route(models.Model):

    trip = models.ForeignKey(
        Trip,
        on_delete=models.CASCADE,
        related_name="routes"
    )

    provider_route_id = models.CharField(
        max_length=100,
        blank=True
    )

    name = models.CharField(max_length=100)

    distance_miles = models.DecimalField(
        max_digits=10, decimal_places=2
    )

    duration_seconds = models.PositiveIntegerField()

    geometry = models.JSONField(default=dict)

    severe_miles = models.DecimalField(
        max_digits=10, decimal_places=2, default=0
    )

    high_miles = models.DecimalField(
        max_digits=10, decimal_places=2, default=0
    )

    average_risk_score = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True
    )

    is_recommended = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Checkpoint(models.Model):

    class RiskLevel(models.TextChoices):
        LOW = "LOW", "Low"
        MODERATE = "MODERATE", "Moderate"
        HIGH = "HIGH", "High"
        SEVERE = "SEVERE", "Severe"
        NO_TRAVEL = "NO_TRAVEL", "No Travel"

    route = models.ForeignKey(
        Route,
        on_delete=models.CASCADE,
        related_name="checkpoints"
    )

    sequence = models.PositiveIntegerField()

    distance_from_origin_miles = models.DecimalField(
        max_digits=10, decimal_places=2
    )

    latitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )

    longitude = models.DecimalField(
        max_digits=10, decimal_places=7
    )

    estimated_arrival = models.DateTimeField()

    risk_level = models.CharField(
        max_length=20,
        choices=RiskLevel.choices,
        default=RiskLevel.LOW
    )

    risk_score = models.PositiveSmallIntegerField(default=0)
    risk_factors = models.JSONField(default=list)
    risk_recommendation = models.TextField(blank=True)
    forecast_hours = models.JSONField(default=list)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["route", "sequence"],
                name="unique_checkpoint_sequence_per_route"
            )
        ]

    def __str__(self):
        return f"{self.route.name} - Checkpoint {self.sequence}"


class WeatherObservation(models.Model):

    checkpoint = models.ForeignKey(
        Checkpoint,
        on_delete=models.CASCADE,
        related_name="weather_observations"
    )

    forecast_time = models.DateTimeField()

    wind_speed_mph = models.DecimalField(
        max_digits=7, decimal_places=2
    )

    rain_inches_per_hour = models.DecimalField(
        max_digits=7, decimal_places=4
    )

    snow_inches_per_hour = models.DecimalField(
        max_digits=7, decimal_places=4
    )
    temperature_c = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True
    )
    visibility_m = models.PositiveIntegerField(default=10000)
    weather_code = models.PositiveSmallIntegerField(default=0)

    wind_risk = models.CharField(max_length=20)
    rain_risk = models.CharField(max_length=20)
    snow_risk = models.CharField(max_length=20)

    overall_risk = models.CharField(max_length=20)

    source = models.CharField(
        max_length=50,
        default="open-meteo"
    )

    fetched_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["forecast_time"]
        constraints = [
            models.UniqueConstraint(
                fields=["checkpoint", "forecast_time"],
                name="unique_checkpoint_forecast_time"
            )
        ]

    def __str__(self):
        return (
            f"Weather at checkpoint "
            f"{self.checkpoint.sequence}"
        )
