
import { useEffect, useState } from "react";

import Dashboard from "./Dashboard";
import AuthPage from "./components/auth/AuthPage";
import { AUTH_TOKEN_KEY, authApi } from "./services/api";
import type { UserProfile } from "./types/trip";

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(
    () => Boolean(localStorage.getItem(AUTH_TOKEN_KEY))
  );

  useEffect(() => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return;

    let active = true;
    authApi.getCurrentUser()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleAuthenticated(result: {
    token: string;
    user: UserProfile;
  }) {
    localStorage.setItem(AUTH_TOKEN_KEY, result.token);
    setUser(result.user);
  }

  async function handleSignOut() {
    try {
      await authApi.logout();
    } catch (error) {
      console.error("Could not revoke the server session:", error);
    } finally {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      setUser(null);
    }
  }

  if (authLoading) {
    return (
      <div className="auth-loading" role="status">
        <span className="auth-brand-mark"><span className="loading-dot" /></span>
        Restoring your secure session...
      </div>
    );
  }

  return user
    ? <Dashboard user={user} onSignOut={handleSignOut} />
    : <AuthPage onAuthenticated={handleAuthenticated} />;
}
