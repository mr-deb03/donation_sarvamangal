@README.md

# Working on this repo

- Sibling repos: `../Sarvamangal` (main site — its design system and CLAUDE.md rules apply here too),
  `../sarvam_donation_management` (API + DB; the three `*_by_mobile` endpoints were added for this app),
  `../sarvam_donation_management_frontend` (old app — reference only). `../sarvam-web` is unrelated.
- Same database as the old app: don't change the schema. Add API endpoints rather than changing existing ones —
  the old app and its admin pages still use them. Exceptions so far (Nov 2026, see README → The API):
  `donation_online.pan_no` (SQL in `db_scripts/`), checkout charging the saved amount, and the webhook's
  failed-payment update (it wrote a column that doesn't exist).
- The PAN rule lives in the API (`donor_by_mobile_helpers.js`); the form only mirrors it. It applies at **₹1,000 or
  more** in a financial year, this gift included — exactly ₹1,000 needs a PAN (owner's call, 24 Nov 2026: `>=`.
  It went `>=` → `>` → `>=` over 23–24 Nov; if it changes again, flip `panRequired` and rename
  `PAN_REQUIRED_FROM` / `pan_required_from` to match).
  A PAN reaches `donors` only after a successful payment (`applyDonationPan`), never from registration or creation.
  The PAN field is shown only when the API says this gift needs one (`pan_required`, by mobile number) — no optional
  PAN field. First, middle and surname are all required, in the form and in `register_donor_by_mobile` (owner's call,
  23 Nov 2026). A new donor also gives their address — Address (one box), State, City / district, Pincode, all required
  (27 Nov 2026; it was the old form's 8 fields before) — stored by the scheduler in `donors.address` as
  "<address>, <city>, <state>, <pincode>" (the line rides in `donors_registration.flat_no`); a returning donor isn't asked. `src/lib/reference.ts → INDIAN_STATES` must match the API's `INDIAN_STATES_LIST`.
  City is a dropdown of the state's districts and the pincode must start like that state's (owner's call, 30 Nov 2026;
  "Other" types the city, any pincode); the API checks the same. `src/lib/india-places.ts` and the API's
  `constants/india_places.json` are generated together by `scripts/build-india-places.mjs` — never edit them by hand.
  The mobile number comes first; a known number's name is shown read-only from `get_donor_status_by_mobile → name`
  (owner's call, 27 Nov 2026). Since 4 Dec 2026 (owner's call) it also returns each Donor ID on the number
  (`accounts`: name, Donor ID, type, PAN masked `ABCPX••••Z`) so the donor can choose who gives — keep it to those:
  never a full PAN, address or yearly total.
- One mobile can have several Donor IDs (a person and their proprietorship, a family, a firm, company or trust), and
  one PAN can sit on several Donor IDs **only if they share the mobile** (a proprietorship uses the proprietor's P
  PAN). Donor type is by the PAN's 4th letter only (P individual; C, F, T, H, A, B, G, J, L non-individual; else
  "PAN to check") — `src/lib/pan.ts` mirrors the API's `panType`; no schema change.
- The acknowledgement (card, PDF and Share on WhatsApp) appears only once the API records the payment as `success` —
  never on the Easebuzz window's response alone (owner's call, 29 Nov 2026).
- Admin (`/admin`, Dec 2026): the sign-in username and password live in the **API's** `.env`
  (`DONATION_ADMIN_USERNAME` / `_PASSWORD` / `_TOKEN_SECRET`) — never in this app's `.env`, which Vite bakes into the
  public JavaScript. Every `/donation_admin/` endpoint but login checks the token (`requireAdmin`). Keep it read-only
  apart from "Check with Easebuzz" and "Record a donation" (a bank transfer or cheque, saved as a paid
  `donation_online` row with `created_by = donation_admin:<user>`; only those can be cancelled), never return
  Aadhaar, and keep `features/admin/` lazy-loaded.
  Every paid online donation has the trust's 80G receipt (`features/admin/receipt-pdf.ts`, the old panel's layout and
  80G notes), numbered `ONL-<donation_online.id>` and drawn in the browser, so nothing is stored (owner's call,
  3 Dec 2026). Don't change the number format or the 80G wording without the owner: receipts already given out
  carry them.
- Copy: plain, sentence case, Indian English. Never invent numbers or claims about the trust.
  Donations are for Indian citizens living in India only — say so wherever someone is about to pay.
- Tokens only (`bg-ink`, `text-crimson`…), no raw hex in components. Touch targets ≥ 44px. Respect reduced motion.
- Before calling work done: `npm run build` and `npm run lint`.
