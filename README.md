# Sarvamangal donation app

The donation page for Sarvamangal Education Trust — **donation.sarvamangaleducationtrust.org**.
React 19 + TypeScript + Vite + Tailwind v4. It replaces the donor-facing pages of the old
`sarvam_donation_management_frontend` (DashLite) app, and uses the same API and database.

```
Sarvamangal (main site, Next.js)  ──Donate links ?amount=&cause=──▶  this app (React)
                                                                       │
                                                                       ▼
                                          sarvam_donation_management (Node API, Postgres)
                                                                       │
                                                                       ▼
                                                              Easebuzz checkout
```

## Run it

```bash
npm install
cp .env.example .env      # then edit — see below
npm run dev               # http://localhost:5173, against the API in .env
npm run dev:mock          # demo mode: in-memory fake API + simulated payment, no backend needed
npm run build             # type-check + production build → dist/
npm run lint
```

**Demo mode** (`npm run dev:mock`, `mock/mock-api.ts`) follows the real API's rules — new donors get a Donor
ID a few seconds after registering, PAN is asked for at ₹1,000 or more a year — and the payment is a yes/no dialog.
Try `9876543210` (₹600 given this year, no PAN) and `9811111111` (PAN on file). Data resets when the server
restarts. None of it is in a production build.

| Variable | What it is |
| --- | --- |
| `VITE_API_BASE_URL` | The sarvam_donation_management API. Test: `https://api-test-donation.sarvamangaleducationtrust.org`. Local: `http://localhost:9997`. |
| `VITE_EASEBUZZ_ENV` | `test` or `prod`. **Must match the API's `payment_config.yaml`** (`testpay.easebuzz.in` = test, `pay.easebuzz.in` = prod). |
| `VITE_MAIN_SITE_URL` | The main website. The privacy, terms and contact links go here. The logo and every "Back to website" link go, for now, to `https://staging.sarvamangaleducationtrust.org/` instead, in every build (`mainSite.home` in `src/config.ts`, owner's call, 3 Dec 2026; the Vercel address before that). |

All three are baked into the build (they're public). Set them in the host's build settings for production.

## What a donor does

One page, one form (`src/features/donate/DonateForm.tsx`):

1. **Cause** — Health, Education, Society, Mental Health, or "General donation". **Amount** — chips (₹500 / ₹1,500 / ₹5,000, the main site's tiers) or any whole-rupee amount.
   Both are pre-filled from the main site's link (`?amount=1500&cause=health`) and stay editable.
2. **Mobile number first** — it identifies the donor. As soon as it's typed, the app asks the API whether it already
   has a Donor ID — and, for the amount chosen, whether this gift needs a PAN (again whenever the amount or the number
   changes). Then the names appear:
   - **Known number:** first name, middle name and surname filled in from the donor's record, read-only, with "Not
     you? Use your own mobile number, or call us". Nothing more to fill in.
   - **A number with several Donor IDs, or a donor giving for their firm** (owner's call, 4 Dec 2026): one mobile
     can have a person and their proprietorship, a family, a firm, company or trust. **Who is giving?** lists the
     number's Donor IDs — name, Donor ID, type (Individual, Company, Trust…, by the PAN) and the PAN masked as
     `ABCPX••••Z` — and the donor picks one; with several, the choice is required. The gift, its PAN check and its
     receipt go to that Donor ID. The last choice, **Someone else on this number**, registers another Donor ID on
     the same mobile: **A person** (names, as for a new number) or **A firm, company or trust** (one name — a
     proprietorship can use its trade name — and its PAN, always required: the proprietor's own for a
     proprietorship). The address is asked for, as for a new number. A person can't give a non-individual PAN
     ("This PAN isn't a person's…"). Someone else's registration still waiting for its Donor ID shows as "waiting".
   - **New number:** first name, middle name and surname, all required, and the **address** in four parts, all
     required: **Address** (one box for flat / house no., building or chawl, street, landmark and locality),
     **State**, **City / district** and **Pincode**. It goes with the Donor ID; the API stores the four joined:
     "<address>, <city>, <state>, <pincode>".
     - **City / district** is a dropdown of the chosen state's districts. For Maharashtra, for example, the choices
       include Mumbai City, Mumbai Suburban, Thane, Pune and Palghar. Renamed districts show both names, as in
       "Chhatrapati Sambhajinagar (Aurangabad)". The dropdown waits for the state, and changing the state clears a
       district that isn't in the new one. For the state "Other" it's a box to type in.
     - **Pincode** must start the way the state's pincodes do (the first three digits, e.g. 400–445 for Maharashtra,
       403 for Goa). Otherwise: "This pincode isn't in Maharashtra. Check the pincode, or the state you chose." It's
       checked again when the state changes. For "Other", any 6-digit pincode is accepted.
     - The districts and prefixes are in `src/lib/india-places.ts`, and the API checks the same data
       (`constants/india_places.json`). Both are built by `scripts/build-india-places.mjs` from Wikipedia's list of
       districts (with official renames) and GeoNames' India postal codes. Rebuild both when districts change; don't
       edit them by hand.
   If the check fails, the names are shown to fill in, and the app checks again when the donor presses Pay.
3. **PAN — shown only when it's needed**, and then required, with the message "with this gift, your donations in this
   financial year come to ₹1,000 or more…". The API decides, by mobile number (`pan_required`; for a number with
   several Donor IDs, by the one chosen): the donor has no PAN on file and their paid donations in this app (online,
   and bank transfers and cheques entered in the admin) in the current financial year (1 April – 31 March), **including
   this gift, come to ₹1,000 or more** — exactly ₹1,000 needs one. So a new donor sees it for a gift of ₹1,000 or
   more; a returning donor sees it once this gift takes their year's total to ₹1,000 (₹600 given + ₹400 now, not
   ₹399); a donor with a PAN on file never does.
   The field waits for a mobile number, and the form never guesses — a donor with a PAN on file is never asked. If
   the check fails (API unreachable, or without the new endpoint), the form says so under the mobile number and
   shows no PAN field. The form never learns the total itself. Creating the donation enforces the same rule
   (`PAN_REQUIRED`), which brings the field up if the check couldn't answer.
4. **Declaration** checkbox — information true to the best of my knowledge, and Indian citizen living in India
   (the trust accepts no NRI or foreign donations).
5. **Pay** → new donors are registered and wait a few seconds for their Donor ID → the donation is created → the
   Easebuzz window opens.
6. **Acknowledgement** (`/receipt/:id`) — **only for a payment the API has recorded as successful**
   (`donation_online.payment_status = "success"`, set by Easebuzz's webhook) — never on the Easebuzz window's word
   alone (owner's call, 29 Nov 2026). Until then the page says "Confirming your payment" and checks every 3 s for 90 s,
   then every 15 s for up to 15 minutes. Each check asks the API to ask Easebuzz directly (`easebuzz_verify_payment`),
   so a paid donation is confirmed within a few seconds even when Easebuzz's webhook is late or missing. After 90 s
   it adds "Please don't pay again" and a Check again button. The
   acknowledgement appears by itself once the record says success, with **Download PDF** (`src/lib/acknowledgement-pdf.ts`,
   drawn with jsPDF, loaded once the acknowledgement shows) and **Share on WhatsApp** (`src/lib/acknowledgement-share.ts`),
   which sends the PDF itself wherever a website can:
   - **A browser that can share files** (phones; Chrome or Edge on Windows; Safari on a Mac): the device's share menu
     opens with the PDF, and the donor picks WhatsApp there (the WhatsApp app, where it's installed). The file goes on
     its own, with no message alongside: with one, some WhatsApp versions drop the attachment.
   - **WhatsApp Web, or a browser that can't share files** (Firefox on a computer): a website can't attach a file to
     WhatsApp Web, so one click saves the PDF to the device and opens WhatsApp with the acknowledgement as a message
     (donor, Donor ID, amount, cause, date and payment reference); the page then says to attach the PDF: the paperclip,
     then Document. On a computer that has a share menu, "Using WhatsApp Web?" under the buttons does the same.
   - The PDF is made as the acknowledgement appears, because browsers only open a share menu, or a new tab, straight
     from the click.

   Failed or cancelled payments get "Try again", which refills the form.
   A payment Easebuzz reports as **pending** (a UPI request still waiting for the bank) is not a failure: the page
   keeps checking and asks the donor not to pay again, and the API keeps the donation pending until Easebuzz reports
   the final result.

The acknowledgement only opens in the browser tab that paid (sessionStorage) — the API's `get_donation_online/:id`
is public and ids are sequential, so a guessed link won't show someone else's name.

Normally the Easebuzz window reports back to the page. If Easebuzz instead sends the donor to its return address
(`surl`/`furl` = the API's `APP_BASE_DOMAIN` + `/app/paymentdetails/receipt/:id/:order`), it does so with a
form **POST**. `api/easebuzz-return.js` (Vercel, via `vercel.json`) and `easebuzzReturn` in `vite.config.ts` (dev)
answer it with a 303 to `/receipt/:id`; on Apache, `.htaccess` serves the app for POSTs as well.

## Admin — /admin

For the trust's staff (Dec 2026): supervision of donors and online donations, and entering donations paid straight to
the bank or by cheque. It is loaded only when someone opens
`/admin`, so donors never download it, and it is kept out of search engines (`noindex`).

The layout: an ink sidebar on desktop (Overview, Donations, Donors, who's signed in, Sign out), and an ink top bar with
the pages as tabs on phones and tablets. On phones, the tables become one card per row.

- **Overview:** pick a period (this or last financial year, this month, the last 30 or 90 days, or custom dates).
  - **Needs attention:** donors without a PAN who have given ₹1,000 or more online this financial year; payments still
    pending after 30 minutes; new donors waiting for a Donor ID. A long wait there means the scheduler may be stopped.
  - **Figures:** received, waiting for payment, failed or cancelled, and new donors. Received and new donors show
    the change against the same dates a year earlier.
  - **Received** is online donations plus the old admin panel's receipts (the `donations` table, from the trust's
    receipt sheet) that aren't for an online payment, so no payment is counted twice (Dec 2026). The **Tally** card
    shows how it adds up: online donations paid, receipts in the old panel (which ones: below), less
    the receipts for online payments, equals total received; and the other receipts by mode of payment (cash,
    cheque…). The API matches a receipt to an online payment (`src/donation_admin/admin_tally.js`):
    - by its transaction no. (the sheet's TRN. NO/CHQ. NO.) being the payment's Easebuzz id, bank reference, order
      id or trust txn no. (spaces and case ignored). A second receipt with the same reference is counted as a
      duplicate, not as money again;
    - otherwise, when it isn't cash, cheque or DD: the same donor and amount, dated 2 days before to 31 days after
      the payment (the closest one).
    Which receipts are in the period: for a whole financial year (the two presets), those whose **FIN. YEAR** (the
    sheet's column, `donations.financial_year`) is that year, as the trust's books count them. For 2025–26 that's
    ₹50,08,477 in 796 receipts; by receipt date it would be ₹50,07,510 in 794 (checked with the owner, 3 Dec 2026).
    For any other period, by receipt date.
    Which online donations are in the period: for a whole financial year, those whose receipt's FIN. YEAR is that
    year, and those not receipted yet that were paid in it — or, once that year has ended, in the current year,
    where they'll be receipted. So a finished year shows exactly its receipts (FY 2025-26: ₹50,08,477), and the
    trust counts a donation in the year it's receipted (decided with the owner, 3–4 Dec 2026: four unreceipted
    payments of 31 March 2026, ₹17,000, belong to FY 2026-27). Each payment counts in one year only. The Tally's
    first line is online donations by payment date; payments counted in another year show as one more line —
    "Less: counted in the next financial year" in the year paid, "Add: from the previous financial year" in the year
    counted. For any other period, by payment date.
    In the month chart a receipt or payment dated outside the year counts in its first or last month. With an API
    from before this, Received is online donations only and there's no Tally card.
    Bank transfers and cheques entered here (below) count with the online donations: when there are any, the first
    line is "Donations in this app, paid", split into Easebuzz and "entered here". One the old panel also receipts
    with the same UTR or cheque no. is counted once.
  - **Received by month** and **by cause:** online donations and the other receipts, stacked (navy and marigold).
    Months have each month's figures on hover or keyboard focus, and a table view; causes are largest first, with
    each one's share (a receipt's "Donation type" counts under the cause of the same name).
  - **Recent donations:** the latest six, and **Top donors** of this financial year.
- **Donations:** Paid / Pending / Failed tabs and a search box (name, Donor ID, mobile, order id, Easebuzz id or
  trust transaction number). The table has a **Donor ID** column. **Filters** opens date, cause, amount, PAN given,
  how it was paid (online, or bank or cheque entered here) and sort; the filters in use show as chips, each
  removable. Page through, and **Download CSV** (up to 5,000 rows).
  **Details** opens a side panel: amount, status, the donor, payment mode and every reference, each with a copy
  button. A paid donation has **Receipt** (below). A pending payment has **Check with Easebuzz**: the API asks
  Easebuzz now (checkouts up to 30 days old) and records what it reports, as the webhook would.
- **Record a donation** (on Donations, and on a donor's page for that donor; owner's call, 4 Dec 2026): for money
  paid straight to the trust's bank account (NEFT, RTGS, IMPS, UPI) or by cheque. The donor (searched by name, Donor
  ID, mobile or PAN — someone without a Donor ID is registered in the old admin panel first), **Bank transfer / UPI**
  or **Cheque**, the UTR or cheque no., amount, date (1 April 2023 to today), cause, a note, and the PAN if there's
  none on file. It's saved as a paid donation in this app (`donation_online`, `payment_mode` `bank_transfer` /
  `cheque`, the UTR or cheque no. in `merchant_txn_id`), so it has the **ONL- receipt**, counts toward the donor's
  PAN rule and in the dashboard. The API refuses a UTR already recorded (online or here) and a cheque no. already
  recorded for that donor; if the old panel has a receipt with that UTR or cheque no., it says which, and the admin
  can still record it ("Record it anyway") if it's a different payment. An entry made by mistake has **Cancel this
  entry** in its side panel (two steps; it leaves the lists and totals). Online donations can't be cancelled.
- **Donors:** PAN tabs (on file, not on file, needed), **type** tabs with counts — Individual, Non-individual, PAN to
  check — and a search box (name, Donor ID, mobile, PAN or email), with **Donor ID** and **Type** columns. Type is by
  the PAN's 4th letter (owner's call, 4 Dec 2026): **P** is an individual — a proprietor too, whose proprietorship
  uses their PAN; **C** company, **F** firm / LLP, **T** trust, **H** HUF, **A**, **B**, **G**, **J**, **L** the
  other non-individuals, each shown by name; no PAN, or another letter, is "PAN to check". No column was added: it's
  read from `pan_no` each time. A mobile with several Donor IDs says "N Donor IDs" (click: lists them all).
  **Filters** opens state, given online (this financial year, or never), date registered and sort. Download CSV
  (with type and Donor IDs on the mobile).
- **A donor:** a profile with the Donor ID (copy), **Record a donation**, Call and WhatsApp; their details (no
  Aadhaar), type and totals; **Other Donor IDs on this mobile** (each linked, "same PAN" for a person and their
  proprietorship); and tabs for every donation in this app (online, and bank or cheque "Entered here"; each paid one
  with its **Receipt**) and the receipts issued in the old admin panel.

**Receipts** (owner's call, 3 Dec 2026). Every paid online donation has **Receipt**: in the Donations table, in its
side panel and on the donor's page. It downloads the trust's 80G donation receipt as a PDF
(`src/features/admin/receipt-pdf.ts`), in the old panel's layout (`sarvam_donation_management/public/pdf_file.js`):
A5 landscape; the donor's name, Donor ID, mobile, PAN (the one given with the donation, else the one on file) and
address; receipt no., date, amount in figures and words, donation type, mode and transaction no. (Easebuzz id); and
the old receipts' 80G notes, word for word. For a bank transfer or cheque entered here, the transaction no. is the
UTR ("Cheque No." for a cheque), and there's no "Payments processed by Easebuzz" line.

- **Receipt no. is `ONL-<donation no.>`**, a series of its own, so it never clashes with the old panel's numbers.
  The receipt date is the donation's date, so the same donation always gives the same receipt.
- It's drawn in the browser from what the admin already reads: nothing is written to the database, and no API change
  was needed.
- **One receipt per donation:** if staff also make a receipt in the old panel for an online payment, the donor has
  two. On the donor's page, a donation whose payment reference matches an old-panel receipt's transaction no. says
  "Also receipted in the old panel: no. …".

Everything is read-only apart from Check with Easebuzz, Record a donation and cancelling an entry made here.

**Sign-in.** The username and password live in the **API's** `.env`, next to `app.js` and never in git (see
`sarvam_donation_management/.env.example`):

```
DONATION_ADMIN_USERNAME=admin
DONATION_ADMIN_PASSWORD=<at least 10 characters>
DONATION_ADMIN_TOKEN_SECRET=<at least 32 random characters>
```

Never put them in **this** app's `.env`: Vite bakes everything there into the public JavaScript. Make the secret
with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

- Signing in gives a token for 8 hours, kept in that browser tab only (sessionStorage).
- The API reads `.env` when it starts: after changing it, restart the API. A new password or secret signs everyone out.
- Ten wrong tries from one address, or 50 in all, within 15 minutes block sign-in for 15 minutes.
- Without those three settings, sign-in answers "Admin sign-in isn't set up on the API yet".
- In demo mode (`npm run dev:mock`) the sign-in is `admin` / `demo-admin-1`.

## The API

| Call | Endpoint | Notes |
| --- | --- | --- |
| Is this mobile registered? Does this gift need a PAN? | `GET /donor/api/v1/get_donor_status_by_mobile/?mobile=&amount=` | **New.** Returns `registered`, `registration_pending`, `name` (`{first_name, middle_name, last_name}` registered to the number, `null` for a new one — split from `full_name` for older records), `pan_required` (for `amount`; `null` without one), `financial_year`, `pan_required_from`; and (4 Dec 2026) `accounts` — each Donor ID on the number: `{donor_id, name, type, type_label, pan, pan_required}`, the PAN masked (`ABCPX••••Z`) — and `pending_accounts` (`[{name}]`, registrations waiting for a Donor ID). `name` and `pan_required` are the first account's. Anyone who types a number sees the names, Donor IDs, types and masked PANs on it (owner's calls, 27 Nov and 4 Dec 2026) — never the full PAN, address or yearly total. `pan_required` is the same yes/no that creating the donation gives. |
| Register a donor | `POST /donor/api/v1/register_donor_by_mobile/` | **New.** `{first_name, middle_name, last_name, mobile, pan_no?, address, city, state, pincode}` (all three names required; for a new donor all four address parts too — address up to 200 characters, city up to 60, 6-digit pincode, a state from the API's `INDIAN_STATES_LIST`, and — for every state but "Other" — a city that is one of that state's districts and a pincode starting like that state's, from `constants/india_places.json`; 255 characters in all, else `INVALID_ADDRESS`) → `{status: "registered" \| "pending", donor_id?}`. Writes `donors_registration`; never registers a mobile (or PAN) twice. A PAN here only finds an existing donor — it isn't stored. **Another Donor ID on the same number** (4 Dec 2026): `new_account: true`, with `account_kind: "person"` (the names) or `"organisation"` (`organisation_name`, and `pan_no` required — `PAN_REQUIRED`); a person's PAN must be an individual's (`PAN_NOT_A_PERSON`), up to 10 Donor IDs a number (`TOO_MANY_ACCOUNTS`), one waiting registration at a time (`ACCOUNT_PENDING`), and a PAN on another mobile's donor is refused (`PAN_BELONGS_TO_ANOTHER_DONOR`). The same name again answers with the existing Donor ID. |
| Create the donation | `POST /donation_online/api/v1/create_donation_by_mobile/` | **New.** `{mobile, amount, purpose_of_donation, pan_no?, donor_id?}` → the `donation_online` row. `donor_id` (4 Dec 2026) picks one of the number's Donor IDs (else `DONOR_NOT_FOUND`); without it, the number's first. Enforces the PAN rule (`errorCode: PAN_REQUIRED`); a PAN given is kept on the donation (`pan_no`), refused if it's on a donor with another mobile. |
| Start Easebuzz | `POST /payment_integration/api/v1/easebuzz_checkout` | Existing, **changed**: charges the donation's saved amount — refuses a different one (`AMOUNT_MISMATCH`), an unknown donation (`DONATION_NOT_FOUND`) or one already paid (`ALREADY_PAID`). When Easebuzz is down, slow (15 s) or refuses, answers `EASEBUZZ_UNREACHABLE` / `EASEBUZZ_TIMEOUT` / `EASEBUZZ_ERROR` (HTTP 502) — before, an unreachable Easebuzz crashed the whole API process. |
| Payment status | `GET /donation_online/api/v1/get_donation_online/:id/` | Existing. Updated by Easebuzz's webhook + the API's scheduler (which also asks Easebuzz about payments the webhook missed). |
| Check a payment now | `POST /payment_integration/api/v1/easebuzz_verify_payment/` | **New** (30 Nov 2026). `{donation_online_id}` → first asks Easebuzz about the donation's unsettled orders and records the answer as the webhook would (same rules as the scheduler's status check, from the moment of checkout), then answers with the same record as `get_donation_online`. Each order is asked about at most once every 4 s, at most 5 questions to Easebuzz at a time, 8 s limit; if Easebuzz is slow or down, it still answers with the record. The receipt page uses it for every check, falling back to `get_donation_online` on an API without it. |
| Admin sign-in | `POST /donation_admin/api/v1/login/` | **New** (Dec 2026). `{username, password}` → `{token, expires_at, username}`, checked against the API's `.env` (`src/donation_admin/admin_common.js`). `WRONG_LOGIN` (401), `TOO_MANY_ATTEMPTS` (429), `ADMIN_NOT_SET_UP` (503). |
| Admin data | `GET /donation_admin/api/v1/summary/`, `/donations/`, `/donors/`, `/donors/:donor_id/`; `POST /donations/:id/check/` | **New** (Dec 2026). All need `Authorization: Bearer <token>` (else 401 `NOT_SIGNED_IN`). Filters and shapes are described at the top of each file in `src/donation_admin/`; `summary` includes the tally (`received`, `receipts`: `admin_tally.js`). `donors` takes `type` (`individual` / `non_individual` / `check`) and returns each row's `pan_type` and `accounts_on_mobile`, and `types` counts; `donations` takes `source` (`online` / `admin`). All read-only, except `check`, which asks Easebuzz and records the answer as the webhook would. |
| Admin: record, cancel | `POST /donation_admin/api/v1/donations/`; `POST /donations/:id/cancel/` | **New** (4 Dec 2026, `admin_record_donation.js`, `admin_cancel_donation.js`). `{donor_id, amount, date, mode: "bank_transfer" \| "cheque", reference, purpose_of_donation, pan_no?, note?, allow_receipted?}` → 201 `{id, …, pan_needed, financial_year, fy_total}`; a paid `donation_online` row with `created_by = donation_admin:<username>`, then the PAN hand-over. Refuses `DUPLICATE_REFERENCE`, `ALREADY_RECEIPTED` (an old-panel receipt with that reference — unless `allow_receipted`), `PAN_DIFFERS`, `PAN_BELONGS_TO_ANOTHER_DONOR`, `INVALID_*`. Cancel marks such an entry obsolete (`is_obsolete = 1`); anything else is `NOT_AN_ADMIN_ENTRY` (404). |

The three new endpoints live in `sarvam_donation_management/src/donor/` and `src/donation_online/`; the shared rules
(PAN at ₹1,000 or more, financial year, mobile matching, PAN hand-over) are in `src/donor/donor_by_mobile_helpers.js`.
Two deliberate exceptions to "don't touch the existing API" (Nov 2026):

- **One column:** `donation_online.pan_no` (`db_scripts/2026-11-23_donation_online_pan_no.sql`). A PAN typed with a
  donation waits there and is copied to `donors.pan_no` only once that payment succeeds — otherwise anyone who knows a
  donor's mobile number could attach a PAN to their record without paying.
- **Checkout charges the saved amount**, so a ₹500 donation can't be paid as ₹50,000 to get round the PAN rule.
  The old app sends the same amount it saved, so it's unaffected.

How the data lands:

- A new donor goes into `donors_registration` with no PAN. That table has no address column, only the old form's
  parts (`flat_no`, `name_of_building`, `street_name`, `landmark`, `locality`, `city`, `state`, `pincode`): the
  address line goes in `flat_no`, the next four stay empty, and city, state and pincode go in their own columns. The
  API's scheduler (`maintenance_job_scheduler.js`, every 3 s) creates the `donors` row and the Donor ID, as it already
  does, joining the non-empty parts with ", " into `donors.address` — "<address>, <city>, <state>, <pincode>". That column is `varchar(255)` and a longer address would
  make the insert fail on every run (no Donor ID, ever), so the API refuses an address over 255 characters in all.
- Easebuzz's webhook (`easebuzz_webhook.js`) writes `easebuzz_payments` and marks the donation `success` / `failed`;
  the scheduler (every 5 s) copies any result the webhook missed. On success both hand the donation's PAN to the
  donor if they have none (`applyDonationPan`).
- **If the webhook never arrives**, the scheduler asks Easebuzz itself (`src/payment_integration/easebuzz_status_check.js`,
  Nov 2026). Every 30 s it looks for orders from the last 24 hours whose donation isn't paid and that have no final
  status from the webhook. It asks Easebuzz's Transaction API about each one (`POST <dashboard>/transaction/v2/retrieve`,
  hash `sha512(key|txnid|salt)`; the dashboard is `testdashboard.easebuzz.in` for test keys and `dashboard.easebuzz.in` for
  live ones, or `EASEBUZZ_DASHBOARD_URL` in `payment_config.yaml`). It asks first a minute after checkout, then every
  minute up to 20 minutes, every 10 minutes up to 2 hours, then hourly. It records the answer as the webhook would
  (`easebuzz_payments` and `donation_online`, with `created_by` / `updated_by = easebuzz_status_check`):
  - a **success** at once, if the order id and the amount match the order;
  - **pending** changes nothing;
  - a **failure or cancellation** only once the order is 30 minutes old (the donor may still be in the payment
    window), and only turns a still-pending donation to `failed`. A later success still wins.

  The receipt page doesn't wait for this: each of its checks (`easebuzz_verify_payment`) asks Easebuzz at once, so a
  donor with the page open is confirmed within seconds. The scheduler covers a donor who closed the page. The logs
  show each question: `💳 Easebuzz status check: <order> → …` (scheduler) and `… (receipt page)` (API).
- Easebuzz may report an order more than once as it settles (`pending`, then `success` or `failure`). `pending` /
  `initiated` leave the donation pending (`helpers.isEasebuzzPending`, in the webhook and the scheduler); a later
  status replaces the stored one, and a recorded `success` is never overwritten. (Before Nov 2026 the first report
  won, so a UPI payment reported `pending` was marked failed and its later `success` was dropped as a duplicate.)
- The cause is saved in `donation_online.purpose_of_donation` as `Health`, `Education`, `Society`, `Spirituality` or
  `General Donation` (the value already used for open gifts). `Spirituality` is the cause now called **Mental Health**
  (owner, 2 Dec 2026: "we don't use the word Spirituality"): only its name changed, so its saved value, like its
  link slug `spirituality`, stays as it was, and earlier donations and the old admin panel still match it.
- The financial-year total counts `donation_online` rows with `payment_status = 'success'` for that Donor ID — bank
  transfers and cheques entered in the admin included.
- **One mobile, several Donor IDs; one PAN, several Donor IDs** (owner, 4 Dec 2026: "a donor can be a individual or
  proprietor in both the scenario he/she will use same mobile number"). A proprietorship has no PAN of its own, so
  a person's Donor ID and their proprietorship's share both the mobile and the PAN. So a PAN may sit on several
  Donor IDs **only when they share the mobile**; one on a donor with another mobile is still refused
  (`panBelongsToAnotherDonor`, `applyDonationPan`). The live data already has 8 PANs on 17 Donor IDs, each on one
  mobile (checked 4 Dec 2026).

## Connected to the main site

- The main site's Donate buttons use `donateHref()` (`Sarvamangal/src/lib/utils.ts`), which adds `?amount=&cause=<slug>`.
  The homepage banner (`HeroGive`) and the Give section both send the chosen tier's amount and cause.
- Cause slugs here (`src/lib/reference.ts` → `CAUSES`) must match the main site's cause slugs.
- The Donate URL is a CMS setting on the main site (Site settings → Donate URL). For local testing set it to
  `http://localhost:5173/`.
- Colours, type (Fraunces + Inter), buttons and form conventions copy the main site's design system
  (`Sarvamangal/design-system/sarvamangal/MASTER.md`). The trust's contact and registration facts are in
  `src/config.ts` — keep them in step with the main site's Site settings.

## Deploy the API changes first

The form needs the three new endpoints. Until the API server has them, every payment stops at
"Something went wrong while trying to create your Donor ID". In this order:

1. **Run** `db_scripts/2026-11-23_donation_online_pan_no.sql` on the database (adds `donation_online.pan_no`;
   safe to run twice). The new code writes that column, so do this first.
2. **Copy** these from `sarvam_donation_management` to the server:

   ```
   router/donor.js                                   (changed — 2 routes added)
   router/donation_online.js                         (changed — 1 route added)
   src/donor/donor_by_mobile_helpers.js              (new — checks city / district and pincode against the state)
   constants/india_places.json                       (new — the districts and pincode prefixes it checks)
   src/donor/get_donor_status_by_mobile.js           (new)
   src/donor/register_donor_by_mobile.js             (new)
   src/donation_online/create_donation_by_mobile.js  (new)
   src/payment_integration/easebuzz_checkout.js      (changed — charges the saved amount; survives Easebuzz being down)
   src/payment_integration/easebuzz_webhook.js       (changed — failed and pending payments; PAN hand-over)
   src/payment_integration/easebuzz_status_check.js  (new — asks Easebuzz when the webhook is missed)
   src/payment_integration/easebuzz_verify_payment.js (new — the receipt page's "check now")
   router/payment_integration.js                     (changed — 1 route added)
   maintenance_job_scheduler.js                      (changed — PAN hand-over; pending payments; runs the status check)
   router/index.js                                   (changed — 1 line: the admin routes)
   router/donation_admin.js                          (new — the admin routes)
   src/donation_admin/*.js                           (new — 10 files: sign-in, the admin pages' data, the tally,
                                                      and recording / cancelling a bank transfer or cheque)
   ```

3. **Check** `APP_BASE_DOMAIN` in the server's `appconfig/<env>/env_config.yaml` is this app's address
   (`https://donation.sarvamangaleducationtrust.org`) — it's Easebuzz's return address (`surl`/`furl`). It is already,
   on both the live and the test server — so test payments in redirect mode would return to the live site. With
   `EASEBUZZ_IFRAME: 1` (both servers, Nov 2026) the window answers the page instead and the address isn't used.
   **CORS:** the live server's `app.js` (edited on the server, not in git) only accepts requests from the
   `*.sarvamangaleducationtrust.org` addresses it lists. Serve this app from `donation.sarvamangaleducationtrust.org`,
   or add its address there — otherwise every POST from the form is blocked by the browser.
4. **Restart** the API (`app.js`) and the scheduler (`maintenance_job_scheduler.js`, same database — it issues
   Donor IDs and records payments).
5. **Easebuzz dashboard** → webhook URL = `<api>/payment_integration/api/v1/easebuzz_webhook/`, for the same
   environment (test or prod) as the keys in `payment_config.yaml`. The status check covers a missed webhook, but
   only after a minute or more, so set the webhook anyway. After a test payment, the scheduler's log should show
   `💳 Easebuzz status check:` lines. If they say "no payment yet (…)" for an order you paid, Easebuzz's message in
   the brackets gives the reason (a wrong key or hash, for example).
6. **Admin sign-in:** on the server, create `.env` next to `app.js` with `DONATION_ADMIN_USERNAME`,
   `DONATION_ADMIN_PASSWORD` and `DONATION_ADMIN_TOKEN_SECRET` (see "Admin — /admin" above and `.env.example`), then
   restart the API. It reads the file with `dotenv`, which is already installed.

Check: `GET <api>/donor/api/v1/get_donor_status_by_mobile/?mobile=9876543210` should answer with JSON, not
"Cannot GET" — the test API still answered "Cannot GET" on 23 Nov 2026.

**Running the API locally** instead: fill in `server_config/postgres_config.yaml` (host, user, password, database,
defaultSchema) and `payment_config.yaml` (Easebuzz test key and salt) with the test server's values, start
`node app.js` (and `node maintenance_job_scheduler.js` if no server runs it on that database), and set
`VITE_API_BASE_URL=http://localhost:9997` (the port in the repo's `app.js`; the live server's edited copy uses 5521). With empty credentials every query fails with
"SASL: … client password must be a string".

**When a payment step fails** in `npm run dev`, the message ends with a `[dev: …]` note naming the cause — a missing
endpoint (404), or an API that can't reach its database. Donors on the live site see only the plain message.

## Deploy

**On Vercel, step by step** (both sites, environment variables, CORS, DNS cut-over): `../Sarvamangal/DEPLOY.md`.
**Staging on the VPS** (`staging.donation.sarvamangaleducationtrust.org`, test API): `npm run build:staging`
(values in `.env.staging`), Apache serving `dist/` — `deploy/vps/` here, steps in `../Sarvamangal/deploy/vps/STAGING.md`.

It's a static single-page app: deploy `dist/`. Every path must fall back to `index.html`:
`public/.htaccess` does that on Apache, `vercel.json` on Vercel (plus `api/easebuzz-return.js`, the one function, for
Easebuzz's POST back — see "What a donor does").

**The old app also serves the admin panel** (`/admin`, donors, receipts, vouchers) from the same domain. Before pointing
`donation.sarvamangaleducationtrust.org` at this app, move the old app to another address (e.g. an `admin.` subdomain)
so the trust keeps its admin pages.

## Layout

```
api/easebuzz-return.js      Vercel only: Easebuzz's POST back → 303 to /receipt/:id
scripts/build-india-places.mjs   builds lib/india-places.ts and the API's constants/india_places.json
src/
  config.ts                 env + the trust's facts
  lib/api.ts                every API call, with the response envelope and error codes
  lib/easebuzz.ts           loads Easebuzz's checkout script on demand
  lib/pending.ts            the payment this tab started (sessionStorage)
  lib/reference.ts          causes, suggested amounts, PAN threshold fallback
  lib/india-places.ts       each state's districts and pincode prefixes (generated — see scripts/)
  lib/acknowledgement-pdf.ts
  lib/acknowledgement-share.ts   Share on WhatsApp
  features/donate/          DonatePage (link pre-fill), DonateForm, GiftSummary, useDonorStatus
  features/receipt/         ReceiptPage (status polling, acknowledgement, retry)
  features/admin/           /admin: AdminApp (sign-in, layout), Overview, Donations, Donors, a donor; adminApi.ts
  components/               layout (header, footer) and ui (Button, Field, Alert, Rupees)
```
