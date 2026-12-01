/** /admin/donations — online donations, filtered, paged, exportable; pending ones can be checked with Easebuzz. */
import { Download, RefreshCw, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { paymentModeLabel } from "@/lib/format";
import { causeLabel } from "@/lib/reference";

import { checkDonation, getDonations, SignedOutError, type DonationRow } from "./adminApi";
import { describe, downloadCsv, indiaToday, rupees, shortDate, td, tdNum, th, useAdmin, useAdminData } from "./admin-utils";
import { Card, LoadError, Loading, Pagination, StatusBadge, TableWrap } from "./ui";

const FILTERS = ["q", "from", "to", "status", "cause", "pan", "min", "max", "sort"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;

const field = "flex flex-col gap-1 text-sm font-semibold text-ink";
const control = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 font-normal text-ink";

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

  const setQuery = (next: Partial<Filters> & { page?: number; page_size?: number }) => {
    const merged: Record<string, string> = { ...filters, page: String(page), page_size: String(pageSize) };
    for (const [k, v] of Object.entries(next)) merged[k] = v == null ? "" : String(v);
    setParams(Object.fromEntries(Object.entries(merged).filter(([k, v]) => v && !(k === "page" && v === "1") && !(k === "page_size" && v === "25"))));
  };

  return (
    <>
      <h1 className="text-3xl font-semibold">Donations</h1>
      <p className="mt-1 text-ink-muted">Online donations made through the donation page.</p>

      <DonationFilters key={key} filters={filters} causes={data?.causes ?? []} onApply={(f) => setQuery({ ...f, page: 1 })} />

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <Card className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-soft" role="status">
              <b className="text-ink">{data.total.toLocaleString("en-IN")}</b> donation{data.total === 1 ? "" : "s"} ·{" "}
              {rupees(data.totals.amount)} in all · <b className="text-ink">{rupees(data.totals.success_amount)}</b> received
            </p>
            <ExportButton filters={filters} total={data.total} />
          </div>
          {data.rows.length ? (
            <TableWrap busy={loading}>
              <table className="min-w-full text-[0.95rem]">
                <caption className="sr-only">Donations</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th className={th}>Date</th>
                    <th className={th}>Donor</th>
                    <th className={th}>Cause</th>
                    <th className={`${th} text-right`}>Amount</th>
                    <th className={th}>Status</th>
                    <th className={th}>Payment</th>
                    <th className={th}>References</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((d) => (
                    <DonationTableRow key={d.id} d={d} onChanged={reload} />
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="py-10 text-center text-ink-muted">No donations match these filters.</p>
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
    </>
  );
}

function DonationFilters({ filters, causes, onApply }: { filters: Filters; causes: string[]; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(draft);
  };
  const empty = Object.fromEntries(FILTERS.map((k) => [k, ""])) as Filters;
  const any = FILTERS.some((k) => filters[k]);
  const causeOptions = [...new Set([...causes, ...(filters.cause ? [filters.cause] : [])])];

  return (
    <form onSubmit={submit} aria-label="Filter donations" className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <label className={`${field} col-span-2`}>
          Search
          <span className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              type="search"
              className={`${control} pl-9`}
              placeholder="Name, Donor ID, mobile, reference"
              value={draft.q}
              onChange={set("q")}
            />
          </span>
        </label>
        <label className={field}>
          From
          <input type="date" className={control} value={draft.from} max={draft.to || undefined} onChange={set("from")} />
        </label>
        <label className={field}>
          To
          <input type="date" className={control} value={draft.to} min={draft.from || undefined} onChange={set("to")} />
        </label>
        <label className={field}>
          Status
          <select className={control} value={draft.status} onChange={set("status")}>
            <option value="">Any</option>
            <option value="success">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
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
          Sort by
          <select className={control} value={draft.sort} onChange={set("sort")}>
            <option value="">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="amount_desc">Largest amount</option>
            <option value="amount_asc">Smallest amount</option>
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit" size="sm">
          Apply filters
        </Button>
        {any ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(empty);
              onApply(empty);
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function DonationTableRow({ d, onChanged }: { d: DonationRow; onChanged: () => void }) {
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className={`${td} whitespace-nowrap`}>{shortDate(d.date)}</td>
      <td className={td}>
        <Link to={`/admin/donors/${encodeURIComponent(d.donor_id)}`} className="-my-2.5 inline-flex min-h-11 items-center font-semibold text-ink underline-offset-4 hover:underline">
          {d.donor_name || d.donor_id}
        </Link>
        <span className="block text-sm text-ink-muted">
          {d.donor_id}
          {d.mobile ? ` · ${d.mobile}` : ""}
        </span>
      </td>
      <td className={td}>{causeLabel(d.cause)}</td>
      <td className={tdNum}>{rupees(d.amount)}</td>
      <td className={td}>
        <StatusBadge status={d.status} />
        {d.status === "pending" ? <CheckButton id={d.id} onChanged={onChanged} /> : null}
      </td>
      <td className={`${td} text-sm`}>
        {d.mode ? paymentModeLabel(d.mode) : <span className="text-ink-muted">—</span>}
        {d.pan_given ? <span className="block text-ink-muted">PAN {d.pan_given}</span> : null}
      </td>
      <td className={`${td} text-sm text-ink-muted`}>
        <Refs d={d} />
      </td>
    </tr>
  );
}

export function Refs({ d }: { d: Pick<DonationRow, "id" | "order_id" | "easebuzz_id" | "txn_id"> }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 whitespace-nowrap">
      <dt>No.</dt>
      <dd className="text-ink-soft tabular-nums">{d.id}</dd>
      {d.order_id ? (
        <>
          <dt>Order</dt>
          <dd className="text-ink-soft">{d.order_id}</dd>
        </>
      ) : null}
      {d.easebuzz_id ? (
        <>
          <dt>Easebuzz</dt>
          <dd className="text-ink-soft">{d.easebuzz_id}</dd>
        </>
      ) : null}
      {d.txn_id ? (
        <>
          <dt>Trust txn</dt>
          <dd className="text-ink-soft">{d.txn_id}</dd>
        </>
      ) : null}
    </dl>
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
      <Button variant="secondary" size="sm" onClick={check} loading={busy}>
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
        ["Date", "Donation no.", "Donor ID", "Donor", "Mobile", "Cause", "Amount (Rs.)", "Status", "Payment mode", "PAN given", "Order id", "Easebuzz id", "Trust txn no."],
        all.rows.map((d) => [
          d.date,
          d.id,
          d.donor_id,
          d.donor_name,
          d.mobile,
          causeLabel(d.cause),
          d.amount,
          d.status === "success" ? "Paid" : d.status === "failed" ? "Failed" : "Pending",
          d.mode ? paymentModeLabel(d.mode) : "",
          d.pan_given,
          d.order_id,
          d.easebuzz_id,
          d.txn_id,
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
