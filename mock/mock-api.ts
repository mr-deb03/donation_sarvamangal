/**
 * `npm run dev:mock` — an in-memory stand-in for the sarvam_donation_management endpoints
 * this app uses, so the form can be tried without a backend or database. Dev server only;
 * never part of a build. Rules and response shapes mirror the real handlers
 * (src/donor/donor_by_mobile_helpers.js and friends). Data resets when the server restarts.
 *
 * Try:  9876543210 — returning donor, ₹600 given this year, no PAN (₹400 more asks for PAN; ₹399 doesn't)
 *       9811111111 — returning donor with PAN on file (never asked)
 *       9822222222 — three Donor IDs: a person, their proprietorship (same PAN) and a family member
 *                    with no PAN (₹400 more asks her for one) — choose who gives, or add another
 *       9833333333 — a trust
 *       any other  — new donor (Donor ID issued ~3 s after registering, like the scheduler)
 *
 * Like the real API: a PAN given with a donation stays on it and reaches the donor only when
 * the (simulated) payment succeeds; registration never stores a PAN; the status check says
 * nothing personal beyond the registered name and whether the amount asked about needs a PAN;
 * checkout charges the donation's own amount.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

import type { Plugin } from "vite";

import { INDIA_PLACES } from "../src/lib/india-places";
import { maskPan, panType } from "../src/lib/pan";
import { handleAdmin, type MockDonation, type MockReceipt } from "./mock-admin";
import { INDIAN_STATES } from "../src/lib/reference";

const PAN_REQUIRED_FROM = 1000;
const MOBILE_RE = /^[6-9]\d{9}$/;
const ORGANISATION_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 .,&'()/-]{1,99}$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{0,49}$/;

interface Donor {
  donorId: string;
  name: string;
  mobile: string;
  pan: string | null;
  /** donors.address — the parts joined with ", " (the scheduler's syncDonorsFromRegistration). */
  address: string;
  createdAt?: string;
}
/** A donation_online row. pan: given with it — copied to the donor once paid (applyDonationPan). */
interface Donation extends MockDonation {
  accessKey?: string;
}

/** helpers.nameParts on a full name: first word, last word, and whatever is between. */
function nameParts(full: string) {
  const words = full.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return { first_name: words[0], middle_name: words.slice(1, -1).join(" "), last_name: words.length > 1 ? words[words.length - 1] : "" };
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
function financialYear() {
  const [y, m] = today().split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return { start: `${start}-04-01`, label: `${start}-${String((start + 1) % 100).padStart(2, "0")}` };
}

export function mockApi(): Plugin {
  let donorSeq = 1;
  let donationSeq = 1000;
  // One mobile can have several Donor IDs (a person and their proprietorship, a family, a firm…).
  const donors: Donor[] = [];
  const pendingRegs: { mobile: string; readyAt: number; name: string; address: string; createdAt: number }[] = [];
  const donations = new Map<number, Donation>();
  const receipts: MockReceipt[] = [];

  const addDonor = (mobile: string, name: string, pan: string | null, address = "", createdAt = new Date().toISOString()) => {
    const donor = { donorId: `SET023A${String(donorSeq++).padStart(6, "0")}`, name: name.toLowerCase(), mobile, pan, address, createdAt };
    donors.push(donor);
    return donor;
  };
  const asha = addDonor("9876543210", "Asha K Rao", null);
  donations.set(donationSeq, { id: donationSeq++, donorId: asha.donorId, amount: 600, cause: "Health", date: today(), status: "success", pan: null });
  addDonor("9811111111", "Ravi S Iyer", "ABCPD1234F");
  addDonor("9822222222", "Mahesh V Iyer", "ABCPI4321K", "21 Shivaji Nagar, Pune, Maharashtra, 411005");
  addDonor("9822222222", "Iyer Traders", "ABCPI4321K", "Shop 3, Laxmi Road, Pune, Maharashtra, 411030");
  const kavita = addDonor("9822222222", "Kavita M Iyer", null, "21 Shivaji Nagar, Pune, Maharashtra, 411005");
  donations.set(donationSeq, { id: donationSeq++, donorId: kavita.donorId, amount: 600, cause: "Education", date: today(), status: "success", pan: null });
  addDonor("9833333333", "Seva Foundation", "AAATS7777Q", "Seva Bhavan, Nashik, Maharashtra, 422001");

  // For the admin pages (/admin): more donors and a year of donations. Not Asha or Ravi — the
  // form's demo numbers keep their totals. Dates count from the start of this financial year.
  {
    const fyStart = financialYear().start;
    const day = (months: number, d: number) => {
      const x = new Date(`${fyStart}T00:00:00Z`);
      x.setUTCMonth(x.getUTCMonth() + months, d);
      const s = x.toISOString().slice(0, 10);
      return s > today() ? today() : s;
    };
    const give = (donorId: string, date: string, amount: number, cause: string, status: Donation["status"] = "success", extra: Partial<Donation> = {}) => {
      const id = donationSeq++;
      const paid = status === "success";
      donations.set(id, { id, donorId, amount, cause, date, status, pan: null, mode: paid ? "upi" : undefined, easepayid: paid ? `E${1796000000000 + id}` : undefined, createdAt: `${date}T10:00:00+05:30`, ...extra });
      return id;
    };
    const fyLabel = financialYear().label;
    const sunita = addDonor("9700000001", "Sunita M Deshpande", null, "Flat 4, Shanti Niwas, Dadar, Mumbai City, Maharashtra, 400014", day(0, 3));
    give(sunita.donorId, day(0, 12), 500, "Health");
    give(sunita.donorId, day(3, 8), 700, "Education", "success", { mode: "nb" });
    // The old panel's receipts (the donations table) — for the overview's tally: cash and a cheque, which
    // are added to the online total, and two for online payments, which aren't counted again.
    receipts.push({ id: 2, donorId: sunita.donorId, receiptNo: "R/2026/021", date: day(2, 20), amount: 2000, purpose: "Education", mode: "Cash", financialYear: fyLabel });
    const imran = addDonor("9700000002", "Imran A Shaikh", "AAAPS1234K", "12 Park Street, Kolkata, West Bengal, 700016", day(1, 2));
    give(imran.donorId, day(1, 5), 5000, "Education", "success", { pan: "AAAPS1234K" });
    give(imran.donorId, day(5, 19), 1500, "Society");
    give(imran.donorId, day(6, 2), 2500, "Spirituality", "success", { mode: "dc" });
    receipts.push({ id: 1, donorId: imran.donorId, receiptNo: "R/2026/014", date: day(1, 9), amount: 5000, purpose: "Education", mode: "Online", financialYear: fyLabel });
    const lakshmi = addDonor("9700000003", "Lakshmi R Narayanan", "BBBPN5678L", "45 Anna Salai, Chennai, Tamil Nadu, 600002", day(2, 1));
    const lakshmiFirst = give(lakshmi.donorId, day(2, 14), 1500, "Health");
    receipts.push({ id: 3, donorId: lakshmi.donorId, receiptNo: "R/2026/030", date: day(2, 16), amount: 1500, purpose: "Health", mode: "UPI", transactionNo: `E${1796000000000 + lakshmiFirst}`, financialYear: fyLabel });
    receipts.push({ id: 4, donorId: lakshmi.donorId, receiptNo: "R/2026/031", date: day(4, 2), amount: 10000, purpose: "Health", mode: "Cheque", transactionNo: "CHQ 004512", financialYear: fyLabel });
    give(lakshmi.donorId, day(4, 21), 500, "General Donation", "failed");
    give(lakshmi.donorId, day(7, 3), 1500, "Health");
    const prakash = addDonor("9700000004", "Prakash V Patil", null, "Plot 7, Kothrud, Pune, Maharashtra, 411038", day(7, 1));
    give(prakash.donorId, today(), 900, "Society", "pending", { createdAt: new Date(Date.now() - 2 * 3600_000).toISOString() });
    addDonor("9700000005", "Neha S Kulkarni", null, "Hiranandani Estate, Thane West, Thane, Maharashtra, 400607");
    const ramesh = addDonor("9700000006", "Ramesh G Joshi", "CCCPJ9012M", "Dharampeth, Nagpur, Maharashtra, 440010", "2024-02-11");
    give(ramesh.donorId, day(-4, 15), 10000, "Stationary", "success", { mode: "cc" });
    receipts.push({ id: 2, donorId: ramesh.donorId, receiptNo: "R/2025/088", date: day(-4, 20), amount: 10000, purpose: "Stationary", mode: "Cheque", financialYear: "previous" });
  }
  const donorsOf = (mobile: string) => donors.filter((d) => d.mobile === mobile);
  /** helpers.panBelongsToAnotherDonor: this PAN on a donor with another mobile number. */
  const panTaken = (pan: string, donor: Donor | null, mobile: string) => donors.some((d) => d !== donor && d.pan === pan && d.mobile !== mobile);
  /** applyDonationPan: once paid, the donor gets the donation's PAN if they have none. */
  const applyPan = (donation: Donation) => {
    const donor = donors.find((d) => d.donorId === donation.donorId);
    if (donor && !donor.pan && donation.pan && !panTaken(donation.pan, donor, donor.mobile)) donor.pan = donation.pan;
  };
  const adminCtx = {
    donors: () => donors,
    donations: () => [...donations.values()],
    receipts,
    waitingRegistrations: () => pendingRegs,
    panRequiredFrom: PAN_REQUIRED_FROM,
    /** The admin's bank transfer or cheque: a paid donation. */
    record: (d: Omit<MockDonation, "id">) => {
      const id = donationSeq++;
      const donation = { ...d, id };
      donations.set(id, donation);
      applyPan(donation);
      return id;
    },
    cancel: (id: number) => donations.delete(id),
    panTaken,
  };

  /** The scheduler: registrations become donors after a few seconds. */
  const runScheduler = () => {
    for (const reg of [...pendingRegs]) {
      if (reg.readyAt <= Date.now()) {
        addDonor(reg.mobile, reg.name, null, reg.address);
        pendingRegs.splice(pendingRegs.indexOf(reg), 1);
      }
    }
  };
  const findDonor = (mobile: string, pan: string | null, donorId?: string) =>
    donorId
      ? donorsOf(mobile).find((d) => d.donorId === donorId.toUpperCase())
      : (donorsOf(mobile)[0] ?? (pan ? donors.find((d) => d.pan === pan) : undefined));
  const fyTotal = (donorId: string) =>
    [...donations.values()]
      .filter((d) => d.donorId === donorId && d.status === "success" && d.date >= financialYear().start)
      .reduce((sum, d) => sum + d.amount, 0);
  /** helpers.panRequired: no PAN on file and this year's total plus this gift reach the threshold. */
  const panRequired = (donor: Donor | undefined, amount: number) =>
    !donor?.pan && (donor ? fyTotal(donor.donorId) : 0) + amount >= PAN_REQUIRED_FROM;

  function send(res: ServerResponse, code: number, data: unknown, errorCode: string | 0 = 0, error: string | null = null) {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ status: code < 300 ? "success" : "error", data, error, errorCode, logUUID: null }));
  }

  async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    runScheduler();
    const url = new URL(req.url ?? "/", "http://mock");
    const path = url.pathname.replace(/\/+$/, "");
    const body = req.method === "POST" ? await readBody(req) : {};
    const str = (k: string) => String(body[k] ?? "").trim();

    if (handleAdmin(adminCtx, req, path, url, body, (code, data, errorCode = 0, error = null) => send(res, code, data, errorCode, error))) return;

    if (req.method === "GET" && path === "/donor/api/v1/get_donor_status_by_mobile") {
      const mobile = (url.searchParams.get("mobile") ?? "").replace(/\D/g, "").slice(-10);
      if (!MOBILE_RE.test(mobile)) return send(res, 400, null, "INVALID_MOBILE", "Enter a valid 10-digit mobile number");
      const amountParam = url.searchParams.get("amount");
      const amount = Number(amountParam);
      if (amountParam && (!Number.isInteger(amount) || amount < 1 || amount > 9999999)) {
        return send(res, 400, null, "INVALID_AMOUNT", "Enter an amount in whole rupees");
      }
      const mine = donorsOf(mobile);
      const donor = mine[0];
      const waiting = pendingRegs.filter((r) => r.mobile === mobile);
      return send(res, 200, {
        registered: !!donor,
        registration_pending: !donor && waiting.length > 0,
        // helpers.nameParts: the first Donor ID's name (or its pending registration's), for older apps.
        name: nameParts(donor?.name ?? waiting[0]?.name ?? ""),
        pan_required: amountParam ? panRequired(donor, amount) : null,
        accounts: mine.map((d) => ({
          donor_id: d.donorId,
          name: d.name,
          type: panType(d.pan).group,
          type_label: panType(d.pan).label,
          pan: maskPan(d.pan),
          pan_required: amountParam ? panRequired(d, amount) : null,
        })),
        pending_accounts: donor ? waiting.map((r) => ({ name: r.name })) : [],
        financial_year: financialYear().label,
        pan_required_from: PAN_REQUIRED_FROM,
      });
    }

    if (req.method === "POST" && path === "/donor/api/v1/register_donor_by_mobile") {
      const organisation = body.account_kind === "organisation";
      const newAccount = body.new_account === true;
      const mobile = str("mobile");
      const pan = str("pan_no").toUpperCase() || null;
      const names = organisation ? [str("organisation_name").replace(/\s+/g, " ")] : [str("first_name"), str("middle_name"), str("last_name")];
      if (organisation ? !ORGANISATION_NAME_RE.test(names[0]) : !names.every((n) => NAME_RE.test(n))) {
        return send(res, 400, null, "INVALID_NAME", organisation ? "Enter the name of the firm, company or trust" : "First name, middle name and surname are required, and names can use letters only");
      }
      const name = names.join(" ");
      if (!MOBILE_RE.test(mobile)) return send(res, 400, null, "INVALID_MOBILE", "Enter a valid 10-digit mobile number");
      if (pan && !PAN_RE.test(pan)) return send(res, 400, null, "INVALID_PAN", "PAN must be in the format ABCDE1234F");
      if (organisation && !pan) return send(res, 400, null, "PAN_REQUIRED", "The PAN of the firm, company or trust is required");
      if (!organisation && pan && panType(pan).group === "non_individual") return send(res, 400, null, "PAN_NOT_A_PERSON", "This PAN belongs to a firm, company or trust, not a person");
      const same = (a: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === name.toLowerCase();
      const mine = donorsOf(mobile);
      const waiting = pendingRegs.filter((r) => r.mobile === mobile);
      if (newAccount && mine.length) {
        const existing = mine.find((d) => same(d.name));
        if (existing) return send(res, 200, { status: "registered", donor_id: existing.donorId });
        if (mine.length >= 10) return send(res, 409, null, "TOO_MANY_ACCOUNTS", "A mobile number can have at most 10 Donor IDs");
        if (waiting.some((r) => same(r.name))) return send(res, 200, { status: "pending" });
        if (waiting.length) return send(res, 409, null, "ACCOUNT_PENDING", "Another account on this number was registered a moment ago");
        if (pan && panTaken(pan, null, mobile)) return send(res, 409, null, "PAN_BELONGS_TO_ANOTHER_DONOR", "This PAN is registered with a different mobile number");
      } else {
        const found = findDonor(mobile, pan);
        if (found) return send(res, 200, { status: "registered", donor_id: found.donorId });
        if (waiting.length) return send(res, 200, { status: "pending" });
      }
      // helpers.normaliseAddress: a new donor's address line, city, state and pincode, all required;
      // donors.address = "<address>, <city>, <state>, <pincode>", at most 255 characters.
      const [line, city, state, pincode] = ["address", "city", "state", "pincode"].map((f) => str(f).replace(/\s+/g, " "));
      if (!line || line.length > 200) return send(res, 400, null, "INVALID_ADDRESS", "Address is required (up to 200 characters)");
      if (!city || city.length > 60) return send(res, 400, null, "INVALID_ADDRESS", "City / town is required (up to 60 characters)");
      if (!/^[1-9]\d{5}$/.test(pincode)) return send(res, 400, null, "INVALID_ADDRESS", "Enter a 6-digit pincode");
      if (!(INDIAN_STATES as readonly string[]).includes(state)) return send(res, 400, null, "INVALID_ADDRESS", "Choose a state from the list");
      // A state with a list: one of its districts, and a pincode that starts like that state's.
      const place = INDIA_PLACES[state];
      if (place && !place.districts.includes(city)) {
        return send(res, 400, null, "INVALID_ADDRESS", `Choose a city / district in ${state} from the list`);
      }
      if (place && !place.pincodePrefixes.includes(pincode.slice(0, 3))) {
        return send(res, 400, null, "INVALID_ADDRESS", `Pincode ${pincode} isn't in ${state}`);
      }
      const address = [line, city, state, pincode].join(", ");
      if (address.length > 255) {
        return send(res, 400, null, "INVALID_ADDRESS", "The address is too long — please keep it to 255 characters in all");
      }
      // The PAN only finds an existing donor; it isn't stored with a new registration.
      pendingRegs.push({ mobile, readyAt: Date.now() + 3000, name, address, createdAt: Date.now() });
      return send(res, 200, { status: "pending" });
    }

    if (req.method === "POST" && path === "/donation_online/api/v1/create_donation_by_mobile") {
      const mobile = str("mobile");
      const amount = Number(body.amount);
      const pan = str("pan_no").toUpperCase() || null;
      if (!MOBILE_RE.test(mobile)) return send(res, 400, null, "INVALID_MOBILE", "Enter a valid 10-digit mobile number");
      if (!Number.isInteger(amount) || amount < 1 || amount > 9999999) return send(res, 400, null, "INVALID_AMOUNT", "Enter an amount in whole rupees");
      if (pan && !PAN_RE.test(pan)) return send(res, 400, null, "INVALID_PAN", "PAN must be in the format ABCDE1234F");
      const donorId = str("donor_id");
      const donor = findDonor(mobile, donorId ? null : pan, donorId || undefined);
      if (!donor) return send(res, 404, null, "DONOR_NOT_FOUND", "No Donor ID for this mobile number yet");
      if (panRequired(donor, amount) && !pan) return send(res, 400, { pan_required: true, financial_year: financialYear().label }, "PAN_REQUIRED", "PAN is required");
      const carriedPan = pan && !donor.pan ? pan : null;
      if (carriedPan && panTaken(carriedPan, donor, mobile)) {
        return send(res, 409, null, "PAN_BELONGS_TO_ANOTHER_DONOR", "This PAN is registered with a different mobile number");
      }
      const id = donationSeq++;
      const cause = str("purpose_of_donation") || "General Donation";
      donations.set(id, { id, donorId: donor.donorId, amount, cause, date: today(), status: "pending", pan: carriedPan, createdAt: new Date().toISOString() });
      return send(res, 200, [{ id, donor_id: donor.donorId, txn_amount: String(amount), purpose_of_donation: cause }]);
    }

    if (req.method === "POST" && path === "/payment_integration/api/v1/easebuzz_checkout") {
      const donation = donations.get(Number(body.donation_online_id));
      if (!donation) return send(res, 404, null, "DONATION_NOT_FOUND", "Donation not found");
      if (donation.status === "success") return send(res, 409, null, "ALREADY_PAID", "This donation has already been paid");
      if (Number(body.amount) !== donation.amount) return send(res, 400, null, "AMOUNT_MISMATCH", "The amount doesn't match the donation");
      donation.accessKey = `mockaccesskey${donation.id}`;
      return send(res, 200, { order_id: `MOCKORD${donation.id}`, access_key_data: donation.accessKey, access_key: "MOCKMERCHANT" });
    }

    // The simulated checkout reports the outcome here — the real API learns it from Easebuzz's webhook.
    if (req.method === "POST" && path === "/mock/pay") {
      const donation = [...donations.values()].find((d) => d.accessKey === str("access_key"));
      if (donation && str("status") === "success") {
        Object.assign(donation, { status: "success", mode: "upi", easepayid: `E${Date.now()}` });
        applyPan(donation);
      }
      return send(res, 200, null);
    }

    // easebuzz_verify_payment: the real API asks Easebuzz first; here the demo payment is already
    // recorded, so it answers with the same record as get_donation_online.
    const m =
      req.method === "POST" && path === "/payment_integration/api/v1/easebuzz_verify_payment"
        ? [path, String(parseInt(str("donation_online_id"), 10) || 0)]
        : req.method === "GET"
          ? path.match(/^\/donation_online\/api\/v1\/get_donation_online\/(\d+)$/)
          : null;
    if (m) {
      const d = donations.get(Number(m[1]));
      if (!d) return send(res, 404, null, "DONATION_NOT_FOUND", "Record not found");
      const donor = donors.find((x) => x.donorId === d.donorId);
      return send(res, 200, {
        id: d.id,
        donor_id: d.donorId,
        donor_name: donor?.name ?? null,
        txn_id: `MOCK/${d.id}`,
        merchant_txn_id: d.easepayid ?? d.reference ?? null,
        request_date: d.date,
        txn_amount: String(d.amount),
        final_amt: null,
        payment_status: d.status,
        purpose_of_donation: d.cause,
        payment_mode: d.mode ?? null,
        remarks: null,
        receipt_doc_id: null,
        txn_timestamp: null,
      });
    }

    res.statusCode = 404;
    res.setHeader("Content-Type", "text/html");
    res.end(`<pre>Cannot ${req.method} ${path} (mock API)</pre>`);
  }

  return {
    name: "sarvamangal-mock-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/mock-api", (req, res) => {
        // Feel like a network. A request the browser gave up on (a closed tab, a cancelled check)
        // rejects while its body is read — that mustn't take the dev server down.
        setTimeout(
          () =>
            handle(req, res).catch((err) => {
              if (!res.headersSent && !res.writableEnded) send(res, 500, null, "MOCK_ERROR", String(err));
            }),
          350,
        );
      });
    },
  };
}
