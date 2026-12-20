import type { RouteFeature } from "../services/routing";
import type { WeatherResult } from "../services/weather";

export type TripStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export type RiskLevel =
  | "LOW"
  | "MODERATE"
  | "HIGH"
  | "SEVERE"
  | "NO_TRAVEL";

export type CheckpointInterval = 10 | 25 | 50;

export interface UserProfile {
  id: number;
  username: string;
  email: string;
}

export interface TripCreateRequest {
  origin: string;
  destination: string;
  origin_latitude: number;
  origin_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  departure_time: string;
  load_weight_lb: number;
  checkpoint_interval_miles: CheckpointInterval;
  expected_route_count: number;
}

export interface TripListItem {
  id: number;
  origin: string;
  destination: string;
  departure_time: string;
  load_weight_lb: string;
  checkpoint_interval_miles: CheckpointInterval;
  expected_route_count: number;
  status: TripStatus;
  routes_count: number;
  created_at: string;
}

export interface SavedCheckpoint {
  id: number;
  sequence: number;
  distance_from_origin_miles: string;
  latitude: string;
  longitude: string;
  estimated_arrival: string;
  risk_level: RiskLevel;
  risk_score: number;
  risk_factors: string[];
  risk_recommendation: string;
  forecast_hours: NonNullable<WeatherResult["forecast_hours"]>;
  weather_observations: Array<{
    id: number;
    forecast_time: string;
    wind_speed_mph: string;
    rain_inches_per_hour: string;
    snow_inches_per_hour: string;
    temperature_c: string | null;
    visibility_m: number;
    weather_code: number;
    wind_risk: RiskLevel;
    rain_risk: RiskLevel;
    snow_risk: RiskLevel;
    overall_risk: RiskLevel;
    source: string;
  }>;
}

export interface SavedRoute {
  id: number;
  trip: number;
  provider_route_id: string;
  name: string;
  distance_miles: string;
  duration_seconds: number;
  geometry: RouteFeature["geometry"];
  severe_miles: string;
  high_miles: string;
  average_risk_score: string | null;
  is_recommended: boolean;
  checkpoints: SavedCheckpoint[];
}

export interface TripDetails extends TripListItem {
  owner: number | null;
  origin_latitude: string;
  origin_longitude: string;
  destination_latitude: string;
  destination_longitude: string;
  updated_at: string;
  routes: SavedRoute[];
}
