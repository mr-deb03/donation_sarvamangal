/**
 * /admin/donations — donations in this app: online ones (Easebuzz), and bank transfers and cheques entered here
 * (RecordDonation.tsx). Status tabs, search, more filters, paged and exportable. A donation's details open in a
 * side panel; pending ones can be checked with Easebuzz, paid ones have the trust's receipt (receipt-pdf.ts), and
 * an entry made here by mistake can be cancelled.
 */
import { ChevronRight, Download, FileText, HandCoins, Plus, RefreshCw, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { paymentModeLabel } from "@/lib/format";
import { causeLabel } from "@/lib/reference";

import { describe, downloadCsv, enteredHere, indiaToday, referenceLabel, rupees, shortDate, td, tdNum, th, useAdmin, useAdminData } from "./admin-utils";
import { cancelDonation, checkDonation, getDonations, getDonor, SignedOutError, type DonationRow, type DonorDetail, type PaymentStatus } from "./adminApi";
import { RecordDonationDrawer } from "./RecordDonation";
import { downloadReceiptPdf, receiptNumber } from "./receipt-pdf";
import { Avatar, Card, CopyButton, Drawer, EmptyState, FilterChips, LoadError, Loading, PageHeader, Pagination, Segmented, StatusBadge, TableWrap } from "./ui";

const FILTERS = ["q", "from", "to", "status", "cause", "pan", "source", "min", "max", "sort"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const MORE = ["from", "to", "cause", "min", "max", "pan", "source", "sort"] as const;
const SOURCES: Record<string, string> = { online: "Online (Easebuzz)", admin: "Bank or cheque, entered here" };

const field = "flex flex-col gap-1 text-sm font-semibold text-ink";
const control = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 font-normal text-ink";
const SORTS: Record<string, string> = { date_asc: "Oldest first", amount_desc: "Largest amount", amount_asc: "Smallest amount" };

/** Shown in the table and the side panel; the donor page's rows have no donor fields. */
export type DonationLike = Omit<DonationRow, "donor_id" | "donor_name" | "mobile"> & Partial<Pick<DonationRow, "donor_id" | "donor_name" | "mobile">>;

export function DonationsPage() {
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTERS.map((k) => [k, params.get(k) ?? ""])) as Filters;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = [25, 50, 100].includes(Number(params.get("page_size"))) ? Number(params.get("page_size")) : 25;
  const key = params.toString();
  const { data, error, loading, reload } = useAdminData(
    (signal) => getDonations({ ...filters, page: String(page), page_size: String(pageSize) }, signal),
    key,
  );
  const [open, setOpen] = useState<DonationRow | null>(null);
  const [recording, setRecording] = useState(false);

  const setQuery = (next: Partial<Filters> & { page?: number; page_size?: number }) => {
    const merged: Record<string, string> = { ...filters, page: String(page), page_size: String(pageSize) };
    for (const [k, v] of Object.entries(next)) merged[k] = v == null ? "" : String(v);
    setParams(Object.fromEntries(Object.entries(merged).filter(([k, v]) => v && !(k === "page" && v === "1") && !(k === "page_size" && v === "25"))));
  };
  const clearAll = () => setQuery({ ...Object.fromEntries(FILTERS.map((k) => [k, ""])), page: 1 });

  const chips = [
    filters.q && { key: "q", label: `Search: “${filters.q}”` },
    filters.from && { key: "from", label: `From ${shortDate(filters.from)}` },
    filters.to && { key: "to", label: `To ${shortDate(filters.to)}` },
    filters.cause && { key: "cause", label: `Cause: ${causeLabel(filters.cause)}` },
    filters.min && { key: "min", label: `${rupees(Number(filters.min))} or more` },
    filters.max && { key: "max", label: `Up to ${rupees(Number(filters.max))}` },
    filters.pan && { key: "pan", label: filters.pan === "given" ? "PAN given" : "No PAN" },
    filters.source && { key: "source", label: SOURCES[filters.source] ?? filters.source },
    filters.sort && { key: "sort", label: `Sorted: ${SORTS[filters.sort] ?? filters.sort}` },
  ]
    .filter((c): c is { key: keyof Filters; label: string } => !!c)
    .map((c) => ({ ...c, onRemove: () => setQuery({ [c.key]: "", page: 1 }) }));

  return (
    <>
      <PageHeader
        title="Donations"
        description="Online donations made through the donation page, and bank transfers and cheques entered here."
        actions={
          <div className="flex flex-wrap items-start gap-3">
            <Button size="sm" onClick={() => setRecording(true)}>
              <Plus aria-hidden />
              Record a donation
            </Button>
            {data ? <ExportButton filters={filters} total={data.total} /> : null}
          </div>
        }
      />

      <Toolbar key={key} filters={filters} causes={data?.causes ?? []} onApply={(f) => setQuery({ ...f, page: 1 })} />
      <FilterChips chips={chips} onClearAll={clearAll} />

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <Card className="mt-4" flush>
          <p className="px-5 pt-4 pb-3 text-ink-soft sm:px-6" role="status">
            <b className="text-ink">{data.total.toLocaleString("en-IN")}</b> donation{data.total === 1 ? "" : "s"} ·{" "}
            {rupees(data.totals.amount)} in all · <b className="text-ink">{rupees(data.totals.success_amount)}</b> received
          </p>
          {data.rows.length ? (
            <>
              {/* Phones: a card per donation. */}
              <ul className={cn("divide-y divide-line border-t border-line md:hidden", loading && "opacity-60")}>
                {data.rows.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => setOpen(d)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-paper-2">
                      <Avatar name={d.donor_name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{d.donor_name || d.donor_id}</span>
                        <span className="block truncate text-sm text-ink-muted">
                          <span className="tabular-nums">{d.donor_id}</span> · {shortDate(d.date)} · {causeLabel(d.cause)}
                          {enteredHere(d) ? ` · ${paymentModeLabel(d.mode)}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className="font-semibold text-ink tabular-nums">{rupees(d.amount)}</span>
                        <StatusBadge status={d.status} />
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              {/* Wider screens: the table. */}
              <div className="hidden md:block">
                <TableWrap busy={loading}>
                  <table className="min-w-full text-[0.95rem]">
                    <caption className="sr-only">Donations</caption>
                    <thead className="bg-paper-2/70">
                      <tr className="border-y border-line">
                        <th className={cn(th, "pl-6")}>Date</th>
                        <th className={th}>Donor</th>
                        <th className={th}>Donor ID</th>
                        <th className={th}>Cause</th>
                        <th className={`${th} text-right`}>Amount</th>
                        <th className={th}>Status</th>
                        <th className={cn(th, "pr-6")}>
                          <span className="sr-only">Details</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((d) => (
                        <tr key={d.id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-paper-2/60">
                          <td className={cn(td, "pl-6 whitespace-nowrap")}>
                            {shortDate(d.date)}
                            <span className="block text-sm text-ink-muted tabular-nums">No. {d.id}</span>
                          </td>
                          <td className={td}>
                            <div className="flex items-center gap-3">
                              <Avatar name={d.donor_name} />
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/donors/${encodeURIComponent(d.donor_id)}`}
                                  className="-my-2.5 inline-flex min-h-11 items-center font-semibold whitespace-nowrap text-ink underline-offset-4 hover:underline"
                                >
                                  {d.donor_name || d.donor_id}
                                </Link>
                                {d.mobile ? <span className="block text-sm whitespace-nowrap text-ink-muted">{d.mobile}</span> : null}
                              </div>
                            </div>
                          </td>
                          <td className={cn(td, "font-medium whitespace-nowrap text-ink tabular-nums")}>{d.donor_id}</td>
                          <td className={td}>{causeLabel(d.cause)}</td>
                          <td className={tdNum}>
                            <span className="font-semibold text-ink">{rupees(d.amount)}</span>
                            {d.mode ? <span className="block text-sm whitespace-nowrap text-ink-muted">{paymentModeLabel(d.mode)}</span> : null}
                            {d.pan_given ? <span className="block text-sm whitespace-nowrap text-ink-muted">PAN given</span> : null}
                          </td>
                          <td className={td}>
                            <StatusBadge status={d.status} />
                            {d.status === "pending" ? <CheckButton id={d.id} onChanged={reload} /> : null}
                            {d.status === "success" ? <ReceiptButton d={d} className="mt-2" /> : null}
                          </td>
                          <td className={cn(td, "pr-6 text-right")}>
                            <Button variant="ghost" size="sm" onClick={() => setOpen(d)} aria-label={`Details of donation ${d.id}`}>
                              Details
                              <ChevronRight aria-hidden />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </div>
            </>
          ) : (
            <EmptyState icon={HandCoins} title="No donations match these filters">
              Try a wider date range, or clear the filters.
            </EmptyState>
          )}
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data.total}
            onPage={(p) => setQuery({ page: p })}
            onPageSize={(n) => setQuery({ page_size: n, page: 1 })}
          />
        </Card>
      ) : null}

      {/* The open donation as the latest list has it (after a check with Easebuzz, say). */}
      <DonationDrawer
        d={open ? (data?.rows.find((r) => r.id === open.id) ?? open) : null}
        onClose={() => setOpen(null)}
        onChanged={reload}
        onCancelled={() => (setOpen(null), reload())}
      />
      <RecordDonationDrawer open={recording} onClose={() => setRecording(false)} onRecorded={reload} />
    </>
  );
}

/* ------------------------------------------------------------------ toolbar */

function Toolbar({ filters, causes, onApply }: { filters: Filters; causes: string[]; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  const moreInUse = MORE.filter((k) => filters[k]).length;
  const [showMore, setShowMore] = useState(moreInUse > 0);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(draft);
  };
  const causeOptions = [...new Set([...causes, ...(filters.cause ? [filters.cause] : [])])];

  return (
    <form onSubmit={submit} aria-label="Filter donations" className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<PaymentStatus | "">
          label="Status"
          value={filters.status as PaymentStatus | ""}
          options={[
            { value: "", label: "All" },
            { value: "success", label: "Paid" },
            { value: "pending", label: "Pending" },
            { value: "failed", label: "Failed" },
          ]}
          onChange={(status) => onApply({ ...filters, status })}
        />
        <div className="flex min-w-64 flex-1 gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input type="search" className={`${control} pl-9`} placeholder="Name, ID or mobile" value={draft.q} onChange={set("q")} />
          </label>
          <Button type="submit" size="sm" aria-label="Search">
            <Search aria-hidden className="sm:hidden" />
            <span className="max-sm:sr-only">Search</span>
          </Button>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setShowMore((s) => !s)} aria-expanded={showMore} aria-controls="donation-filters">
          <SlidersHorizontal aria-hidden />
          Filters
          {moreInUse ? <span className="grid size-5 place-items-center rounded-full bg-ink text-xs text-white">{moreInUse}</span> : null}
        </Button>
      </div>
      {showMore ? (
        <div id="donation-filters" className="mt-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <label className={field}>
              From
              <input type="date" className={control} value={draft.from} max={draft.to || undefined} onChange={set("from")} />
            </label>
            <label className={field}>
              To
              <input type="date" className={control} value={draft.to} min={draft.from || undefined} onChange={set("to")} />
            </label>
            <label className={field}>
              Cause
              <select className={control} value={draft.cause} onChange={set("cause")}>
                <option value="">Any</option>
                {causeOptions.map((c) => (
                  <option key={c} value={c}>
                    {causeLabel(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Amount from (₹)
              <input inputMode="numeric" className={control} value={draft.min} onChange={(e) => setDraft((d) => ({ ...d, min: e.target.value.replace(/\D/g, "") }))} />
            </label>
            <label className={field}>
              Amount up to (₹)
              <input inputMode="numeric" className={control} value={draft.max} onChange={(e) => setDraft((d) => ({ ...d, max: e.target.value.replace(/\D/g, "") }))} />
            </label>
            <label className={field}>
              PAN with it
              <select className={control} value={draft.pan} onChange={set("pan")}>
                <option value="">Any</option>
                <option value="given">PAN given</option>
                <option value="none">No PAN</option>
              </select>
            </label>
            <label className={field}>
              Paid
              <select className={control} value={draft.source} onChange={set("source")}>
                <option value="">Any way</option>
                {Object.entries(SOURCES).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Sort by
              <select className={control} value={draft.sort} onChange={set("sort")}>
                <option value="">Newest first</option>
                {Object.entries(SORTS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="submit" size="sm">
              Apply filters
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft((d) => ({ ...d, ...Object.fromEntries(MORE.map((k) => [k, ""])) }))}>
              Reset these
            </Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}

/* ------------------------------------------------------------------ details */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-ink">{children}</dd>
    </div>
  );
}

function RefRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value == null || value === "") return null;
  return (
    <Row label={label}>
      <span className="inline-flex items-center gap-1">
        <span className="tabular-nums">{value}</span>
        <CopyButton value={String(value)} label={label} />
      </span>
    </Row>
  );
}

/**
 * One donation in the side panel: amount, status, its receipt (paid) or the Easebuzz check (pending), the donor,
 * payment and references. `donor`: the donor's record when the page has it (a donor's page), for the receipt.
 */
export function DonationDrawer({
  d,
  donor,
  onClose,
  onChanged,
  onCancelled,
}: {
  d: DonationLike | null;
  donor?: DonorDetail["donor"];
  onClose: () => void;
  onChanged: () => void;
  /** After a bank transfer or cheque entered here is cancelled (it leaves the list). */
  onCancelled: () => void;
}) {
  return (
    <Drawer title={d ? `Donation no. ${d.id}` : ""} open={!!d} onClose={onClose}>
      {d ? (
        <>
          <p className="text-[2rem] leading-tight font-semibold text-ink">{rupees(d.amount)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={d.status} />
            <span className="text-ink-muted">
              {shortDate(d.date)} · {causeLabel(d.cause)}
            </span>
          </div>
          {d.status === "pending" ? (
            <div className="mt-4 rounded-2xl bg-marigold-soft/50 p-4 ring-1 ring-marigold/40">
              <p className="text-sm text-ink-soft">Not confirmed yet. Ask Easebuzz whether it was paid — what it reports is recorded.</p>
              <CheckButton id={d.id} onChanged={onChanged} />
            </div>
          ) : null}
          {d.status === "success" ? (
            <div className="mt-4 rounded-2xl bg-success-soft/60 p-4 ring-1 ring-success/25">
              <p className="text-sm text-ink-soft">
                The trust's 80G receipt for this donation: no. <b className="whitespace-nowrap text-ink">{receiptNumber(d.id)}</b>, dated {shortDate(d.date)}.
              </p>
              <ReceiptButton d={d} donor={donor} label="Download receipt" className="mt-2" />
            </div>
          ) : null}
          {enteredHere(d) ? (
            <p className="mt-4 text-sm text-ink-soft">
              {d.mode === "cheque" ? "A cheque" : "A bank transfer"}, entered here by the admin
              {d.remarks ? (
                <>
                  : <q className="text-ink">{d.remarks}</q>
                </>
              ) : (
                "."
              )}
            </p>
          ) : null}
          {d.donor_id ? (
            <section className="mt-6">
              <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-muted uppercase">Donor</h3>
              <Link
                to={`/admin/donors/${encodeURIComponent(d.donor_id)}`}
                className="mt-2 flex items-center gap-3 rounded-2xl p-3 ring-1 ring-line transition-colors hover:bg-paper-2"
                onClick={onClose}
              >
                <Avatar name={d.donor_name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{d.donor_name || d.donor_id}</span>
                  <span className="block truncate text-sm text-ink-muted">
                    {d.donor_id}
                    {d.mobile ? ` · ${d.mobile}` : ""}
                  </span>
                </span>
                <ChevronRight className="size-4 text-ink-muted" aria-hidden />
              </Link>
            </section>
          ) : null}
          <section className="mt-6">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-muted uppercase">Payment</h3>
            <dl className="mt-1 divide-y divide-line">
              <Row label="Mode">{d.mode ? paymentModeLabel(d.mode) : "—"}</Row>
              <Row label="PAN given with it">{d.pan_given || "—"}</Row>
              <RefRow label="Order id" value={d.order_id} />
              <RefRow label={referenceLabel(d)} value={d.easebuzz_id} />
              <RefRow label="Trust txn no." value={d.txn_id} />
              <RefRow label="Donation no." value={d.id} />
            </dl>
          </section>
          {enteredHere(d) ? <CancelEntry key={d.id} id={d.id} onCancelled={onCancelled} /> : null}
        </>
      ) : null}
    </Drawer>
  );
}

/**
 * "Cancel this entry": for a bank transfer or cheque entered here by mistake (wrong donor, amount or reference).
 * Two steps; the API marks it obsolete, so it leaves the lists, the totals and the PAN count. Online
 * donations can't be cancelled.
 */
function CancelEntry({ id, onCancelled }: { id: number; onCancelled: () => void }) {
  const { signOut } = useAdmin();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelDonation(id);
      onCancelled();
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      setError(describe(err));
      setBusy(false);
    }
  }
  return (
    <section className="mt-6 border-t border-line pt-4">
      {confirming ? (
        <div className="rounded-2xl bg-crimson/5 p-4 ring-1 ring-crimson/25">
          <p className="text-sm text-ink-soft">
            Cancel donation no. {id}? It leaves the lists and the totals, and its receipt no. {receiptNumber(id)} is no longer valid. If the
            receipt was sent to the donor, let them know.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" onClick={cancel} loading={busy} className="text-crimson">
              Yes, cancel it
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} className="text-crimson">
          <Trash2 aria-hidden />
          Cancel this entry
        </Button>
      )}
      {error ? (
        <Alert tone="error" role="alert" className="mt-2">
          {error}
        </Alert>
      ) : null}
    </section>
  );
}

/** "Check with Easebuzz" for a pending donation: the API asks Easebuzz now and records a payment it reports. */
export function CheckButton({ id, onChanged }: { id: number; onChanged: () => void }) {
  const { signOut } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  async function check() {
    setBusy(true);
    setNote(null);
    try {
      const r = await checkDonation(id);
      if (r.status === "success") {
        setNote("Easebuzz confirms it's paid — recorded.");
        onChanged();
      } else if (r.status === "failed") {
        setNote("Easebuzz reports it failed — recorded.");
        onChanged();
      } else if (!r.results.length) {
        setNote("Nothing to ask Easebuzz: no checkout in the last 30 days, or it was asked a moment ago.");
      } else {
        setNote(`Easebuzz: ${r.results.map((x) => x.outcome).join("; ")}`);
      }
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      setNote(describe(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2">
      <Button variant="secondary" size="sm" onClick={check} loading={busy} className="whitespace-nowrap">
        {busy ? null : <RefreshCw aria-hidden />}
        Check with Easebuzz
      </Button>
      {note ? (
        <p role="status" className="mt-1 max-w-64 text-sm text-ink-soft">
          {note}
        </p>
      ) : null}
    </div>
  );
}

/**
 * "Receipt" for a paid donation: downloads the trust's 80G receipt (receipt-pdf.ts), no. ONL-<donation no.>.
 * Uses the donor's record if given, else fetches it (for their PAN and address). Nothing is saved.
 */
export function ReceiptButton({
  d,
  donor,
  label = "Receipt",
  className,
}: {
  d: DonationLike;
  donor?: DonorDetail["donor"];
  label?: string;
  className?: string;
}) {
  const { signOut } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function download() {
    setBusy(true);
    setError(null);
    try {
      const who = donor ?? (d.donor_id ? (await getDonor(d.donor_id)).donor : null);
      if (!who) throw new Error("The donor's record wasn't found.");
      await downloadReceiptPdf({
        donationId: d.id,
        date: d.date,
        donorName: who.name || d.donor_name || who.donor_id,
        donorId: who.donor_id,
        mobile: who.mobile ?? d.mobile,
        // The PAN given with this donation, else the one on file.
        pan: d.pan_given || who.pan_no,
        address: who.address,
        amount: d.amount,
        cause: causeLabel(d.cause),
        mode: d.mode ? paymentModeLabel(d.mode) : "",
        transactionNo: d.easebuzz_id || d.txn_id || d.order_id,
        // A bank transfer or cheque entered here: no "processed by Easebuzz", and "Cheque No." for a cheque.
        online: !enteredHere(d),
        cheque: enteredHere(d) && d.mode === "cheque",
      });
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      setError(`Couldn't make the receipt. ${describe(err)}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={cn("flex flex-col", className ? "items-start" : "items-end", className)}>
      <Button
        variant="secondary"
        size="sm"
        onClick={download}
        loading={busy}
        className="whitespace-nowrap"
        aria-label={`${label}: ${receiptNumber(d.id)} (PDF)`}
      >
        {busy ? null : <FileText aria-hidden />}
        {label}
      </Button>
      {error ? (
        <p role="alert" className="mt-1 max-w-56 text-sm text-crimson">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ExportButton({ filters, total }: { filters: Filters; total: number }) {
  const { signOut } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function exportCsv() {
    setBusy(true);
    setError(null);
    try {
      const all = await getDonations({ ...filters, export: "1" });
      downloadCsv(
        `donations-${indiaToday()}.csv`,
        [
          "Date",
          "Donation no.",
          "Donor ID",
          "Donor",
          "Mobile",
          "Cause",
          "Amount (Rs.)",
          "Status",
          "Paid",
          "Payment mode",
          "PAN given",
          "Order id",
          "Easebuzz id / UTR / cheque no.",
          "Trust txn no.",
          "Note",
        ],
        all.rows.map((d) => [
          d.date,
          d.id,
          d.donor_id,
          d.donor_name,
          d.mobile,
          causeLabel(d.cause),
          d.amount,
          d.status === "success" ? "Paid" : d.status === "failed" ? "Failed" : "Pending",
          enteredHere(d) ? "Entered here" : "Online",
          d.mode ? paymentModeLabel(d.mode) : "",
          d.pan_given,
          d.order_id,
          d.easebuzz_id,
          d.txn_id,
          d.remarks ?? "",
        ]),
      );
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" size="sm" onClick={exportCsv} loading={busy} disabled={!total}>
        {busy ? null : <Download aria-hidden />}
        Download CSV
      </Button>
      {total > 5000 ? <span className="text-xs text-ink-muted">The first 5,000 rows</span> : null}
      {error ? (
        <Alert tone="error" role="alert" className="mt-1">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
