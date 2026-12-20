import { lazy, Suspense, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Trash2,
  Truck,
} from "lucide-react";

import type { RouteFeature } from "../../services/routing";
import type {
  WeatherAnalysis,
  WeatherResult,
} from "../../services/weather";
import type { TripDetails as TripDetailsData } from "../../types/trip";
const RouteMap = lazy(() => import("../routes/RouteMap"));
import RouteResults from "../routes/RouteResults";
import WeatherResults from "../weather/WeatherResults";

const METERS_PER_MILE = 1609.344;

function toWeatherAnalysis(
  trip: TripDetailsData,
  routeIndex: number
): WeatherAnalysis {
  const route = trip.routes[routeIndex];
  const orderedCheckpoints = [...route.checkpoints].sort(
    (a, b) => a.sequence - b.sequence
  );

  const checkpoints: WeatherResult[] = orderedCheckpoints.flatMap((checkpoint) => {
    const observation = checkpoint.weather_observations[0];
    // A saved checkpoint without a weather observation is not a successful sample.
    if (!observation) return [];

    const windMph = Number(observation.wind_speed_mph);
    const rainInches = Number(observation.rain_inches_per_hour);
    const snowInches = Number(observation.snow_inches_per_hour);

    return [{
      sequence: checkpoint.sequence,
      distance_from_origin_miles: Number(checkpoint.distance_from_origin_miles),
      latitude: Number(checkpoint.latitude),
      longitude: Number(checkpoint.longitude),
      estimated_arrival: checkpoint.estimated_arrival,
      weather: {
        temperature_c: Number(observation.temperature_c ?? 0),
        precipitation_mm: rainInches * 25.4,
        snowfall_cm: snowInches * 2.54,
        wind_speed_kmh: windMph * 1.609344,
        visibility_m: observation.visibility_m ?? 10000,
        weather_code: observation.weather_code ?? 0,
        forecast_time: observation.forecast_time ?? checkpoint.estimated_arrival,
      },
      risk: {
        score: checkpoint.risk_score,
        level: checkpoint.risk_level,
        factors: checkpoint.risk_factors ?? [],
        recommendation: checkpoint.risk_recommendation ?? "Review the available forecast before departure.",
      },
      forecast_hours: checkpoint.forecast_hours ?? [],
      source: observation.source ?? "Open-Meteo",
    }];
  });

  const scores = checkpoints.map((checkpoint) => checkpoint.risk.score);
  const failedCheckpoints = orderedCheckpoints.length - checkpoints.length;
  const levelRank: Record<string, number> = {
    LOW: 1,
    MODERATE: 2,
    HIGH: 3,
    SEVERE: 4,
    NO_TRAVEL: 5,
  };
  const overallRisk = checkpoints.length
    ? checkpoints.reduce(
        (highest, checkpoint) =>
          (levelRank[checkpoint.risk.level] ?? 0) > (levelRank[highest] ?? 0)
            ? checkpoint.risk.level
            : highest,
        "LOW" as WeatherResult["risk"]["level"]
      )
    : "UNKNOWN";

  return {
    provider: "Open-Meteo",
    overall_risk: overallRisk,
    average_risk_score: scores.length
      ? Number((scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2))
      : 0,
    maximum_risk_score: scores.length ? Math.max(...scores) : 0,
    total_checkpoints: orderedCheckpoints.length,
    successful_checkpoints: checkpoints.length,
    failed_checkpoints: failedCheckpoints,
    checkpoints,
    errors: failedCheckpoints
      ? [{ error: "Weather observations are missing for one or more saved checkpoints. Retry the weather analysis to complete the route assessment." }]
      : [],
    disclaimer: "Forecast-based decision support only. Not an official weather warning or a guarantee of road safety.",
  };
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

export default function TripDetails({
  trip,
  loading,
  error,
  onBack,
  onDelete,
  deleting,
  onRetry,
  retrying,
  retryError,
}: {
  trip: TripDetailsData | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onDelete: (id: number) => void;
  deleting: boolean;
  onRetry: () => void;
  retrying: boolean;
  retryError: string;
}) {
  const [routeSelection, setRouteSelection] = useState({ tripId: 0, index: 0 });
  const [forecastSelection, setForecastSelection] = useState({ tripId: 0, hour: 0 });
  const selectedRoute = trip?.id === routeSelection.tripId ? routeSelection.index : 0;
  const forecastHour = trip?.id === forecastSelection.tripId ? forecastSelection.hour : 0;

  const routes = useMemo<RouteFeature[]>(
    () => (trip?.routes ?? []).map((route, routeIndex) => {
      const distanceMiles = Number(route.distance_miles);
      return {
        type: "Feature",
        geometry: route.geometry,
        properties: {
          routeIndex,
          distanceMeters: distanceMiles * METERS_PER_MILE,
          durationSeconds: route.duration_seconds,
          distanceMiles,
          durationMinutes: route.duration_seconds / 60,
        },
      };
    }),
    [trip]
  );

  const analyses = useMemo(
    () => trip?.routes.map((_, index) => toWeatherAnalysis(trip, index)) ?? [],
    [trip]
  );

  if (loading) {
    return (
      <div className="trip-detail-loading" role="status">
        <LoaderCircle size={20} className="auth-spinner" />
        Loading your saved route analysis...
      </div>
    );
  }

  if (error || !trip) {
    return (
      <section className="trip-detail-error">
        <button type="button" className="text-link" onClick={onBack}>
          <ArrowLeft size={15} /> Back to overview
        </button>
        <h2>Couldn’t open this trip</h2>
        <p>{error || "This trip is unavailable."}</p>
      </section>
    );
  }

  const origin: [number, number] = [
    Number(trip.origin_longitude),
    Number(trip.origin_latitude),
  ];
  const destination: [number, number] = [
    Number(trip.destination_longitude),
    Number(trip.destination_latitude),
  ];
  const activeRouteIndex = trip.routes[selectedRoute] ? selectedRoute : 0;
  const route = trip.routes[activeRouteIndex];
  const noSavedRoutes = trip.routes.length === 0;

  return (
    <div className="trip-details-page">
      <div className="trip-detail-heading">
        <div>
          <button type="button" className="text-link" onClick={onBack}>
            <ArrowLeft size={15} /> All trips
          </button>
          <span className="section-kicker">SAVED TRIP · #{trip.id}</span>
          <h1>{trip.origin} <span>to</span> {trip.destination}</h1>
          <p>Saved on {new Date(trip.created_at).toLocaleDateString([], { dateStyle: "medium" })}</p>
        </div>
        <button
          type="button"
          className="trip-delete-button"
          onClick={() => onDelete(trip.id)}
          disabled={deleting}
        >
          {deleting ? <LoaderCircle size={15} className="auth-spinner" /> : <Trash2 size={15} />}
          Delete trip
        </button>
      </div>

      <div className="trip-summary-grid">
        <div className="trip-summary-card"><MapPin size={16} /><span><small>ROUTE OPTIONS</small><b>{trip.routes.length} saved</b></span></div>
        <div className="trip-summary-card"><CalendarDays size={16} /><span><small>DEPARTURE</small><b>{new Date(trip.departure_time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</b></span></div>
        <div className="trip-summary-card"><Truck size={16} /><span><small>LOAD WEIGHT</small><b>{Number(trip.load_weight_lb).toLocaleString()} lb</b></span></div>
        <div className="trip-summary-card"><Clock3 size={16} /><span><small>WEATHER SAMPLES</small><b>Every {trip.checkpoint_interval_miles} mi</b></span></div>
      </div>

      {(trip.status !== "COMPLETED" ||
        trip.routes.length < trip.expected_route_count) && (
        <section className="trip-analysis-notice" aria-live="polite">
          <div>
            <strong>
              {retryError
                ? "Analysis needs another attempt"
                : `${trip.routes.length} of ${trip.expected_route_count} route analyses saved`}
            </strong>
            <p>
              {retryError ||
                "Retry to fetch the available alternatives and finish any missing weather analyses."}
            </p>
          </div>
          <button
            type="button"
            className="trip-retry-button"
            onClick={onRetry}
            disabled={retrying}
          >
            <RefreshCw size={14} className={retrying ? "auth-spinner" : ""} />
            {retrying ? "Retrying analysis..." : "Retry analysis"}
          </button>
        </section>
      )}

      {noSavedRoutes ? (
        <div className="trip-no-routes">
          <h2>Trip saved; route analysis is not available yet.</h2>
          <p>This trip has no saved route results yet. Use Retry analysis above to fetch routes and weather checkpoints.</p>
        </div>
      ) : (
        <>
          <section className="trip-route-section">
            <div className="trip-section-title">
              <div><span className="section-kicker">ROUTE COMPARISON</span><h2>Choose a route to inspect</h2></div>
              <span className={`trip-status status-${trip.status.toLowerCase()}`}>{trip.status}</span>
            </div>
            <RouteResults
              routes={routes}
              selectedRoute={activeRouteIndex}
              onSelect={(index) => setRouteSelection({ tripId: trip.id, index })}
              analyses={analyses}
              recommendedRouteIndex={
                analyses.every((analysis) =>
                  analysis &&
                  analysis.total_checkpoints > 0 &&
                  analysis.successful_checkpoints === analysis.total_checkpoints &&
                  analysis.failed_checkpoints === 0
                )
                  ? (trip.routes.some((item) => item.is_recommended)
                      ? trip.routes.findIndex((item) => item.is_recommended)
                      : undefined)
                  : undefined
              }
            />
          </section>

          <section className="trip-route-section">
            <div className="trip-section-title">
              <div><span className="section-kicker">TRIP CORRIDOR</span><h2>Saved route map</h2></div>
              <span className="trip-route-meta">
                {Number(route.distance_miles).toFixed(1)} mi · {formatDuration(route.duration_seconds)}
              </span>
            </div>
            <Suspense fallback={
                <div
                  role="status"
                  className="flex min-h-[420px] items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-600"
                >
                  Loading interactive map...
                </div>
              }>
                <RouteMap
              routes={routes}
              selectedRoute={activeRouteIndex}
              origin={origin}
              destination={destination}
              weatherAnalysis={analyses[activeRouteIndex]}
              forecastHour={forecastHour}
              onForecastHourChange={(hour) => setForecastSelection({ tripId: trip.id, hour })}
            />
              </Suspense>
          </section>

          <WeatherResults analysis={analyses[activeRouteIndex]} />
        </>
      )}
    </div>
  );
}
