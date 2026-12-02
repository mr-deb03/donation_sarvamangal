/**
 * /admin — supervision of donors and online donations (Dec 2026). Loaded only when someone opens
 * /admin, so donors never download it. Signing in is checked by the API against the username and
 * password in its own .env (see sarvam_donation_management/src/donation_admin/admin_common.js).
 */
import { ExternalLink, HandCoins, LayoutDashboard, LogOut, UsersRound, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { trust } from "@/config";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

import { AdminContext, initials } from "./admin-utils";
import { clearSession, getSession, signIn, type AdminSession } from "./adminApi";
import { DonationsPage } from "./DonationsPage";
import { DonorPage } from "./DonorPage";
import { DonorsPage } from "./DonorsPage";
import { OverviewPage } from "./OverviewPage";

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/donations", label: "Donations", icon: HandCoins },
  { to: "/admin/donors", label: "Donors", icon: UsersRound },
];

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
      <div className="min-h-dvh bg-paper-2 lg:flex">
        <Sidebar username={session.username} onSignOut={() => signOut()} />
        <div className="min-w-0 flex-1">
          <TopBar onSignOut={() => signOut()} />
          <main className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10">
            <Routes>
              <Route index element={<OverviewPage />} />
              <Route path="donations" element={<DonationsPage />} />
              <Route path="donors" element={<DonorsPage />} />
              <Route path="donors/:donorId" element={<DonorPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}

function Brand({ light = true }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/logo-mark.png" alt="" width={40} height={40} className="size-10 rounded-full bg-white p-0.5" />
      <p className="leading-tight">
        <span className={cn("block font-display text-lg font-semibold", light ? "text-white" : "text-ink")}>{trust.wordmarkTop}</span>
        <span className={cn("block text-[0.68rem] font-semibold tracking-[0.16em] uppercase", light ? "text-ink-200" : "text-ink-muted")}>
          Donation admin
        </span>
      </p>
    </div>
  );
}

/** Desktop: the ink column on the left. */
function Sidebar({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-ink px-4 py-6 text-white lg:flex">
      <div className="px-2">
        <Brand />
      </div>
      <nav aria-label="Admin" className="mt-10 flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "relative flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold transition-colors",
                isActive
                  ? "bg-white/10 text-white before:absolute before:inset-y-2 before:-left-4 before:w-1 before:rounded-r-full before:bg-marigold"
                  : "text-ink-200 hover:bg-white/5 hover:text-white",
              )
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-200 hover:bg-white/5 hover:text-white"
        >
          <ExternalLink className="size-4" aria-hidden />
          Open the donation page
        </a>
      </nav>
      <div className="mt-auto rounded-2xl bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-marigold text-sm font-semibold text-ink">
            {initials(username)}
          </span>
          <p className="min-w-0 text-sm leading-tight">
            <span className="block text-ink-200">Signed in as</span>
            <span className="block truncate font-semibold text-white">{username}</span>
          </p>
        </div>
        <Button variant="outline-light" size="sm" className="mt-3 w-full" onClick={onSignOut}>
          <LogOut aria-hidden />
          Sign out
        </Button>
      </div>
    </aside>
  );
}

/** Phones and tablets: the ink bar on top, with the pages as tabs. */
function TopBar({ onSignOut }: { onSignOut: () => void }) {
  return (
    <header className="bg-ink text-white lg:hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-3 sm:px-6">
        <Brand />
        <Button variant="outline-light" size="sm" onClick={onSignOut} aria-label="Sign out">
          <LogOut aria-hidden />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </div>
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pt-3 pb-3 sm:px-5">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.95rem] font-semibold whitespace-nowrap transition-colors",
                isActive ? "bg-white text-ink" : "text-ink-200 hover:bg-white/10 hover:text-white",
              )
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>
        <form onSubmit={submit} noValidate className="rounded-3xl bg-white p-6 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.5)] sm:p-8">
          <h1 className="text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-ink-muted">Supervise donors and online donations.</p>
          {expired ? (
            <Alert tone="info" role="status" className="mt-4">
              Your session ended. Please sign in again.
            </Alert>
          ) : null}
          <div className="mt-5 space-y-4">
            <TextField
              id="admin-username"
              label="Username"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <TextField
              id="admin-password"
              label="Password"
              required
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
        <p className="mt-6 text-center text-sm text-ink-200">For the trust's staff only.</p>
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
