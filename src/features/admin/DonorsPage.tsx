/** /admin/donors — donors with their online totals, filtered, paged, exportable. */
import { Download, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { INDIAN_STATES, PAN_REQUIRED_FROM } from "@/lib/reference";

import { getDonors, SignedOutError } from "./adminApi";
import { describe, downloadCsv, financialYearOf, indiaToday, rupees, shortDate, td, tdNum, th, useAdmin, useAdminData } from "./admin-utils";
import { Card, LoadError, Loading, Pagination, TableWrap } from "./ui";

const FILTERS = ["q", "pan", "state", "gave", "from", "to", "sort"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;

const field = "flex flex-col gap-1 text-sm font-semibold text-ink";
const control = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 font-normal text-ink";

export function DonorsPage() {
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTERS.map((k) => [k, params.get(k) ?? ""])) as Filters;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = [25, 50, 100].includes(Number(params.get("page_size"))) ? Number(params.get("page_size")) : 25;
  const key = params.toString();
  const { data, error, loading, reload } = useAdminData(
    (signal) => getDonors({ ...filters, page: String(page), page_size: String(pageSize) }, signal),
    key,
  );
  const fy = financialYearOf();

  const setQuery = (next: Partial<Filters> & { page?: number; page_size?: number }) => {
    const merged: Record<string, string> = { ...filters, page: String(page), page_size: String(pageSize) };
    for (const [k, v] of Object.entries(next)) merged[k] = v == null ? "" : String(v);
    setParams(Object.fromEntries(Object.entries(merged).filter(([k, v]) => v && !(k === "page" && v === "1") && !(k === "page_size" && v === "25"))));
  };

  return (
    <>
      <h1 className="text-3xl font-semibold">Donors</h1>
      <p className="mt-1 text-ink-muted">Everyone with a Donor ID, with what they've given online ({fy.label} is this financial year).</p>

      <DonorFilters key={key} filters={filters} onApply={(f) => setQuery({ ...f, page: 1 })} />

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <Card className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-soft" role="status">
              <b className="text-ink">{data.total.toLocaleString("en-IN")}</b> donor{data.total === 1 ? "" : "s"}
            </p>
            <ExportButton filters={filters} total={data.total} />
          </div>
          {data.rows.length ? (
            <TableWrap busy={loading}>
              <table className="min-w-full text-[0.95rem]">
                <caption className="sr-only">Donors</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th className={th}>Donor</th>
                    <th className={th}>Mobile</th>
                    <th className={th}>PAN</th>
                    <th className={th}>Address</th>
                    <th className={th}>Registered</th>
                    <th className={`${th} text-right`}>This year</th>
                    <th className={`${th} text-right`}>All online</th>
                    <th className={th}>Last gift</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((d) => (
                    <tr key={d.donor_id} className="border-b border-line/70 last:border-0">
                      <td className={td}>
                        <Link to={`/admin/donors/${encodeURIComponent(d.donor_id)}`} className="-my-2.5 inline-flex min-h-11 items-center font-semibold text-ink underline-offset-4 hover:underline">
                          {d.name || d.donor_id}
                        </Link>
                        <span className="block text-sm text-ink-muted">{d.donor_id}</span>
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{d.mobile || "—"}</td>
                      <td className={`${td} whitespace-nowrap`}>
                        {d.pan_no ? (
                          d.pan_no
                        ) : d.pan_needed ? (
                          <span className="inline-flex rounded-full bg-crimson/[0.08] px-2.5 py-0.5 text-sm font-semibold text-crimson-deep">Needed</span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className={`${td} min-w-56 text-sm text-ink-soft`}>{d.address || "—"}</td>
                      <td className={`${td} whitespace-nowrap`}>{shortDate(d.registered_on)}</td>
                      <td className={tdNum}>{d.fy_total ? rupees(d.fy_total) : "—"}</td>
                      <td className={tdNum}>
                        {d.total ? rupees(d.total) : "—"}
                        {d.donations ? <span className="block text-sm text-ink-muted">{d.donations} paid</span> : null}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{shortDate(d.last_donation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="py-10 text-center text-ink-muted">No donors match these filters.</p>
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

function DonorFilters({ filters, onApply }: { filters: Filters; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(draft);
  };
  const empty = Object.fromEntries(FILTERS.map((k) => [k, ""])) as Filters;
  const any = FILTERS.some((k) => filters[k]);

  return (
    <form onSubmit={submit} aria-label="Filter donors" className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <label className={`${field} col-span-2`}>
          Search
          <span className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input type="search" className={`${control} pl-9`} placeholder="Name, Donor ID, mobile, PAN, email" value={draft.q} onChange={set("q")} />
          </span>
        </label>
        <label className={field}>
          PAN
          <select className={control} value={draft.pan} onChange={set("pan")}>
            <option value="">Any</option>
            <option value="on_file">On file</option>
            <option value="missing">Not on file</option>
            <option value="needed">Needed ({rupees(PAN_REQUIRED_FROM)}+ this year)</option>
          </select>
        </label>
        <label className={field}>
          State
          <select className={control} value={draft.state} onChange={set("state")}>
            <option value="">Any</option>
            {INDIAN_STATES.filter((s) => s !== "Other").map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          Given online
          <select className={control} value={draft.gave} onChange={set("gave")}>
            <option value="">Any</option>
            <option value="this_fy">This financial year</option>
            <option value="never">Never</option>
          </select>
        </label>
        <label className={field}>
          Registered from
          <input type="date" className={control} value={draft.from} max={draft.to || undefined} onChange={set("from")} />
        </label>
        <label className={field}>
          Registered to
          <input type="date" className={control} value={draft.to} min={draft.from || undefined} onChange={set("to")} />
        </label>
        <label className={field}>
          Sort by
          <select className={control} value={draft.sort} onChange={set("sort")}>
            <option value="">Newest first</option>
            <option value="name">Name</option>
            <option value="fy_total_desc">Most given this year</option>
            <option value="total_desc">Most given in all</option>
            <option value="last_donation_desc">Latest gift</option>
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

function ExportButton({ filters, total }: { filters: Filters; total: number }) {
  const { signOut } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function exportCsv() {
    setBusy(true);
    setError(null);
    try {
      const all = await getDonors({ ...filters, export: "1" });
      downloadCsv(
        `donors-${indiaToday()}.csv`,
        ["Donor ID", "Name", "Mobile", "Email", "PAN", "PAN needed", "Address", "Registered", "Paid online donations", "Online total (Rs.)", "This financial year (Rs.)", "Last gift"],
        all.rows.map((d) => [
          d.donor_id,
          d.name,
          d.mobile,
          d.email,
          d.pan_no,
          d.pan_needed ? "Yes" : "",
          d.address,
          d.registered_on,
          d.donations,
          d.total,
          d.fy_total,
          d.last_donation,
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
