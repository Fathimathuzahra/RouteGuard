
import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { MapPin } from "lucide-react";

import type { RouteFeature } from "../../services/routing";
import type { WeatherAnalysis } from "../../services/weather";

const CHECKPOINT_SOURCE_ID = "weather-checkpoints-source";
const CHECKPOINT_LAYER_ID = "weather-checkpoints-layer";
const HEATMAP_SOURCE_ID = "weather-heatmap-source";
const HEATMAP_LAYER_ID = "weather-heatmap-layer";
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

interface RouteMapProps {
  routes: RouteFeature[];
  selectedRoute: number;
  origin: [number, number];
  destination: [number, number];
  weatherAnalysis?: WeatherAnalysis;
  forecastHour: number;
  onForecastHourChange: (hour: number) => void;
}

const ROUTE_COLORS = ["#168568", "#e39a43", "#477da8"];

export default function RouteMap({
  routes,
  selectedRoute,
  origin,
  destination,
  weatherAnalysis,
  forecastHour,
  onForecastHourChange,
}: RouteMapProps) {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const runtimeMapError = "";
  const selectedRouteRef = useRef(selectedRoute);
  const mapError = runtimeMapError || (!MAPBOX_TOKEN
    ? "Mapbox is not configured. Add VITE_MAPBOX_ACCESS_TOKEN to the frontend environment."
    : "");

  const [originLongitude, originLatitude] = origin;
  const [destinationLongitude, destinationLatitude] = destination;

  useEffect(() => {
    selectedRouteRef.current = selectedRoute;
  }, [selectedRoute]);

  useEffect(() => {
    if (!MAPBOX_TOKEN) return;

    if (!mapContainer.current) {
      return;
    }

    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [originLongitude, originLatitude],
      zoom: 5,
    });

    mapRef.current = map;

    map.addControl(
      new mapboxgl.NavigationControl(),
      "top-right"
    );

    map.on("load", () => {
      routes.forEach((route, index) => {
        const sourceId = `route-source-${index}`;
        const layerId = `route-layer-${index}`;

        map.addSource(sourceId, {
          type: "geojson",
          data: route,
        });

        map.addLayer({
          id: layerId,
          type: "line",
          source: sourceId,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color":
              ROUTE_COLORS[index % ROUTE_COLORS.length],
            "line-width": index === selectedRouteRef.current ? 7 : 4,
            "line-opacity": index === selectedRouteRef.current ? 1 : 0.55,
          },
        });
      });

      new mapboxgl.Marker({ color: "#16a34a" })
        .setLngLat([originLongitude, originLatitude])
        .setPopup(new mapboxgl.Popup().setText("Origin"))
        .addTo(map);

      new mapboxgl.Marker({ color: "#dc2626" })
        .setLngLat([destinationLongitude, destinationLatitude])
        .setPopup(new mapboxgl.Popup().setText("Destination"))
        .addTo(map);

      map.addSource(HEATMAP_SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer(
        {
          id: HEATMAP_LAYER_ID,
          type: "heatmap",
          source: HEATMAP_SOURCE_ID,
          paint: {
            "heatmap-weight": ["get", "weight"],
            "heatmap-intensity": 1.15,
            "heatmap-radius": 36,
            "heatmap-opacity": 0.62,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0, "rgba(34,197,94,0)",
              0.25, "#22c55e",
              0.45, "#eab308",
              0.65, "#f97316",
              0.85, "#ef4444",
              1, "#7f1d1d",
            ],
          },
        },
        routes.length > 0 ? "route-layer-0" : undefined
      );
      map.addSource(CHECKPOINT_SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: CHECKPOINT_LAYER_ID,
        type: "circle",
        source: CHECKPOINT_SOURCE_ID,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 5, 9, 8],
          "circle-color": [
            "match",
            ["get", "riskLevel"],
            "NO_TRAVEL", "#7c3aed",
            "SEVERE", "#dc2626",
            "HIGH", "#ea580c",
            "MODERATE", "#ca8a04",
            "#16825d",
          ],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
          "circle-opacity": 0.94,
        },
      });

      map.on("click", CHECKPOINT_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        const properties = feature?.toJSON().properties as Record<string, unknown> | undefined;
        if (!properties) return;

        const popup = document.createElement("div");
        popup.className = "checkpoint-popup";
        const heading = document.createElement("strong");
        heading.textContent = `Checkpoint ${String(properties.sequence)}`;
        popup.append(heading);

        const details = [
          `${Number(properties.distanceMiles).toFixed(1)} mi from origin`,
          `Risk: ${String(properties.riskLevel)} (${String(properties.riskScore)}/100)`,
          `ETA: ${new Date(String(properties.estimatedArrival)).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`,
          `Wind ${Number(properties.windMph).toFixed(1)} mph · Rain ${Number(properties.rainInPerHour).toFixed(2)} in/hr · Snow ${Number(properties.snowInPerHour).toFixed(2)} in/hr`,
        ];
        details.forEach((detail) => {
          const line = document.createElement("p");
          line.textContent = detail;
          popup.append(line);
        });

        new mapboxgl.Popup({ offset: 12 })
          .setLngLat(event.lngLat)
          .setDOMContent(popup)
          .addTo(map);
      });
      map.on("mouseenter", CHECKPOINT_LAYER_ID, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", CHECKPOINT_LAYER_ID, () => {
        map.getCanvas().style.cursor = "";
      });

      const bounds = new mapboxgl.LngLatBounds();

      bounds.extend([originLongitude, originLatitude]);
      bounds.extend([destinationLongitude, destinationLatitude]);

      routes.forEach((route) => {
        route.geometry.coordinates.forEach((coordinate) => {
          bounds.extend(coordinate);
        });
      });

      map.fitBounds(bounds, {
        padding: 70,
        maxZoom: 12,
        duration: 800,
      });
    });

    // Tile/network errors can be transient and should not cover a map that is
    // otherwise rendering correctly. Keep them in the console for diagnostics.
    map.on("error", (event) => {
      console.warn("Mapbox resource error:", event.error);
    });

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(mapContainer.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [
    routes,
    originLongitude,
    originLatitude,
    destinationLongitude,
    destinationLatitude,
  ]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    const updateSelectedRoute = () => {
      routes.forEach((_, index) => {
        const layerId = `route-layer-${index}`;

        if (map.getLayer(layerId)) {
          map.setPaintProperty(
            layerId,
            "line-width",
            index === selectedRoute ? 7 : 4
          );

          map.setPaintProperty(
            layerId,
            "line-opacity",
            index === selectedRoute ? 1 : 0.55
          );
        }
      });
    };

    if (map.isStyleLoaded()) {
      updateSelectedRoute();
    } else {
      map.once("load", updateSelectedRoute);
    }
  }, [selectedRoute, routes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateCheckpoints = () => {
      const heatmapPoints = (weatherAnalysis?.checkpoints ?? [])
        .flatMap((checkpoint) => {
          const forecast = checkpoint.forecast_hours?.find(
            (item) => item.hour === forecastHour
          );
          if (!forecast) return [];
          const level = forecast.risk.level;
          const weight =
            level === "NO_TRAVEL" ? 1 :
            level === "SEVERE" ? 0.85 :
            level === "HIGH" ? 0.65 :
            level === "MODERATE" ? 0.45 : 0.2;
          return [{
            type: "Feature" as const,
            geometry: {
              type: "Point" as const,
              coordinates: [checkpoint.longitude, checkpoint.latitude],
            },
            properties: { weight, riskLevel: level },
          }];
        });

      const checkpointPoints = (weatherAnalysis?.checkpoints ?? []).flatMap((checkpoint) => {
        const forecast = checkpoint.forecast_hours?.find(
          (item) => item.hour === forecastHour
        );
        if (!forecast) return [];
        return [{
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: [checkpoint.longitude, checkpoint.latitude],
          },
          properties: {
            sequence: checkpoint.sequence,
            distanceMiles: checkpoint.distance_from_origin_miles,
            estimatedArrival: checkpoint.estimated_arrival,
            riskLevel: forecast.risk.level,
            riskScore: forecast.risk.score,
            windMph: forecast.wind_mph,
            rainInPerHour: forecast.rain_in_per_hour,
            snowInPerHour: forecast.snow_in_per_hour,
          },
        }];
      });

      const heatmapSource = map.getSource(HEATMAP_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
      heatmapSource?.setData({
        type: "FeatureCollection",
        features: heatmapPoints,
      });

      const checkpointSource = map.getSource(CHECKPOINT_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
      checkpointSource?.setData({
        type: "FeatureCollection",
        features: checkpointPoints,
      });
    };

    if (map.isStyleLoaded()) updateCheckpoints();
    else map.once("load", updateCheckpoints);

    return () => {
      map.off("load", updateCheckpoints);
    };
  }, [weatherAnalysis, forecastHour]);

  return (
    <div className="space-y-3">
      <div
        ref={mapContainer}
        className="route-map-canvas relative h-[480px] w-full overflow-hidden rounded-2xl border border-slate-200"
      >
        {mapError && (
          <div className="map-error-panel" role="alert">
            <MapPin size={18} />
            <span>{mapError}</span>
          </div>
        )}
      </div>
      {weatherAnalysis && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-slate-900">Weather heatmap forecast</p>
              <p className="text-xs text-slate-500">Relative to each selected route checkpoint</p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              +{forecastHour} hours
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="48"
            step="1"
            value={forecastHour}
            onChange={(event) => onForecastHourChange(Number(event.target.value))}
            className="w-full accent-indigo-600"
            aria-label="Weather forecast hour"
          />
          <div className="mt-2 flex justify-between text-[10px] font-semibold text-slate-400">
            <span>NOW</span>
            <span>+12H</span>
            <span>+24H</span>
            <span>+36H</span>
            <span>+48H</span>
          </div>
        </div>
      )}
    </div>
  );
}
