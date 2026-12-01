/** /admin/donors/:donorId — one donor: their details, online donations and the receipts the trust issued. */
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { paymentModeLabel } from "@/lib/format";
import { causeLabel } from "@/lib/reference";

import { getDonor } from "./adminApi";
import { CheckButton, Refs } from "./DonationsPage";
import { financialYearOf, rupees, shortDate, td, tdNum, th, useAdminData } from "./admin-utils";
import { Card, LoadError, Loading, StatusBadge, TableWrap } from "./ui";

export function DonorPage() {
  const { donorId = "" } = useParams();
  const { data, error, loading, reload } = useAdminData((signal) => getDonor(donorId, signal), donorId);
  const fy = financialYearOf();

  return (
    <>
      <Link to="/admin/donors" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        All donors
      </Link>
      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <div className="mt-2 space-y-6">
          <div>
            <h1 className="text-3xl font-semibold">{data.donor.name || data.donor.donor_id}</h1>
            <p className="mt-1 text-ink-muted">
              Donor ID <b className="text-ink">{data.donor.donor_id}</b> · registered {shortDate(data.donor.registered_on)}
            </p>
          </div>

          {data.pan_needed ? (
            <Alert tone="warning" title="PAN needed">
              Their successful online donations this financial year come to {rupees(data.totals.fy_total)} — {rupees(data.pan_required_from)} or
              more — and there's no PAN on file. They'll be asked for it with their next donation.
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Details">
              <dl className="space-y-3 text-[0.95rem]">
                <Detail label="Mobile" value={[data.donor.mobile, data.donor.mobile2].filter(Boolean).join(", ")} />
                <Detail label="Email" value={data.donor.email} />
                <Detail label="PAN" value={data.donor.pan_no} />
                <Detail label="Address" value={data.donor.address} />
              </dl>
            </Card>
            <div className="grid grid-cols-2 gap-3 self-start lg:col-span-2 lg:grid-cols-3">
              <Figure label={`This financial year (${fy.label})`} value={rupees(data.totals.fy_total)} />
              <Figure label="All online donations" value={rupees(data.totals.online_total)} note={`${data.totals.online_count} paid`} />
              <Figure label="Receipts issued" value={rupees(data.totals.receipts_total)} note={`${data.receipts.length} receipt${data.receipts.length === 1 ? "" : "s"}`} />
            </div>
          </div>

          <Card title="Online donations">
            {data.donations.length ? (
              <TableWrap busy={loading}>
                <table className="min-w-full text-[0.95rem]">
                  <caption className="sr-only">Online donations</caption>
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Date</th>
                      <th className={th}>Cause</th>
                      <th className={`${th} text-right`}>Amount</th>
                      <th className={th}>Status</th>
                      <th className={th}>Payment</th>
                      <th className={th}>References</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.donations.map((d) => (
                      <tr key={d.id} className="border-b border-line/70 last:border-0">
                        <td className={`${td} whitespace-nowrap`}>{shortDate(d.date)}</td>
                        <td className={td}>{causeLabel(d.cause)}</td>
                        <td className={tdNum}>{rupees(d.amount)}</td>
                        <td className={td}>
                          <StatusBadge status={d.status} />
                          {d.status === "pending" ? <CheckButton id={d.id} onChanged={reload} /> : null}
                        </td>
                        <td className={`${td} text-sm`}>
                          {d.mode ? paymentModeLabel(d.mode) : <span className="text-ink-muted">—</span>}
                          {d.pan_given ? <span className="block text-ink-muted">PAN {d.pan_given}</span> : null}
                        </td>
                        <td className={`${td} text-sm text-ink-muted`}>
                          <Refs d={d} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="py-6 text-ink-muted">No online donations yet.</p>
            )}
          </Card>

          <Card title="Receipts issued">
            {data.receipts.length ? (
              <TableWrap>
                <table className="min-w-full text-[0.95rem]">
                  <caption className="sr-only">Receipts issued</caption>
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Receipt</th>
                      <th className={th}>Date</th>
                      <th className={th}>Purpose</th>
                      <th className={`${th} text-right`}>Amount</th>
                      <th className={th}>Mode</th>
                      <th className={th}>Financial year</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.receipts.map((r) => (
                      <tr key={r.id} className="border-b border-line/70 last:border-0">
                        <td className={`${td} whitespace-nowrap font-semibold text-ink`}>{r.receipt_no || "—"}</td>
                        <td className={`${td} whitespace-nowrap`}>{shortDate(r.receipt_date)}</td>
                        <td className={td}>{r.purpose || "—"}</td>
                        <td className={tdNum}>{rupees(r.amount)}</td>
                        <td className={td}>
                          {r.mode_of_payment || "—"}
                          {r.transaction_no ? <span className="block text-sm text-ink-muted">{r.transaction_no}</span> : null}
                        </td>
                        <td className={td}>{r.financial_year || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="py-6 text-ink-muted">No receipts issued yet. Receipts are made in the trust's admin panel.</p>
            )}
          </Card>
        </div>
      ) : null}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{value || "—"}</dd>
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink">{value}</p>
      {note ? <p className="mt-1 text-sm text-ink-muted">{note}</p> : null}
    </div>
  );
}
