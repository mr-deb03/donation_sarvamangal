/** Non-component helpers the admin pages share: the session context, data loading, formatting, CSV. */
import { createContext, useContext, useEffect, useState } from "react";

import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatAmount } from "@/lib/format";

import { SignedOutError, type AdminSession } from "./adminApi";

/* ------------------------------------------------------------------ session */

export interface AdminContextValue {
  session: AdminSession;
  /** expired: the API refused the token (8 hours passed, or the password changed). */
  signOut: (expired?: boolean) => void;
}
export const AdminContext = createContext<AdminContextValue | null>(null);
export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin outside the admin pages");
  return ctx;
}

/* ------------------------------------------------------------------ loading */

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Loads on mount and whenever `key` changes; while reloading the last data stays on screen.
 * A refused sign-in sends the admin back to the sign-in form.
 */
export function useAdminData<T>(load: (signal: AbortSignal) => Promise<T>, key: string): Loaded<T> {
  const { signOut } = useAdmin();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    load(ctrl.signal).then(
      (d) => {
        if (ctrl.signal.aborted) return;
        setData(d);
        setLoading(false);
      },
      (err) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof SignedOutError) return signOut(true);
        setError(describe(err));
        setLoading(false);
      },
    );
    return () => ctrl.abort();
    // `load` is a fresh function each render; `key` says when what it fetches has changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round]);

  return { data, error, loading, reload: () => setRound((r) => r + 1) };
}

export function describe(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "ROUTE_NOT_FOUND") return "This API doesn't have the admin pages yet — the new API files need deploying.";
    if (err.kind === "network") return "Couldn't reach the API. Check the connection and try again.";
    if (err.kind === "timeout") return "The API took too long to answer. Try again.";
    return err.detail || "Something went wrong.";
  }
  return "Something went wrong.";
}

/* ------------------------------------------------------------------ display */

export const rupees = (n: number) => `₹${formatAmount(Math.round(n))}`;

/** "2026-11-29" → "29 Nov 2026" */
export function shortDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(`${value.slice(0, 10)}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
}

export const th = "px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-ink-muted uppercase whitespace-nowrap first:pl-0 last:pr-0";
export const td = "px-3 py-3 align-top first:pl-0 last:pr-0";
export const tdNum = cn(td, "text-right tabular-nums whitespace-nowrap");

/* ------------------------------------------------------------------ CSV */

/**
 * Saves rows as a CSV that Excel opens cleanly (UTF-8 BOM for ₹ and names). Cells starting with
 * = + - @ get a leading apostrophe so a spreadsheet never runs them as formulas.
 */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ dates */

/** Today's date in India (YYYY-MM-DD). */
export function indiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** The financial year (1 April – 31 March) a date falls in. */
export function financialYearOf(date = indiaToday()) {
  const [y, m] = date.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return { start: `${start}-04-01`, end: `${start + 1}-03-31`, label: `${start}–${String((start + 1) % 100).padStart(2, "0")}` };
}
