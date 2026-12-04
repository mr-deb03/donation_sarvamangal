/**
 * /admin/donors — donors with their totals in this app: PAN and type tabs, search, more filters, paged and
 * exportable. Type is by the PAN's 4th letter (owner's call, 4 Dec 2026): P is an individual — a proprietor
 * too, whose proprietorship uses their PAN — C, F, T, H… are non-individuals; no PAN is "PAN to check". One
 * mobile can have several Donor IDs (a person and their firm, a family): "N Donor IDs" lists them.
 */
import { ChevronRight, Download, Search, SlidersHorizontal, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { panType, PAN_GROUP_LABEL, type PanGroup } from "@/lib/pan";
import { INDIAN_STATES, PAN_REQUIRED_FROM } from "@/lib/reference";

import { describe, downloadCsv, financialYearOf, indiaToday, placeOf, rupees, shortDate, td, tdNum, th, useAdmin, useAdminData } from "./admin-utils";
import { getDonors, SignedOutError, type DonorRow, type DonorsPage as DonorsData } from "./adminApi";
import { Avatar, Card, EmptyState, FilterChips, LoadError, Loading, PageHeader, Pagination, PanTypeBadge, Segmented, TableWrap } from "./ui";

const FILTERS = ["q", "pan", "type", "state", "gave", "from", "to", "sort"] as const;
type Filters = Record<(typeof FILTERS)[number], string>;
const MORE = ["state", "gave", "from", "to", "sort"] as const;

const field = "flex flex-col gap-1 text-sm font-semibold text-ink";
const control = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 font-normal text-ink";
const typeOf = (d: DonorRow) => d.pan_type ?? panType(d.pan_no);

const SORTS: Record<string, string> = {
  name: "Name",
  fy_total_desc: "Most given this year",
  total_desc: "Most given in all",
  last_donation_desc: "Latest gift",
};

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
  const clearAll = () => setQuery({ ...Object.fromEntries(FILTERS.map((k) => [k, ""])), page: 1 });

  const chips = [
    filters.q && { key: "q", label: `Search: “${filters.q}”` },
    filters.state && { key: "state", label: `State: ${filters.state}` },
    filters.gave && { key: "gave", label: filters.gave === "this_fy" ? "Gave this financial year" : "Never gave online" },
    filters.from && { key: "from", label: `Registered from ${shortDate(filters.from)}` },
    filters.to && { key: "to", label: `Registered to ${shortDate(filters.to)}` },
    filters.sort && { key: "sort", label: `Sorted: ${SORTS[filters.sort] ?? filters.sort}` },
  ]
    .filter((c): c is { key: keyof Filters; label: string } => !!c)
    .map((c) => ({ ...c, onRemove: () => setQuery({ [c.key]: "", page: 1 }) }));

  return (
    <>
      <PageHeader
        title="Donors"
        description={`Everyone with a Donor ID, with what they've given through this app (${fy.label} is this financial year).`}
        actions={data ? <ExportButton filters={filters} total={data.total} /> : null}
      />

      <Toolbar key={key} filters={filters} types={data?.types} onApply={(f) => setQuery({ ...f, page: 1 })} />
      <FilterChips chips={chips} onClearAll={clearAll} />

      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <Card className="mt-4" flush>
          <p className="px-5 pt-4 pb-3 text-ink-soft sm:px-6" role="status">
            <b className="text-ink">{data.total.toLocaleString("en-IN")}</b> donor{data.total === 1 ? "" : "s"}
          </p>
          {data.rows.length ? (
            <>
              {/* Phones: a card per donor. */}
              <ul className={cn("divide-y divide-line border-t border-line md:hidden", loading && "opacity-60")}>
                {data.rows.map((d) => (
                  <li key={d.donor_id}>
                    <Link to={`/admin/donors/${encodeURIComponent(d.donor_id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-paper-2">
                      <Avatar name={d.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{d.name || d.donor_id}</span>
                        <span className="block truncate text-sm text-ink-muted">
                          {d.donor_id} · {typeOf(d).label}
                          {d.address ? ` · ${placeOf(d.address)}` : ""}
                        </span>
                        {(d.accounts_on_mobile ?? 1) > 1 ? (
                          <span className="block text-sm text-ink-muted">{d.accounts_on_mobile} Donor IDs on this mobile</span>
                        ) : null}
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className="font-semibold text-ink tabular-nums">{d.fy_total ? rupees(d.fy_total) : "—"}</span>
                        {d.pan_needed ? <PanNeeded /> : null}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {/* Wider screens: the table. */}
              <div className="hidden md:block">
                <TableWrap busy={loading}>
                  <table className="min-w-full text-[0.95rem]">
                    <caption className="sr-only">Donors</caption>
                    <thead className="bg-paper-2/70">
                      <tr className="border-y border-line">
                        <th className={cn(th, "pl-6")}>Donor</th>
                        <th className={th}>Donor ID</th>
                        <th className={th}>Mobile</th>
                        <th className={th}>PAN</th>
                        <th className={th}>Type</th>
                        <th className={th}>Place</th>
                        <th className={th}>Registered</th>
                        <th className={`${th} text-right`}>This year</th>
                        <th className={`${th} text-right`}>In all</th>
                        <th className={cn(th, "pr-6")}>Last gift</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((d) => (
                        <tr key={d.donor_id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-paper-2/60">
                          <td className={cn(td, "pl-6")}>
                            <div className="flex items-center gap-3">
                              <Avatar name={d.name} />
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/donors/${encodeURIComponent(d.donor_id)}`}
                                  className="-my-2.5 inline-flex min-h-11 items-center font-semibold whitespace-nowrap text-ink underline-offset-4 hover:underline"
                                >
                                  {d.name || d.donor_id}
                                </Link>
                              </div>
                            </div>
                          </td>
                          <td className={cn(td, "font-medium whitespace-nowrap text-ink tabular-nums")}>{d.donor_id}</td>
                          <td className={cn(td, "whitespace-nowrap")}>
                            {d.mobile || "—"}
                            {d.mobile && (d.accounts_on_mobile ?? 1) > 1 ? (
                              <button
                                type="button"
                                onClick={() => setQuery({ ...Object.fromEntries(FILTERS.map((k) => [k, ""])), q: d.mobile ?? "", page: 1 })}
                                className="-my-2 block min-h-11 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
                                title="List every Donor ID with this mobile"
                              >
                                {d.accounts_on_mobile} Donor IDs
                              </button>
                            ) : null}
                          </td>
                          <td className={cn(td, "whitespace-nowrap")}>
                            {d.pan_no ? <span className="tabular-nums">{d.pan_no}</span> : d.pan_needed ? <PanNeeded /> : <span className="text-ink-muted">—</span>}
                          </td>
                          <td className={td}>
                            <PanTypeBadge type={typeOf(d)} />
                          </td>
                          <td className={cn(td, "max-w-56 text-sm text-ink-soft")} title={d.address ?? undefined}>
                            <span className="line-clamp-2">{placeOf(d.address) || "—"}</span>
                          </td>
                          <td className={cn(td, "whitespace-nowrap")}>{shortDate(d.registered_on)}</td>
                          <td className={cn(tdNum, "font-semibold text-ink")}>{d.fy_total ? rupees(d.fy_total) : "—"}</td>
                          <td className={tdNum}>
                            {d.total ? rupees(d.total) : "—"}
                            {d.donations ? <span className="block text-sm text-ink-muted">{d.donations} paid</span> : null}
                          </td>
                          <td className={cn(td, "pr-6 whitespace-nowrap")}>{shortDate(d.last_donation)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </div>
            </>
          ) : (
            <EmptyState icon={UsersRound} title="No donors match these filters">
              Try fewer filters, or a different search.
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
    </>
  );
}

function PanNeeded() {
  return <span className="inline-flex rounded-full bg-crimson/[0.08] px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap text-crimson-deep">PAN needed</span>;
}

function Toolbar({ filters, types, onApply }: { filters: Filters; types?: DonorsData["types"]; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  const moreInUse = MORE.filter((k) => filters[k]).length;
  const [showMore, setShowMore] = useState(moreInUse > 0);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(draft);
  };

  return (
    <form onSubmit={submit} aria-label="Filter donors" className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="PAN"
          value={filters.pan}
          options={[
            { value: "", label: "All" },
            { value: "on_file", label: "PAN on file" },
            { value: "missing", label: "No PAN" },
            { value: "needed", label: `PAN needed (${rupees(PAN_REQUIRED_FROM)}+)` },
          ]}
          onChange={(pan) => onApply({ ...filters, pan })}
        />
        {/* Absent from an API without the types: then the filter would do nothing. */}
        {types || filters.type ? (
          <Segmented<PanGroup | "">
            label="Type"
            value={filters.type as PanGroup | ""}
            options={[
              { value: "", label: "Any type" },
              ...(["individual", "non_individual", "check"] as const).map((g) => ({
                value: g,
                label: types ? `${PAN_GROUP_LABEL[g]} (${types[g].toLocaleString("en-IN")})` : PAN_GROUP_LABEL[g],
              })),
            ]}
            onChange={(type) => onApply({ ...filters, type })}
          />
        ) : null}
        <div className="flex min-w-64 flex-1 gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input type="search" className={`${control} pl-9`} placeholder="Name, ID, mobile or PAN" value={draft.q} onChange={set("q")} />
          </label>
          <Button type="submit" size="sm" aria-label="Search">
            <Search aria-hidden className="sm:hidden" />
            <span className="max-sm:sr-only">Search</span>
          </Button>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setShowMore((s) => !s)} aria-expanded={showMore} aria-controls="donor-filters">
          <SlidersHorizontal aria-hidden />
          Filters
          {moreInUse ? <span className="grid size-5 place-items-center rounded-full bg-ink text-xs text-white">{moreInUse}</span> : null}
        </Button>
      </div>
      {showMore ? (
        <div id="donor-filters" className="mt-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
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
        [
          "Donor ID",
          "Name",
          "Mobile",
          "Donor IDs on this mobile",
          "Email",
          "PAN",
          "Type",
          "PAN needed",
          "Address",
          "Registered",
          "Paid donations",
          "Total (Rs.)",
          "This financial year (Rs.)",
          "Last gift",
        ],
        all.rows.map((d) => [
          d.donor_id,
          d.name,
          d.mobile,
          d.accounts_on_mobile ?? "",
          d.email,
          d.pan_no,
          typeOf(d).label,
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
