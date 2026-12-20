import type { RouteFeature } from "./routing";
import type { WeatherAnalysis, WeatherResult } from "./weather";

const SEVERE_LEVELS = new Set(["SEVERE", "NO_TRAVEL"]);

export interface RouteRiskMiles {
  severe: number;
  high: number;
}

function compareScores(left: number[], right: number[]): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] - right[index];
    }
  }
  return 0;
}

export function calculateRouteRiskMiles(
  routeDistanceMiles: number,
  checkpoints: WeatherResult[]
): RouteRiskMiles {
  const ordered = [...checkpoints].sort(
    (a, b) => a.distance_from_origin_miles - b.distance_from_origin_miles
  );
  let severe = 0;
  let high = 0;

  ordered.forEach((checkpoint, index) => {
    const start = Math.max(0, checkpoint.distance_from_origin_miles);
    const next = ordered[index + 1];
    const end = Math.min(
      routeDistanceMiles,
      next ? next.distance_from_origin_miles : routeDistanceMiles
    );
    const segmentMiles = Math.max(0, end - start);

    if (SEVERE_LEVELS.has(checkpoint.risk.level)) {
      severe += segmentMiles;
    } else if (checkpoint.risk.level === "HIGH") {
      high += segmentMiles;
    }
  });

  return {
    severe: Number(severe.toFixed(2)),
    high: Number(high.toFixed(2)),
  };
}

export function getRecommendedRouteIndex(
  routes: RouteFeature[],
  analyses: Array<WeatherAnalysis | undefined>
): number | undefined {
  if (
    routes.length === 0 ||
    routes.some((_, index) => {
      const analysis = analyses[index];
      return (
        !analysis ||
        analysis.successful_checkpoints !== analysis.total_checkpoints ||
        analysis.failed_checkpoints > 0 ||
        analysis.total_checkpoints === 0
      );
    })
  ) {
    return undefined;
  }

  return routes.reduce((bestIndex, route, index) => {
    const candidateAnalysis = analyses[index];
    const bestAnalysis = analyses[bestIndex];
    if (!candidateAnalysis || !bestAnalysis) return bestIndex;

    const candidateMiles = calculateRouteRiskMiles(
      route.properties.distanceMiles,
      candidateAnalysis.checkpoints
    );
    const bestMiles = calculateRouteRiskMiles(
      routes[bestIndex].properties.distanceMiles,
      bestAnalysis.checkpoints
    );

    const candidate = [
      candidateMiles.severe,
      candidateMiles.high,
      candidateAnalysis.average_risk_score,
      route.properties.durationSeconds,
    ];
    const best = [
      bestMiles.severe,
      bestMiles.high,
      bestAnalysis.average_risk_score,
      routes[bestIndex].properties.durationSeconds,
    ];

    return compareScores(candidate, best) < 0 ? index : bestIndex;
  }, 0);
}
