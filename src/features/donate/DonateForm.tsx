import { CircleAlert, CircleCheck, IdCard, LoaderCircle, Lock, Smartphone, UserPlus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { Rupees } from "@/components/ui/Rupees";
import { describedBy, errorId, inputClasses } from "@/components/ui/styles";
import { API_BASE_URL, EASEBUZZ_ENV, mainSite, trust } from "@/config";
import {
  ApiError,
  createDonationByMobile,
  devNote,
  friendlyError,
  getDonorStatus,
  logError,
  registerDonorByMobile,
  startEasebuzzCheckout,
  waitForRegistration,
  type DonorStatus,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { isGatewayPending, isGatewaySuccess, openEasebuzzCheckout } from "@/lib/easebuzz";
import { cleanAmount, displayFinancialYear, financialYearLabel, titleCase } from "@/lib/format";
import { recordGatewayResponse, savePending, type DonorForm } from "@/lib/pending";
import { CAUSES, INDIAN_STATES, PAN_REQUIRED_FROM, SUGGESTED_AMOUNTS, type Cause } from "@/lib/reference";
import {
  ADDRESS_LINE_MAX,
  ADDRESS_MAX,
  addressPartError,
  CITY_MAX,
  amountError,
  cityError,
  cleanDigits,
  cleanPan,
  districtsFor,
  mobileError,
  nameError,
  panError,
  pincodeError,
} from "@/lib/validation";

import { GiftSummary } from "./GiftSummary";
import { useDonorStatus } from "./useDonorStatus";

type Phase = "idle" | "registering" | "preparing" | "checkout";
/** Every form field, plus "addressTotal" for the whole address being too long. */
type Field = keyof DonorForm | "amount" | "pan" | "addressTotal" | "declaration";
type Errors = Partial<Record<Field, string>>;

/** Fields in page order, so the first error gets focus. */
const ORDER: Field[] = [
  "amount",
  "mobile",
  "firstName",
  "middleName",
  "lastName",
  "pan",
  "address",
  "state",
  "city",
  "pincode",
  "addressTotal",
  "declaration",
];
const FIELD_ID: Record<Field, string> = {
  amount: "don-amount",
  firstName: "don-first",
  middleName: "don-middle",
  lastName: "don-last",
  mobile: "don-mobile",
  pan: "don-pan",
  address: "don-address",
  city: "don-city",
  pincode: "don-pincode",
  state: "don-state",
  addressTotal: "don-address",
  declaration: "don-declaration",
};

/**
 * A new donor's address as the API's scheduler will store it in donors.address:
 * "<address>, <city>, <state>, <pincode>" (spaces and line breaks tidied, as the API does).
 */
const joinedAddress = (f: DonorForm) =>
  [f.address, f.city, f.state, f.pincode].map((part) => part.trim().replace(/\s+/g, " ")).join(", ");

function nameErrors(f: DonorForm): Errors {
  return {
    firstName: nameError(f.firstName, "first name") || undefined,
    middleName: nameError(f.middleName, "middle name") || undefined,
    lastName: nameError(f.lastName, "surname") || undefined,
  };
}

const NAME_FIELDS = [
  { key: "firstName", part: "first_name", id: "don-first", label: "First name", what: "first name", autoComplete: "given-name" },
  { key: "middleName", part: "middle_name", id: "don-middle", label: "Middle name", what: "middle name", autoComplete: "additional-name" },
  { key: "lastName", part: "last_name", id: "don-last", label: "Surname", what: "surname", autoComplete: "family-name" },
] as const;

function addressErrors(f: DonorForm): Errors {
  const found: Errors = {
    address: addressPartError(f.address, "address") || undefined,
    state: f.state ? undefined : "Choose your state.",
    // With no state yet, the state's error is enough: the city list waits for it.
    city: (f.state && cityError(f.city, f.state)) || undefined,
    pincode: pincodeError(f.pincode, f.state) || undefined,
  };
  if (!Object.values(found).some(Boolean) && joinedAddress(f).length > ADDRESS_MAX) {
    found.addressTotal = `Your address is too long — please shorten it to ${ADDRESS_MAX} characters in all (with city, state and pincode).`;
  }
  return found;
}

/** A pill — the cause choices and the suggested amounts share it. */
const pill = (on: boolean) =>
  cn(
    "inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-[0.95rem] font-semibold ring-1 transition-colors ring-inset select-none",
    on ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-ink/20 hover:ring-ink/45",
  );

export interface DonateFormInitial {
  amount: string;
  cause: Cause;
  form: DonorForm;
}

export function DonateForm({ initial }: { initial: DonateFormInitial }) {
  const navigate = useNavigate();
  const [cause, setCause] = useState<Cause>(initial.cause);
  // The amount is either a suggested chip or what's typed in "Other amount" — never both,
  // so typing a new amount can't append to a chip's value.
  const initialIsChip = SUGGESTED_AMOUNTS.includes(Number(initial.amount));
  const [chip, setChip] = useState<number | null>(initialIsChip ? Number(initial.amount) : null);
  const [custom, setCustom] = useState(initialIsChip ? "" : initial.amount);
  const amount = custom || (chip ? String(chip) : "");
  const [form, setForm] = useState<DonorForm>(initial.form);
  const [pan, setPan] = useState("");
  const [declared, setDeclared] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>("idle");
  const [requestError, setRequestError] = useState("");
  /** Creating the donation answered PAN_REQUIRED for this mobile + amount (the status check
   *  hadn't answered yet, or the year's total changed since). */
  const [serverWantsPan, setServerWantsPan] = useState<{ mobile: string; amount: string } | null>(null);
  const attempt = useRef(0);

  const amountValue = amount && !amountError(amount) ? Number(amount) : 0;
  const { check, panRequired: panForGift, setStatus } = useDonorStatus(form.mobile, amountValue);
  const status: DonorStatus | undefined = check?.state === "ready" ? check.status : undefined;

  const threshold = status?.pan_required_from ?? PAN_REQUIRED_FROM;
  const fyLabel = displayFinancialYear(status?.financial_year ?? financialYearLabel());
  // PAN rule — the API decides, from the donor it finds by mobile number: never asked if their
  // record already has a PAN; otherwise asked once this financial year's gifts, this one included,
  // reach the threshold or more (for a new donor: a gift of ₹1,000+). The field appears only when
  // the API has said so — on the mobile check, or on PAN_REQUIRED when the donation is created.
  // The form never guesses: a donor with a PAN on file is never asked.
  const panNeeded = panForGift === true || (serverWantsPan?.mobile === form.mobile && serverWantsPan.amount === amount);
  // Mobile number first: the API says whether it's a known donor (or one whose Donor ID is on its
  // way), and the name registered to it.
  const knownDonor = !!status && (status.registered || status.registration_pending);
  // Only a new donor gives an address — it goes with the Donor ID the API creates.
  const addressNeeded = !!status && !knownDonor;
  /** The chosen state's districts for "City / district" — null for "Other" (typed in) or no state yet. */
  const cityChoices = districtsFor(form.state);
  /** A known donor's name as registered: shown read-only, never sent back. */
  const registeredName = knownDonor ? (status?.name ?? null) : null;
  // The names appear once the number has been checked — read-only for a known donor, to fill in for
  // a new one (or when the check failed). A known donor with no name on record isn't asked for one.
  const namesShown = check?.state === "error" || (check?.state === "ready" && (!!registeredName || !knownDonor));
  const namesEditable = namesShown && !registeredName;

  const busy = phase !== "idle";
  const donorName = titleCase(
    (registeredName
      ? [registeredName.first_name, registeredName.middle_name, registeredName.last_name]
      : [form.firstName, form.middleName, form.lastName]
    ).join(" "),
  );

  const clearError = (field: Field) => errors[field] && setErrors((prev) => ({ ...prev, [field]: undefined }));
  const setField = (field: keyof DonorForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearError(field);
  };
  // Focus moves after the render that shows the field — it may only just be appearing (the PAN
  // field, or a new donor's names and address once the number's been checked). A frame callback
  // isn't enough: updates made after an await can render later than the next frame.
  const [focusRequest, setFocusRequest] = useState<{ field: Field; seq: number } | null>(null);
  useEffect(() => {
    if (focusRequest) document.getElementById(FIELD_ID[focusRequest.field])?.focus();
  }, [focusRequest]);
  const focusField = (field: Field) => setFocusRequest((prev) => ({ field, seq: (prev?.seq ?? 0) + 1 }));

  async function pay(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    const found: Errors = {
      amount: amountError(amount) || undefined,
      mobile: mobileError(form.mobile) || undefined,
      ...(namesEditable ? nameErrors(form) : {}),
      pan: (panNeeded && panError(pan)) || undefined,
      ...(addressNeeded ? addressErrors(form) : {}),
      declaration: declared ? undefined : "Please tick the declaration to continue.",
    };
    setErrors(found);
    setRequestError("");
    const first = ORDER.find((k) => found[k]);
    if (first) {
      focusField(first);
      return;
    }

    const thisAttempt = ++attempt.current;
    const mobile = form.mobile;
    const amountNumber = Number(amount);
    // Only when it's asked for (it's valid by now). The API keeps it with the donation and adds it
    // to the donor's record once the payment succeeds.
    const panToSend = panNeeded ? pan : null;
    let action = "check your details";

    try {
      // 1. Make sure this mobile number has a Donor ID (the API issues it).
      let known = status;
      if (!known) known = await getDonorStatus(mobile, { amount: amountNumber });
      if (!known.registered && !known.registration_pending && !addressNeeded) {
        // New donor, but the number hadn't been checked yet, so their details weren't on screen.
        setStatus(known);
        setErrors({ ...(namesEditable ? {} : nameErrors(form)), ...addressErrors(form) });
        focusField(namesEditable ? "address" : "firstName");
        return;
      }
      if (!known.registered) {
        setPhase("registering");
        action = "create your Donor ID";
        // Already registered a moment ago: just wait for the Donor ID (the names on screen are
        // the registered ones, read-only — nothing to send).
        let reg: { status: "registered" | "pending" } = { status: "pending" };
        if (!known.registration_pending) {
          const result = await registerNewDonor();
          if (!result) return; // the address was refused — explained on screen
          reg = result;
        }
        if (reg.status === "pending") {
          const ready = await waitForRegistration(mobile, { amount: amountNumber });
          if (!ready) {
            setRequestError(
              "Your details are saved, but your Donor ID is taking longer than usual. Please wait a minute and press Pay again — you won't be registered twice.",
            );
            setPhase("idle");
            return;
          }
          setStatus(ready);
        }
      }

      // 2. The donation. The API checks the PAN rule (PAN_REQUIRED) and keeps the PAN with it.
      setPhase("preparing");
      action = "start your payment";
      let created: { id: number; donor_id: string };
      try {
        created = await createDonationByMobile({
          mobile,
          amount: amountNumber,
          purpose_of_donation: cause.value,
          pan_no: panToSend,
        });
      } catch (err) {
        const handled = handleDonationError(err);
        if (handled) {
          setPhase("idle");
          return;
        }
        throw err;
      }

      // 3. Easebuzz.
      const order = await startEasebuzzCheckout({ donation_online_id: created.id, amount: amountNumber });
      savePending({
        donationId: created.id,
        orderId: order.order_id,
        donorId: created.donor_id,
        donorName,
        amount: amountNumber,
        cause: cause.value,
        startedAt: new Date().toISOString(),
        form,
      });

      setPhase("checkout");
      action = "open the secure payment window";
      const response = await openEasebuzzCheckout({
        merchantKey: order.access_key,
        accessKey: order.access_key_data,
        env: EASEBUZZ_ENV,
      });
      recordGatewayResponse(created.id, response);
      // A response from an attempt the donor abandoned still counts if the money went through — or
      // may still go through (pending): the receipt page then asks them not to pay again.
      if (thisAttempt === attempt.current || isGatewaySuccess(response) || isGatewayPending(response)) {
        navigate(`/receipt/${created.id}`);
      }
    } catch (err) {
      logError(action, err);
      if (thisAttempt === attempt.current) {
        setRequestError(friendlyError(err, action));
        setPhase("idle");
      }
    }

    /** register_donor_by_mobile with what the new donor typed; null if the API refused the address. */
    async function registerNewDonor(): Promise<{ status: "registered" | "pending" } | null> {
      try {
        return await registerDonorByMobile({
          first_name: form.firstName.trim(),
          middle_name: form.middleName.trim(),
          last_name: form.lastName.trim(),
          mobile,
          pan_no: panToSend,
          address: form.address.trim().replace(/\s+/g, " "),
          city: form.city.trim(),
          state: form.state,
          pincode: form.pincode,
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === "INVALID_ADDRESS") {
          // The API's own words (e.g. "Choose a state from the list") — written for donors.
          logError("register", err);
          setRequestError(`Please check your address: ${err.detail.replace(/\.$/, "")}.`);
          setPhase("idle");
          focusField("address");
          return null;
        }
        throw err;
      }
    }

    function handleDonationError(err: unknown): boolean {
      if (!(err instanceof ApiError)) return false;
      logError("create donation", err);
      switch (err.code) {
        case "PAN_REQUIRED":
          setServerWantsPan({ mobile, amount });
          setErrors({ pan: "Please enter your PAN to continue." });
          focusField("pan");
          return true;
        case "INVALID_PAN":
          setErrors({ pan: panError("x") });
          focusField("pan");
          return true;
        case "PAN_BELONGS_TO_ANOTHER_DONOR":
          setErrors({
            pan: `This PAN is registered with a different mobile number. Please use that number, or call us on ${trust.phone}.`,
          });
          focusField("pan");
          return true;
        case "DONOR_NOT_FOUND":
          setRequestError("Your Donor ID isn't ready yet. Please wait a minute and press Pay again.");
          return true;
        default:
          return false;
      }
    }
  }

  function abandonCheckout() {
    attempt.current++;
    setPhase("idle");
  }

  const nameBlur = (field: "firstName" | "middleName" | "lastName", what: string) => () =>
    setErrors((p) => ({ ...p, [field]: (form[field] && nameError(form[field], what)) || undefined }));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
      <section
        aria-label="Donation form"
        className="rounded-[1.5rem] bg-white p-4 shadow-[0_24px_48px_-36px_rgb(23_25_59/0.45)] ring-1 ring-line sm:p-7"
      >
        <form onSubmit={pay} noValidate>
          <fieldset disabled={busy} className="min-w-0 space-y-6">
            {/* ---------------------------------------------------------- cause */}
            <div role="radiogroup" aria-labelledby="cause-label">
              <GroupLabel id="cause-label">Cause</GroupLabel>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {CAUSES.map((c) => {
                  const selected = c.slug === cause.slug;
                  return (
                    <label
                      key={c.slug}
                      title={c.tagline}
                      className={cn(
                        pill(selected),
                        "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson",
                      )}
                    >
                      <input
                        type="radio"
                        name="cause"
                        value={c.slug}
                        checked={selected}
                        onChange={() => setCause(c)}
                        className="sr-only"
                      />
                      <span>{c.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-sm text-ink-muted">{cause.tagline}</p>
            </div>

            {/* ---------------------------------------------------------- amount */}
            <div>
              <GroupLabel id="amount-label">Amount</GroupLabel>
              <div className="mt-2.5 flex flex-wrap items-center gap-2" role="group" aria-labelledby="amount-label">
                {SUGGESTED_AMOUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={!custom && chip === n}
                    onClick={() => {
                      setChip(n);
                      setCustom("");
                      clearError("amount");
                    }}
                    className={cn(pill(!custom && chip === n), "tabular")}
                  >
                    <Rupees amount={n} />
                  </button>
                ))}
                <div className="relative w-full min-[400px]:w-44">
                  <span
                    className="rupee pointer-events-none absolute inset-y-0 left-4 flex items-center text-ink-muted"
                    aria-hidden
                  >
                    ₹
                  </span>
                  <input
                    id="don-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label="Other amount, in rupees"
                    value={custom}
                    onChange={(e) => {
                      const next = cleanAmount(e.target.value);
                      setCustom(next);
                      if (next) setChip(null);
                      clearError("amount");
                    }}
                    onBlur={() => custom && setErrors((prev) => ({ ...prev, amount: amountError(custom) || undefined }))}
                    placeholder="Other amount"
                    className={cn(
                      inputClasses(!!errors.amount),
                      "min-h-11 rounded-full pl-9 font-semibold tabular",
                      custom && !errors.amount && "border-ink ring-1 ring-ink",
                    )}
                    {...describedBy("don-amount", { error: errors.amount })}
                  />
                </div>
              </div>
              {errors.amount ? (
                <p id={errorId("don-amount")} className="mt-1.5 text-sm font-medium text-crimson">
                  {errors.amount}
                </p>
              ) : null}
            </div>

            {/* ---------------------------------------------------------- donor */}
            <div className="border-t border-line pt-6">
              <GroupLabel as="h2" required={false}>
                Your details
              </GroupLabel>
              {/* The mobile number comes first: it finds a returning donor's details. */}
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="don-mobile" className="mb-1.5 block text-[0.95rem] font-medium text-ink">
                    Mobile number
                    <span className="ml-0.5 text-crimson" aria-hidden>
                      *
                    </span>
                  </label>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-ink-muted tabular"
                      aria-hidden
                    >
                      +91
                    </span>
                    <input
                      id="don-mobile"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      maxLength={10}
                      value={form.mobile}
                      onChange={(e) => setField("mobile", cleanDigits(e.target.value, 10))}
                      onBlur={() => form.mobile && setErrors((p) => ({ ...p, mobile: mobileError(form.mobile) || undefined }))}
                      className={cn(inputClasses(!!errors.mobile), "pl-13 tabular")}
                      {...describedBy("don-mobile", { error: errors.mobile, hint: "status" })}
                    />
                  </div>
                  {errors.mobile ? (
                    <p id={errorId("don-mobile")} className="mt-1.5 text-sm font-medium text-crimson">
                      {errors.mobile}
                    </p>
                  ) : null}
                </div>
              </div>

              {errors.mobile ? null : <MobileStatus check={check} />}

              {namesShown ? (
                <div className="step-enter mt-4">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                    {NAME_FIELDS.map((f) =>
                      registeredName ? (
                        <TextField
                          key={f.key}
                          id={f.id}
                          label={f.label}
                          required
                          readOnly
                          aria-readonly
                          autoComplete="off"
                          wrapperClassName={f.key === "lastName" ? "col-span-2 sm:col-span-1" : undefined}
                          value={titleCase(registeredName[f.part])}
                        />
                      ) : (
                        <TextField
                          key={f.key}
                          id={f.id}
                          label={f.label}
                          required
                          autoComplete={f.autoComplete}
                          wrapperClassName={f.key === "lastName" ? "col-span-2 sm:col-span-1" : undefined}
                          value={form[f.key]}
                          onChange={(e) => setField(f.key, e.target.value)}
                          onBlur={nameBlur(f.key, f.what)}
                          error={errors[f.key]}
                        />
                      ),
                    )}
                  </div>
                  {registeredName ? (
                    <p className="mt-2 text-sm text-ink-muted">
                      These are the details registered to this number. Not you? Use your own mobile number, or call us
                      on{" "}
                      <a
                        href={`tel:${trust.phone.replace(/\s/g, "")}`}
                        className="font-medium whitespace-nowrap text-ink underline underline-offset-2"
                      >
                        {trust.phone}
                      </a>
                      .
                    </p>
                  ) : null}
                </div>
              ) : null}

              {panNeeded ? (
                <div className="step-enter mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                  <TextField
                    id="don-pan"
                    label="PAN"
                    required
                    wrapperClassName="col-span-2 sm:col-span-1"
                    value={pan}
                    onChange={(e) => {
                      setPan(cleanPan(e.target.value));
                      clearError("pan");
                    }}
                    onBlur={() => pan.length === 10 && setErrors((p) => ({ ...p, pan: panError(pan) || undefined }))}
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="font-medium tracking-[0.12em] uppercase tabular placeholder:tracking-[0.12em]"
                    error={errors.pan}
                  />
                </div>
              ) : null}

              {panNeeded ? (
                <p
                  role="status"
                  className="step-enter mt-3 flex gap-2.5 rounded-xl bg-marigold-soft/50 px-3.5 py-2.5 text-sm leading-relaxed text-ink ring-1 ring-marigold/50"
                >
                  <IdCard className="mt-0.5 size-4 shrink-0 text-crimson-deep" aria-hidden />
                  <span>
                    <span className="font-semibold">PAN needed:</span> with this gift, your donations in this financial
                    year ({fyLabel}) come to <Rupees amount={threshold} /> or more, so please provide your PAN — it's
                    required under government guidelines.
                  </span>
                </p>
              ) : null}

              {addressNeeded ? (
                <div role="group" aria-labelledby="address-label" className="step-enter mt-6">
                  <GroupLabel id="address-label" as="h3" required={false}>
                    Your address
                  </GroupLabel>
                  <p className="mt-1 text-sm text-ink-muted">We need it once, to create your Donor ID.</p>
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                    <TextAreaField
                      id="don-address"
                      label="Address"
                      required
                      rows={2}
                      autoComplete="street-address"
                      maxLength={ADDRESS_LINE_MAX}
                      hint="Flat / house no., building or chawl, street, landmark and locality."
                      wrapperClassName="col-span-2 sm:col-span-3"
                      value={form.address}
                      onChange={(e) => {
                        setField("address", e.target.value);
                        clearError("addressTotal");
                      }}
                      error={errors.address}
                    />
                    <SelectField
                      id="don-state"
                      label="State"
                      required
                      autoComplete="address-level1"
                      wrapperClassName="col-span-2 sm:col-span-1"
                      value={form.state}
                      onChange={(e) => {
                        const state = e.target.value;
                        const choices = districtsFor(state);
                        // A district from another state's list doesn't carry over.
                        setForm((prev) => ({ ...prev, state, city: choices && !choices.includes(prev.city) ? "" : prev.city }));
                        setErrors((prev) => ({
                          ...prev,
                          state: undefined,
                          city: undefined,
                          addressTotal: undefined,
                          // A full pincode is checked against the new state straight away.
                          pincode: form.pincode.length === 6 ? pincodeError(form.pincode, state) || undefined : prev.pincode,
                        }));
                      }}
                      error={errors.state}
                    >
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </SelectField>
                    {form.state && !cityChoices ? (
                      // "Other": no list to choose from, so the city or town is typed in.
                      <TextField
                        id="don-city"
                        label="City / town"
                        required
                        autoComplete="address-level2"
                        maxLength={CITY_MAX}
                        wrapperClassName="col-span-2 sm:col-span-1"
                        value={form.city}
                        onChange={(e) => {
                          setField("city", e.target.value);
                          clearError("addressTotal");
                        }}
                        error={errors.city}
                      />
                    ) : (
                      <SelectField
                        id="don-city"
                        label="City / district"
                        required
                        disabled={!form.state}
                        hint={form.state ? undefined : "Choose your state first."}
                        wrapperClassName="col-span-2 sm:col-span-1"
                        value={form.city}
                        onChange={(e) => {
                          setField("city", e.target.value);
                          clearError("addressTotal");
                        }}
                        error={errors.city}
                      >
                        <option value="">{form.state ? "Select city / district" : "Select state first"}</option>
                        {(cityChoices ?? []).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </SelectField>
                    )}
                    <TextField
                      id="don-pincode"
                      label="Pincode"
                      required
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      className="tabular"
                      value={form.pincode}
                      onChange={(e) => {
                        setField("pincode", cleanDigits(e.target.value, 6));
                        clearError("addressTotal");
                      }}
                      onBlur={() =>
                        form.pincode && setErrors((p) => ({ ...p, pincode: pincodeError(form.pincode, form.state) || undefined }))
                      }
                      error={errors.pincode}
                    />
                  </div>
                  {errors.addressTotal ? (
                    <p id="don-address-total-error" className="mt-2 text-sm font-medium text-crimson">
                      {errors.addressTotal}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </fieldset>

          {/* ------------------------------------------------------------ declaration + pay */}
          <div className="mt-6 border-t border-line pt-5">
            <label className="flex cursor-pointer gap-3 text-sm leading-relaxed text-ink-soft">
              <input
                id="don-declaration"
                type="checkbox"
                checked={declared}
                disabled={busy}
                onChange={(e) => {
                  setDeclared(e.target.checked);
                  if (e.target.checked) clearError("declaration");
                }}
                className="mt-0.5 size-5 shrink-0 accent-crimson"
                {...describedBy("don-declaration", { error: errors.declaration })}
              />
              <span>
                I confirm the information I've entered is true to the best of my knowledge, and that I'm an Indian
                citizen living in India (we can't accept donations from NRIs or from abroad —{" "}
                <a href={mainSite.donations} className="font-medium text-ink underline underline-offset-2">
                  terms
                </a>
                ).
              </span>
            </label>
            {errors.declaration ? (
              <p id={errorId("don-declaration")} className="mt-1.5 pl-8 text-sm font-medium text-crimson">
                {errors.declaration}
              </p>
            ) : null}

            <div aria-live="polite">
              {requestError ? (
                <Alert tone="error" role="alert" className="mt-4">
                  {requestError}
                </Alert>
              ) : null}
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
                {phase === "registering" ? (
                  "Creating your Donor ID…"
                ) : phase === "preparing" ? (
                  "Setting up your payment…"
                ) : phase === "checkout" ? (
                  "Waiting for Easebuzz…"
                ) : (
                  <>
                    <Lock aria-hidden />
                    {amountValue ? (
                      <span>
                        Pay <Rupees amount={amountValue} /> securely
                      </span>
                    ) : (
                      "Pay securely"
                    )}
                  </>
                )}
              </Button>
              {phase === "checkout" ? (
                <p className="text-sm text-ink-muted">
                  Finish paying in the Easebuzz window. Closed it?{" "}
                  <button type="button" onClick={abandonCheckout} className="font-medium text-crimson underline underline-offset-2">
                    Start again
                  </button>
                </p>
              ) : (
                <p className="text-sm text-ink-muted">
                  Secure payment by Easebuzz — UPI, cards or net banking.
                  <br className="max-sm:hidden" /> Eligible for 80G tax deduction.
                </p>
              )}
            </div>
          </div>
        </form>
      </section>

      <GiftSummary amount={amountValue || null} cause={cause.label} donorName={donorName} />
    </div>
  );
}

/** Small label above a group of fields (Cause, Amount, Your details). */
function GroupLabel({
  id,
  as: Tag = "p",
  required = true,
  children,
}: {
  id?: string;
  as?: "p" | "h2" | "h3";
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <Tag id={id} className="font-sans text-[0.95rem] leading-tight font-semibold text-ink">
      {children}
      {required ? (
        <span className="ml-0.5 text-crimson" aria-hidden>
          *
        </span>
      ) : null}
    </Tag>
  );
}

function MobileStatus({ check }: { check: ReturnType<typeof useDonorStatus>["check"] }) {
  let icon: ReactNode;
  let text: string;
  if (!check) {
    icon = <Smartphone className="size-4 text-ink-muted" aria-hidden />;
    text = "Start with your mobile number — if you've given before, we'll fill in your name.";
  } else if (check.state === "error") {
    icon = <CircleAlert className="size-4 text-crimson-deep" aria-hidden />;
    text = `We couldn't check this number just now. Fill in your details below — we'll check again when you pay. ${devNote(check.error)}`.trim();
  } else if (check.state === "checking") {
    icon = <LoaderCircle className="size-4 text-ink-muted motion-safe:animate-spin" aria-hidden />;
    text = "Checking this number…";
  } else if (check.status.registered) {
    icon = <CircleCheck className="size-4 text-success" aria-hidden />;
    text = "Welcome back — we've found your Donor ID. We'll add this gift to it.";
    // An API without `name` runs older backend code: the names can't be shown. Say so in dev.
    if (import.meta.env.DEV && !("name" in check.status)) {
      text += ` [dev: ${API_BASE_URL} answers get_donor_status_by_mobile without "name" — it runs older sarvam_donation_management code. Deploy the current donor_by_mobile_helpers.js, get_donor_status_by_mobile.js and register_donor_by_mobile.js.]`;
    }
  } else if (check.status.registration_pending) {
    icon = <LoaderCircle className="size-4 text-ink-muted motion-safe:animate-spin" aria-hidden />;
    text = "This number was registered a moment ago — its Donor ID is on its way.";
  } else {
    icon = <UserPlus className="size-4 text-ink-muted" aria-hidden />;
    text = "New here? Fill in your details below — we'll create your Donor ID when you pay.";
  }
  return (
    <p id="don-mobile-hint" className="mt-2 flex items-start gap-2 text-sm text-ink-muted" aria-live="polite">
      <span className="mt-0.5">{icon}</span>
      <span>{text}</span>
    </p>
  );
}
