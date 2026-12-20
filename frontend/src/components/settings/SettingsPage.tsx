
import { useState, type FormEvent } from "react";
import {
  Check,
  Gauge,
  LogOut,
  RotateCcw,
  Save,
  Settings2,
  Truck,
  UserRound,
} from "lucide-react";

import {
  DEFAULT_TRIP_PREFERENCES,
  getTripPreferences,
  saveTripPreferences,
} from "../../services/tripPreferences";
import type { TripPreferences } from "../../services/tripPreferences";
import type { UserProfile } from "../../types/trip";

export default function SettingsPage({
  user,
  onSignOut,
}: {
  user: UserProfile;
  onSignOut: () => void;
}) {
  const [preferences, setPreferences] = useState(getTripPreferences);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  function update<K extends keyof TripPreferences>(
    key: K,
    value: TripPreferences[K]
  ) {
    setPreferences((current) => ({
      ...current,
      [key]: value,
    }));
    setSaved(false);
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      saveTripPreferences(preferences);
      setSaved(true);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save these preferences."
      );
    }
  }

  function resetPreferences() {
    setError("");

    const defaults = { ...DEFAULT_TRIP_PREFERENCES };

    try {
      saveTripPreferences(defaults);
      setPreferences(defaults);
      setSaved(true);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to reset these preferences."
      );
    }
  }

  return (
    <div className="settings-page">
      <header className="settings-heading">
        <div className="settings-heading-icon">
          <Settings2 size={20} />
        </div>

        <div>
          <span className="section-kicker">
            WORKSPACE PREFERENCES
          </span>
          <h1>Make RouteGuard yours.</h1>
          <p>
            Set browser-saved defaults for your next trip.
            You can still change them in the planner.
          </p>
        </div>
      </header>

      <div className="settings-layout">
        <form
          className="settings-card settings-preferences"
          onSubmit={submit}
        >
          <div className="settings-card-heading">
            <span className="settings-card-icon">
              <Truck size={17} />
            </span>

            <div>
              <h2>Trip defaults</h2>
              <p>These values prefill every new trip.</p>
            </div>
          </div>

          <label className="settings-field">
            <span>
              Default cargo weight <small>lb</small>
            </span>

            <input
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              placeholder="Leave blank to enter each time"
              value={preferences.defaultLoadWeightLb ?? ""}
              onChange={(event) => {
                const nextValue = event.target.value;

                update(
                  "defaultLoadWeightLb",
                  nextValue === "" ? null : Number(nextValue)
                );
              }}
            />

            <small>
              Used for load-aware wind-risk calculations.
            </small>
          </label>

          <fieldset className="settings-interval">
            <legend>Weather checkpoint interval</legend>

            <p>
              Closer samples provide more detail and require
              more forecast requests.
            </p>

            <div className="settings-interval-options">
              {([10, 25, 50] as const).map((interval) => (
                <label
                  key={interval}
                  className={`settings-interval-option ${
                    preferences.defaultCheckpointIntervalMiles === interval
                      ? "selected"
                      : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="checkpointInterval"
                    value={interval}
                    checked={
                      preferences.defaultCheckpointIntervalMiles === interval
                    }
                    onChange={() =>
                      update(
                        "defaultCheckpointIntervalMiles",
                        interval
                      )
                    }
                  />

                  <span>
                    <b>{interval} mi</b>
                    <small>Sampling interval</small>
                  </span>

                  {preferences.defaultCheckpointIntervalMiles === interval && (
                    <Check size={15} />
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <p
              className="settings-feedback settings-feedback-error"
              role="alert"
            >
              {error}
            </p>
          )}

          {saved && (
            <p className="settings-feedback" role="status">
              <Check size={15} />
              Preferences saved for your next trip.
            </p>
          )}

          <div className="settings-form-actions">
            <button
              type="button"
              className="settings-reset-button"
              onClick={resetPreferences}
            >
              <RotateCcw size={14} />
              Reset
            </button>

            <button
              type="submit"
              className="settings-save-button"
            >
              <Save size={15} />
              Save preferences
            </button>
          </div>
        </form>

        <aside className="settings-side-column">
          <section className="settings-card settings-account-card">
            <div className="settings-card-heading">
              <span className="settings-card-icon">
                <UserRound size={17} />
              </span>

              <div>
                <h2>Your account</h2>
                <p>Signed in profile</p>
              </div>
            </div>

            <div className="settings-account-field">
              <small>USERNAME</small>
              <strong>{user.username}</strong>
            </div>

            <div className="settings-account-field">
              <small>EMAIL</small>
              <strong>
                {user.email || "No email provided"}
              </strong>
            </div>

            <button
              type="button"
              className="settings-signout-button"
              onClick={onSignOut}
            >
              <LogOut size={15} />
              Sign out
            </button>
          </section>

          <div className="settings-mini-stat">
            <span>
              <Gauge size={15} />
              CURRENT DEFAULT
            </span>

            <strong>
              {preferences.defaultCheckpointIntervalMiles} mi checkpoints
            </strong>

            <small>
              {preferences.defaultLoadWeightLb !== null
                ? `${preferences.defaultLoadWeightLb.toLocaleString()} lb cargo`
                : "Cargo weight entered per trip"}
            </small>
          </div>
        </aside>
      </div>
    </div>
  );
}
