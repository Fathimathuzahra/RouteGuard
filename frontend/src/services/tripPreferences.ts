export type TripPreferences = {
  defaultLoadWeightLb: number | null;
  defaultCheckpointIntervalMiles: 10 | 25 | 50;
};

const STORAGE_KEY = "routeguard.tripPreferences";

export const DEFAULT_TRIP_PREFERENCES: TripPreferences = {
  defaultLoadWeightLb: null,
  defaultCheckpointIntervalMiles: 25,
};

function isInterval(value: unknown): value is 10 | 25 | 50 {
  return value === 10 || value === 25 || value === 50;
}

export function getTripPreferences(): TripPreferences {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return { ...DEFAULT_TRIP_PREFERENCES };

  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    return { ...DEFAULT_TRIP_PREFERENCES };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ...DEFAULT_TRIP_PREFERENCES };
  }

  const values = parsed as Record<string, unknown>;
  const weight = values.defaultLoadWeightLb;

  return {
    defaultLoadWeightLb:
      typeof weight === "number" && Number.isFinite(weight) && weight > 0
        ? weight
        : null,
    defaultCheckpointIntervalMiles: isInterval(
      values.defaultCheckpointIntervalMiles
    )
      ? values.defaultCheckpointIntervalMiles
      : DEFAULT_TRIP_PREFERENCES.defaultCheckpointIntervalMiles,
  };
}

export function saveTripPreferences(preferences: TripPreferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
