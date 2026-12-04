/**
 * /admin/donors/:donorId — one donor: profile, type (by PAN), the other Donor IDs on their mobile, totals, their
 * donations in this app — online, and bank transfers and cheques entered here ("Record a donation") — each paid
 * one with the trust's receipt (receipt-pdf.ts), and the receipts issued in the old admin panel.
 */
import { ArrowLeft, ChevronRight, HandCoins, Mail, MessageCircle, Phone, Plus, ReceiptText, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { paymentModeLabel } from "@/lib/format";
import { panType } from "@/lib/pan";
import { causeLabel } from "@/lib/reference";

import { enteredHere, financialYearOf, mobileDigits, rupees, shortDate, td, tdNum, th, useAdminData } from "./admin-utils";
import { getDonor, type DonorDetail } from "./adminApi";
import { DonationDrawer, ReceiptButton, type DonationLike } from "./DonationsPage";
import { RecordDonationDrawer } from "./RecordDonation";
import { Avatar, Card, CopyButton, EmptyState, LoadError, Loading, PanTypeBadge, StatTile, StatusBadge, TableWrap } from "./ui";

const action = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.95rem] font-semibold ring-1 ring-ink/15 ring-inset text-ink hover:bg-paper-2";

export function DonorPage() {
  const { donorId = "" } = useParams();
  const { data, error, loading, reload } = useAdminData((signal) => getDonor(donorId, signal), donorId);
  const fy = financialYearOf();
  const [tab, setTab] = useState<"donations" | "receipts">("donations");
  const [open, setOpen] = useState<DonationLike | null>(null);
  const [recording, setRecording] = useState(false);

  return (
    <>
      <Link to="/admin/donors" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        All donors
      </Link>
      {error ? <LoadError error={error} onRetry={reload} /> : null}
      {!data && loading ? <Loading /> : null}
      {data ? (
        <div className="mt-3 space-y-6">
          <Profile data={data} onRecord={() => setRecording(true)} />

          {data.pan_needed ? (
            <Alert tone="warning" title="PAN needed">
              Their paid donations in this app this financial year come to {rupees(data.totals.fy_total)} — {rupees(data.pan_required_from)} or
              more — and there's no PAN on file. They'll be asked for it with their next donation.
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            <StatTile icon={HandCoins} tone="success" label={`This financial year (${fy.label})`} value={rupees(data.totals.fy_total)} />
            <StatTile icon={Wallet} label="All donations in this app" value={rupees(data.totals.online_total)} note={`${data.totals.online_count} paid`} />
            <StatTile
              icon={ReceiptText}
              label="Receipts issued"
              value={rupees(data.totals.receipts_total)}
              note={`${data.receipts.length} receipt${data.receipts.length === 1 ? "" : "s"}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 self-start">
              <Card title="Details">
                <dl className="space-y-3 text-[0.95rem]">
                  <Detail label="Mobile" value={[data.donor.mobile, data.donor.mobile2].filter(Boolean).join(", ")} />
                  <Detail label="Email" value={data.donor.email} />
                  <Detail label="PAN" value={data.donor.pan_no} copy="PAN" />
                  <div>
                    <dt className="text-sm font-semibold text-ink-muted">Type</dt>
                    <dd className="mt-1">
                      <PanTypeBadge type={data.donor.pan_type ?? panType(data.donor.pan_no)} />
                    </dd>
                  </div>
                  <Detail label="Address" value={data.donor.address} />
                </dl>
              </Card>
              {data.other_accounts?.length ? <OtherAccounts accounts={data.other_accounts} /> : null}
            </div>

            <Card className="lg:col-span-2" flush>
              <div role="tablist" aria-label="Donor's records" className="flex gap-1 border-b border-line px-3 pt-3 sm:px-4">
                {(
                  [
                    ["donations", `Donations (${data.donations.length})`],
                    ["receipts", `Old panel receipts (${data.receipts.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls={`panel-${id}`}
                    onClick={() => setTab(id)}
                    className={cn(
                      "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 font-semibold transition-colors",
                      tab === id ? "border-crimson text-ink" : "border-transparent text-ink-muted hover:text-ink",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                {tab === "donations" ? (
                  data.donations.length ? (
                    <TableWrap busy={loading}>
                      <table className="min-w-full text-[0.95rem]">
                        <caption className="sr-only">Donations in this app</caption>
                        <thead className="bg-paper-2/70">
                          <tr className="border-b border-line">
                            <th className={cn(th, "pl-6")}>Date</th>
                            <th className={th}>Cause</th>
                            <th className={`${th} text-right`}>Amount</th>
                            <th className={th}>Status</th>
                            <th className={cn(th, "pr-6")}>
                              <span className="sr-only">Details</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.donations.map((d) => {
                            const old = oldPanelReceipt(d, data.receipts);
                            return (
                              <tr key={d.id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-paper-2/60">
                                <td className={cn(td, "pl-6 whitespace-nowrap")}>
                                  {shortDate(d.date)}
                                  <span className="block text-sm text-ink-muted tabular-nums">No. {d.id}</span>
                                </td>
                                <td className={td}>{causeLabel(d.cause)}</td>
                                <td className={tdNum}>
                                  <span className="font-semibold text-ink">{rupees(d.amount)}</span>
                                  {d.mode ? <span className="block text-sm whitespace-nowrap text-ink-muted">{paymentModeLabel(d.mode)}</span> : null}
                                  {enteredHere(d) ? <span className="block text-sm whitespace-nowrap text-ink-muted">Entered here</span> : null}
                                </td>
                                <td className={td}>
                                  <StatusBadge status={d.status} />
                                  {d.status === "success" ? <ReceiptButton d={d} donor={data.donor} className="mt-2" /> : null}
                                  {old ? <p className="mt-1 max-w-48 text-sm text-ink-muted">Also receipted in the old panel: no. {old.receipt_no}</p> : null}
                                </td>
                                <td className={cn(td, "pr-6 text-right")}>
                                  <Button variant="ghost" size="sm" onClick={() => setOpen(d)} aria-label={`Details of donation ${d.id}`}>
                                    Details
                                    <ChevronRight aria-hidden />
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </TableWrap>
                  ) : (
                    <EmptyState icon={HandCoins} title="No donations in this app yet">
                      Paid straight to the bank or by cheque? Record it with “Record a donation”, above.
                    </EmptyState>
                  )
                ) : data.receipts.length ? (
                  <TableWrap>
                    <table className="min-w-full text-[0.95rem]">
                      <caption className="sr-only">Receipts issued</caption>
                      <thead className="bg-paper-2/70">
                        <tr className="border-b border-line">
                          <th className={cn(th, "pl-6")}>Receipt</th>
                          <th className={th}>Date</th>
                          <th className={th}>Purpose</th>
                          <th className={`${th} text-right`}>Amount</th>
                          <th className={th}>Mode</th>
                          <th className={cn(th, "pr-6")}>Financial year</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.receipts.map((r) => (
                          <tr key={r.id} className="border-b border-line/70 last:border-0">
                            <td className={cn(td, "pl-6 font-semibold whitespace-nowrap text-ink")}>{r.receipt_no || "—"}</td>
                            <td className={cn(td, "whitespace-nowrap")}>{shortDate(r.receipt_date)}</td>
                            <td className={td}>{r.purpose || "—"}</td>
                            <td className={cn(tdNum, "font-semibold text-ink")}>{rupees(r.amount)}</td>
                            <td className={td}>
                              {r.mode_of_payment || "—"}
                              {r.transaction_no ? <span className="block text-sm text-ink-muted">{r.transaction_no}</span> : null}
                            </td>
                            <td className={cn(td, "pr-6")}>{r.financial_year || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <EmptyState icon={ReceiptText} title="No receipts from the old panel">
                    Receipts for donations in this app are in the Donations tab: Receipt, next to each paid one.
                  </EmptyState>
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      <DonationDrawer
        d={open ? { ...open, ...data?.donations.find((x) => x.id === open.id) } : null}
        donor={data?.donor}
        onClose={() => setOpen(null)}
        onChanged={reload}
        onCancelled={() => (setOpen(null), reload())}
      />
      {data ? (
        <RecordDonationDrawer
          open={recording}
          onClose={() => setRecording(false)}
          donor={{ ...data.donor, fy_total: data.totals.fy_total }}
          onRecorded={reload}
        />
      ) : null}
    </>
  );
}

/**
 * A receipt the old admin panel issued for this online payment, if its transaction no. is one of the payment's
 * references — so staff can see the donor already has one before giving them a second (ONL-) receipt.
 */
function oldPanelReceipt(d: DonorDetail["donations"][number], receipts: DonorDetail["receipts"]) {
  const refs = [d.easebuzz_id, d.txn_id, d.order_id].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase());
  if (!refs.length) return null;
  return receipts.find((r) => r.receipt_no && r.transaction_no && refs.includes(r.transaction_no.trim().toLowerCase())) ?? null;
}

/** The other Donor IDs with this donor's mobile: a person and their proprietorship, a family, a firm. */
function OtherAccounts({ accounts }: { accounts: NonNullable<DonorDetail["other_accounts"]> }) {
  return (
    <Card title="Other Donor IDs on this mobile" flush>
      <ul className="divide-y divide-line border-t border-line">
        {accounts.map((a) => (
          <li key={a.donor_id}>
            <Link to={`/admin/donors/${encodeURIComponent(a.donor_id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-paper-2 sm:px-6">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{a.name || a.donor_id}</span>
                <span className="block text-sm text-ink-muted">
                  <span className="tabular-nums">{a.donor_id}</span> · {a.pan_type.label}
                  {a.same_pan ? " · same PAN" : ""}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Profile({ data, onRecord }: { data: DonorDetail; onRecord: () => void }) {
  const d = data.donor;
  const mobile = mobileDigits(d.mobile);
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-line sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={d.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.75rem] font-semibold sm:text-3xl">{d.name || d.donor_id}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-ink-muted">
            <span className="inline-flex items-center gap-1">
              Donor ID <b className="text-ink tabular-nums">{d.donor_id}</b>
              <CopyButton value={d.donor_id} label="Donor ID" />
            </span>
            <span aria-hidden>·</span>
            <span>registered {shortDate(d.registered_on)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onRecord}>
            <Plus aria-hidden />
            Record a donation
          </Button>
          {mobile ? (
            <>
              <a href={`tel:+91${mobile}`} className={action}>
                <Phone className="size-4" aria-hidden />
                Call
              </a>
              <a href={`https://wa.me/91${mobile}`} target="_blank" rel="noreferrer" className={action}>
                <MessageCircle className="size-4" aria-hidden />
                WhatsApp
              </a>
            </>
          ) : null}
          {d.email ? (
            <a href={`mailto:${d.email}`} className={action}>
              <Mail className="size-4" aria-hidden />
              Email
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Detail({ label, value, copy }: { label: string; value: string | null | undefined; copy?: string }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1 break-words text-ink">
        <span className="min-w-0">{value || "—"}</span>
        {value && copy ? <CopyButton value={value} label={copy} /> : null}
      </dd>
    </div>
  );
}
