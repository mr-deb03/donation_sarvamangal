/**
 * The admin pages' API calls (sarvam_donation_management → /donation_admin/api/v1/…). The username
 * and password are checked by the API against its own .env; this app never holds them. Signing in
 * gives a token for 8 hours, kept in this tab only (sessionStorage) and sent as "Authorization: Bearer".
 */
import { ApiError, apiRequest } from "@/lib/api";

const STORE = "sarvamangal-admin-session";

export interface AdminSession {
  token: string;
  expires_at: string;
  username: string;
}

export function getSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(STORE);
    if (!raw) return null;
    const s = JSON.parse(raw) as AdminSession;
    if (!s?.token || !(Date.parse(s.expires_at) > Date.now())) {
      sessionStorage.removeItem(STORE);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function saveSession(s: AdminSession | null) {
  try {
    if (s) sessionStorage.setItem(STORE, JSON.stringify(s));
    else sessionStorage.removeItem(STORE);
  } catch {
    // Private mode without storage: the session lasts until the page reloads.
  }
}

export const clearSession = () => saveSession(null);

/** Thrown when there's no valid sign-in (none, expired, or the password was changed). */
export class SignedOutError extends Error {
  constructor() {
    super("signed out");
    this.name = "SignedOutError";
  }
}

export async function signIn(username: string, password: string): Promise<AdminSession> {
  const s = await apiRequest<AdminSession>("/donation_admin/api/v1/login/", {
    method: "POST",
    body: { username, password },
    timeoutMs: 20_000,
  });
  saveSession(s);
  return s;
}

async function adminCall<T>(
  path: string,
  opts: { query?: Record<string, string>; method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal } = {},
) {
  const s = getSession();
  if (!s) throw new SignedOutError();
  try {
    return await apiRequest<T>(`/donation_admin/api/v1${path}`, {
      ...opts,
      body: opts.method === "POST" ? (opts.body ?? {}) : undefined,
      headers: { Authorization: `Bearer ${s.token}` },
      timeoutMs: 30_000,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearSession();
      throw new SignedOutError();
    }
    throw err;
  }
}

/** Only the filters that are set — so the URL and the request stay short. */
const clean = (q: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(q).filter((e): e is [string, string] => !!e[1]));

/* ------------------------------------------------------------------ shapes */

export interface Money {
  count: number;
  amount: number;
}

/** What kind of donor a PAN says (src/lib/pan.ts — the API works it out the same way). */
export interface PanType {
  group: "individual" | "non_individual" | "check";
  /** "Individual", "Company", "Firm / LLP", "Trust"…, or "No PAN" / "PAN to check". */
  label: string;
}

/** Money with the first and last payment date of the payments in it (null when there are none). */
export interface DatedMoney extends Money {
  first_date: string | null;
  last_date: string | null;
}

export interface Summary {
  from: string;
  to: string;
  financial_year: { start: string; end: string };
  pan_required_from: number;
  donations: { success: Money; pending: Money; failed: Money };
  by_cause: (Money & { cause: string })[];
  by_month: (Money & { month: string })[];
  donors: { donors: number; new_donors: number; with_pan: number };
  attention: {
    donors_needing_pan: number;
    payments_pending_over_30_min: Money;
    registrations_waiting: { count: number; oldest_minutes: number };
  };
  causes: string[];
  /** Online + the old panel's receipts that aren't for an online payment (APIs from Dec 2026; absent before). */
  received?: Money;
  /** The old admin panel's receipts (donations table) in the period, set against the online donations. */
  receipts?: Tally;
}

/** See sarvam_donation_management/src/donation_admin/admin_tally.js. */
export interface Tally {
  /**
   * How the period's receipts were chosen: a whole financial year by the receipt sheet's FIN. YEAR (the trust's
   * books), any other period by receipt date.
   */
  by: "financial_year" | "receipt_date";
  /** Every old-panel receipt in the period. */
  all: Money;
  /** Of those, receipts for an online payment: not counted again. */
  for_online: Money & { by_reference: number; by_donor_amount_date: number; duplicates: number };
  /** The rest (cash, cheque, bank transfer…): added to the online total. */
  other: Money;
  by_mode: (Money & { mode: string })[];
  by_purpose: (Money & { purpose: string })[];
  by_month: (Money & { month: string })[];
  /**
   * The period's paid online donations. A whole financial year: those receipted in it (FIN. YEAR), and those not
   * receipted yet that were paid in it — or, once that year has ended, in the current year. So a finished year
   * matches its receipts and a payment counts in one year only. Any other period: those paid in it. With the
   * payments counted in another year than paid. Absent from APIs before this rule (Dec 2026).
   */
  /** Each part below is absent from an API older than it (or still running old code just after a deploy). */
  online?: Money & {
    /** Paid in the period (by payment date). paid − the two "not counted here" + the two "counted here" = counted. */
    paid?: Money;
    /** Of `paid`: bank transfers and cheques entered in this app's admin (Dec 2026); the rest came through Easebuzz. */
    paid_entered_by_admin?: Money;
    /** Counted here: receipted in this year, paid in another. */
    paid_in_other_years?: DatedMoney;
    /** Counted here (the current year): paid in an ended year, not receipted yet. */
    not_receipted_from_earlier_years?: DatedMoney;
    /** Not counted here: paid in this year, receipted in another. */
    receipted_in_other_years?: DatedMoney;
    /** Not counted here (an ended year): paid in it, not receipted yet, so counted in the current year. */
    not_receipted_moved_to_current_year?: DatedMoney;
  };
}

export type PaymentStatus = "success" | "pending" | "failed";

export interface DonationRow {
  id: number;
  donor_id: string;
  donor_name: string | null;
  mobile: string | null;
  date: string;
  amount: number;
  status: PaymentStatus;
  cause: string;
  mode: string | null;
  txn_id: string | null;
  easebuzz_id: string | null;
  pan_given: string | null;
  order_id: string | null;
  /** "admin": a bank transfer or cheque entered here (its UTR / cheque no. in easebuzz_id). Absent from older APIs. */
  source?: "online" | "admin";
  /** The admin's note on such an entry. */
  remarks?: string | null;
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface DonationsPage extends Page<DonationRow> {
  totals: { count: number; amount: number; success_amount: number };
  causes: string[];
}

export interface DonorRow {
  donor_id: string;
  name: string | null;
  mobile: string | null;
  email: string | null;
  pan_no: string | null;
  address: string | null;
  registered_on: string | null;
  donations: number;
  total: number;
  fy_total: number;
  last_donation: string | null;
  pan_needed: boolean;
  /** By the PAN's 4th letter. Absent from older APIs. */
  pan_type?: PanType;
  /** Donor IDs with this mobile number, this one included. */
  accounts_on_mobile?: number;
}

export interface DonorsPage extends Page<DonorRow> {
  financial_year: { start: string; end: string };
  pan_required_from: number;
  /** How many donors of each kind match the other filters (the type filter aside). */
  types?: Record<PanType["group"], number>;
}

export interface DonorDetail {
  donor: {
    donor_id: string;
    name: string | null;
    first_name: string | null;
    middle_name: string | null;
    last_name: string | null;
    mobile: string | null;
    mobile2: string | null;
    email: string | null;
    pan_no: string | null;
    address: string | null;
    registered_on: string | null;
    pan_type?: PanType;
  };
  /** The other Donor IDs with this mobile number (a person and their proprietorship, a family, a firm…). */
  other_accounts?: { donor_id: string; name: string | null; pan_type: PanType; same_pan: boolean }[];
  donations: Omit<DonationRow, "donor_id" | "donor_name" | "mobile">[];
  receipts: {
    id: number;
    receipt_no: string | null;
    receipt_date: string | null;
    amount: number;
    purpose: string | null;
    mode_of_payment: string | null;
    transaction_no: string | null;
    financial_year: string | null;
    event_name: string | null;
  }[];
  totals: { online_total: number; online_count: number; fy_total: number; receipts_total: number };
  financial_year: { start: string; end: string };
  pan_needed: boolean;
  pan_required_from: number;
}

export interface CheckResult {
  status: PaymentStatus;
  results: { order_id: string; outcome: string }[];
}

/* ------------------------------------------------------------------ calls */

export const getSummary = (q: { from?: string; to?: string }, signal?: AbortSignal) =>
  adminCall<Summary>("/summary/", { query: clean(q), signal });

export const getDonations = (q: Record<string, string | undefined>, signal?: AbortSignal) =>
  adminCall<DonationsPage>("/donations/", { query: clean(q), signal });

export const getDonors = (q: Record<string, string | undefined>, signal?: AbortSignal) =>
  adminCall<DonorsPage>("/donors/", { query: clean(q), signal });

export const getDonor = (donorId: string, signal?: AbortSignal) =>
  adminCall<DonorDetail>(`/donors/${encodeURIComponent(donorId)}/`, { signal });

export const checkDonation = (id: number) => adminCall<CheckResult>(`/donations/${id}/check/`, { method: "POST" });

export interface RecordDonationInput {
  donor_id: string;
  amount: number;
  /** YYYY-MM-DD, the day the money was received. */
  date: string;
  mode: "bank_transfer" | "cheque";
  /** UTR / bank reference, or cheque no. */
  reference: string;
  purpose_of_donation: string;
  pan_no?: string;
  note?: string;
  /** Record it even though the old admin panel has a receipt with this reference (ALREADY_RECEIPTED). */
  allow_receipted?: boolean;
}

export interface RecordedDonation {
  id: number;
  donor_id: string;
  date: string;
  amount: number;
  cause: string;
  mode: "bank_transfer" | "cheque";
  reference: string;
  /** No PAN on file, and the donor's gifts in that financial year now reach the threshold. */
  pan_needed: boolean;
  financial_year: string;
  fy_total: number;
}

/** A donation paid straight to the bank or by cheque (API: admin_record_donation.js). */
export const recordDonation = (input: RecordDonationInput) =>
  adminCall<RecordedDonation>("/donations/", { method: "POST", body: input });

/** Cancels a bank transfer or cheque entered here by mistake (never an online one). */
export const cancelDonation = (id: number) => adminCall<{ id: number }>(`/donations/${id}/cancel/`, { method: "POST" });
