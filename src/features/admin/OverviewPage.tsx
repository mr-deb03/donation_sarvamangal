/**
 * /admin — the overview: a period, what needs attention, headline figures (with the change against
 * the same period a year earlier), the tally, received by month and by cause, recent donations and top
 * donors. "Received" is online donations plus the old admin panel's receipts that aren't for an online
 * payment (the API's admin_tally.js); with an API older than that, online donations only.
 */
import {
  ArrowRight,
  CircleCheck,
  CircleX,
  Clock,
  HandCoins,
  IdCard,
  Inbox,
  ReceiptText,
  Table2,
  TriangleAlert,
  UserRoundPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { causeLabel } from "@/lib/reference";

import { financialYearOf, indiaToday, pctChange, rupees, shiftYears, shortDate, useAdminData } from "./admin-utils";
import { getDonations, getDonors, getSummary, type DatedMoney, type Money, type Summary, type Tally } from "./adminApi";
import { Avatar, Card, EmptyState, LoadError, Loading, PageHeader, StatTile, StatusBadge } from "./ui";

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

const dateInput = "min-h-11 rounded-xl border border-ink/20 bg-white px-3 font-normal";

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
          className={dateInput}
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
            <input type="date" className={dateInput} value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            To
            <input type="date" className={dateInput} value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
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

const count = (n: number, what: string, plural = `${what}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? what : plural}`;

export function OverviewPage() {
  const [params, setParams] = useSearchParams();
  const fy = financialYearOf();
  const from = params.get("from") || fy.start;
  const to = params.get("to") || fy.end;
  const { data, error, loading, reload } = useAdminData((signal) => getSummary({ from, to }, signal), `${from}|${to}`);
  // The same dates a year earlier, for the change on the tiles.
  const before = useAdminData((signal) => getSummary({ from: shiftYears(from, -1), to: shiftYears(to, -1) }, signal), `prev|${from}|${to}`);
  const recent = useAdminData((signal) => getDonations({ page_size: "25" }, signal), "recent");
  const top = useAdminData((signal) => getDonors({ sort: "fy_total_desc", gave: "this_fy", page_size: "25" }, signal), "top");
  const periodQuery = `from=${from}&to=${to}`;
  const [monthTable, setMonthTable] = useState(false);
  const prev = before.data;
  const against = "the same dates last year";

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          data && !data.receipts
            ? `Online donations from ${shortDate(from)} to ${shortDate(to)}.`
            : `Online donations and the old admin panel's receipts, from ${shortDate(from)} to ${shortDate(to)}.`
        }
        actions={<PeriodFilter from={from} to={to} onChange={(f, t) => setParams({ from: f, to: t })} />}
      />

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <div className={cn("mt-6 space-y-6 transition-opacity", loading && "opacity-60")} aria-busy={loading || undefined}>
          <Attention s={data} />
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <StatTile
              icon={HandCoins}
              tone="success"
              label="Received"
              value={rupees(receivedOf(data).amount)}
              note={
                data.receipts
                  ? `${rupees(onlineOf(data).amount)} online · ${rupees(data.receipts.other.amount)} other receipts`
                  : count(data.donations.success.count, "donation")
              }
              delta={prev ? { pct: pctChange(receivedOf(data).amount, receivedOf(prev).amount), against } : null}
              href={`/admin/donations?status=success&${periodQuery}`}
            />
            <StatTile
              icon={Clock}
              tone="marigold"
              label="Waiting for payment"
              value={rupees(data.donations.pending.amount)}
              note={count(data.donations.pending.count, "donation")}
              href={`/admin/donations?status=pending&${periodQuery}`}
            />
            <StatTile
              icon={CircleX}
              tone="crimson"
              label="Failed or cancelled"
              value={data.donations.failed.count.toLocaleString("en-IN")}
              note={rupees(data.donations.failed.amount)}
              href={`/admin/donations?status=failed&${periodQuery}`}
            />
            <StatTile
              icon={UsersRound}
              label="New donors"
              value={data.donors.new_donors.toLocaleString("en-IN")}
              note={`${data.donors.donors.toLocaleString("en-IN")} in all · ${data.donors.with_pan.toLocaleString("en-IN")} with PAN`}
              delta={prev ? { pct: pctChange(data.donors.new_donors, prev.donors.new_donors), against } : null}
              href="/admin/donors"
            />
          </div>
          <TallyCard s={data} />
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
          <div className="grid gap-6 lg:grid-cols-5">
            <Card title="Recent donations" className="lg:col-span-3" flush actions={<SeeAll to="/admin/donations" />}>
              {recent.data ? (
                recent.data.rows.length ? (
                  <ul className="divide-y divide-line">
                    {recent.data.rows.slice(0, 6).map((d) => (
                      <li key={d.id}>
                        <Link
                          to={`/admin/donors/${encodeURIComponent(d.donor_id)}`}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-paper-2 sm:px-6"
                        >
                          <Avatar name={d.donor_name} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-ink">{d.donor_name || d.donor_id}</span>
                            <span className="block truncate text-sm text-ink-muted">
                              {shortDate(d.date)} · {causeLabel(d.cause)}
                            </span>
                          </span>
                          <span className="flex flex-col items-end gap-1">
                            <span className="font-semibold text-ink tabular-nums">{rupees(d.amount)}</span>
                            <StatusBadge status={d.status} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon={Inbox} title="No donations yet" />
                )
              ) : recent.error ? (
                <p className="px-6 pb-5 text-sm text-crimson">{recent.error}</p>
              ) : (
                <Loading />
              )}
            </Card>
            <Card title={`Top donors, ${fy.label}`} className="lg:col-span-2" flush actions={<SeeAll to="/admin/donors?sort=fy_total_desc" />}>
              {top.data ? (
                top.data.rows.length ? (
                  <ol className="divide-y divide-line">
                    {top.data.rows.slice(0, 5).map((d, i) => (
                      <li key={d.donor_id}>
                        <Link
                          to={`/admin/donors/${encodeURIComponent(d.donor_id)}`}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-paper-2 sm:px-6"
                        >
                          <span className="w-5 text-sm font-semibold text-ink-muted tabular-nums">{i + 1}</span>
                          <Avatar name={d.name} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-ink">{d.name || d.donor_id}</span>
                            <span className="block truncate text-sm text-ink-muted">{d.donor_id}</span>
                          </span>
                          <span className="font-semibold text-ink tabular-nums">{rupees(d.fy_total)}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <EmptyState icon={UsersRound} title="No donations this financial year yet" />
                )
              ) : top.error ? (
                <p className="px-6 pb-5 text-sm text-crimson">{top.error}</p>
              ) : (
                <Loading />
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** The period's total received: online + other receipts, or online only from an older API. */
const receivedOf = (s: Summary): Money => s.received ?? s.donations.success;

/** The period's online donations as the tally counts them (a whole financial year: by receipt year). */
const onlineOf = (s: Summary): Money => s.receipts?.online ?? s.donations.success;

const plus = (a: Money, b: Money): Money => ({ count: a.count + b.count, amount: a.amount + b.amount });
const payments = (m: Money) => count(m.count, "payment");
/** "on 31 Mar 2026", or "from 2 Mar 2026 to 31 Mar 2026". */
const paidWhen = (m: DatedMoney) =>
  m.first_date === m.last_date ? `on ${shortDate(m.first_date)}` : `from ${shortDate(m.first_date)} to ${shortDate(m.last_date)}`;
const fyStartYear = (date: string) => Number(financialYearOf(date).start.slice(0, 4));

/**
 * For a whole financial year, the online donations counted in another year than the one they were paid in
 * (admin_tally.js: a donation counts in its receipt's FIN. YEAR; not receipted yet, in the year paid, or the
 * current year once that one has ended): "less" those paid in this year but counted in a later one, "add" those
 * paid earlier but counted in this one. Each null when there are none.
 */
function movedBetweenYears(s: Summary, t: Tally) {
  const o = t.online;
  if (t.by !== "financial_year" || !o) return { less: null, add: null };
  const year = fyStartYear(s.from);
  const current = fyStartYear(s.financial_year.start);
  const currentName = `FY ${financialYearOf(s.financial_year.start).label}`;
  // An API from before a field was added (or still running old code after a deploy) leaves it out: none.
  const none: DatedMoney = { count: 0, amount: 0, first_date: null, last_date: null };

  const notReceipted = o.not_receipted_moved_to_current_year ?? none;
  const receiptedLater = o.receipted_in_other_years ?? none;
  const lessMoney = plus(notReceipted, receiptedLater);
  const toNextOnly = !receiptedLater.count && current === year + 1;
  const less = lessMoney.count
    ? {
        label: toNextOnly ? "Less: counted in the next financial year" : "Less: counted in a later financial year",
        note: [
          notReceipted.count
            ? `${payments(notReceipted)} made ${paidWhen(notReceipted)}, not receipted yet, ${notReceipted.count === 1 ? "is" : "are"} counted in ${toNextOnly ? `the next financial year (${currentName})` : currentName}.`
            : "",
          receiptedLater.count ? `${payments(receiptedLater)} made ${paidWhen(receiptedLater)} ${receiptedLater.count === 1 ? "was" : "were"} receipted in a later financial year.` : "",
        ]
          .filter(Boolean)
          .join(" "),
        money: lessMoney,
      }
    : null;

  const fromEarlier = o.not_receipted_from_earlier_years ?? none;
  const receiptedHere = o.paid_in_other_years ?? none;
  const addMoney = plus(fromEarlier, receiptedHere);
  const dates = [fromEarlier, receiptedHere].flatMap((m) => (m.count ? [m.first_date, m.last_date] : [])).filter((d): d is string => !!d);
  const fromPreviousOnly = dates.length > 0 && dates.every((d) => fyStartYear(d) === year - 1);
  const add = addMoney.count
    ? {
        label: fromPreviousOnly ? "Add: from the previous financial year" : "Add: paid in another financial year",
        note: [
          fromEarlier.count ? `${payments(fromEarlier)} made ${paidWhen(fromEarlier)}, not receipted yet, counted in this financial year.` : "",
          receiptedHere.count ? `${payments(receiptedHere)} made ${paidWhen(receiptedHere)}, receipted in this financial year.` : "",
        ]
          .filter(Boolean)
          .join(" "),
        money: addMoney,
      }
    : null;
  return { less, add };
}

/** The chart colours: online donations, and the old panel's receipts that are added to them. */
const ONLINE = "bg-ink";
const RECEIPTS = "bg-marigold";

function Swatch({ className }: { className: string }) {
  return <span aria-hidden className={cn("inline-block size-3 shrink-0 rounded-[3px]", className)} />;
}

function Legend({ className }: { className?: string }) {
  return (
    <p className={cn("mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft", className)}>
      <span className="inline-flex items-center gap-1.5">
        <Swatch className={ONLINE} />
        Online
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Swatch className={RECEIPTS} />
        Other receipts (old panel)
      </span>
    </p>
  );
}

/**
 * How "Received" adds up: online donations paid in the period, plus the old panel's receipts, less those for an
 * online payment (matched by the API — admin_tally.js), so no payment is counted twice; and, for a whole financial
 * year, less payments counted in a later year and add those from an earlier one.
 */
function TallyCard({ s }: { s: Summary }) {
  const t = s.receipts;
  if (!t) return null;
  // Paid in the period, by payment date; then the moves between years (for a whole financial year).
  const paid = t.online?.paid ?? onlineOf(s);
  // Of those, bank transfers and cheques entered here (RecordDonation.tsx).
  const entered = t.online?.paid_entered_by_admin;
  const { less, add } = movedBetweenYears(s, t);
  const how = [
    t.for_online.by_reference ? `${count(t.for_online.by_reference, "receipt")} by transaction no.` : "",
    t.for_online.by_donor_amount_date ? `${t.for_online.by_donor_amount_date} by donor, amount and date (within a month)` : "",
  ].filter(Boolean);
  return (
    <Card title="Tally">
      <p className="-mt-1 text-sm text-ink-muted">
        How the total received adds up. A receipt in the old admin panel for an online payment is counted once, as the online donation.
      </p>
      <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-5">
        <table className="w-full text-[0.95rem] lg:col-span-3">
          <caption className="sr-only">Tally of donations received</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">What</th>
              <th scope="col">How many</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            <TallyRow
              label={entered?.count ? "Donations in this app, paid" : "Online donations, paid"}
              note={
                entered?.count
                  ? `By payment date: ${rupees(paid.amount - entered.amount)} through Easebuzz, and ${rupees(entered.amount)} in ${count(entered.count, "bank transfer or cheque", "bank transfers and cheques")} entered here`
                  : "Easebuzz, by payment date"
              }
              money={paid}
              swatch={ONLINE}
            />
            <TallyRow
              label="Receipts in the old admin panel"
              note={t.by === "financial_year" ? "By financial year (FIN. YEAR in the receipt sheet)" : "By receipt date"}
              money={t.all}
            />
            <TallyRow
              label="Less: receipts for online payments"
              note={
                t.for_online.count
                  ? `Matched ${how.join(", ")}.${t.for_online.duplicates ? ` ${count(t.for_online.duplicates, "is a second receipt", "are second receipts")} for the same payment.` : ""}`
                  : "None in this period."
              }
              money={t.for_online}
              minus
            />
            {less ? <TallyRow label={less.label} note={less.note} money={less.money} minus /> : null}
            {add ? <TallyRow label={add.label} note={add.note} money={add.money} plus /> : null}
            <TallyRow label="Total received" money={receivedOf(s)} total />
          </tbody>
        </table>
        <div className="lg:col-span-2">
          <h3 className="flex items-center gap-2 font-sans text-sm font-semibold text-ink">
            <Swatch className={RECEIPTS} />
            Other receipts, by mode of payment
          </h3>
          {t.by_mode.length ? (
            <ul className="mt-2 divide-y divide-line">
              {t.by_mode.map((m) => (
                <li key={m.mode} className="flex items-baseline justify-between gap-3 py-2 text-[0.95rem]">
                  <span className="text-ink">{m.mode}</span>
                  <span className="text-ink-soft tabular-nums">
                    {rupees(m.amount)} <span className="text-ink-muted">· {m.count}</span>
                  </span>
                </li>
              ))}
              <li className="flex items-baseline justify-between gap-3 py-2 text-[0.95rem] font-semibold">
                <span className="text-ink">Added to online</span>
                <span className="text-ink tabular-nums">{rupees(t.other.amount)}</span>
              </li>
            </ul>
          ) : (
            <p className="mt-2 flex items-center gap-2 text-sm text-ink-muted">
              <ReceiptText className="size-4" aria-hidden />
              No other receipts in this period.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function TallyRow({
  label,
  note,
  money,
  swatch,
  minus,
  plus: add,
  total,
}: {
  label: string;
  note?: string;
  money: Money;
  swatch?: string;
  minus?: boolean;
  plus?: boolean;
  total?: boolean;
}) {
  return (
    <tr className={cn("align-top", total ? "border-t-2 border-ink" : "border-b border-line")}>
      <th scope="row" className={cn("py-2.5 pr-3 text-left", total ? "text-lg font-semibold text-ink" : "font-medium text-ink")}>
        <span className="flex items-center gap-2">
          {swatch ? <Swatch className={swatch} /> : null}
          {label}
        </span>
        {note ? <span className="mt-0.5 block text-sm font-normal text-ink-muted">{note}</span> : null}
      </th>
      <td className="py-2.5 pr-3 text-right whitespace-nowrap text-ink-muted tabular-nums">{money.count.toLocaleString("en-IN")}</td>
      <td className={cn("py-2.5 text-right whitespace-nowrap tabular-nums", total ? "text-lg font-semibold text-ink" : "font-semibold text-ink")}>
        {minus && money.amount ? "−" : add && money.amount ? "+" : ""}
        {rupees(money.amount)}
      </td>
    </tr>
  );
}

function SeeAll({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink underline-offset-4 hover:underline">
      See all
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

function Attention({ s }: { s: Summary }) {
  const a = s.attention;
  const items: { icon: LucideIcon; text: ReactNode; link?: { to: string; label: string } }[] = [];
  if (a.donors_needing_pan) {
    items.push({
      icon: IdCard,
      text: (
        <>
          <b className="text-ink">{count(a.donors_needing_pan, "donor")}</b> without a PAN {a.donors_needing_pan === 1 ? "has" : "have"} given{" "}
          {rupees(s.pan_required_from)} or more online this financial year.
        </>
      ),
      link: { to: "/admin/donors?pan=needed", label: "See donors" },
    });
  }
  if (a.payments_pending_over_30_min.count) {
    items.push({
      icon: Wallet,
      text: (
        <>
          <b className="text-ink">{count(a.payments_pending_over_30_min.count, "payment")}</b> ({rupees(a.payments_pending_over_30_min.amount)}) still
          pending after 30 minutes. Check {a.payments_pending_over_30_min.count === 1 ? "it" : "them"} with Easebuzz from the list.
        </>
      ),
      link: { to: "/admin/donations?status=pending", label: "See payments" },
    });
  }
  if (a.registrations_waiting.count) {
    const stuck = a.registrations_waiting.oldest_minutes >= 5;
    items.push({
      icon: UserRoundPlus,
      text: (
        <>
          <b className="text-ink">{count(a.registrations_waiting.count, "new donor")}</b> waiting for a Donor ID
          {stuck
            ? ` — the oldest for ${a.registrations_waiting.oldest_minutes} minutes. The API's scheduler (maintenance_job_scheduler.js) may not be running.`
            : "."}
        </>
      ),
    });
  }
  if (!items.length) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-ink">
        <CircleCheck className="size-5 text-success" aria-hidden />
        Nothing needs attention right now.
      </p>
    );
  }
  return (
    <section aria-labelledby="attention-title" className="overflow-hidden rounded-2xl bg-white ring-1 ring-marigold/60">
      <h2 id="attention-title" className="flex items-center gap-2 bg-marigold-soft/70 px-5 py-3 font-sans text-base font-semibold text-ink sm:px-6">
        <TriangleAlert className="size-5 text-crimson-deep" aria-hidden />
        Needs attention
      </h2>
      <ul className="divide-y divide-line">
        {items.map((item, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-crimson/[0.07] text-crimson-deep">
              <item.icon className="size-[1.1rem]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 basis-56 text-ink-soft">{item.text}</span>
            {item.link ? (
              <Link
                to={item.link.to}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ink ring-1 ring-ink/15 ring-inset hover:bg-paper-2"
              >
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

/** Every month from `from` to `to` (at most 36), with zeros where nothing was received: online, other receipts, both. */
function monthsBetween(s: Summary) {
  const online = new Map(s.by_month.map((m) => [m.month, m]));
  const receipts = new Map((s.receipts?.by_month ?? []).map((m) => [m.month, m]));
  const out: { month: string; amount: number; count: number; online: number; receipts: number }[] = [];
  let [y, m] = s.from.slice(0, 7).split("-").map(Number);
  const end = s.to.slice(0, 7);
  while (out.length < 36) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > end) break;
    const o = online.get(key);
    const r = receipts.get(key);
    out.push({
      month: key,
      online: o?.amount ?? 0,
      receipts: r?.amount ?? 0,
      amount: (o?.amount ?? 0) + (r?.amount ?? 0),
      count: (o?.count ?? 0) + (r?.count ?? 0),
    });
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
  const peak = months.reduce((best, m) => (m.amount > best.amount ? m : best), months[0] ?? { month: "", amount: 0, count: 0, online: 0, receipts: 0 });
  const split = !!s.receipts;
  const every = months.length > 18 ? 3 : months.length > 12 ? 2 : 1;

  if (!months.some((m) => m.amount > 0)) return <EmptyState icon={HandCoins} title="Nothing received in this period" />;
  if (asTable) {
    return (
      <table className="w-full text-sm">
        <caption className="sr-only">Received by month</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs tracking-wide text-ink-muted uppercase">
            <th className="py-2 font-semibold">Month</th>
            <th className="py-2 text-right font-semibold">{split ? "Donations and receipts" : "Donations"}</th>
            {split ? <th className="py-2 text-right font-semibold">Online</th> : null}
            {split ? <th className="py-2 text-right font-semibold">Other receipts</th> : null}
            <th className="py-2 text-right font-semibold">Received</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month} className="border-b border-line/70">
              <td className="py-2">{monthName(m.month, true)}</td>
              <td className="py-2 text-right tabular-nums">{m.count}</td>
              {split ? <td className="py-2 text-right tabular-nums">{rupees(m.online)}</td> : null}
              {split ? <td className="py-2 text-right tabular-nums">{rupees(m.receipts)}</td> : null}
              <td className="py-2 text-right font-semibold tabular-nums">{rupees(m.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <figure>
      {/* Room under it for the tallest column's label. */}
      {split ? <Legend className="mb-7" /> : null}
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
            const parts = split ? ` (${rupees(m.online)} online, ${rupees(m.receipts)} other receipts)` : "";
            const label = `${monthName(m.month, true)}: ${rupees(m.amount)} received${parts}, ${count(m.count, "donation")}`;
            return (
              <li key={m.month} className="group relative flex h-full flex-1 items-end justify-center">
                {/* The whole slot is the hover/focus target, not just the column. */}
                <span tabIndex={0} aria-label={label} className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ink/40" />
                {/* Online at the foot, the other receipts stacked on top. */}
                <span
                  className="pointer-events-none flex w-[60%] max-w-6 flex-col overflow-hidden rounded-t-[4px] transition-opacity group-focus-within:opacity-80 group-hover:opacity-80"
                  style={{ height: `${h}%`, minHeight: m.amount > 0 ? 2 : 0 }}
                >
                  {m.receipts > 0 ? <span className={RECEIPTS} style={{ height: `${(m.receipts / m.amount) * 100}%` }} /> : null}
                  {m.online > 0 ? <span className={cn("flex-1", ONLINE, m.receipts > 0 && "border-t border-white")} /> : null}
                </span>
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
                  {split ? (
                    <span className="block text-white/90">
                      {rupees(m.online)} online · {rupees(m.receipts)} receipts
                    </span>
                  ) : null}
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
  );
}

/* ------------------------------------------------------------------ received by cause */

/** Online causes and the other receipts' purposes, under one name (Spirituality and Mental Health are one). */
function causesOf(s: Summary) {
  const rows = new Map<string, { label: string; online: number; receipts: number; count: number; onlineCause?: string }>();
  const add = (value: string, amount: number, n: number, online: boolean) => {
    const label = causeLabel(value) || value;
    const row = rows.get(label.toLowerCase()) ?? { label, online: 0, receipts: 0, count: 0 };
    if (online) {
      row.online += amount;
      row.onlineCause = value;
    } else row.receipts += amount;
    row.count += n;
    rows.set(label.toLowerCase(), row);
  };
  for (const c of s.by_cause) add(c.cause, c.amount, c.count, true);
  for (const p of s.receipts?.by_purpose ?? []) add(p.purpose, p.amount, p.count, false);
  return [...rows.values()].map((r) => ({ ...r, amount: r.online + r.receipts })).sort((a, b) => b.amount - a.amount);
}

function CauseBars({ s, periodQuery }: { s: Summary; periodQuery: string }) {
  const rows = causesOf(s);
  if (!rows.length) return <EmptyState icon={HandCoins} title="Nothing received in this period" />;
  const max = Math.max(...rows.map((c) => c.amount));
  const total = rows.reduce((n, c) => n + c.amount, 0);
  const split = !!s.receipts;
  return (
    <>
      {split ? <Legend /> : null}
      <ul className="space-y-4">
        {rows.map((c) => {
          const body = (
            <>
              <span className="flex items-baseline justify-between gap-3 text-[0.95rem]">
                <span className={cn("font-semibold text-ink", c.onlineCause && "group-hover:underline")}>{c.label}</span>
                <span className="text-ink-soft tabular-nums">
                  {rupees(c.amount)}{" "}
                  <span className="text-ink-muted">
                    · {c.count} · {total ? Math.round((c.amount / total) * 100) : 0}%
                  </span>
                </span>
              </span>
              {split && c.online && c.receipts ? (
                <span className="block text-sm text-ink-muted tabular-nums">
                  {rupees(c.online)} online · {rupees(c.receipts)} receipts
                </span>
              ) : null}
              <span className="mt-1.5 flex h-3 overflow-hidden rounded-r-[4px] bg-paper-2">
                <span className={cn("h-full transition-opacity group-hover:opacity-80", ONLINE)} style={{ width: `${max ? (c.online / max) * 100 : 0}%` }} />
                <span className={cn("h-full transition-opacity group-hover:opacity-80", RECEIPTS)} style={{ width: `${max ? (c.receipts / max) * 100 : 0}%` }} />
              </span>
            </>
          );
          return (
            <li key={c.label}>
              {/* The list of online donations for this cause; a cause with only receipts has no such list. */}
              {c.onlineCause ? (
                <Link
                  to={`/admin/donations?status=success&cause=${encodeURIComponent(c.onlineCause)}&${periodQuery}`}
                  className="group block rounded-lg outline-offset-4"
                >
                  {body}
                </Link>
              ) : (
                <div>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
