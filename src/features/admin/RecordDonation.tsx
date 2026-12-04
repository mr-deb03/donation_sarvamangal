/**
 * "Record a donation": money paid straight to the trust's bank account (NEFT, RTGS, IMPS, UPI) or by
 * cheque, entered by the admin (owner's call, 4 Dec 2026). The API (admin_record_donation.js) saves it as a
 * paid donation in this app, so it has the trust's ONL- receipt, counts in the donor's year for the PAN rule,
 * and in the dashboard — once, even if the old admin panel also receipts it with the same UTR / cheque no.
 */
import { Building2, CircleCheck, Search, UserRound } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { cleanAmount, paymentModeLabel } from "@/lib/format";
import { panType } from "@/lib/pan";
import { CAUSES, causeLabel, PAN_REQUIRED_FROM } from "@/lib/reference";
import { cleanPan, panError } from "@/lib/validation";

import { describe, financialYearOf, indiaToday, mobileDigits, rupees, shortDate, useAdmin } from "./admin-utils";
import { getDonors, recordDonation, SignedOutError, type DonorRow, type RecordDonationInput, type RecordedDonation } from "./adminApi";
import { ReceiptButton } from "./DonationsPage";
import { Avatar, Drawer, Segmented } from "./ui";

/** The donor, when the drawer is opened from their page. */
export interface RecordFor {
  donor_id: string;
  name: string | null;
  mobile: string | null;
  pan_no: string | null;
  /** Their paid donations this financial year (for the PAN hint). */
  fy_total?: number;
}

type Mode = RecordDonationInput["mode"];
type Field = "donor" | "amount" | "date" | "reference" | "pan" | "note";

/** The earliest date the API accepts: the first financial year in the receipt sheets (2023-24). */
const EARLIEST = "2023-04-01";
const REFERENCE_RE = /^[A-Z0-9/-]{4,30}$/;

export function RecordDonationDrawer({
  open,
  onClose,
  donor,
  onRecorded,
}: {
  open: boolean;
  onClose: () => void;
  donor?: RecordFor;
  /** After each donation recorded, so the page can reload. */
  onRecorded: () => void;
}) {
  return (
    <Drawer title="Record a donation" open={open} onClose={onClose}>
      {/* Mounted only while open: every opening starts afresh. */}
      <RecordForm donor={donor} onRecorded={onRecorded} />
    </Drawer>
  );
}

const asRecordFor = (d: DonorRow): RecordFor => ({ donor_id: d.donor_id, name: d.name, mobile: d.mobile, pan_no: d.pan_no, fy_total: d.fy_total });

function RecordForm({ donor, onRecorded }: { donor?: RecordFor; onRecorded: () => void }) {
  const { signOut } = useAdmin();
  const today = indiaToday();
  const [who, setWho] = useState<RecordFor | null>(donor ?? null);
  const [mode, setMode] = useState<Mode>("bank_transfer");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [cause, setCause] = useState("General Donation");
  const [pan, setPan] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The API found an old-panel receipt with this reference: its words, to confirm before recording. */
  const [receipted, setReceipted] = useState<string | null>(null);
  const [done, setDone] = useState<(RecordedDonation & { who: RecordFor }) | null>(null);

  const cheque = mode === "cheque";
  const refName = cheque ? "cheque no." : "UTR";
  const cleanRef = reference.replace(/\s+/g, "").toUpperCase();
  const amountValue = Number(amount) || 0;
  // The PAN hint: their gifts this financial year (known for this year only), with this one.
  const fy = financialYearOf();
  const thisYear = date >= fy.start && date <= fy.end;
  const yearTotal = who && thisYear && who.fy_total != null ? who.fy_total + amountValue : null;
  const panLikelyNeeded = yearTotal != null && yearTotal >= PAN_REQUIRED_FROM;

  const clear = (f: Field) => setErrors((e) => ({ ...e, [f]: undefined }));

  function check(): boolean {
    const found: Partial<Record<Field, string>> = {
      donor: who ? undefined : "Choose the donor.",
      amount: Number.isInteger(amountValue) && amountValue >= 1 && amountValue <= 99_99_999 ? undefined : "Enter the amount in whole rupees.",
      date: !date ? "Enter the date it was received." : date > today ? "The date can't be in the future." : date < EARLIEST ? "The date can't be before 1 April 2023." : undefined,
      reference: REFERENCE_RE.test(cleanRef) ? undefined : `Enter the ${refName}: 4 to 30 letters and digits.`,
      pan: pan ? panError(pan) || undefined : undefined,
      note: note.length > 200 ? "Keep the note to 200 characters." : undefined,
    };
    setErrors(found);
    const first = (Object.keys(found) as Field[]).find((k) => found[k]);
    if (first) document.getElementById(`rec-${first}`)?.focus();
    return !first;
  }

  async function submit(e?: FormEvent, allowReceipted = false) {
    e?.preventDefault();
    if (busy || !check() || !who) return;
    setBusy(true);
    setError(null);
    if (!allowReceipted) setReceipted(null);
    try {
      const saved = await recordDonation({
        donor_id: who.donor_id,
        amount: amountValue,
        date,
        mode,
        reference: cleanRef,
        purpose_of_donation: cause,
        ...(pan && !who.pan_no ? { pan_no: pan } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(allowReceipted ? { allow_receipted: true } : {}),
      });
      setDone({ ...saved, who });
      setReceipted(null);
      onRecorded();
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      const code = err instanceof ApiError ? err.code : "";
      const field: Field | null =
        code === "DUPLICATE_REFERENCE" || code === "INVALID_REFERENCE"
          ? "reference"
          : code === "INVALID_AMOUNT"
            ? "amount"
            : code === "INVALID_DATE"
              ? "date"
              : /PAN/.test(code)
                ? "pan"
                : code === "DONOR_NOT_FOUND" || code === "INVALID_DONOR_ID"
                  ? "donor"
                  : null;
      if (code === "ALREADY_RECEIPTED") setReceipted(describe(err));
      else if (field) setErrors({ [field]: describe(err) });
      else setError(describe(err));
    } finally {
      setBusy(false);
    }
  }

  function another() {
    setDone(null);
    setReference("");
    setAmount("");
    setPan("");
    setNote("");
    setErrors({});
    if (!donor) setWho(null);
  }

  if (done) {
    const name = done.who.name || done.donor_id;
    return (
      <div className="space-y-4">
        <Alert tone="success" title={`Recorded: donation no. ${done.id}`}>
          {rupees(done.amount)} from {name} ({done.donor_id}) by {paymentModeLabel(done.mode).toLowerCase()}, {done.mode === "cheque" ? "cheque no." : "UTR"}{" "}
          <b className="tabular-nums">{done.reference}</b>, received {shortDate(done.date)}, for {causeLabel(done.cause)}.
        </Alert>
        {done.pan_needed ? (
          <Alert tone="warning" title="PAN needed">
            Their donations in {done.financial_year.replace("-", "–")} come to {rupees(done.fy_total)} — {rupees(PAN_REQUIRED_FROM)} or more — and
            there's no PAN on file. They'll be asked for it with their next online donation.
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-start gap-3">
          <ReceiptButton
            d={{
              id: done.id,
              donor_id: done.donor_id,
              donor_name: done.who.name,
              mobile: done.who.mobile,
              date: done.date,
              amount: done.amount,
              status: "success",
              cause: done.cause,
              mode: done.mode,
              txn_id: null,
              easebuzz_id: done.reference,
              pan_given: null,
              order_id: null,
              source: "admin",
            }}
            label="Download receipt"
            className="mt-0"
          />
          <Button variant="secondary" size="sm" onClick={another}>
            Record another
          </Button>
          <Link
            to={`/admin/donors/${encodeURIComponent(done.donor_id)}`}
            className="inline-flex min-h-11 items-center px-2 text-[0.95rem] font-semibold text-ink underline-offset-4 hover:underline"
          >
            View donor
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="text-sm text-ink-muted">
        For money paid straight to the trust's bank account or by cheque. It's saved as a paid donation, with the trust's 80G
        receipt, and counts in the dashboard.
      </p>

      <DonorChooser who={who} locked={!!donor} error={errors.donor} onChoose={(d) => (setWho(d), clear("donor"), clear("pan"))} />

      <div>
        <p className="mb-1.5 text-[0.95rem] font-medium text-ink">Paid by</p>
        <Segmented<Mode>
          label="Paid by"
          value={mode}
          options={[
            { value: "bank_transfer", label: "Bank transfer / UPI" },
            { value: "cheque", label: "Cheque" },
          ]}
          onChange={(m) => (setMode(m), clear("reference"), setReceipted(null))}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <TextField
          id="rec-reference"
          label={cheque ? "Cheque no." : "UTR / reference no."}
          required
          wrapperClassName="col-span-2"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          className="tabular-nums"
          hint={cheque ? undefined : "From the bank statement: the UTR of the NEFT, RTGS or IMPS, or the UPI reference."}
          value={reference}
          onChange={(e) => (setReference(e.target.value), clear("reference"), setReceipted(null))}
          error={errors.reference}
        />
        <TextField
          id="rec-amount"
          label="Amount (₹)"
          required
          inputMode="numeric"
          autoComplete="off"
          className="tabular-nums"
          value={amount}
          onChange={(e) => (setAmount(cleanAmount(e.target.value)), clear("amount"))}
          error={errors.amount}
        />
        <TextField
          id="rec-date"
          type="date"
          label={cheque ? "Date received" : "Date paid"}
          required
          min={EARLIEST}
          max={today}
          value={date}
          onChange={(e) => (setDate(e.target.value), clear("date"))}
          error={errors.date}
        />
        <SelectField id="rec-cause" label="Cause" required wrapperClassName="col-span-2" value={cause} onChange={(e) => setCause(e.target.value)}>
          {CAUSES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectField>
        {who && !who.pan_no ? (
          <TextField
            id="rec-pan"
            label={panLikelyNeeded ? "PAN (needed)" : "PAN (optional)"}
            wrapperClassName="col-span-2"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={10}
            placeholder="ABCDE1234F"
            className="tracking-[0.12em] uppercase tabular-nums"
            hint={
              panLikelyNeeded
                ? `There's no PAN on file, and with this gift their donations this financial year come to ${rupees(yearTotal ?? 0)}.`
                : "There's no PAN on file. Add it if they've given it to you."
            }
            value={pan}
            onChange={(e) => (setPan(cleanPan(e.target.value)), clear("pan"))}
            error={errors.pan}
          />
        ) : null}
        <TextAreaField
          id="rec-note"
          label="Note (optional)"
          rows={2}
          maxLength={200}
          wrapperClassName="col-span-2"
          hint={cheque ? "The cheque's bank and date, for instance." : "Anything that helps find it on the statement later."}
          value={note}
          onChange={(e) => (setNote(e.target.value), clear("note"))}
          error={errors.note}
        />
      </div>

      {receipted ? (
        <Alert tone="warning" role="alert" title="Already receipted in the old admin panel?">
          <p>{receipted}</p>
          <p className="mt-1">
            If it's the same payment, it's on record already — the donor would get two receipts. Record it here too only if it's a
            different payment.
          </p>
          <Button variant="secondary" size="sm" className="mt-3" loading={busy} onClick={() => submit(undefined, true)}>
            Record it anyway
          </Button>
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" role="alert">
          {error}
        </Alert>
      ) : null}

      <Button type="submit" className="w-full" loading={busy && !receipted}>
        Record donation
      </Button>
    </form>
  );
}

/** The donor: fixed (opened from their page), or found by name, Donor ID, mobile or PAN. */
function DonorChooser({
  who,
  locked,
  error,
  onChoose,
}: {
  who: RecordFor | null;
  locked: boolean;
  error?: string;
  onChoose: (d: RecordFor | null) => void;
}) {
  const { signOut } = useAdmin();
  const [text, setText] = useState("");
  const [results, setResults] = useState<DonorRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function search() {
    const q = text.trim();
    if (!q) return;
    setBusy(true);
    setSearchError(null);
    try {
      setResults((await getDonors({ q, page_size: "25" })).rows);
    } catch (err) {
      if (err instanceof SignedOutError) return signOut(true);
      setSearchError(describe(err));
    } finally {
      setBusy(false);
    }
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      search();
    }
  };

  if (who) {
    const mobile = mobileDigits(who.mobile);
    return (
      <div>
        <p className="mb-1.5 text-[0.95rem] font-medium text-ink">Donor</p>
        <div className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-line">
          <Avatar name={who.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink">{who.name || who.donor_id}</span>
            <span className="block truncate text-sm text-ink-muted">
              <span className="tabular-nums">{who.donor_id}</span>
              {mobile ? ` · ${mobile}` : ""} · {panType(who.pan_no).label}
              {who.pan_no ? ` · PAN ${who.pan_no}` : ""}
            </span>
          </span>
          {locked ? null : (
            <Button variant="ghost" size="sm" onClick={() => onChoose(null)}>
              Change
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor="rec-donor" className="mb-1.5 block text-[0.95rem] font-medium text-ink">
        Donor
        <span className="ml-0.5 text-crimson" aria-hidden>
          *
        </span>
      </label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            id="rec-donor"
            type="search"
            className={cn(
              "min-h-11 w-full rounded-xl border bg-white pr-3 pl-9 text-ink",
              error ? "border-crimson ring-1 ring-crimson" : "border-ink/20",
            )}
            placeholder="Name, Donor ID, mobile or PAN"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "rec-donor-error" : "rec-donor-hint"}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={search} loading={busy}>
          Find
        </Button>
      </div>
      {error ? (
        <p id="rec-donor-error" className="mt-1.5 text-sm font-medium text-crimson">
          {error}
        </p>
      ) : (
        <p id="rec-donor-hint" className="mt-1.5 text-sm text-ink-muted">
          A number with several Donor IDs (a person and their firm, a family) lists them all: choose the one that paid.
        </p>
      )}
      {searchError ? (
        <Alert tone="error" role="alert" className="mt-2">
          {searchError}
        </Alert>
      ) : null}
      {results ? (
        results.length ? (
          <ul className="mt-2 divide-y divide-line rounded-2xl ring-1 ring-line" aria-label="Donors found">
            {results.slice(0, 10).map((d) => {
              const type = d.pan_type ?? panType(d.pan_no);
              const Icon = type.group === "non_individual" ? Building2 : UserRound;
              return (
                <li key={d.donor_id}>
                  <button
                    type="button"
                    onClick={() => onChoose(asRecordFor(d))}
                    className="flex min-h-11 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-paper-2"
                  >
                    <Icon className="size-4 shrink-0 text-ink-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{d.name || d.donor_id}</span>
                      <span className="block truncate text-sm text-ink-muted">
                        <span className="tabular-nums">{d.donor_id}</span>
                        {d.mobile ? ` · ${d.mobile}` : ""} · {type.label}
                      </span>
                    </span>
                    <CircleCheck className="size-4 shrink-0 text-ink-muted/40" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p role="status" className="mt-2 text-sm text-ink-muted">
            No donor found. Someone without a Donor ID needs registering first, in the old admin panel.
          </p>
        )
      ) : null}
    </div>
  );
}
