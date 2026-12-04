/**
 * `npm run dev:mock` — the admin endpoints (/donation_admin/api/v1/…) over the demo API's in-memory
 * data, with the same shapes as sarvam_donation_management/src/donation_admin/*.js. Demo sign-in:
 * admin / demo-admin-1 (the real API reads its own .env). Dev server only; never in a build.
 */
import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";

import { panType } from "../src/lib/pan";

export interface MockDonor {
  donorId: string;
  name: string;
  mobile: string;
  pan: string | null;
  address: string;
  createdAt?: string;
}
export interface MockDonation {
  id: number;
  donorId: string;
  amount: number;
  cause: string;
  date: string;
  status: "pending" | "success" | "failed";
  pan: string | null;
  mode?: string;
  easepayid?: string;
  createdAt?: string;
  /** "admin": a bank transfer or cheque the admin entered (its UTR / cheque no. in `reference`). */
  source?: "admin";
  reference?: string;
  remarks?: string | null;
}
export interface MockReceipt {
  id: number;
  donorId: string;
  receiptNo: string;
  date: string;
  amount: number;
  purpose: string;
  mode: string;
  transactionNo?: string;
  financialYear: string;
}
interface Ctx {
  donors: () => MockDonor[];
  donations: () => MockDonation[];
  receipts: MockReceipt[];
  waitingRegistrations: () => { createdAt: number }[];
  panRequiredFrom: number;
  record: (d: Omit<MockDonation, "id">) => number;
  cancel: (id: number) => void;
  panTaken: (pan: string, donor: MockDonor | null, mobile: string) => boolean;
}
type Send = (code: number, data: unknown, errorCode?: string | 0, error?: string | null) => void;

const USER = "admin";
const PASSWORD = "demo-admin-1";
const tokens = new Map<string, number>(); // token → expires at

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
function financialYear() {
  const [y, m] = today().split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return { start: `${start}-04-01`, end: `${start + 1}-03-31` };
}
const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
const causeOf = (d: MockDonation) => d.cause?.trim() || "General Donation";
const sum = (list: { amount: number }[]) => list.reduce((n, x) => n + x.amount, 0);

/**
 * The overview's tally, as the API's admin_tally.js works it out: a receipt is for an online payment if
 * its transaction no. is one of the payment's references, or (not cash or cheque) it's the same donor and
 * amount from 2 days before to 31 days after. The rest are added to the online total.
 */
function tally(
  receipts: MockReceipt[],
  paid: MockDonation[],
  row: (d: MockDonation) => { txn_id: string | null; easebuzz_id: string | null; order_id: string | null },
  from: string,
  to: string,
) {
  const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s+/g, "");
  const days = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86_400_000;
  const used = new Set<number>();
  const matched = new Map<number, "reference" | "donor_amount_date">();
  let duplicates = 0;
  for (const r of receipts) {
    const o = r.transactionNo
      ? paid.find((d) => [row(d).txn_id, row(d).easebuzz_id, row(d).order_id].some((x) => norm(x).length >= 6 && norm(x) === norm(r.transactionNo)))
      : undefined;
    if (!o) continue;
    if (used.has(o.id)) duplicates++;
    used.add(o.id);
    matched.set(r.id, "reference");
  }
  for (const r of receipts) {
    if (matched.has(r.id) || /cash|cheque|chq|\bdd\b/i.test(r.mode)) continue;
    const o = paid
      .filter((d) => !used.has(d.id) && d.donorId === r.donorId && Math.abs(d.amount - r.amount) < 0.5 && days(r.date, d.date) >= -2 && days(r.date, d.date) <= 31)
      .sort((a, b) => Math.abs(days(r.date, a.date)) - Math.abs(days(r.date, b.date)))[0];
    if (!o) continue;
    used.add(o.id);
    matched.set(r.id, "donor_amount_date");
  }
  const forOnline = receipts.filter((r) => matched.has(r.id));
  const other = receipts.filter((r) => !matched.has(r.id));
  const group = <K extends string>(key: K, pick: (r: MockReceipt) => string) => {
    const map = new Map<string, { count: number; amount: number; label: string }>();
    for (const r of other) {
      const label = pick(r);
      const g = map.get(label.toLowerCase()) ?? { count: 0, amount: 0, label };
      g.count += 1;
      g.amount += r.amount;
      map.set(label.toLowerCase(), g);
    }
    return [...map.values()].map(({ label, ...g }) => ({ [key]: label, ...g }) as Record<K, string> & { count: number; amount: number });
  };
  return {
    all: { count: receipts.length, amount: sum(receipts) },
    for_online: {
      count: forOnline.length,
      amount: sum(forOnline),
      by_reference: [...matched.values()].filter((m) => m === "reference").length,
      by_donor_amount_date: [...matched.values()].filter((m) => m === "donor_amount_date").length,
      duplicates,
    },
    other: { count: other.length, amount: sum(other) },
    by_mode: group("mode", (r) => r.mode || "Not given").sort((a, b) => b.amount - a.amount),
    by_purpose: group("purpose", (r) => r.purpose || "General Donation").sort((a, b) => b.amount - a.amount),
    // A receipt dated outside the period counts in its first or last month.
    by_month: group("month", (r) => (r.date.slice(0, 7) < from.slice(0, 7) ? from.slice(0, 7) : r.date.slice(0, 7) > to.slice(0, 7) ? to.slice(0, 7) : r.date.slice(0, 7))).sort((a, b) =>
      a.month.localeCompare(b.month),
    ),
  };
}
const orderId = (d: MockDonation) => `MOCKORD${d.id}`;

function page<T>(rows: T[], q: URLSearchParams) {
  if (q.get("export") === "1") return { rows: rows.slice(0, 5000), page: 1, page_size: 5000 };
  const size = [25, 50, 100].includes(Number(q.get("page_size"))) ? Number(q.get("page_size")) : 25;
  const p = Math.max(1, Number(q.get("page")) || 1);
  return { rows: rows.slice((p - 1) * size, p * size), page: p, page_size: size };
}
const matches = (text: string, ...values: (string | null | undefined)[]) =>
  values.some((v) => (v ?? "").toLowerCase().includes(text.toLowerCase()));
const mobileMatches = (text: string, mobile: string) =>
  /^[\d\s+()-]+$/.test(text) && text.replace(/\D/g, "").length >= 4 && mobile.replace(/\D/g, "").includes(text.replace(/\D/g, ""));

/** Handles /donation_admin/api/v1/… — false when the path isn't one of them. */
export function handleAdmin(ctx: Ctx, req: IncomingMessage, path: string, url: URL, body: Record<string, unknown>, send: Send): boolean {
  if (!path.startsWith("/donation_admin/api/v1/")) return false;
  const route = path.slice("/donation_admin/api/v1".length);

  if (req.method === "POST" && route === "/login") {
    const ok = String(body.username ?? "").trim().toLowerCase() === USER && String(body.password ?? "") === PASSWORD;
    if (!ok) return send(401, null, "WRONG_LOGIN", "The username or password is wrong"), true;
    const token = randomBytes(24).toString("hex");
    const expires = Date.now() + 8 * 3600 * 1000;
    tokens.set(token, expires);
    return send(200, { token, expires_at: new Date(expires).toISOString(), username: USER }), true;
  }

  const auth = String(req.headers.authorization ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!auth || !((tokens.get(auth[1]) ?? 0) > Date.now())) return send(401, null, "NOT_SIGNED_IN", "Please sign in again"), true;

  const q = url.searchParams;
  const fy = financialYear();
  const donors = ctx.donors();
  const donations = ctx.donations();
  const donorOf = (id: string) => donors.find((d) => d.donorId === id);
  const paid = (d: MockDonation) => d.status === "success";
  const fyTotal = (donorId: string) => sum(donations.filter((d) => d.donorId === donorId && paid(d) && d.date >= fy.start && d.date <= fy.end));
  const hasPan = (d: MockDonor) => !!d.pan;
  const panNeeded = (d: MockDonor) => !hasPan(d) && fyTotal(d.donorId) >= ctx.panRequiredFrom;
  const row = (d: MockDonation) => {
    const donor = donorOf(d.donorId);
    return {
      id: d.id,
      donor_id: d.donorId,
      donor_name: donor ? titleCase(donor.name) : null,
      mobile: donor?.mobile ?? null,
      date: d.date,
      amount: d.amount,
      status: d.status,
      cause: causeOf(d),
      mode: d.mode ?? null,
      txn_id: paid(d) ? `MOCK/${d.id}` : null,
      easebuzz_id: d.easepayid ?? d.reference ?? null,
      pan_given: d.pan,
      order_id: d.source === "admin" ? null : orderId(d),
      source: d.source ?? ("online" as const),
      remarks: d.remarks ?? null,
    };
  };

  if (req.method === "GET" && route === "/summary") {
    const from = q.get("from") || fy.start;
    const to = q.get("to") || fy.end;
    if (from > to) return send(400, null, "INVALID_RANGE", "The start date is after the end date"), true;
    const inRange = donations.filter((d) => d.date >= from && d.date <= to);
    const byStatus = (s: MockDonation["status"]) => {
      const list = inRange.filter((d) => d.status === s);
      return { count: list.length, amount: sum(list) };
    };
    const group = (key: (d: MockDonation) => string) => {
      const map = new Map<string, MockDonation[]>();
      for (const d of inRange.filter(paid)) map.set(key(d), [...(map.get(key(d)) ?? []), d]);
      return [...map].map(([k, list]) => ({ k, count: list.length, amount: sum(list) }));
    };
    // A whole financial year by FIN. YEAR, as the API does (admin_tally.js); any other period by receipt date.
    const fyStart = /^(\d{4})-04-01$/.exec(from)?.[1];
    const fyLabel = fyStart && to === `${Number(fyStart) + 1}-03-31` ? `${fyStart}-${String((Number(fyStart) + 1) % 100).padStart(2, "0")}` : null;
    const receipts = {
      by: fyLabel ? ("financial_year" as const) : ("receipt_date" as const),
      ...tally(
        ctx.receipts.filter((r) => (fyLabel ? r.financialYear === fyLabel : r.date >= from && r.date <= to)),
        donations.filter(paid),
        row,
        from,
        to,
      ),
    };
    const online = byStatus("success");
    // The API's tally also counts a whole year's online donations by receipt year; the demo has no such moves.
    const entered = inRange.filter((d) => paid(d) && d.source === "admin");
    Object.assign(receipts, { online: { ...online, paid: online, paid_entered_by_admin: { count: entered.length, amount: sum(entered) } } });
    const stuck = donations.filter((d) => d.status === "pending" && Date.now() - Date.parse(d.createdAt ?? new Date().toISOString()) > 30 * 60_000);
    const waiting = ctx.waitingRegistrations();
    send(200, {
      from,
      to,
      financial_year: fy,
      pan_required_from: ctx.panRequiredFrom,
      donations: { success: online, pending: byStatus("pending"), failed: byStatus("failed") },
      received: { count: online.count + receipts.other.count, amount: online.amount + receipts.other.amount },
      receipts,
      by_cause: group(causeOf).map(({ k, ...r }) => ({ cause: k, ...r })).sort((a, b) => b.amount - a.amount),
      by_month: group((d) => d.date.slice(0, 7)).map(({ k, ...r }) => ({ month: k, ...r })).sort((a, b) => a.month.localeCompare(b.month)),
      donors: {
        donors: donors.length,
        new_donors: donors.filter((d) => (d.createdAt ?? today()).slice(0, 10) >= from && (d.createdAt ?? today()).slice(0, 10) <= to).length,
        with_pan: donors.filter(hasPan).length,
      },
      attention: {
        donors_needing_pan: donors.filter(panNeeded).length,
        payments_pending_over_30_min: { count: stuck.length, amount: sum(stuck) },
        registrations_waiting: {
          count: waiting.length,
          oldest_minutes: waiting.length ? Math.floor((Date.now() - Math.min(...waiting.map((w) => w.createdAt))) / 60_000) : 0,
        },
      },
      causes: [...new Set(donations.map(causeOf))].sort(),
    });
    return true;
  }

  if (req.method === "GET" && route === "/donations") {
    const text = (q.get("q") ?? "").trim();
    let list = donations.filter((d) => {
      const donor = donorOf(d.donorId);
      if (q.get("from") && d.date < q.get("from")!) return false;
      if (q.get("to") && d.date > q.get("to")!) return false;
      if (q.get("status") && d.status !== q.get("status")) return false;
      if (q.get("cause") && causeOf(d).toLowerCase() !== q.get("cause")!.toLowerCase()) return false;
      if (q.get("min") && d.amount < Number(q.get("min"))) return false;
      if (q.get("max") && d.amount > Number(q.get("max"))) return false;
      if (q.get("pan") === "given" && !d.pan) return false;
      if (q.get("pan") === "none" && d.pan) return false;
      if (q.get("source") && (d.source ?? "online") !== q.get("source")) return false;
      if (text && !matches(text, donor?.name, d.donorId, orderId(d), d.easepayid, d.reference, paid(d) ? `MOCK/${d.id}` : "") && !mobileMatches(text, donor?.mobile ?? "")) return false;
      return true;
    });
    const sorts: Record<string, (a: MockDonation, b: MockDonation) => number> = {
      date_asc: (a, b) => a.date.localeCompare(b.date) || a.id - b.id,
      amount_desc: (a, b) => b.amount - a.amount || b.id - a.id,
      amount_asc: (a, b) => a.amount - b.amount || a.id - b.id,
    };
    list = list.sort(sorts[q.get("sort") ?? ""] ?? ((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
    send(200, {
      ...page(list.map(row), q),
      total: list.length,
      totals: { count: list.length, amount: sum(list), success_amount: sum(list.filter(paid)) },
      causes: [...new Set(donations.map(causeOf))].sort(),
    });
    return true;
  }

  // admin_record_donation.js: a bank transfer or cheque, saved as a paid donation.
  if (req.method === "POST" && route === "/donations") {
    const donor = donorOf(String(body.donor_id ?? "").trim().toUpperCase());
    const amount = Number(body.amount);
    const date = String(body.date ?? "");
    const mode = String(body.mode ?? "");
    const reference = String(body.reference ?? "").replace(/\s+/g, "").toUpperCase();
    const pan = String(body.pan_no ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase() || null;
    const refName = mode === "cheque" ? "cheque no." : "UTR";
    if (!donor) return send(404, null, "DONOR_NOT_FOUND", "No donor with this Donor ID"), true;
    if (!Number.isInteger(amount) || amount < 1 || amount > 9999999) return send(400, null, "INVALID_AMOUNT", "Enter the amount in whole rupees"), true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today() || date < "2023-04-01") return send(400, null, "INVALID_DATE", "Enter the date the money was received"), true;
    if (!["bank_transfer", "cheque"].includes(mode)) return send(400, null, "INVALID_MODE", "Choose bank transfer or cheque"), true;
    if (!/^[A-Z0-9/-]{4,30}$/.test(reference)) return send(400, null, "INVALID_REFERENCE", `Enter the ${refName}: 4 to 30 letters and digits`), true;
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return send(400, null, "INVALID_PAN", "PAN must be in the format ABCDE1234F"), true;
    const norm = (x: string | null | undefined) => (x ?? "").toLowerCase().replace(/\s+/g, "");
    const same = donations.find(
      (d) => paid(d) && (mode === "cheque" ? d.mode === "cheque" && d.donorId === donor.donorId && norm(d.reference) === norm(reference) : norm(d.reference ?? d.easepayid) === norm(reference)),
    );
    if (same) return send(409, null, "DUPLICATE_REFERENCE", `Donation no. ${same.id} (Rs. ${same.amount}, ${same.date}) already has this ${refName}. It's recorded already.`), true;
    const receipt = ctx.receipts.find((r) => norm(r.transactionNo) === norm(reference) && (mode !== "cheque" || r.donorId === donor.donorId));
    if (receipt && body.allow_receipted !== true) {
      return send(409, null, "ALREADY_RECEIPTED", `The old admin panel has receipt no. ${receipt.receiptNo} with this ${refName} (Rs. ${receipt.amount}, ${receipt.date}, ${receipt.donorId}, FIN. YEAR ${receipt.financialYear}).`), true;
    }
    if (pan && donor.pan && pan !== donor.pan) return send(409, null, "PAN_DIFFERS", `This donor has a different PAN on file (${donor.pan}). Leave PAN empty, or choose the right donor.`), true;
    if (pan && !donor.pan && ctx.panTaken(pan, donor, donor.mobile)) return send(409, null, "PAN_BELONGS_TO_ANOTHER_DONOR", "This PAN is on a donor with a different mobile number"), true;
    const cause = String(body.purpose_of_donation ?? "").trim() || "General Donation";
    const id = ctx.record({
      donorId: donor.donorId, amount, cause, date, status: "success", pan: pan && !donor.pan ? pan : null, mode, source: "admin", reference,
      remarks: String(body.note ?? "").trim() || null, createdAt: new Date().toISOString(),
    });
    const [y, m] = date.split("-").map(Number);
    const start = m >= 4 ? y : y - 1;
    const total = sum(donations.concat(ctx.donations().filter((d) => d.id === id)).filter((d) => d.donorId === donor.donorId && paid(d) && d.date >= `${start}-04-01` && d.date <= `${start + 1}-03-31`));
    send(201, {
      id, donor_id: donor.donorId, date, amount, cause, mode, reference,
      pan_needed: !donor.pan && total >= ctx.panRequiredFrom,
      financial_year: `${start}-${String((start + 1) % 100).padStart(2, "0")}`, fy_total: total,
    });
    return true;
  }

  const cancel = route.match(/^\/donations\/(\d+)\/cancel$/);
  if (req.method === "POST" && cancel) {
    const d = donations.find((x) => x.id === Number(cancel[1]));
    if (!d || d.source !== "admin") return send(404, null, "NOT_AN_ADMIN_ENTRY", "Only a bank transfer or cheque entered here can be cancelled"), true;
    ctx.cancel(d.id);
    send(200, { id: d.id });
    return true;
  }

  const check = route.match(/^\/donations\/(\d+)\/check$/);
  if (req.method === "POST" && check) {
    const d = donations.find((x) => x.id === Number(check[1]));
    if (!d) return send(404, null, "DONATION_NOT_FOUND", "Donation not found"), true;
    send(200, { status: d.status, results: d.status === "pending" ? [{ order_id: orderId(d), outcome: "demo mode — there's no Easebuzz to ask" }] : [] });
    return true;
  }

  if (req.method === "GET" && route === "/donors") {
    const text = (q.get("q") ?? "").trim();
    const state = (q.get("state") ?? "").replace(/\s*\(UT\)$/, "").replace(/\s*\[.*\]$/, "");
    const list = donors.filter((d) => {
      const fyT = fyTotal(d.donorId);
      if (text && !matches(text, d.name, d.donorId, d.pan) && !mobileMatches(text, d.mobile)) return false;
      if (q.get("pan") === "on_file" && !hasPan(d)) return false;
      if (q.get("pan") === "missing" && hasPan(d)) return false;
      if (q.get("pan") === "needed" && !panNeeded(d)) return false;
      if (state && !d.address.toLowerCase().includes(state.toLowerCase())) return false;
      const reg = (d.createdAt ?? today()).slice(0, 10);
      if (q.get("from") && reg < q.get("from")!) return false;
      if (q.get("to") && reg > q.get("to")!) return false;
      if (q.get("gave") === "this_fy" && !(fyT > 0)) return false;
      if (q.get("gave") === "never" && donations.some((x) => x.donorId === d.donorId && paid(x))) return false;
      return true;
    });
    const types = { individual: 0, non_individual: 0, check: 0 };
    for (const d of list) types[panType(d.pan).group] += 1;
    const typed = q.get("type") ? list.filter((d) => panType(d.pan).group === q.get("type")) : list;
    const rows = typed.map((d) => {
      const mine = donations.filter((x) => x.donorId === d.donorId && paid(x));
      return {
        donor_id: d.donorId,
        name: titleCase(d.name),
        mobile: d.mobile,
        email: null,
        pan_no: d.pan,
        address: d.address || null,
        registered_on: (d.createdAt ?? today()).slice(0, 10),
        donations: mine.length,
        total: sum(mine),
        fy_total: fyTotal(d.donorId),
        last_donation: mine.map((x) => x.date).sort().at(-1) ?? null,
        pan_needed: panNeeded(d),
        pan_type: panType(d.pan),
        accounts_on_mobile: donors.filter((o) => o.mobile === d.mobile).length,
      };
    });
    const sorts: Record<string, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      fy_total_desc: (a, b) => b.fy_total - a.fy_total,
      total_desc: (a, b) => b.total - a.total,
      last_donation_desc: (a, b) => (b.last_donation ?? "").localeCompare(a.last_donation ?? ""),
    };
    rows.sort(sorts[q.get("sort") ?? ""] ?? ((a, b) => (b.registered_on ?? "").localeCompare(a.registered_on ?? "") || b.donor_id.localeCompare(a.donor_id)));
    send(200, { ...page(rows, q), total: rows.length, financial_year: fy, pan_required_from: ctx.panRequiredFrom, types });
    return true;
  }

  const one = route.match(/^\/donors\/([^/]+)$/);
  if (req.method === "GET" && one) {
    const d = donorOf(decodeURIComponent(one[1]).toUpperCase());
    if (!d) return send(404, null, "DONOR_NOT_FOUND", "No donor with this Donor ID"), true;
    const mine = donations.filter((x) => x.donorId === d.donorId).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const receipts = ctx.receipts.filter((r) => r.donorId === d.donorId);
    const parts = d.name.split(/\s+/);
    send(200, {
      donor: {
        donor_id: d.donorId,
        name: titleCase(d.name),
        first_name: parts[0] ?? null,
        middle_name: parts.slice(1, -1).join(" ") || null,
        last_name: parts.length > 1 ? parts.at(-1) : null,
        mobile: d.mobile,
        mobile2: null,
        email: null,
        pan_no: d.pan,
        address: d.address || null,
        registered_on: (d.createdAt ?? today()).slice(0, 10),
        pan_type: panType(d.pan),
      },
      other_accounts: donors
        .filter((o) => o !== d && o.mobile === d.mobile)
        .map((o) => ({ donor_id: o.donorId, name: titleCase(o.name), pan_type: panType(o.pan), same_pan: !!o.pan && o.pan === d.pan })),
      donations: mine.map(({ donorId: _donorId, ...x }) => {
        const r = row({ donorId: _donorId, ...x });
        return { id: r.id, date: r.date, amount: r.amount, status: r.status, cause: r.cause, mode: r.mode, txn_id: r.txn_id, easebuzz_id: r.easebuzz_id, pan_given: r.pan_given, order_id: r.order_id, source: r.source, remarks: r.remarks };
      }),
      receipts: receipts.map((r) => ({
        id: r.id,
        receipt_no: r.receiptNo,
        receipt_date: r.date,
        amount: r.amount,
        purpose: r.purpose,
        mode_of_payment: r.mode,
        transaction_no: r.transactionNo ?? null,
        financial_year: r.financialYear,
        event_name: null,
      })),
      totals: {
        online_total: sum(mine.filter(paid)),
        online_count: mine.filter(paid).length,
        fy_total: fyTotal(d.donorId),
        receipts_total: sum(receipts),
      },
      financial_year: fy,
      pan_needed: panNeeded(d),
      pan_required_from: ctx.panRequiredFrom,
    });
    return true;
  }

  send(404, null, "ROUTE_NOT_FOUND", "Not found");
  return true;
}
