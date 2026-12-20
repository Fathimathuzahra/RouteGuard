
import type { RouteFeature } from "../../services/routing";
import type { WeatherAnalysis } from "../../services/weather";
import {
  calculateRouteRiskMiles,
  getRecommendedRouteIndex,
} from "../../services/routeRanking";
import {
  ArrowUpRight,
  Check,
  Clock3,

  MapPin,
  Route,
  ShieldCheck,
  Wind,
} from "lucide-react";

interface RouteResultsProps {
  routes: RouteFeature[];
  selectedRoute: number;
  onSelect: (index: number) => void;
  analyses?: Array<WeatherAnalysis | undefined>;
  recommendedRouteIndex?: number;
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);

  if (hours === 0) return `${remainingMinutes} min`;
  return `${hours} hr ${remainingMinutes} min`;
}

export default function RouteResults({
  routes,
  selectedRoute,
  onSelect,
  analyses = [],
  recommendedRouteIndex,
}: RouteResultsProps) {
  if (routes.length === 0) return null;

  const bestRouteIndex =
    recommendedRouteIndex !== undefined && recommendedRouteIndex >= 0
      ? recommendedRouteIndex
      : getRecommendedRouteIndex(routes, analyses);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-[0.16em] text-emerald-700">
            <Route size={16} />
            Route comparison
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Choose your best route
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Compare journey time, distance and weather exposure.
          </p>
        </div>

        <span className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
          {routes.length} {routes.length === 1 ? "route" : "routes"} available
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {routes.map((route, index) => {
          const active = selectedRoute === index;
          const analysis = analyses[index];
          const analysisComplete = Boolean(
            analysis &&
            analysis.total_checkpoints > 0 &&
            analysis.successful_checkpoints === analysis.total_checkpoints &&
            analysis.failed_checkpoints === 0
          );
          const riskMiles = analysis && analysisComplete
            ? calculateRouteRiskMiles(
                route.properties.distanceMiles,
                analysis.checkpoints
              )
            : null;
          const recommended = bestRouteIndex === index;

          return (
            <button
              key={`${route.properties.distanceMiles}-${index}`}
              type="button"
              onClick={() => onSelect(index)}
              aria-pressed={active}
              className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${
                active
                  ? "border-emerald-500 bg-emerald-50/60 shadow-md shadow-emerald-900/5 ring-1 ring-emerald-500"
                  : "border-slate-200 bg-white shadow-sm hover:border-emerald-300"
              }`}
            >
              {active && (
                <span className="absolute inset-y-0 left-0 w-1 bg-emerald-500" />
              )}

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 group-hover:bg-emerald-100 group-hover:text-emerald-700"
                    }`}
                  >
                    <Route size={21} />
                  </span>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      OPTION {index + 1}
                    </p>
                    <h3 className="mt-0.5 font-bold text-slate-900">
                      Route {index + 1}
                    </h3>
                  </div>
                </div>

                {active ? (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                    <Check size={13} />
                    Selected
                  </span>
                ) : recommended ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    Recommended
                  </span>
                ) : null}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Total distance
                  </p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    {route.properties.distanceMiles.toFixed(1)}
                    <span className="ml-1 text-sm font-semibold text-slate-500">
                      mi
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Estimated duration
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-slate-900">
                    <Clock3 size={16} className="text-emerald-600" />
                    {formatDuration(route.properties.durationMinutes)}
                  </p>
                </div>
              </div>

              <div className="my-5 h-px bg-slate-200/80" />

              {analysis && riskMiles ? (
                <>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <ShieldCheck size={16} className="text-emerald-600" />
                      Weather risk profile
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      {analysis.successful_checkpoints}/{analysis.total_checkpoints} samples
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-red-600">
                        Severe
                      </p>
                      <p className="mt-1 text-lg font-bold text-red-800">
                        {riskMiles.severe.toFixed(1)}
                      </p>
                      <p className="text-[10px] text-red-600">miles</p>
                    </div>

                    <div className="rounded-xl bg-orange-50 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-orange-600">
                        High
                      </p>
                      <p className="mt-1 text-lg font-bold text-orange-800">
                        {riskMiles.high.toFixed(1)}
                      </p>
                      <p className="text-[10px] text-orange-600">miles</p>
                    </div>

                    <div className="rounded-xl bg-slate-100 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        Avg. risk
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-800">
                        {analysis.average_risk_score.toFixed(0)}
                      </p>
                      <p className="text-[10px] text-slate-500">score</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-500">
                    <Wind size={18} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      {analysis ? "Weather analysis incomplete" : "Weather analysis pending"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {analysis
                        ? `${analysis.successful_checkpoints} of ${analysis.total_checkpoints} checkpoints have observations. Retry to complete risk comparison.`
                        : "Create the trip to compare weather risks."}
                    </p>
                  </div>
                </div>
              )}

              <div className="mt-auto flex items-center justify-between pt-5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <MapPin size={13} />
                  Mapbox driving estimate
                </span>
                <span
                  className={`flex items-center gap-1 text-xs font-bold transition ${
                    active
                      ? "text-emerald-700"
                      : "text-slate-400 group-hover:text-emerald-700"
                  }`}
                >
                  View on map
                  <ArrowUpRight size={14} />
                </span>
              </div>

              {recommended && analysis && (
                <span className="sr-only">
                  Recommended based on available route risk analysis.
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
