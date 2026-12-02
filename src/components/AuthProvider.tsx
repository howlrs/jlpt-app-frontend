"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AuthUser, fetchAuthMe, logout } from "@/lib/api";
import { readAdFree, subscribeAdFree, writeAdFree } from "@/lib/adFree";

interface AuthState {
  /** False during the server render and the first client render: nothing is known yet. */
  ready: boolean;
  /** The server has answered who is signed in (until then `user` may be a cached guess). */
  resolved: boolean;
  /** The signed-in learner, or null when signed out (or not yet confirmed by the server). */
  user: AuthUser | null;
  /** Ads stay off: bought on this account, or remembered on this device (see lib/adFree). */
  adFree: boolean;
  /** Ask the server who is signed in. */
  refresh: () => Promise<AuthUser | null>;
  /** Record a sign-in that just happened (the login form already has the user). */
  signedIn: (user: AuthUser) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// Last known user, so a reload shows the right menu before the server answers.
const USER_CACHE_KEY = "auth_user";

function readCachedUser(): AuthUser | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(USER_CACHE_KEY) ?? "null");
    if (!parsed?.email) return null;
    return { user_id: parsed.user_id ?? "", email: parsed.email, role: parsed.role ?? null, ad_free: parsed.ad_free === true };
  } catch {
    return null;
  }
}

function cacheUser(user: AuthUser | null) {
  try {
    if (user) sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // ignore
  }
}

const noSubscription = () => () => {};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const rememberedAdFree = useSyncExternalStore(subscribeAdFree, readAdFree, () => false);
  // undefined: the server has not answered yet, so the cached user stands in.
  const [confirmedUser, setConfirmedUser] = useState<AuthUser | null | undefined>(undefined);

  const apply = useCallback((user: AuthUser | null) => {
    setConfirmedUser(user);
    cacheUser(user);
    // A signed-in account decides; a lapsed sign-in leaves the device's flag alone.
    if (user) writeAdFree(user.ad_free);
  }, []);

  const refresh = useCallback(async () => {
    const user = await fetchAuthMe();
    apply(user);
    return user;
  }, [apply]);

  const signOut = useCallback(async () => {
    await logout();
    writeAdFree(false);
    apply(null);
  }, [apply]);

  useEffect(() => {
    let active = true;
    fetchAuthMe().then((user) => {
      if (active) apply(user);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  const value = useMemo<AuthState>(() => {
    const user = confirmedUser === undefined ? (hydrated ? readCachedUser() : null) : confirmedUser;
    return {
      ready: hydrated,
      resolved: confirmedUser !== undefined,
      user,
      adFree: rememberedAdFree || user?.ad_free === true,
      refresh,
      signedIn: apply,
      signOut,
    };
  }, [hydrated, confirmedUser, rememberedAdFree, refresh, apply, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>");
  return auth;
}
