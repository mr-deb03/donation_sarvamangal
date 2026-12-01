/** /admin — the overview: a period, what needs attention, headline figures, received by month and by cause. */
import { ArrowRight, IdCard, Table2, TriangleAlert, UserRoundPlus, Wallet } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

import { getSummary, type Summary } from "./adminApi";
import { financialYearOf, indiaToday, rupees, shortDate, useAdminData } from "./admin-utils";
import { Card, LoadError, Loading } from "./ui";

/* ------------------------------------------------------------------ period */

function shiftDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function presets() {
  const today = indiaToday();
  const fy = financialYearOf(today);
  const lastFy = financialYearOf(shiftDays(fy.start, -1));
  return [
    { id: "fy", label: `This financial year (${fy.label})`, from: fy.start, to: fy.end },
    { id: "last-fy", label: `Last financial year (${lastFy.label})`, from: lastFy.start, to: lastFy.end },
    { id: "month", label: "This month", from: `${today.slice(0, 8)}01`, to: today },
    { id: "30", label: "Last 30 days", from: shiftDays(today, -29), to: today },
    { id: "90", label: "Last 90 days", from: shiftDays(today, -89), to: today },
  ];
}

function PeriodFilter({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const list = presets();
  const current = list.find((p) => p.from === from && p.to === to)?.id ?? "custom";
  const [custom, setCustom] = useState(current === "custom");
  const [draft, setDraft] = useState({ from, to });
  const apply = (e: FormEvent) => {
    e.preventDefault();
    if (draft.from && draft.to && draft.from <= draft.to) onChange(draft.from, draft.to);
  };
  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3" aria-label="Period">
      <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
        Period
        <select
          className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 font-normal"
          value={custom ? "custom" : current}
          onChange={(e) => {
            if (e.target.value === "custom") return setCustom(true);
            const p = list.find((x) => x.id === e.target.value);
            setCustom(false);
            if (p) {
              setDraft({ from: p.from, to: p.to });
              onChange(p.from, p.to);
            }
          }}
        >
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom dates…</option>
        </select>
      </label>
      {custom ? (
        <>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            From
            <input
              type="date"
              className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 font-normal"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            To
            <input
              type="date"
              className="min-h-11 rounded-xl border border-ink/20 bg-white px-3 font-normal"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            />
          </label>
          <Button type="submit" size="sm" disabled={!draft.from || !draft.to || draft.from > draft.to}>
            Show
          </Button>
        </>
      ) : null}
    </form>
  );
}

/* ------------------------------------------------------------------ page */

export function OverviewPage() {
  const [params, setParams] = useSearchParams();
  const fy = financialYearOf();
  const from = params.get("from") || fy.start;
  const to = params.get("to") || fy.end;
  const { data, error, loading, reload } = useAdminData((signal) => getSummary({ from, to }, signal), `${from}|${to}`);
  const periodQuery = `from=${from}&to=${to}`;
  const [monthTable, setMonthTable] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Overview</h1>
          <p className="mt-1 text-ink-muted">
            Online donations from {shortDate(from)} to {shortDate(to)}.
          </p>
        </div>
        <PeriodFilter from={from} to={to} onChange={(f, t) => setParams({ from: f, to: t })} />
      </div>

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <div className={cn("mt-6 space-y-6 transition-opacity", loading && "opacity-60")} aria-busy={loading || undefined}>
          <Attention s={data} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Received" value={rupees(data.donations.success.amount)} note={`${count(data.donations.success.count, "donation")}`} href={`/admin/donations?status=success&${periodQuery}`} />
            <Tile label="Waiting for payment" value={rupees(data.donations.pending.amount)} note={count(data.donations.pending.count, "donation")} href={`/admin/donations?status=pending&${periodQuery}`} />
            <Tile label="Failed or cancelled" value={String(data.donations.failed.count)} note={rupees(data.donations.failed.amount)} href={`/admin/donations?status=failed&${periodQuery}`} />
            <Tile label="Donors" value={data.donors.donors.toLocaleString("en-IN")} note={`${data.donors.new_donors.toLocaleString("en-IN")} new in this period · ${data.donors.with_pan.toLocaleString("en-IN")} with PAN`} href="/admin/donors" />
          </div>
          <div className="grid gap-6 lg:grid-cols-5">
            <Card
              title="Received by month"
              className="lg:col-span-3"
              actions={<TableToggle on={monthTable} onToggle={() => setMonthTable((t) => !t)} />}
            >
              <MonthlyChart s={data} asTable={monthTable} />
            </Card>
            <Card title="Received by cause" className="lg:col-span-2">
              <CauseBars s={data} periodQuery={periodQuery} />
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

const count = (n: number, what: string) => `${n.toLocaleString("en-IN")} ${what}${n === 1 ? "" : "s"}`;

function Tile({ label, value, note, href }: { label: string; value: string; note: string; href: string }) {
  return (
    <Link to={href} className="group rounded-2xl bg-white p-4 ring-1 ring-line transition-shadow hover:ring-ink/30 sm:p-5">
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink sm:text-[1.75rem]">{value}</p>
      <p className="mt-1 text-sm text-ink-muted">{note}</p>
    </Link>
  );
}

function Attention({ s }: { s: Summary }) {
  const a = s.attention;
  const items: { icon: ReactNode; text: ReactNode; link?: { to: string; label: string } }[] = [];
  if (a.donors_needing_pan) {
    items.push({
      icon: <IdCard className="size-5 text-crimson-deep" aria-hidden />,
      text: (
        <>
          <b>{count(a.donors_needing_pan, "donor")}</b> without a PAN {a.donors_needing_pan === 1 ? "has" : "have"} given{" "}
          {rupees(s.pan_required_from)} or more online this financial year.
        </>
      ),
      link: { to: "/admin/donors?pan=needed", label: "See donors" },
    });
  }
  if (a.payments_pending_over_30_min.count) {
    items.push({
      icon: <Wallet className="size-5 text-crimson-deep" aria-hidden />,
      text: (
        <>
          <b>{count(a.payments_pending_over_30_min.count, "payment")}</b> ({rupees(a.payments_pending_over_30_min.amount)}) still pending
          after 30 minutes. Check {a.payments_pending_over_30_min.count === 1 ? "it" : "them"} with Easebuzz from the list.
        </>
      ),
      link: { to: "/admin/donations?status=pending", label: "See payments" },
    });
  }
  if (a.registrations_waiting.count) {
    const stuck = a.registrations_waiting.oldest_minutes >= 5;
    items.push({
      icon: <UserRoundPlus className="size-5 text-crimson-deep" aria-hidden />,
      text: (
        <>
          <b>{count(a.registrations_waiting.count, "new donor")}</b> waiting for a Donor ID
          {stuck ? (
            <>
              {" "}
              — the oldest for {a.registrations_waiting.oldest_minutes} minutes. The API's scheduler (maintenance_job_scheduler.js) may
              not be running.
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  }
  if (!items.length) {
    return <p className="rounded-2xl bg-success-soft px-4 py-3 text-ink">Nothing needs attention right now.</p>;
  }
  return (
    <section aria-labelledby="attention-title" className="rounded-2xl bg-marigold-soft/50 p-4 ring-1 ring-marigold/40 sm:p-5">
      <h2 id="attention-title" className="flex items-center gap-2 font-sans text-base font-semibold text-ink">
        <TriangleAlert className="size-5 text-crimson-deep" aria-hidden />
        Needs attention
      </h2>
      <ul className="mt-3 space-y-3">
        {items.map((item, i) => (
          <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <span className="mt-0.5">{item.icon}</span>
            <span className="min-w-0 flex-1 text-ink-soft">{item.text}</span>
            {item.link ? (
              <Link to={item.link.to} className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline-offset-4 hover:underline sm:min-h-0">
                {item.link.label}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ received by month */

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const tick = (n: number) => (n >= 10_000 ? `₹${compact.format(n)}` : `₹${n.toLocaleString("en-IN")}`);
const monthName = (ym: string, long = false) =>
  new Intl.DateTimeFormat("en-IN", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" }).format(
    new Date(`${ym}-01T00:00:00Z`),
  );

/** Every month from `from` to `to` (at most 36), with zeros where nothing was received. */
function monthsBetween(s: Summary) {
  const byMonth = new Map(s.by_month.map((m) => [m.month, m]));
  const out: { month: string; amount: number; count: number }[] = [];
  let [y, m] = s.from.slice(0, 7).split("-").map(Number);
  const end = s.to.slice(0, 7);
  while (out.length < 36) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > end) break;
    out.push({ month: key, amount: byMonth.get(key)?.amount ?? 0, count: byMonth.get(key)?.count ?? 0 });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** A clean top for the axis: 1, 2, 2.5 or 5 × 10ⁿ steps, four of them. */
function niceScale(max: number) {
  if (max <= 0) return { top: 1000, ticks: [0, 250, 500, 750, 1000] };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * pow).find((st) => st >= raw) ?? 10 * pow;
  const top = step * Math.ceil(max / step);
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v));
  return { top, ticks };
}

function TableToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink ring-1 ring-ink/15 ring-inset hover:bg-paper-2"
      aria-pressed={on}
    >
      <Table2 className="size-4" aria-hidden />
      Show as table
    </button>
  );
}

function MonthlyChart({ s, asTable }: { s: Summary; asTable: boolean }) {
  const months = monthsBetween(s);
  const { top, ticks } = niceScale(Math.max(0, ...months.map((m) => m.amount)));
  const peak = months.reduce((best, m) => (m.amount > best.amount ? m : best), months[0] ?? { month: "", amount: 0, count: 0 });
  const every = months.length > 18 ? 3 : months.length > 12 ? 2 : 1;

  return (
    <div>
      {!months.some((m) => m.amount > 0) ? (
        <p className="py-10 text-center text-ink-muted">Nothing received in this period.</p>
      ) : asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">Received by month</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs tracking-wide text-ink-muted uppercase">
              <th className="py-2 font-semibold">Month</th>
              <th className="py-2 text-right font-semibold">Donations</th>
              <th className="py-2 text-right font-semibold">Received</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-b border-line/70">
                <td className="py-2">{monthName(m.month, true)}</td>
                <td className="py-2 text-right tabular-nums">{m.count}</td>
                <td className="py-2 text-right tabular-nums">{rupees(m.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure>
          <div className="relative h-60 pl-14">
            {/* Hairline gridlines with clean ticks, the baseline included. */}
            {ticks.map((t) => (
              <div key={t} className="absolute right-0 left-14 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}>
                <span className="absolute -top-2.5 -left-14 w-12 text-right text-xs text-ink-muted tabular-nums">{tick(t)}</span>
              </div>
            ))}
            <ol className="absolute inset-0 left-14 flex items-end">
              {months.map((m, i) => {
                const h = top ? (m.amount / top) * 100 : 0;
                const label = `${monthName(m.month, true)}: ${rupees(m.amount)} received, ${count(m.count, "donation")}`;
                return (
                  <li key={m.month} className="group relative flex h-full flex-1 items-end justify-center">
                    {/* The whole slot is the hover/focus target, not just the column. */}
                    <span tabIndex={0} aria-label={label} className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ink/40" />
                    <span
                      className="pointer-events-none w-[60%] max-w-6 rounded-t-[4px] bg-ink transition-colors group-hover:bg-ink-soft group-focus-within:bg-ink-soft"
                      style={{ height: `${h}%`, minHeight: m.amount > 0 ? 2 : 0 }}
                    />
                    {m.month === peak.month && m.amount > 0 ? (
                      <span className="pointer-events-none absolute text-xs font-semibold text-ink tabular-nums" style={{ bottom: `calc(${h}% + 4px)` }}>
                        {tick(m.amount)}
                      </span>
                    ) : null}
                    {/* Beside the column (never over it, never above the chart), level with its top. */}
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute z-10 hidden w-max max-w-48 rounded-lg bg-ink px-3 py-2 text-left text-xs text-white shadow-lg group-focus-within:block group-hover:block"
                      style={{
                        bottom: `clamp(0px, calc(${h}% - 24px), calc(100% - 52px))`,
                        ...(i >= months.length / 2 ? { right: "calc(50% + 14px)" } : { left: "calc(50% + 14px)" }),
                      }}
                    >
                      <span className="block text-sm font-semibold">{rupees(m.amount)}</span>
                      <span className="block text-white/75">
                        {monthName(m.month, true)} · {count(m.count, "donation")}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <ol className="mt-2 flex pl-14 text-xs text-ink-muted" aria-hidden>
            {months.map((m, i) => (
              // Narrow screens label every other one of these, so the names never run together.
              <li key={m.month} className={cn("flex-1 text-center", i % (every * 2) !== 0 && "max-sm:invisible")}>
                {i % every === 0 ? monthName(m.month) : ""}
              </li>
            ))}
          </ol>
          <figcaption className="sr-only">Received each month in this period; use Show as table for every figure.</figcaption>
        </figure>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ received by cause */

function CauseBars({ s, periodQuery }: { s: Summary; periodQuery: string }) {
  if (!s.by_cause.length) return <p className="py-10 text-center text-ink-muted">Nothing received in this period.</p>;
  const max = Math.max(...s.by_cause.map((c) => c.amount));
  return (
    <ul className="space-y-4">
      {s.by_cause.map((c) => (
        <li key={c.cause}>
          <Link
            to={`/admin/donations?status=success&cause=${encodeURIComponent(c.cause)}&${periodQuery}`}
            className="group block rounded-lg outline-offset-4"
          >
            <span className="flex items-baseline justify-between gap-3 text-[0.95rem]">
              <span className="font-semibold text-ink group-hover:underline">{c.cause}</span>
              <span className="text-ink-soft tabular-nums">
                {rupees(c.amount)} <span className="text-ink-muted">· {c.count}</span>
              </span>
            </span>
            <span className="mt-1.5 block h-3 rounded-r-[4px] bg-paper-2">
              <span className="block h-full rounded-r-[4px] bg-ink transition-colors group-hover:bg-ink-soft" style={{ width: `${max ? Math.max(1, (c.amount / max) * 100) : 0}%` }} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
