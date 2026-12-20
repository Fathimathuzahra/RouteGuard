
from django.db import connection
from django.db.utils import OperationalError

from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Trip
from .serializers import TripListSerializer, TripSerializer


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """
    Check backend and database availability.
    """
    try:
        connection.ensure_connection()
        database_status = "connected"
    except OperationalError:
        database_status = "unavailable"

    return Response(
        {
            "application": "Weather-Aware Truck Routing API",
            "status": "healthy" if database_status == "connected" else "degraded",
            "database": database_status,
            "version": "1.0.0",
        },
        status=(
            status.HTTP_200_OK
            if database_status == "connected"
            else status.HTTP_503_SERVICE_UNAVAILABLE
        ),
    )


class TripListCreateView(generics.ListCreateAPIView):
    """
    GET: Retrieve all trips.
    POST: Create a new trip.
    """

    serializer_class = TripSerializer

    def get_serializer_class(self):
        if self.request.method == "GET":
            return TripListSerializer
        return TripSerializer

    def get_queryset(self):
        return Trip.objects.filter(owner=self.request.user).order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class TripDetailView(generics.RetrieveAPIView):
    """
    GET: Retrieve a specific trip.
    """

    serializer_class = TripSerializer

    def get_queryset(self):
        return Trip.objects.filter(owner=self.request.user).prefetch_related(
            "routes__checkpoints__weather_observations"
        )


class TripDeleteView(generics.DestroyAPIView):
    """
    DELETE: Delete a specific trip.
    """

    serializer_class = TripSerializer

    def get_queryset(self):
        return Trip.objects.filter(owner=self.request.user)
