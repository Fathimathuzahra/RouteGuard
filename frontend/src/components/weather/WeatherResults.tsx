import { useState, type ReactNode } from "react";
import {
  Cloud,
  CloudRain,
  CloudSnow,
  Wind,
  Eye,
  Thermometer,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from "lucide-react";

import type {
  WeatherAnalysis,
  WeatherResult,
} from "../../services/weather";

interface WeatherResultsProps {
  analysis: WeatherAnalysis;
}

function riskColor(level: string): string {
  switch (level) {
    case "NO_TRAVEL":
      return "border-purple-300 bg-purple-50 text-purple-900";
    case "SEVERE":
      return "border-red-300 bg-red-50 text-red-800";
    case "HIGH":
      return "border-orange-300 bg-orange-50 text-orange-800";
    case "MODERATE":
      return "border-yellow-300 bg-yellow-50 text-yellow-800";
    default:
      return "border-green-300 bg-green-50 text-green-800";
  }
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function CheckpointCard({ item }: { item: WeatherResult }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        aria-label={`${expanded ? "Collapse" : "Expand"} checkpoint ${item.sequence} weather details`}
        className="flex w-full flex-wrap items-center justify-between gap-4 p-4 text-left hover:bg-slate-50"
      >
        <div>
          <p className="font-semibold text-slate-900">
            Checkpoint {item.sequence}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {item.distance_from_origin_miles.toFixed(1)} miles from origin
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Arrival: {formatTime(item.estimated_arrival)}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className={`rounded-lg border px-3 py-2 text-center ${riskColor(item.risk.level)}`}>
            <p className="text-xs font-bold">{item.risk.level}</p>
            <p className="text-lg font-bold">{item.risk.score}/100</p>
          </div>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-slate-100 p-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric icon={<Thermometer size={17} />} label="Temperature" value={`${item.weather.temperature_c.toFixed(1)} °C`} />
            <Metric icon={<CloudRain size={17} />} label="Rain rate" value={`${(item.weather.precipitation_mm / 25.4).toFixed(2)} in/hr`} />
            <Metric icon={<Wind size={17} />} label="Wind" value={`${(item.weather.wind_speed_kmh / 1.609344).toFixed(1)} mph`} />
            <Metric icon={<Eye size={17} />} label="Visibility" value={`${(item.weather.visibility_m / 1000).toFixed(1)} km`} />
            <Metric icon={<CloudSnow size={17} />} label="Snow rate" value={`${(item.weather.snowfall_cm / 2.54).toFixed(2)} in/hr`} />
            <Metric icon={<Cloud size={17} />} label="Weather code" value={String(item.weather.weather_code)} />
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-800">
              Recommendation
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {item.risk.recommendation}
            </p>
          </div>

          {item.risk.factors.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">
                Risk factors
              </p>
              <ul className="list-inside list-disc space-y-1 text-sm text-slate-600">
                {item.risk.factors.map((factor, index) => (
                  <li key={`${item.sequence}-${index}`}>{factor}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-400">
            Forecast time: {formatTime(item.weather.forecast_time)}
          </p>
        </div>
      )}
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-100 bg-white p-3">
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="mt-2 font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export default function WeatherResults({
  analysis,
}: WeatherResultsProps) {
  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-blue-600">
            <Cloud size={20} />
            <span className="text-sm font-semibold">WEATHER INTELLIGENCE</span>
          </div>
          <h2 className="mt-2 text-xl font-bold text-slate-900">
            Route Weather Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Forecast provider: {analysis.provider}
          </p>
        </div>

        <div className={`rounded-xl border px-4 py-3 ${riskColor(analysis.overall_risk)}`}>
          <p className="text-xs font-semibold">Overall route risk</p>
          <p className="text-xl font-bold">{analysis.overall_risk}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Summary label="Checkpoints" value={analysis.total_checkpoints} />
        <Summary label="Successful" value={analysis.successful_checkpoints} />
        <Summary label="Average score" value={`${analysis.average_risk_score.toFixed(1)}/100`} />
        <Summary label="Maximum score" value={`${analysis.maximum_risk_score}/100`} />
      </div>

      {analysis.failed_checkpoints > 0 && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          {analysis.failed_checkpoints} of {analysis.total_checkpoints} checkpoint(s) have no saved weather observation. Risk-mile totals and route recommendations are withheld until the analysis is complete.
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-semibold text-slate-900">
          Checkpoint-by-checkpoint forecast
        </h3>
        {analysis.checkpoints.length > 0 ? (
          analysis.checkpoints.map((item) => (
            <CheckpointCard key={item.sequence} item={item} />
          ))
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            No successful weather observations are available for this route yet. Retry the analysis to fetch checkpoint forecasts.
          </div>
        )}
      </div>

      {analysis.errors.length > 0 && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
          <p className="font-semibold text-sm text-yellow-900">
            Checkpoint errors
          </p>
          {analysis.errors.map((error, index) => (
            <p key={index} className="mt-1 text-sm text-yellow-800">
              {error.sequence ? `Checkpoint ${error.sequence}: ` : ""}
              {error.error}
            </p>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <p>{analysis.disclaimer}</p>
      </div>

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <CheckCircle2 size={15} />
        Weather data is forecast-based and may change.
      </p>
    </section>
  );
}

function Summary({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}
