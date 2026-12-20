
export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface RouteFeature {
  type: "Feature";
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  properties: {
    routeIndex: number;
    distanceMeters: number;
    durationSeconds: number;
    distanceMiles: number;
    durationMinutes: number;
  };
}

export interface RoutingResponse {
  routes: RouteFeature[];
  profile: string;
  provider: "Mapbox";
}

interface MapboxRoute {
  distance: number;
  duration: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
}

interface MapboxResponse {
  code: string;
  message?: string;
  routes?: MapboxRoute[];
}

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
const METERS_PER_MILE = 1609.344;

export async function getAlternativeRoutes(
  origin: Coordinate,
  destination: Coordinate
): Promise<RoutingResponse> {
  if (!MAPBOX_TOKEN) {
    throw new Error(
      "Mapbox access token is missing. Check your frontend .env file."
    );
  }

  const coordinates = [
    `${origin.longitude},${origin.latitude}`,
    `${destination.longitude},${destination.latitude}`,
  ].join(";");

  const params = new URLSearchParams({
    access_token: MAPBOX_TOKEN,
    alternatives: "true",
    geometries: "geojson",
    overview: "full",
    steps: "true",
  });

  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving/` +
    `${coordinates}?${params.toString()}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Routing request failed: HTTP ${response.status}`
    );
  }

  const data: MapboxResponse = await response.json();

  if (data.code !== "Ok" || !data.routes?.length) {
    throw new Error(
      data.message || `No routes found: ${data.code}`
    );
  }

  const routes: RouteFeature[] = data.routes.map(
    (route, index) => ({
      type: "Feature",
      geometry: route.geometry,
      properties: {
        routeIndex: index,
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        distanceMiles: route.distance / METERS_PER_MILE,
        durationMinutes: route.duration / 60,
      },
    })
  );

  return {
    routes,
    profile: "mapbox/driving",
    provider: "Mapbox",
  };
}
