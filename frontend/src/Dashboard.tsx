import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  CloudRain,
  CloudSun,
  Compass,
  CircleAlert,
  Gauge,
  LayoutDashboard,
  Map,
  Menu,
  Route,
  Settings,
  ShieldCheck,
  Sparkles,
  Wind,
  X,
  LogOut,
  RefreshCw,
  Clock3,
  Search,
} from "lucide-react";

import { tripApi } from "./services/api";
import { getAlternativeRoutes } from "./services/routing";
import {
  analyzeRouteWeather,
  generateWeatherCheckpoints,
} from "./services/weather";
import type {
  TripDetails as TripDetailsData,
  TripListItem,
  UserProfile,
} from "./types/trip";
import heroPhoto from "./assets/truck-route-hero.png";

type Page = "dashboard" | "planner" | "routes" | "weather" | "settings";

interface TripNotice {
  id: string;
  tripId: number;
  title: string;
  message: string;
  createdAt: number;
}

const TripPlanner = lazy(() => import("./components/trip-planner/TripPlanner"));
const TripDetails = lazy(() => import("./components/trips/TripDetails"));
const SettingsPage = lazy(() => import("./components/settings/SettingsPage"));

const navigation = [
  { id: "dashboard" as Page, label: "Overview", icon: LayoutDashboard },
  { id: "planner" as Page, label: "Trip planner", icon: Route },
  { id: "routes" as Page, label: "Route analysis", icon: Map },
  { id: "weather" as Page, label: "Weather", icon: CloudSun },
];

const tripFilters = [
  { id: "ALL", label: "All" },
  { id: "COMPLETED", label: "Ready" },
  { id: "PENDING", label: "Queued" },
  { id: "PROCESSING", label: "In progress" },
  { id: "ATTENTION", label: "Needs attention" },
] as const;

function Dashboard({
  user,
  onSignOut,
}: {
  user: UserProfile;
  onSignOut: () => void;
}) {
  const [page, setPage] = useState<Page>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAllTrips, setShowAllTrips] = useState(false);
  const [tripSearch, setTripSearch] = useState("");
  const [tripFilter, setTripFilter] = useState<(typeof tripFilters)[number]["id"]>("ALL");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [tripNotices, setTripNotices] = useState<TripNotice[]>([]);
  const [unreadNoticeCount, setUnreadNoticeCount] = useState(0);
  const [trips, setTrips] = useState<TripListItem[]>([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripListError, setTripListError] = useState("");
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [tripDetailsState, setTripDetailsState] = useState<{
    tripId: number;
    trip?: TripDetailsData;
    error?: string;
  } | null>(null);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [retryingTrip, setRetryingTrip] = useState(false);
  const [retryError, setRetryError] = useState("");

  const selectedTrip =
    tripDetailsState?.tripId === selectedTripId ? tripDetailsState.trip ?? null : null;
  const tripDetailsLoading =
    selectedTripId !== null && tripDetailsState?.tripId !== selectedTripId;
  const tripDetailsError =
    tripDetailsState?.tripId === selectedTripId ? tripDetailsState.error ?? "" : "";
  const filteredTrips = trips.filter((trip) => {
    const matchesSearch = `${trip.origin} ${trip.destination}`
      .toLocaleLowerCase()
      .includes(tripSearch.trim().toLocaleLowerCase());
    const matchesStatus = tripFilter === "ALL"
      ? true
      : tripFilter === "ATTENTION"
        ? trip.status === "PROCESSING" || trip.status === "FAILED"
        : trip.status === tripFilter;
    return matchesSearch && matchesStatus;
  });
  const attentionTrips = trips.filter(
    (trip) => trip.status === "PROCESSING" || trip.status === "FAILED"
  );

  const refreshTrips = useCallback(async () => {
    setTripsLoading(true);
    setTripListError("");
    try {
      setTrips(await tripApi.getTrips());
    } catch (error) {
      setTripListError(
        error instanceof Error ? error.message : "Unable to load saved trips."
      );
    } finally {
      setTripsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let initialized = false;
    const previousStatuses = new globalThis.Map<number, TripListItem["status"]>();

    async function pollTrips() {
      try {
        const savedTrips = await tripApi.getTrips();
        if (!active) return;

        const notices: TripNotice[] = [];
        if (initialized) {
          for (const trip of savedTrips) {
            const previousStatus = previousStatuses.get(trip.id);
            if (previousStatus && previousStatus !== trip.status) {
              const title = trip.status === "COMPLETED"
                ? "Trip analysis ready"
                : trip.status === "FAILED"
                  ? "Trip analysis needs attention"
                  : "Trip status updated";
              notices.push({
                id: `${trip.id}-${trip.status}-${Date.now()}`,
                tripId: trip.id,
                title,
                message: `${trip.origin} to ${trip.destination} · ${trip.status.toLowerCase()}`,
                createdAt: Date.now(),
              });
            }
          }
        }

        previousStatuses.clear();
        savedTrips.forEach((trip) => previousStatuses.set(trip.id, trip.status));
        initialized = true;
        setTrips(savedTrips);
        setTripListError("");
        if (notices.length) {
          setTripNotices((current) => [...notices, ...current].slice(0, 10));
          setUnreadNoticeCount((count) => count + notices.length);
          if ("Notification" in window && window.Notification.permission === "granted") {
            notices.forEach((notice) => {
              new Notification(notice.title, { body: notice.message, tag: notice.id });
            });
          }
        }
      } catch (error) {
        if (active) {
          setTripListError(error instanceof Error ? error.message : "Unable to load saved trips.");
        }
      } finally {
        if (active) setTripsLoading(false);
      }
    }

    void pollTrips();
    const intervalId = window.setInterval(() => void pollTrips(), 30_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (selectedTripId === null) return;

    let active = true;
    tripApi.getTrip(selectedTripId)
      .then((trip) => {
        if (active) setTripDetailsState({ tripId: selectedTripId, trip });
      })
      .catch((error: unknown) => {
        if (active) {
          setTripDetailsState({
            tripId: selectedTripId,
            error: error instanceof Error ? error.message : "Unable to open saved trip.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedTripId]);

  const pageTitles: Record<Page, string> = {
    dashboard: "Overview",
    planner: "Trip planner",
    routes: "Route analysis",
    weather: "Weather monitor",
    settings: "Settings",
  };

  function navigate(nextPage: Page) {
    if (
      (nextPage === "routes" || nextPage === "weather") &&
      selectedTripId === null &&
      trips[0]
    ) {
      setSelectedTripId(trips[0].id);
    }
    setPage(nextPage);
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
  }

  function openTrip(trip: TripListItem) {
    setSelectedTripId(trip.id);
    setRetryError("");
    setPage("routes");
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
  }

  async function deleteTrip(id: number) {
    if (!window.confirm("Delete this saved trip and its route analysis?")) return;
    setDeletingTrip(true);
    try {
      await tripApi.deleteTrip(id);
      setSelectedTripId(null);
      setTripDetailsState(null);
      await refreshTrips();
      setPage("dashboard");
    } catch (error) {
      setTripDetailsState({
        tripId: id,
        error: error instanceof Error ? error.message : "Unable to delete this trip.",
      });
    } finally {
      setDeletingTrip(false);
    }
  }

  async function retryTripAnalysis(trip: TripDetailsData) {
    setRetryingTrip(true);
    setRetryError("");

    try {
      const routing = await getAlternativeRoutes(
        {
          latitude: Number(trip.origin_latitude),
          longitude: Number(trip.origin_longitude),
        },
        {
          latitude: Number(trip.destination_latitude),
          longitude: Number(trip.destination_longitude),
        }
      );
      const savedRouteIds = new Set(
        trip.routes.map((route) => route.provider_route_id)
      );
      const missingRoutes = routing.routes.filter(
        (route) => !savedRouteIds.has(String(route.properties.routeIndex))
      );
      const errors: string[] = [];

      for (const route of missingRoutes) {
        try {
          const checkpoints = generateWeatherCheckpoints(
            route,
            trip.departure_time,
            trip.checkpoint_interval_miles
          );
          await analyzeRouteWeather(trip.id, route, checkpoints);
        } catch (error) {
          errors.push(
            `Route ${route.properties.routeIndex + 1}: ${
              error instanceof Error ? error.message : "Analysis failed."
            }`
          );
        }
      }

      if (routing.routes.length < trip.expected_route_count) {
        errors.push(
          `The routing provider returned ${routing.routes.length} of ${trip.expected_route_count} expected routes.`
        );
      }

      const refreshedTrip = await tripApi.getTrip(trip.id);
      setTripDetailsState({ tripId: trip.id, trip: refreshedTrip });
      await refreshTrips();

      if (errors.length) {
        setRetryError(errors.join(" "));
      } else if (refreshedTrip.routes.length < refreshedTrip.expected_route_count) {
        setRetryError(
          `${refreshedTrip.routes.length} of ${refreshedTrip.expected_route_count} route analyses are saved. Retry to check for remaining alternatives.`
        );
      }
    } catch (error) {
      setRetryError(
        error instanceof Error ? error.message : "Unable to retry this trip analysis."
      );
    } finally {
      setRetryingTrip(false);
    }
  }

  const initials = user.username.slice(0, 2).toUpperCase();
  const stats = [
    {
      label: "Trips planned",
      value: String(trips.length),
      detail: trips.length ? "Saved to your account" : "Your first trip is one step away",
      icon: Route,
      tone: "mint",
    },
    {
      label: "Routes compared",
      value: String(trips.reduce((total, trip) => total + trip.routes_count, 0)),
      detail: "Weather-checked alternatives",
      icon: Map,
      tone: "blue",
    },
    {
      label: "Analyses complete",
      value: String(trips.filter((trip) => trip.status === "COMPLETED").length),
      detail: "Trips with saved conditions",
      icon: ShieldCheck,
      tone: "amber",
    },
  ];

  return (
    <div className="app-shell min-h-screen text-slate-900">
      <aside className="app-sidebar">
        <button
          type="button"
          className="brand-lockup"
          onClick={() => navigate("dashboard")}
          aria-label="RouteGuard home"
        >
          <span className="brand-mark brand-logo-mark">
            <img src="/images/eco-freight-journey-logo.png" alt="" />
          </span>
          <span>
            <span className="brand-name">routeguard<span>.</span></span>
            <span className="brand-caption">FLEET INTELLIGENCE</span>
          </span>
        </button>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={`sidebar-link${active ? " active" : ""}`}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {active && <span className="nav-indicator" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-label sidebar-label-lower">PREFERENCES</div>
        <button
          type="button"
          onClick={() => navigate("settings")}
          className={`sidebar-link${page === "settings" ? " active" : ""}`}
        >
          <Settings size={18} strokeWidth={1.9} />
          <span>Settings</span>
        </button>

        <div className="sidebar-spacer" />
        <button type="button" className="sidebar-safety" onClick={() => navigate("planner")} aria-label="Open trip planner">
          <span className="safety-icon"><ShieldCheck size={17} /></span>
          <div>
            <p>Safety comes first</p>
            <span>Plan around the forecast.</span>
          </div>
          <ArrowUpRight size={15} className="safety-arrow" />
        </button>
        <div className="sidebar-profile">
          <span className="profile-avatar">{initials}</span>
          <span className="profile-copy">
            <strong>{user.username}</strong>
            <small>{user.email}</small>
          </span>
          <button type="button" className="profile-menu" onClick={onSignOut} aria-label="Sign out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="mobile-menu-button"
              aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>{pageTitles[page]}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="notification-control">
              <button
                type="button"
                className="icon-button notification-button"
                aria-label={`Trip notifications${unreadNoticeCount ? `, ${unreadNoticeCount} unread` : ""}${attentionTrips.length ? `, ${attentionTrips.length} need attention` : ""}`}
                aria-expanded={notificationsOpen}
                aria-controls="trip-notifications"
                onClick={() => setNotificationsOpen((open) => {
                  if (!open) setUnreadNoticeCount(0);
                  return !open;
                })}
              >
                <Bell size={18} />
                {(attentionTrips.length > 0 || unreadNoticeCount > 0) && <i />}
              </button>
              {notificationsOpen && (
                <section className="notification-popover" id="trip-notifications" aria-label="Trip updates">
                  <div className="notification-heading">
                    <span><span className="section-kicker">FLEET UPDATES</span><strong>Notifications</strong></span>
                    <button type="button" className="notification-close" onClick={() => setNotificationsOpen(false)} aria-label="Close updates">
                      <X size={15} />
                    </button>
                  </div>
                  {tripNotices.length > 0 && (
                    <div className="notification-list notification-history" aria-label="Recent trip notifications">
                      {tripNotices.slice(0, 5).map((notice) => (
                        <button key={notice.id} type="button" className="notification-item" onClick={() => {
                          const trip = trips.find((item) => item.id === notice.tripId);
                          if (trip) openTrip(trip);
                        }}>
                          <span className={`notification-item-icon${notice.title.includes("attention") ? " notification-failed" : ""}`}>
                            {notice.title.includes("attention") ? <CircleAlert size={15} /> : <Check size={15} />}
                          </span>
                          <span><strong>{notice.title}</strong><small>{notice.message}</small></span>
                          <ChevronRight size={15} />
                        </button>
                      ))}
                    </div>
                  )}
                  {attentionTrips.length > 0 ? (
                    <div className="notification-list">
                      {attentionTrips.slice(0, 3).map((trip) => (
                        <button key={trip.id} type="button" className="notification-item" onClick={() => openTrip(trip)}>
                          <span className={`notification-item-icon ${trip.status === "FAILED" ? "notification-failed" : ""}`}>
                            {trip.status === "FAILED" ? <CircleAlert size={15} /> : <RefreshCw size={14} />}
                          </span>
                          <span><strong>{trip.origin} to {trip.destination}</strong><small>{trip.status === "FAILED" ? "Analysis needs attention" : "Weather analysis in progress"}</small></span>
                          <ChevronRight size={15} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="notification-clear">
                      <span><Check size={16} /></span>
                    <strong>{trips.length ? (tripNotices.length ? "You're up to date" : "All caught up") : "Your trips will appear here"}</strong>
                    <small>{trips.length ? "Status changes will appear here." : "Plan a trip to start tracking updates."}</small>
                    </div>
                  )}
                  <button
                    type="button"
                    className="notification-footer"
                    onClick={() => navigate(trips.length ? "routes" : "planner")}
                  >
                    {trips.length ? "View saved trips" : "Plan a trip"} <ArrowRight size={14} />
                  </button>
                </section>
              )}
            </div>
            <button type="button" className="topbar-avatar" onClick={() => navigate("settings")} aria-label="Open profile settings" title="Profile settings">{initials}</button>
          </div>
        </header>

        {mobileMenuOpen && (
          <nav className="mobile-nav" aria-label="Mobile navigation">
            {navigation.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} type="button" onClick={() => navigate(item.id)}>
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
            <button type="button" onClick={() => navigate("settings")}>
              <Settings size={18} />
              Settings
            </button>
          </nav>
        )}

        <main className="page-content">
          {page === "planner" && (
            <Suspense
              fallback={
                <div className="trip-detail-loading" role="status">
                  <RefreshCw size={18} className="auth-spinner" />
                  Loading trip planner...
                </div>
              }
            >
              <TripPlanner onTripCreated={() => void refreshTrips()} />
            </Suspense>
          )}
          {(page === "routes" || page === "weather") && (
            selectedTripId !== null ? (
              <Suspense
                fallback={
                  <div className="trip-detail-loading" role="status">
                    <RefreshCw size={18} className="auth-spinner" />
                    Loading saved analysis...
                  </div>
                }
              >
                <TripDetails
                  trip={selectedTrip}
                  loading={tripDetailsLoading}
                  error={tripDetailsError}
                  onBack={() => {
                    setSelectedTripId(null);
                    setRetryError("");
                    setPage("dashboard");
                  }}
                  onDelete={(id) => void deleteTrip(id)}
                  deleting={deletingTrip}
                  onRetry={() => {
                    if (selectedTrip) void retryTripAnalysis(selectedTrip);
                  }}
                  retrying={retryingTrip}
                  retryError={retryError}
                />
              </Suspense>
            ) : tripsLoading ? (
              <div className="trip-list-page-state" role="status">
                <RefreshCw size={18} className="auth-spinner" />
                Loading your saved trips...
              </div>
            ) : tripListError ? (
              <div className="trip-list-page-state trip-list-page-error" role="alert">
                <p>{tripListError}</p>
                <button type="button" className="text-link" onClick={() => void refreshTrips()}>
                  Try again <RefreshCw size={14} />
                </button>
              </div>
            ) : (
              <EmptyPage
                icon={page === "routes" ? Map : CloudSun}
                kicker={page === "routes" ? "ROUTE ANALYSIS" : "WEATHER MONITOR"}
                title={page === "routes" ? "Your routes, side by side." : "Know what’s coming."}
                description={trips.length
                  ? "Choose a saved trip from your overview to inspect its routes and checkpoint forecasts."
                  : "Create your first trip to save route options, weather checkpoints, and a forecast heatmap to your account."}
                action={trips.length ? "Open overview" : "Plan your first trip"}
                onAction={() => navigate(trips.length ? "dashboard" : "planner")}
              />
            )
          )}
          {page === "dashboard" && (
            <div className="dashboard-page">
              <section className="welcome-row">
                <div>
                  <div className="eyebrow"><Sparkles size={14} /> YOUR ROUTE, WITH A CLEARER OUTLOOK</div>
                  <h1>Good journeys start<br className="mobile-break" /> with <span>good decisions.</span></h1>
                  <p>Plan a safer trip with weather intelligence built for the road ahead.</p>
                </div>
                <button type="button" className="primary-button" onClick={() => navigate("planner")}>
                  <Route size={17} />
                  Plan a trip
                  <ArrowRight size={16} />
                </button>
              </section>

              <section className="hero-panel">
                <div className="hero-copy">
                  <span className="hero-kicker"><span className="hero-kicker-dot" /> WEATHER-AWARE ROUTING</span>
                  <h2>Every mile.<br />A smarter call.</h2>
                  <p>Compare alternate routes by conditions, cargo weight, and estimated travel time—before you turn the key.</p>
                  <button type="button" className="hero-link" onClick={() => navigate("planner")}>
                    Build your route <ArrowRight size={16} />
                  </button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <img className="hero-image" src={heroPhoto} alt="" fetchPriority="high" decoding="async" />
                  <span className="hero-image-vignette" />
                  <span className="hero-image-chip">
                    <span className="hero-chip-icon"><CloudSun size={17} /></span>
                    <span><b>FORECAST CHECKED</b><small>Every mile, every checkpoint</small></span>
                  </span>
                  <span className="hero-image-route"><Route size={15} /><span><b>Weather-aware routing</b><small>Conditions along your way</small></span></span>
                </div>
                <span className="hero-decoration hero-decoration-one" />
                <span className="hero-decoration hero-decoration-two" />
              </section>

              <section className="stats-grid" aria-label="Trip statistics">
                {stats.map((stat, index) => {
                  const Icon = stat.icon;
                  return (
                    <article key={stat.label} className={`stat-card stat-${stat.tone}`} style={{ animationDelay: `${index * 70}ms` }}>
                      <div className="stat-topline">
                        <span className="stat-icon"><Icon size={18} strokeWidth={1.9} /></span>
                        <span className="stat-trend"><Check size={14} /> {Number(stat.value) > 0 ? "SAVED" : "READY"}</span>
                      </div>
                      <p className="stat-label">{stat.label}</p>
                      <div className="stat-value">{stat.value}</div>
                      <p className="stat-detail">{stat.detail}</p>
                    </article>
                  );
                })}
              </section>

              <section className="lower-grid">
                <article className="overview-card">
                  <div className="section-heading">
                    <div>
                      <span className="section-kicker">YOUR JOURNEYS</span>
                      <h2>Route overview</h2>
                    </div>
                    <button
                      type="button"
                      className="subtle-button"
                      onClick={() => trips.length > 4 ? setShowAllTrips(!showAllTrips) : navigate("routes")}
                    >
                      {trips.length > 4
                        ? showAllTrips ? "Show recent" : `All trips (${trips.length})`
                        : "Explore"}
                      {trips.length > 4
                        ? <ChevronRight size={15} className={showAllTrips ? "rotate-chevron" : ""} />
                        : <ArrowUpRight size={15} />}
                    </button>
                  </div>
                  {tripsLoading ? (
                    <div className="saved-trips-message"><RefreshCw size={17} className="auth-spinner" /> Loading your saved trips...</div>
                  ) : tripListError ? (
                    <div className="saved-trips-message saved-trips-error">
                      <span>{tripListError}</span>
                      <button type="button" className="text-link" onClick={() => void refreshTrips()}>
                        Try again <RefreshCw size={14} />
                      </button>
                    </div>
                  ) : trips.length > 0 ? (
                    <>
                    <div className="saved-trip-tools">
                      <label className="trip-search">
                        <Search size={15} />
                        <input
                          type="search"
                          aria-label="Search saved trips"
                          placeholder="Search origin or destination"
                          value={tripSearch}
                          onChange={(event) => setTripSearch(event.target.value)}
                        />
                        {tripSearch && (
                          <button type="button" aria-label="Clear trip search" onClick={() => setTripSearch("")}>
                            <X size={14} />
                          </button>
                        )}
                      </label>
                      <div className="trip-filter-list" aria-label="Filter saved trips">
                        {tripFilters.map((filter) => (
                          <button
                            key={filter.id}
                            type="button"
                            className={`trip-filter${tripFilter === filter.id ? " active" : ""}`}
                            aria-pressed={tripFilter === filter.id}
                            onClick={() => setTripFilter(filter.id)}
                          >
                            {filter.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {filteredTrips.length > 0 ? (
                    <div className="saved-trip-list">
                      {filteredTrips.slice(0, showAllTrips ? filteredTrips.length : 4).map((trip, index) => (
                        <button
                          key={trip.id}
                          type="button"
                          className="saved-trip-row"
                          style={{ animationDelay: `${index * 45}ms` }}
                          onClick={() => openTrip(trip)}
                        >
                          <span className="saved-trip-icon"><Route size={16} /></span>
                          <span className="saved-trip-route">
                            <strong>{trip.origin} <ArrowRight size={12} /> {trip.destination}</strong>
                            <small>
                              <Clock3 size={11} />
                              {new Date(trip.departure_time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                              <span className="saved-trip-dot">·</span>
                              {trip.routes_count} {trip.routes_count === 1 ? "route" : "routes"}
                            </small>
                          </span>
                          <span className={`trip-status status-${trip.status.toLowerCase()}`}>{trip.status}</span>
                          <ChevronRight className="saved-trip-chevron" size={16} />
                        </button>
                      ))}
                    </div>
                    ) : (
                      <div className="trip-search-empty">
                        <Search size={17} />
                        <span>No trips match these filters.</span>
                        <button type="button" className="text-link" onClick={() => { setTripSearch(""); setTripFilter("ALL"); }}>
                          Clear filters
                        </button>
                      </div>
                    )}
                    </>
                  ) : (
                    <div className="empty-route">
                      <div className="empty-route-art" aria-hidden="true">
                        <span className="empty-road road-one" />
                        <span className="empty-road road-two" />
                        <span className="empty-road road-three" />
                        <span className="empty-pin pin-a"><Map size={15} /></span>
                        <span className="empty-pin pin-b"><Compass size={15} /></span>
                        <span className="empty-route-center"><Route size={22} /></span>
                      </div>
                      <div className="empty-route-copy">
                        <h3>Your next route starts here</h3>
                        <p>Create a trip to see route options, forecast checkpoints, and your safest way forward.</p>
                        <button type="button" className="text-link" onClick={() => navigate("planner")}>
                          Create your first trip <ArrowRight size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </article>

                <article className="risk-card">
                  <div className="section-heading">
                    <div>
                      <span className="section-kicker">BUILT AROUND SAFETY</span>
                      <h2>What we watch</h2>
                    </div>
                    <span className="risk-badge"><ShieldCheck size={15} /> 4 signals</span>
                  </div>
                  <p className="risk-intro">Each route is checked against changing conditions and your load weight.</p>
                  <div className="risk-list">
                    <div className="risk-row"><span className="risk-dot wind-dot"><Wind size={14} /></span><span><b>Wind</b><small>Load-adjusted thresholds</small></span><span className="risk-check"><Check size={14} /></span></div>
                    <div className="risk-row"><span className="risk-dot rain-dot"><CloudRain size={14} /></span><span><b>Rain</b><small>Hourly precipitation</small></span><span className="risk-check"><Check size={14} /></span></div>
                    <div className="risk-row"><span className="risk-dot snow-dot"><CloudSun size={14} /></span><span><b>Snow</b><small>Checkpoint snowfall</small></span><span className="risk-check"><Check size={14} /></span></div>
                    <div className="risk-row"><span className="risk-dot time-dot"><Gauge size={14} /></span><span><b>Arrival time</b><small>Forecast at each mile marker</small></span><span className="risk-check"><Check size={14} /></span></div>
                  </div>
                  <button type="button" className="risk-footer" onClick={() => navigate("planner")}>
                    See it in action <ArrowRight size={15} />
                  </button>
                </article>
              </section>

              <section className="bottom-callout">
                <div className="callout-icon"><CloudSun size={20} /></div>
                <div>
                  <strong>Forecasts can change. Your plan can too.</strong>
                  <p>Compare route conditions against the time you expect to reach each checkpoint.</p>
                </div>
                <button type="button" onClick={() => navigate("planner")}>Get started <ArrowRight size={15} /></button>
              </section>
              <footer className="page-footer"><span>ROUTEGUARD</span><span>Weather-aware decisions for the road ahead.</span></footer>
            </div>
          )}
          {page === "settings" && (
            <Suspense
              fallback={
                <div className="trip-detail-loading" role="status">
                  <RefreshCw size={18} className="auth-spinner" />
                  Loading workspace preferences...
                </div>
              }
            >
              <SettingsPage user={user} onSignOut={onSignOut} />
            </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}

function EmptyPage({
  icon: Icon,
  kicker,
  title,
  description,
  action,
  onAction,
}: {
  icon: typeof Map;
  kicker: string;
  title: string;
  description: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <section className="empty-page">
      <span className="empty-page-icon"><Icon size={25} /></span>
      <span className="section-kicker">{kicker}</span>
      <h1>{title}</h1>
      <p>{description}</p>
      <button type="button" className="primary-button" onClick={onAction}>
        {action}<ArrowRight size={16} />
      </button>
    </section>
  );
}

export default Dashboard;
