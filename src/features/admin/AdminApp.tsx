/**
 * /admin — supervision of donors and online donations (Dec 2026). Loaded only when someone opens
 * /admin, so donors never download it. Signing in is checked by the API against the username and
 * password in its own .env (see sarvam_donation_management/src/donation_admin/admin_common.js).
 */
import { LogOut } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { trust } from "@/config";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

import { clearSession, getSession, signIn, type AdminSession } from "./adminApi";
import { DonationsPage } from "./DonationsPage";
import { DonorPage } from "./DonorPage";
import { DonorsPage } from "./DonorsPage";
import { OverviewPage } from "./OverviewPage";
import { AdminContext } from "./admin-utils";

export function AdminApp() {
  const [session, setSession] = useState<AdminSession | null>(getSession);
  const [expired, setExpired] = useState(false);

  // Keep admin pages out of search engines, and name the tab.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.append(meta);
    const title = document.title;
    document.title = `Donation admin · ${trust.wordmarkTop}`;
    return () => {
      meta.remove();
      document.title = title;
    };
  }, []);

  if (!session) {
    return (
      <SignIn
        expired={expired}
        onSignedIn={(s) => {
          setExpired(false);
          setSession(s);
        }}
      />
    );
  }

  const signOut = (wasExpired = false) => {
    clearSession();
    setExpired(wasExpired);
    setSession(null);
  };

  return (
    <AdminContext.Provider value={{ session, signOut }}>
      <div className="min-h-dvh bg-paper-2">
        <AdminHeader username={session.username} onSignOut={() => signOut()} />
        <main className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 lg:px-8">
          <Routes>
            <Route index element={<OverviewPage />} />
            <Route path="donations" element={<DonationsPage />} />
            <Route path="donors" element={<DonorsPage />} />
            <Route path="donors/:donorId" element={<DonorPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </AdminContext.Provider>
  );
}

function AdminHeader({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const tab = ({ isActive }: { isActive: boolean }) =>
    cn(
      "inline-flex min-h-11 items-center rounded-full px-4 text-[0.95rem] font-semibold whitespace-nowrap transition-colors",
      isActive ? "bg-white text-ink" : "text-white/80 hover:bg-white/10 hover:text-white",
    );
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <img src="/logo-mark.png" alt="" width={36} height={36} className="size-9 rounded-full bg-white" />
          <p className="leading-tight">
            <span className="block font-display text-lg font-semibold text-white">{trust.wordmarkTop}</span>
            <span className="block text-xs font-semibold tracking-[0.16em] text-white/70 uppercase">Donation admin</span>
          </p>
        </div>
        <nav aria-label="Admin" className="order-last -mx-1 flex w-full gap-1 overflow-x-auto px-1 sm:order-none sm:w-auto">
          <NavLink to="/admin" end className={tab}>
            Overview
          </NavLink>
          <NavLink to="/admin/donations" className={tab}>
            Donations
          </NavLink>
          <NavLink to="/admin/donors" className={tab}>
            Donors
          </NavLink>
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-white/70 md:inline">
            Signed in as <span className="font-semibold text-white">{username}</span>
          </span>
          <Button variant="outline-light" size="sm" onClick={onSignOut}>
            <LogOut aria-hidden />
            Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}

function SignIn({ expired, onSignedIn }: { expired: boolean; onSignedIn: (s: AdminSession) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter the username and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signIn(username.trim(), password));
    } catch (err) {
      setPassword("");
      setError(signInError(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper-2 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-3">
          <img src="/logo-mark.png" alt="" width={44} height={44} className="size-11" />
          <p className="leading-tight">
            <span className="block font-display text-xl font-semibold text-ink">{trust.wordmarkTop}</span>
            <span className="block text-xs font-semibold tracking-[0.16em] text-ink-muted uppercase">Donation admin</span>
          </p>
        </div>
        <form onSubmit={submit} noValidate className="rounded-2xl bg-white p-6 ring-1 ring-line">
          <h1 className="text-2xl font-semibold">Sign in</h1>
          {expired ? (
            <Alert tone="info" role="status" className="mt-4">
              Your session ended. Please sign in again.
            </Alert>
          ) : null}
          <div className="mt-5 space-y-4">
            <TextField
              id="admin-username"
              label="Username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <TextField
              id="admin-password"
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error ? (
            <Alert tone="error" role="alert" className="mt-4">
              {error}
            </Alert>
          ) : null}
          <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>
            Sign in
          </Button>
          {import.meta.env.DEV && import.meta.env.MODE === "mock" ? (
            <p className="mt-4 text-center text-sm text-ink-muted">Demo mode: admin / demo-admin-1</p>
          ) : null}
        </form>
        <p className="mt-4 text-center text-sm text-ink-muted">For the trust's staff only.</p>
      </div>
    </div>
  );
}

function signInError(err: unknown) {
  if (err instanceof ApiError) {
    if (err.code === "WRONG_LOGIN") return "The username or password is wrong.";
    if (err.code === "TOO_MANY_ATTEMPTS") return "Too many sign-in attempts. Please wait 15 minutes and try again.";
    if (err.code === "ADMIN_NOT_SET_UP") {
      return "Admin sign-in isn't set up on the API yet. Add DONATION_ADMIN_USERNAME, DONATION_ADMIN_PASSWORD and DONATION_ADMIN_TOKEN_SECRET to the API's .env file, then restart the API.";
    }
    if (err.code === "ROUTE_NOT_FOUND") return "This API doesn't have the admin pages yet — the new API files need deploying.";
    if (err.kind === "network" || err.kind === "timeout") return "Couldn't reach the API. Check the connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
