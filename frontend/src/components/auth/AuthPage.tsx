import { useState, type FormEvent } from "react";
import axios from "axios";
import {
  ArrowRight,
  CloudSun,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";

import { authApi } from "../../services/api";
import type { UserProfile } from "../../types/trip";

interface AuthResult {
  token: string;
  user: UserProfile;
}

export default function AuthPage({
  onAuthenticated,
}: {
  onAuthenticated: (result: AuthResult) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = mode === "login"
        ? await authApi.login({ identifier: identifier.trim(), password })
        : await authApi.register({
            username: username.trim(),
            email: email.trim(),
            password,
          });
      onAuthenticated(result);
    } catch (requestError) {
      if (axios.isAxiosError(requestError)) {
        const detail = requestError.response?.data;
        if (detail && typeof detail === "object") {
          setError(
            Object.entries(detail)
              .map(([field, messages]) => {
                const message = Array.isArray(messages)
                  ? messages.join(" ")
                  : String(messages);
                return field === "detail" || field === "non_field_errors"
                  ? message
                  : `${field}: ${message}`;
              })
              .join(" ")
          );
        } else {
          setError(requestError.response
            ? `Account request failed (${requestError.response.status}).`
            : "Cannot connect to the server. Check that Django is running.");
        }
      } else {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to authenticate."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  const registering = mode === "register";

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <div className="auth-visual-grid" />
        <div className="auth-brand">
          <span className="auth-brand-mark">
            <img src="/images/eco-freight-journey-logo.png" alt="" />
          </span>
          <span>routeguard<span>.</span></span>
        </div>
        <div className="auth-story">
          <div className="auth-story-kicker"><CloudSun size={15} /> INTELLIGENCE FOR THE ROAD</div>
          <h1>The road changes.<br /><span>Your plan can adapt.</span></h1>
          <p>Weather-aware routes help you make a more informed call, mile after mile.</p>
        </div>
        <div className="auth-route-graphic" aria-hidden="true">
          <span className="auth-road-line auth-road-one" />
          <span className="auth-road-line auth-road-two" />
          <span className="auth-road-line auth-road-three" />
          <span className="auth-graphic-pin auth-pin-origin" />
          <span className="auth-graphic-pin auth-pin-destination" />
          <span className="auth-graphic-truck"><Truck size={27} /></span>
          <span className="auth-graphic-weather"><CloudSun size={17} /> FORECAST AHEAD</span>
        </div>
        <div className="auth-visual-footer"><ShieldCheck size={15} /> ROUTE DECISIONS, GROUNDED IN CONDITIONS.</div>
      </section>

      <section className="auth-form-side">
        <div className="auth-mobile-brand">
          <span className="auth-brand-mark">
            <img src="/images/eco-freight-journey-logo.png" alt="" />
          </span>
          <span>routeguard<span>.</span></span>
        </div>
        <form className="auth-form-card" onSubmit={submit}>
          <span className="auth-form-eyebrow">{registering ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}</span>
          <h2>{registering ? "Start planning smarter." : "Sign in to your fleet."}</h2>
          <p className="auth-form-description">
            {registering
              ? "Save trips, compare routes, and keep your planning in one place."
              : "Your saved journeys and route analysis are waiting."}
          </p>

          <div className="auth-fields">
            {registering ? (
              <>
                <label>
                  <span>Username</span>
                  <span className="auth-input-wrap">
                    <UserRound size={16} />
                    <input
                      autoComplete="username"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="Choose a username"
                      minLength={3}
                      maxLength={150}
                      required
                    />
                  </span>
                </label>
                <label>
                  <span>Email address</span>
                  <span className="auth-input-wrap">
                    <Mail size={16} />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@company.com"
                      required
                    />
                  </span>
                </label>
              </>
            ) : (
              <label>
                <span>Username or email</span>
                <span className="auth-input-wrap">
                  <UserRound size={16} />
                  <input
                    autoComplete="username"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="Enter your username or email"
                    required
                  />
                </span>
              </label>
            )}
            <label>
              <span>Password</span>
              <span className="auth-input-wrap">
                <LockKeyhole size={16} />
                <input
                  type={passwordVisible ? "text" : "password"}
                  autoComplete={registering ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={registering ? "At least 8 characters" : "Enter your password"}
                  minLength={registering ? 8 : undefined}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={passwordVisible ? "Hide password" : "Show password"}
                  aria-pressed={passwordVisible}
                  onClick={() => setPasswordVisible((visible) => !visible)}
                >
                  {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
          </div>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? <LoaderCircle size={17} className="auth-spinner" /> : null}
            {loading
              ? "Please wait..."
              : registering
                ? "Create account"
                : "Sign in"}
            {!loading && <ArrowRight size={16} />}
          </button>

          <p className="auth-switch">
            {registering ? "Already have an account?" : "New to RouteGuard?"}
            <button
              type="button"
              onClick={() => {
                setError("");
                setMode(registering ? "login" : "register");
              }}
            >
              {registering ? "Sign in" : "Create account"}
            </button>
          </p>

          <div className="auth-data-note">
            <ShieldCheck size={15} />
            <span>Your trips are private to your account.</span>
          </div>
        </form>
        <p className="auth-copyright">Weather-aware decisions for the road ahead.</p>
      </section>
    </main>
  );
}
