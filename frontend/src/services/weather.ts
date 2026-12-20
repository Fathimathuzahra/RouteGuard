import { api } from "./api";
import type { RouteFeature } from "./routing";

const METERS_PER_MILE = 1609.344;
const EARTH_RADIUS_METERS = 6371000;
const MAX_WEATHER_CHECKPOINTS = 500;

export interface WeatherCheckpoint {
  sequence: number;
  latitude: number;
  longitude: number;
  distance_from_origin_miles: number;
  estimated_arrival: string;
}

export interface WeatherResult {
  sequence: number;
  distance_from_origin_miles: number;
  latitude: number;
  longitude: number;
  estimated_arrival: string;
  weather: {
    temperature_c: number;
    precipitation_mm: number;
    snowfall_cm: number;
    wind_speed_kmh: number;
    visibility_m: number;
    weather_code: number;
    forecast_time: string;
  };
  risk: {
    score: number;
    level: "LOW" | "MODERATE" | "HIGH" | "SEVERE" | "NO_TRAVEL";
    factors: string[];
    recommendation: string;
  };
  forecast_hours?: Array<{
    hour: number;
    forecast_time: string;
    wind_mph: number;
    rain_in_per_hour: number;
    snow_in_per_hour: number;
    risk: {
      score: number;
      level: "LOW" | "MODERATE" | "HIGH" | "SEVERE" | "NO_TRAVEL";
      factors: string[];
      recommendation: string;
    };
  }>;
  source: string;
}

export interface WeatherAnalysis {
  provider: string;
  overall_risk: string;
  average_risk_score: number;
  maximum_risk_score: number;
  total_checkpoints: number;
  successful_checkpoints: number;
  failed_checkpoints: number;
  checkpoints: WeatherResult[];
  errors: Array<{
    sequence?: number;
    error: string;
  }>;
  disclaimer: string;
}

function haversine(
  a: [number, number],
  b: [number, number]
): number {
  const toRadians = (degrees: number) => degrees * Math.PI / 180;

  const latitudeDifference = toRadians(b[1] - a[1]);
  const longitudeDifference = toRadians(b[0] - a[0]);

  const value =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(a[1])) *
      Math.cos(toRadians(b[1])) *
      Math.sin(longitudeDifference / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS *
    Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function interpolateRoute(
  coordinates: [number, number][],
  targetMeters: number,
  segments: { start: number; end: number; length: number }[]
): [number, number] {
  let traversed = 0;

  for (const segment of segments) {
    if (traversed + segment.length >= targetMeters) {
      const ratio = segment.length === 0
        ? 0
        : (targetMeters - traversed) / segment.length;

      const start = coordinates[segment.start];
      const end = coordinates[segment.end];

      return [
        start[0] + (end[0] - start[0]) * ratio,
        start[1] + (end[1] - start[1]) * ratio,
      ];
    }

    traversed += segment.length;
  }

  return coordinates[coordinates.length - 1];
}

export function generateWeatherCheckpoints(
  route: RouteFeature,
  departureTime: string,
  intervalMiles: number
): WeatherCheckpoint[] {
  const coordinates = route.geometry.coordinates;

  if (coordinates.length < 2) {
    throw new Error("The selected route has insufficient geometry.");
  }

  const departure = new Date(departureTime);

  if (Number.isNaN(departure.getTime())) {
    throw new Error("Please provide a valid departure date and time.");
  }

  const routeDistanceMeters = route.properties.distanceMeters;
  const routeDurationSeconds = route.properties.durationSeconds;

  if (
    !Number.isFinite(routeDistanceMeters) ||
    routeDistanceMeters <= 0 ||
    !Number.isFinite(routeDurationSeconds) ||
    routeDurationSeconds <= 0
  ) {
    throw new Error("The selected route has invalid distance or duration.");
  }

  const segments = coordinates.slice(1).map((_, index) => ({
    start: index,
    end: index + 1,
    length: haversine(coordinates[index], coordinates[index + 1]),
  }));

  const geometryDistance = segments.reduce(
    (total, segment) => total + segment.length,
    0
  );

  if (geometryDistance <= 0) {
    throw new Error("Unable to calculate route geometry.");
  }

  const intervalMeters = intervalMiles * METERS_PER_MILE;
  const checkpointCount = Math.ceil(routeDistanceMeters / intervalMeters) + 1;

  if (checkpointCount > MAX_WEATHER_CHECKPOINTS) {
    throw new Error(
      `This route requires more than ${MAX_WEATHER_CHECKPOINTS} weather checkpoints. Choose a larger checkpoint interval.`
    );
  }

  const distances: number[] = [0];

  for (
    let distance = intervalMeters;
    distance < routeDistanceMeters;
    distance += intervalMeters
  ) {
    distances.push(distance);
  }

  if (routeDistanceMeters > 0) {
    distances.push(routeDistanceMeters);
  }

  return distances.map((distance, index) => {
    const fraction = distance / routeDistanceMeters;
    const geometryDistanceTarget = fraction * geometryDistance;

    const [longitude, latitude] = interpolateRoute(
      coordinates,
      geometryDistanceTarget,
      segments
    );

    const arrival = new Date(
      departure.getTime() + routeDurationSeconds * fraction * 1000
    );

    return {
      sequence: index + 1,
      latitude,
      longitude,
      distance_from_origin_miles: distance / METERS_PER_MILE,
      estimated_arrival: arrival.toISOString(),
    };
  });
}

export async function analyzeRouteWeather(
  tripId: number,
  route: RouteFeature,
  checkpoints: WeatherCheckpoint[]
): Promise<WeatherAnalysis> {
  const response = await api.post<{
    analysis: WeatherAnalysis;
  }>(
    "/weather/save-analysis/",
    {
      trip_id: tripId,
      route: {
        provider_route_id: String(route.properties.routeIndex),
        name: `Route ${route.properties.routeIndex + 1}`,
        distance_miles: route.properties.distanceMiles,
        duration_seconds: route.properties.durationSeconds,
        geometry: route.geometry,
      },
      checkpoints,
    },
    { timeout: 90000 }
  );

  return response.data.analysis;
}
