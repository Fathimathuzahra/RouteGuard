
import { lazy, Suspense, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";

import {
  MapPin,
  CalendarDays,
  Clock,
  Truck,
  Loader2,
  Search,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Navigation,
  CloudSun,
} from "lucide-react";

import { tripApi } from "../../services/api";
import { getTripPreferences } from "../../services/tripPreferences";
import { getAlternativeRoutes } from "../../services/routing";
import type { RouteFeature } from "../../services/routing";
import { getRecommendedRouteIndex } from "../../services/routeRanking";
import {
  analyzeRouteWeather,
  generateWeatherCheckpoints,
} from "../../services/weather";
import type { WeatherAnalysis } from "../../services/weather";
import type { TripCreateRequest } from "../../types/trip";

const RouteMap = lazy(() => import("../routes/RouteMap"));
import RouteResults from "../routes/RouteResults";
import WeatherResults from "../weather/WeatherResults";

// ==========================================
// 1. TYPES
// ==========================================

interface LocationResult {
  name: string;
  latitude: number;
  longitude: number;
}

interface MapboxFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    full_address?: string;
  };
}

// ==========================================
// 2. FORM VALIDATION
// ==========================================

const schema = z
  .object({
    origin: z.string().min(2, "Enter a valid origin"),

    destination: z.string().min(2, "Enter a valid destination"),

    departureDate: z.string().min(1, "Select departure date"),

    departureTime: z.string().min(1, "Select departure time"),

    loadWeight: z
      .number({
        error: "Enter a valid load weight",
      })
      .positive("Weight must be greater than zero")
      .max(1000000, "Weight exceeds the supported limit"),

    checkpointInterval: z.enum(["10", "25", "50"]),
  })
  .refine(
    (data) =>
      data.origin.trim().toLowerCase() !==
      data.destination.trim().toLowerCase(),
    {
      message: "Origin and destination must be different",
      path: ["destination"],
    }
  );

type FormData = z.infer<typeof schema>;

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

// ==========================================
// 3. LOCATION SEARCH COMPONENT
// ==========================================

interface LocationSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (location: LocationResult | null) => void;
  selected: LocationResult | null;
}

function LocationSearch({
  label,
  value,
  onChange,
  onSelect,
  selected,
}: LocationSearchProps) {
  const [results, setResults] = useState<LocationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function searchLocation() {
    if (value.trim().length < 2) {
      setError("Enter at least two characters.");
      return;
    }

    if (!MAPBOX_TOKEN) {
      setError(
        "Mapbox token missing. Configure VITE_MAPBOX_ACCESS_TOKEN in .env."
      );
      return;
    }

    setLoading(true);
    setError("");
    setResults([]);

    try {
      const params = new URLSearchParams({
        q: value.trim(),
        access_token: MAPBOX_TOKEN,
        limit: "5",
      });

      const response = await fetch(
        `https://api.mapbox.com/search/geocode/v6/forward?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error(
          `Mapbox location search failed: HTTP ${response.status}`
        );
      }

      const data: { features?: MapboxFeature[] } =
        await response.json();

      const locations: LocationResult[] = (
        data.features ?? []
      ).flatMap((feature) => {
        const coordinates = feature.geometry?.coordinates;

        if (
          !coordinates ||
          coordinates.length !== 2 ||
          !Number.isFinite(coordinates[0]) ||
          !Number.isFinite(coordinates[1])
        ) {
          return [];
        }

        return [
          {
            name:
              feature.properties?.full_address ??
              feature.properties?.name ??
              value.trim(),

            longitude: coordinates[0],
            latitude: coordinates[1],
          },
        ];
      });

      setResults(locations);

      if (locations.length === 0) {
        setError("No matching locations found.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to search locations."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(location: LocationResult) {
    onChange(location.name);
    onSelect(location);
    setResults([]);
    setError("");
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold text-slate-700">
        {label}
      </label>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <MapPin
            className="absolute left-3 top-3.5 text-slate-400"
            size={18}
          />

          <input
            type="text"
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              onSelect(null);
              setResults([]);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                searchLocation();
              }
            }}
            placeholder={`Search ${label.toLowerCase()}`}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <button
          type="button"
          onClick={searchLocation}
          disabled={loading}
          className="flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 size={17} className="animate-spin" />
          ) : (
            <Search size={17} />
          )}
          Search
        </button>
      </div>

      {/* SELECTED LOCATION */}

      {selected && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 size={17} />
            Location selected
          </div>

          <p className="mt-2 font-medium">{selected.name}</p>

          <p className="mt-1 text-xs">
            Latitude: {selected.latitude.toFixed(6)}
          </p>

          <p className="text-xs">
            Longitude: {selected.longitude.toFixed(6)}
          </p>
        </div>
      )}

      {/* SEARCH RESULTS */}

      {results.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {results.map((location) => (
            <button
              key={`${location.longitude}-${location.latitude}`}
              type="button"
              onClick={() => handleSelect(location)}
              className="flex w-full items-start gap-3 border-b border-slate-100 p-3 text-left last:border-0 hover:bg-blue-50"
            >
              <MapPin
                size={17}
                className="mt-1 shrink-0 text-blue-600"
              />

              <span className="text-sm text-slate-700">
                {location.name}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* SEARCH ERROR */}

      {error && (
        <p className="flex items-center gap-2 text-sm text-red-600">
          <AlertCircle size={15} />
          {error}
        </p>
      )}
    </div>
  );
}

// ==========================================
// 4. MAIN TRIP PLANNER
// ==========================================

export default function TripPlanner({
  onTripCreated,
}: {
  onTripCreated?: () => void;
}) {
  const [tripPreferences] = useState(getTripPreferences);
  // ----------------------------------------
  // LOCATION STATE
  // ----------------------------------------

  const [originText, setOriginText] = useState("");
  const [destinationText, setDestinationText] = useState("");

  const [originLocation, setOriginLocation] =
    useState<LocationResult | null>(null);

  const [destinationLocation, setDestinationLocation] =
    useState<LocationResult | null>(null);

  // ----------------------------------------
  // ROUTING STATE
  // ----------------------------------------

  const [routes, setRoutes] = useState<RouteFeature[]>([]);
  const [selectedRoute, setSelectedRoute] = useState(0);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingError, setRoutingError] = useState("");

  // ----------------------------------------
  // STABLE MAP COORDINATES
  // ----------------------------------------

  const originCoordinates = useMemo<[number, number] | null>(
    () =>
      originLocation
        ? [originLocation.longitude, originLocation.latitude]
        : null,
    [originLocation]
  );

  const destinationCoordinates = useMemo<[number, number] | null>(
    () =>
      destinationLocation
        ? [
            destinationLocation.longitude,
            destinationLocation.latitude,
          ]
        : null,
    [destinationLocation]
  );

  // ----------------------------------------
  // API STATE
  // ----------------------------------------

  const [successMessage, setSuccessMessage] = useState("");
  const [apiError, setApiError] = useState("");
  const [routeAnalyses, setRouteAnalyses] = useState<Array<WeatherAnalysis | undefined>>([]);
  const [analysisErrors, setAnalysisErrors] = useState<string[]>([]);
  const [analysisProgress, setAnalysisProgress] = useState<{ completed: number; total: number } | null>(null);
  const [forecastHour, setForecastHour] = useState(0);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // ----------------------------------------
  // REACT HOOK FORM
  // ----------------------------------------

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),

    defaultValues: {
      origin: "",
      destination: "",
      departureDate: "",
      departureTime: "",
      loadWeight: tripPreferences.defaultLoadWeightLb ?? undefined,
      checkpointInterval:
        tripPreferences.defaultCheckpointIntervalMiles === 10
          ? "10"
          : tripPreferences.defaultCheckpointIntervalMiles === 50
            ? "50"
            : "25",
    },
  });

  // ==========================================
  // 5. CLEAR OLD ROUTES
  // ==========================================

  function clearGeneratedRoutes() {
    setRoutes([]);
    setSelectedRoute(0);
    setRoutingError("");
    setRouteAnalyses([]);
    setAnalysisErrors([]);
    setAnalysisProgress(null);
  }

  // ==========================================
  // 6. GENERATE ALTERNATIVE ROUTES
  // ==========================================

  async function generateRoutes() {
    if (!originLocation || !destinationLocation) {
      setRoutingError("Select both locations first.");
      return;
    }

    if (
      originLocation.latitude === destinationLocation.latitude &&
      originLocation.longitude === destinationLocation.longitude
    ) {
      setRoutingError(
        "Origin and destination cannot be the same location."
      );
      return;
    }

    setRoutingLoading(true);
    setRoutingError("");
    setRoutes([]);
    setRouteAnalyses([]);
    setAnalysisErrors([]);

    try {
      const result = await getAlternativeRoutes(
        {
          latitude: originLocation.latitude,
          longitude: originLocation.longitude,
        },
        {
          latitude: destinationLocation.latitude,
          longitude: destinationLocation.longitude,
        }
      );

      if (result.routes.length === 0) {
        throw new Error("No alternative routes were found.");
      }

      setRoutes(result.routes);
      setSelectedRoute(0);
    } catch (error) {
      setRoutingError(
        error instanceof Error
          ? error.message
          : "Unable to generate routes."
      );
    } finally {
      setRoutingLoading(false);
    }
  }

  // ==========================================
  // 7. SUBMIT TRIP
  // ==========================================

  async function onSubmit(data: FormData) {
    setSuccessMessage("");
    setApiError("");
    setAnalysisErrors([]);
    setAnalysisProgress(null);

    if (!originLocation || !destinationLocation) {
      setApiError(
        "Search and select both origin and destination locations."
      );
      return;
    }

    if (
      originLocation.latitude === destinationLocation.latitude &&
      originLocation.longitude === destinationLocation.longitude
    ) {
      setApiError(
        "Origin and destination cannot be the same location."
      );
      return;
    }

    try {
      const departure = new Date(
        `${data.departureDate}T${data.departureTime}`
      );
      const intervalMiles: TripCreateRequest["checkpoint_interval_miles"] =
        data.checkpointInterval === "10"
          ? 10
          : data.checkpointInterval === "50"
            ? 50
            : 25;

      if (Number.isNaN(departure.getTime())) {
        throw new Error("Invalid departure date or time.");
      }

      if (departure.getTime() < Date.now()) {
        throw new Error("Departure time cannot be in the past.");
      }

      const payload: TripCreateRequest = {
        origin: originLocation.name,
        destination: destinationLocation.name,

        origin_latitude: originLocation.latitude,
        origin_longitude: originLocation.longitude,

        destination_latitude: destinationLocation.latitude,
        destination_longitude: destinationLocation.longitude,

        departure_time: departure.toISOString(),

        load_weight_lb: data.loadWeight,

        checkpoint_interval_miles: intervalMiles,
        expected_route_count: routes.length,
      };

      if (routes.length === 0) {
        throw new Error(
          "Generate alternative routes before creating the trip."
        );
      }

      const trip = await tripApi.createTrip(payload);
      setAnalysisLoading(true);

      const analyses: Array<WeatherAnalysis | undefined> = new Array(routes.length);
      const errors: string[] = [];
      setAnalysisProgress({ completed: 0, total: routes.length });
      for (const [index, route] of routes.entries()) {
        try {
          const checkpoints = generateWeatherCheckpoints(
            route,
            departure.toISOString(),
            intervalMiles
          );
          analyses[index] = await analyzeRouteWeather(
            trip.id,
            route,
            checkpoints
          );
        } catch (error) {
          errors.push(
            `Route ${index + 1}: ${
              error instanceof Error ? error.message : "Weather analysis failed."
            }`
          );
        }
        setAnalysisProgress({ completed: index + 1, total: routes.length });
      }
      setRouteAnalyses(analyses);
      setAnalysisErrors(errors);
      const recommendedIndex = getRecommendedRouteIndex(routes, analyses);
      setSelectedRoute(recommendedIndex ?? 0);
      setSuccessMessage(errors.length
        ? `Trip saved. ${routes.length - errors.length} of ${routes.length} route analyses completed.`
        : "Trip created and all available route options were analyzed successfully.");
      onTripCreated?.();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const responseData = error.response?.data;

        if (responseData && typeof responseData === "object") {
          setApiError(
            Object.entries(responseData)
              .map(([field, message]) => {
                const detail = Array.isArray(message)
                  ? message.join(", ")
                  : String(message);

                return `${field}: ${detail}`;
              })
              .join(" | ")
          );
        } else {
          setApiError(
            error.response
              ? `Server error: ${error.response.status}`
              : "Cannot connect to Django. Check that the backend server is running."
          );
        }
      } else {
        setApiError(
          error instanceof Error
            ? error.message
            : "Unable to create trip."
        );
      }
    } finally {
      setAnalysisLoading(false);
    }
  }

  // ==========================================
  // 8. DATE CONFIGURATION
  // ==========================================

  const today = (() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  })();

  // ==========================================
  // 9. USER INTERFACE
  // ==========================================

  return (
    <div className="planner-theme">
      {/* PAGE HEADING */}

      <div className="planner-page-heading">
        <div className="flex items-center gap-2 text-blue-600">
          <Navigation size={19} />

          <span className="text-sm font-semibold">
            ROUTE PLANNING
          </span>
        </div>

        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Trip Planner
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Configure your truck journey and prepare for weather-aware
          route analysis.
        </p>
        <div className="planner-heading-tags" aria-label="Planner features">
          <span>Alternative routes</span>
          <span>Weather at arrival time</span>
          <span>Load-aware risk</span>
        </div>
      </div>

      {/* MAIN FORM */}

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8"
      >
        {/* ROUTE INFORMATION */}

        <section>
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <MapPin size={22} />
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Route Information
              </h2>

              <p className="text-sm text-slate-500">
                Select your starting point and destination.
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* ORIGIN */}

            <div>
              <LocationSearch
                label="Origin"
                value={originText}
                onChange={(value) => {
                  setOriginText(value);

                  setValue("origin", value, {
                    shouldValidate: true,
                  });

                  clearGeneratedRoutes();
                  setSuccessMessage("");
                }}
                onSelect={setOriginLocation}
                selected={originLocation}
              />

              {errors.origin && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.origin.message}
                </p>
              )}
            </div>

            {/* DESTINATION */}

            <div>
              <LocationSearch
                label="Destination"
                value={destinationText}
                onChange={(value) => {
                  setDestinationText(value);

                  setValue("destination", value, {
                    shouldValidate: true,
                  });

                  clearGeneratedRoutes();
                  setSuccessMessage("");
                }}
                onSelect={setDestinationLocation}
                selected={destinationLocation}
              />

              {errors.destination && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.destination.message}
                </p>
              )}
            </div>
          </div>

          {/* ROUTE SUMMARY */}

          {originLocation && destinationLocation && (
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-4 text-sm">
              <span className="font-medium text-slate-700">
                {originLocation.name}
              </span>

              <ArrowRight size={16} className="text-blue-600" />

              <span className="font-medium text-slate-700">
                {destinationLocation.name}
              </span>
            </div>
          )}

          {/* GENERATE ROUTES BUTTON */}

          <div className="mt-6">
            <button
              type="button"
              onClick={generateRoutes}
              disabled={
                routingLoading ||
                !originLocation ||
                !destinationLocation
              }
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {routingLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Generating routes...
                </>
              ) : (
                <>
                  <Navigation size={18} />
                  Generate Alternative Routes
                </>
              )}
            </button>

            {routingError && (
              <p className="mt-3 flex items-center gap-2 text-sm text-red-600">
                <AlertCircle size={16} />
                {routingError}
              </p>
            )}
          </div>
        </section>

        {/* DEPARTURE SCHEDULE */}

        <section className="border-t border-slate-100 pt-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <CalendarDays size={22} />
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Departure Schedule
              </h2>

              <p className="text-sm text-slate-500">
                Choose when the truck will begin its journey.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* DATE */}

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Departure Date
              </label>

              <input
                type="date"
                min={today}
                {...register("departureDate")}
                className="w-full rounded-lg border border-slate-200 p-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              {errors.departureDate && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.departureDate.message}
                </p>
              )}
            </div>

            {/* TIME */}

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Departure Time
              </label>

              <div className="relative">
                <Clock
                  size={18}
                  className="absolute left-3 top-3.5 text-slate-400"
                />

                <input
                  type="time"
                  {...register("departureTime")}
                  className="w-full rounded-lg border border-slate-200 p-3 pl-10 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {errors.departureTime && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.departureTime.message}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* TRUCK CONFIGURATION */}

        <section className="border-t border-slate-100 pt-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <Truck size={22} />
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Truck Configuration
              </h2>

              <p className="text-sm text-slate-500">
                Enter cargo weight and weather sampling preferences.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* WEIGHT */}

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Load Weight (lb)
              </label>

              <input
                type="number"
                min="0.01"
                max="1000000"
                step="0.01"
                placeholder="Example: 35000"
                {...register("loadWeight", {
                  valueAsNumber: true,
                })}
                className="w-full rounded-lg border border-slate-200 p-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              {errors.loadWeight && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.loadWeight.message}
                </p>
              )}
            </div>

            {/* CHECKPOINT INTERVAL */}

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Weather Checkpoint Interval
              </label>

              <select
                {...register("checkpointInterval")}
                className="w-full rounded-lg border border-slate-200 bg-white p-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="10">Every 10 miles</option>
                <option value="25">Every 25 miles</option>
                <option value="50">Every 50 miles</option>
              </select>

              {errors.checkpointInterval && (
                <p className="mt-2 text-sm text-red-600">
                  {errors.checkpointInterval.message}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* API ERROR */}

        {apiError && (
          <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />

            <div>
              <p className="font-semibold">
                Unable to create trip
              </p>

              <p className="mt-1">{apiError}</p>
            </div>
          </div>
        )}

        {/* SUCCESS */}

        {successMessage && (
          <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-700">
            <CheckCircle2 size={20} />
            {successMessage}
          </div>
        )}

        {analysisErrors.length > 0 && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">Some route weather samples need attention</p>
              <p className="mt-1 text-xs text-amber-800">The trip and completed route analyses are saved. Open it from your overview to retry missing routes.</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs">
                {analysisErrors.map((message) => <li key={message}>{message}</li>)}
              </ul>
            </div>
          </div>
        )}

        {analysisLoading && analysisProgress && (
          <div className="analysis-progress-card" role="status" aria-live="polite">
            <div className="analysis-progress-copy">
              <span className="analysis-progress-icon"><CloudSun size={16} /></span>
              <span>
                <strong>Checking route weather</strong>
                <small>Route {Math.min(analysisProgress.completed + 1, analysisProgress.total)} of {analysisProgress.total} · sampling forecasts at arrival times</small>
              </span>
              <b>{analysisProgress.completed}/{analysisProgress.total}</b>
            </div>
            <progress
              className="analysis-progress-track"
              max={analysisProgress.total}
              value={analysisProgress.completed}
              aria-label="Route analysis progress"
            />
          </div>
        )}

        {/* SUBMIT */}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">

          <button
            type="submit"
            disabled={isSubmitting || analysisLoading || routes.length === 0}
            className="flex items-center gap-3 rounded-lg bg-blue-600 px-7 py-3.5 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting || analysisLoading ? (
              <>
                <Loader2 size={19} className="animate-spin" />
                Creating trip...
              </>
            ) : (
              <>
                Create Trip
                <ArrowRight size={19} />
              </>
            )}
          </button>
        </div>
      </form>

      {/* =====================================
          10. ALTERNATIVE ROUTE RESULTS
      ====================================== */}

      {routes.length > 0 &&
        originCoordinates &&
        destinationCoordinates && (
          <section className="space-y-6">
            <RouteResults
              routes={routes}
              selectedRoute={selectedRoute}
              onSelect={setSelectedRoute}
              analyses={routeAnalyses}
              recommendedRouteIndex={getRecommendedRouteIndex(routes, routeAnalyses)}
            />

            <div>
              <h2 className="mb-4 text-xl font-bold text-slate-900">
                Interactive Route Map
              </h2>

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
                selectedRoute={selectedRoute}
                origin={originCoordinates}
                destination={destinationCoordinates}
                weatherAnalysis={routeAnalyses[selectedRoute]}
                forecastHour={forecastHour}
                onForecastHourChange={setForecastHour}
              />
              </Suspense>
            </div>

            {routeAnalyses[selectedRoute] && (
              <WeatherResults analysis={routeAnalyses[selectedRoute]} />
            )}
          </section>
        )}
    </div>
  );
}
