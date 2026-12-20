from django.urls import path
from .persistence_views import save_route_weather_analysis
from .auth_views import current_user, login, logout, register

from .views import (
    health_check,
    TripListCreateView,
    TripDetailView,
    TripDeleteView,
)

from .weather_views import route_weather_analysis

urlpatterns = [
    path("auth/register/", register, name="auth-register"),
    path("auth/login/", login, name="auth-login"),
    path("auth/me/", current_user, name="auth-current-user"),
    path("auth/logout/", logout, name="auth-logout"),
    path('weather/save-analysis/', save_route_weather_analysis, name='save-route-weather-analysis'),
    path("health/", health_check, name="health-check"),

    path(
        "trips/",
        TripListCreateView.as_view(),
        name="trip-list-create",
    ),

    path(
        "trips/<int:pk>/",
        TripDetailView.as_view(),
        name="trip-detail",
    ),

    path(
        "trips/<int:pk>/delete/",
        TripDeleteView.as_view(),
        name="trip-delete",
    ),

    path(
        "weather/route/",
        route_weather_analysis,
        name="route-weather-analysis",
    ),
]
