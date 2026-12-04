import { Building2, CircleAlert, CircleCheck, IdCard, LoaderCircle, Lock, Plus, Smartphone, UserPlus, UserRound } from "lucide-react";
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
  waitForNewAccount,
  waitForRegistration,
  type DonorAccount,
  type DonorStatus,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { isGatewayPending, isGatewaySuccess, openEasebuzzCheckout } from "@/lib/easebuzz";
import { cleanAmount, displayFinancialYear, financialYearLabel, titleCase } from "@/lib/format";
import { panType } from "@/lib/pan";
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
  organisationNameError,
  panError,
  pincodeError,
} from "@/lib/validation";

import { GiftSummary } from "./GiftSummary";
import { useDonorStatus } from "./useDonorStatus";

type Phase = "idle" | "registering" | "preparing" | "checkout";
/**
 * Every form field, plus "addressTotal" for the whole address being too long, "account" for which of
 * the number's Donor IDs gives, and "orgName" for a firm's, company's or trust's name.
 */
type Field = keyof DonorForm | "amount" | "pan" | "addressTotal" | "declaration" | "account" | "orgName";
/** Who a new Donor ID is for: a person (first, middle and surname), or a firm, company or trust (one name). */
type Kind = "person" | "organisation";
/** The "account" choice for registering another Donor ID on a number that has some. */
const NEW_ACCOUNT = "new";
type Errors = Partial<Record<Field, string>>;

/** Fields in page order, so the first error gets focus. */
const ORDER: Field[] = [
  "amount",
  "mobile",
  "account",
  "orgName",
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
  account: "don-account",
  orgName: "don-org",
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
  /** Creating the donation answered PAN_REQUIRED for this mobile + amount + Donor ID (the status
   *  check hadn't answered yet, or the year's total changed since). */
  const [serverWantsPan, setServerWantsPan] = useState<{ mobile: string; amount: string; account: string } | null>(null);
  /** Which of the number's Donor IDs gives — a donor_id, or NEW_ACCOUNT — for the number it was chosen for. */
  const [choice, setChoice] = useState<{ mobile: string; value: string }>({ mobile: "", value: "" });
  const [kind, setKind] = useState<Kind>("person");
  const [orgName, setOrgName] = useState("");
  const attempt = useRef(0);

  const amountValue = amount && !amountError(amount) ? Number(amount) : 0;
  const { check, panRequired: panForNumber, accountPanRequired, setStatus } = useDonorStatus(form.mobile, amountValue);
  const status: DonorStatus | undefined = check?.state === "ready" ? check.status : undefined;

  const threshold = status?.pan_required_from ?? PAN_REQUIRED_FROM;
  const fyLabel = displayFinancialYear(status?.financial_year ?? financialYearLabel());
  // Mobile number first: the API says whether it's a known donor (or one whose Donor ID is on its
  // way), and the Donor IDs registered to it.
  const knownDonor = !!status && (status.registered || status.registration_pending);
  // A number can have several Donor IDs — a person and their proprietorship (same PAN), a family, a
  // firm, company or trust (owner's call, 4 Dec 2026): the donor chooses which gives, or adds another.
  // An API without `accounts` (older) has one Donor ID per number, as before.
  const accounts: DonorAccount[] = status?.registered ? (status.accounts ?? []) : [];
  const chosen = choice.mobile === form.mobile ? choice.value : "";
  const accountId = chosen || (accounts.length === 1 ? accounts[0].donor_id : "");
  const newAccount = accounts.length > 0 && accountId === NEW_ACCOUNT;
  const account = accounts.find((a) => a.donor_id === accountId);
  // A new Donor ID — for a new number, or another account on a known one — needs who it's for (a
  // person's three names, or a firm's name) and an address. Also shown when the check failed.
  const newDetails = check?.state === "error" || (check?.state === "ready" && !knownDonor) || newAccount;
  const organisation = newDetails && kind === "organisation";
  const addressNeeded = (!!status && !knownDonor) || newAccount;
  /** The chosen state's districts for "City / district" — null for "Other" (typed in) or no state yet. */
  const cityChoices = districtsFor(form.state);
  /** A known donor's name as registered (an older API, or a Donor ID on its way): read-only, never sent back. */
  const registeredName = knownDonor && !accounts.length ? (status?.name ?? null) : null;
  const namesShown = newDetails ? kind === "person" : check?.state === "ready" && !!registeredName;
  const namesEditable = newDetails && kind === "person";
  // PAN rule — the API decides, for the Donor ID that gives: never asked if its record already has a
  // PAN; otherwise asked once this financial year's gifts, this one included, reach the threshold or
  // more (a new Donor ID: a gift of ₹1,000+). A firm, company or trust that's registering always gives
  // its PAN (it says what kind of donor it is). The field appears only when the API has said so — on
  // the mobile check, or on PAN_REQUIRED when the donation is created. The form never guesses: a
  // Donor ID with a PAN on file is never asked.
  const panForGift = organisation
    ? true
    : newAccount
      ? amountValue
        ? amountValue >= threshold
        : undefined
      : accounts.length
        ? account
          ? accountPanRequired(account.donor_id)
          : undefined
        : panForNumber;
  const panNeeded =
    panForGift === true ||
    (serverWantsPan?.mobile === form.mobile &&
      serverWantsPan.amount === amount &&
      (!serverWantsPan.account || serverWantsPan.account === accountId));

  const busy = phase !== "idle";
  const donorName = organisation
    ? orgName.trim().replace(/\s+/g, " ")
    : titleCase(
        account
          ? (account.name ?? account.donor_id)
          : (registeredName && !newDetails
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

  /** A PAN that doesn't fit who's registering: a company's, firm's or trust's PAN for a person. */
  const panKindError = (value: string) => {
    if (!namesEditable) return "";
    const type = panType(value);
    return type.group === "non_individual"
      ? `This PAN isn't a person's (its 4th letter, ${value[3]}, means: ${type.label}). To give as a firm, company or trust, choose that above.`
      : "";
  };

  async function pay(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    const found: Errors = {
      amount: amountError(amount) || undefined,
      mobile: mobileError(form.mobile) || undefined,
      account: accounts.length > 1 && !accountId ? "Choose who is giving." : undefined,
      orgName: (organisation && organisationNameError(orgName)) || undefined,
      ...(namesEditable ? nameErrors(form) : {}),
      pan: (panNeeded && (panError(pan) || panKindError(pan))) || undefined,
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
    /** A new Donor ID's name, as registered. */
    const newName = organisation
      ? orgName.trim().replace(/\s+/g, " ")
      : [form.firstName, form.middleName, form.lastName].map((n) => n.trim()).join(" ");
    /** The Donor ID that gives; undefined: the number's only one (or, for an unknown number, the PAN's). */
    let donorId: string | undefined;
    let action = "check your details";

    try {
      // 1. Which Donor ID gives — making sure it exists (the API issues it).
      let known = status;
      if (!known) known = await getDonorStatus(mobile, { amount: amountNumber });
      const knownAccounts = known.registered ? (known.accounts ?? []) : [];
      if (!status && knownAccounts.length > 1) {
        // The number's Donor IDs weren't on screen yet (the check hadn't answered): choose one first.
        setStatus(known);
        setErrors({ account: "This number has more than one Donor ID. Choose who is giving." });
        focusField("account");
        return;
      }
      if (!known.registered && !known.registration_pending && !addressNeeded) {
        // New donor, but the number hadn't been checked yet, so their details weren't on screen.
        setStatus(known);
        setErrors({ ...(namesEditable || organisation ? {} : nameErrors(form)), ...addressErrors(form) });
        focusField(namesEditable || organisation ? "address" : "firstName");
        return;
      }
      if (known.registered && newAccount) {
        // Another Donor ID on a number that has some: a firm, company or trust, or someone else.
        setPhase("registering");
        action = "create the new Donor ID";
        const reg = await register(true);
        if (!reg) return; // refused — explained on screen
        donorId = reg.donor_id;
        if (!donorId) {
          const ready = await waitForNewAccount(
            mobile,
            knownAccounts.map((a) => a.donor_id),
            newName,
            { amount: amountNumber },
          );
          if (!ready) {
            setRequestError(
              "The new account's details are saved, but its Donor ID is taking longer than usual. Please wait a minute and press Pay again — it won't be registered twice.",
            );
            setPhase("idle");
            return;
          }
          setStatus(ready.status);
          donorId = ready.donorId;
        }
        // It's one of the number's Donor IDs now: another try gives from it.
        setChoice({ mobile, value: donorId });
      } else if (known.registered) {
        // The Donor ID chosen — or the number's only one. (An older API lists none: it uses the number's.)
        donorId = account?.donor_id ?? (knownAccounts.length === 1 ? knownAccounts[0].donor_id : undefined);
      } else {
        setPhase("registering");
        action = "create your Donor ID";
        // Already registered a moment ago: just wait for the Donor ID (the names on screen are
        // the registered ones, read-only — nothing to send).
        let reg: { status: "registered" | "pending" } = { status: "pending" };
        if (!known.registration_pending) {
          const result = await register(false);
          if (!result) return; // refused — explained on screen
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
          ...(donorId ? { donor_id: donorId } : {}),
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

    /**
     * register_donor_by_mobile with what was typed — a person's names or a firm's name, and the address;
     * another: another Donor ID on a number that has some. null if the API refused (explained on screen).
     */
    async function register(another: boolean): Promise<{ status: "registered" | "pending"; donor_id?: string } | null> {
      try {
        return await registerDonorByMobile({
          account_kind: organisation ? "organisation" : "person",
          ...(organisation
            ? { organisation_name: newName }
            : { first_name: form.firstName.trim(), middle_name: form.middleName.trim(), last_name: form.lastName.trim() }),
          ...(another ? { new_account: true } : {}),
          mobile,
          pan_no: panToSend,
          address: form.address.trim().replace(/\s+/g, " "),
          city: form.city.trim(),
          state: form.state,
          pincode: form.pincode,
        });
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        logError("register", err);
        switch (err.code) {
          case "INVALID_ADDRESS":
            // The API's own words (e.g. "Choose a state from the list") — written for donors.
            setRequestError(`Please check your address: ${err.detail.replace(/\.$/, "")}.`);
            focusField("address");
            break;
          case "INVALID_NAME":
            setRequestError(`Please check the name: ${err.detail.replace(/\.$/, "")}.`);
            focusField(organisation ? "orgName" : "firstName");
            break;
          case "PAN_REQUIRED":
          case "INVALID_PAN":
            setErrors({ pan: organisation ? "Enter the PAN of the firm, company or trust." : panError("x") });
            focusField("pan");
            break;
          case "PAN_NOT_A_PERSON":
            setErrors({ pan: "This PAN isn't a person's. To give as a firm, company or trust, choose that above." });
            focusField("pan");
            break;
          case "PAN_BELONGS_TO_ANOTHER_DONOR":
            setErrors({
              pan: `This PAN is registered with a different mobile number. Please use that number, or call us on ${trust.phone}.`,
            });
            focusField("pan");
            break;
          case "ACCOUNT_PENDING":
            setRequestError("Another account on this number was registered a moment ago. Please wait a minute and press Pay again.");
            break;
          case "TOO_MANY_ACCOUNTS":
            setRequestError(`This number already has as many Donor IDs as it can. Please call us on ${trust.phone}.`);
            break;
          default:
            throw err;
        }
        setPhase("idle");
        return null;
      }
    }

    function handleDonationError(err: unknown): boolean {
      if (!(err instanceof ApiError)) return false;
      logError("create donation", err);
      switch (err.code) {
        case "PAN_REQUIRED":
          setServerWantsPan({ mobile, amount, account: donorId ?? "" });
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
          setRequestError(
            donorId
              ? "We couldn't find that Donor ID on this number. Please check the number and choose again."
              : "Your Donor ID isn't ready yet. Please wait a minute and press Pay again.",
          );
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

              {accounts.length ? (
                <AccountPicker
                  accounts={accounts}
                  pending={status?.pending_accounts ?? []}
                  value={accountId}
                  onChange={(value) => {
                    setChoice({ mobile: form.mobile, value });
                    setErrors((p) => ({ ...p, account: undefined, pan: undefined }));
                  }}
                  error={errors.account}
                />
              ) : null}

              {newDetails ? (
                <KindChoice
                  kind={kind}
                  onChange={(next) => {
                    setKind(next);
                    setErrors((p) => ({ ...p, orgName: undefined, pan: undefined, firstName: undefined, middleName: undefined, lastName: undefined }));
                  }}
                />
              ) : null}

              {organisation ? (
                <div className="step-enter mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                  <TextField
                    id="don-org"
                    label="Name of the firm, company or trust"
                    required
                    autoComplete="organization"
                    maxLength={100}
                    hint="A proprietorship can use its trade name."
                    wrapperClassName="col-span-2"
                    value={orgName}
                    onChange={(e) => {
                      setOrgName(e.target.value);
                      clearError("orgName");
                    }}
                    onBlur={() => orgName && setErrors((p) => ({ ...p, orgName: organisationNameError(orgName) || undefined }))}
                    error={errors.orgName}
                  />
                </div>
              ) : null}

              {namesShown ? (
                <div className="step-enter mt-4">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                    {NAME_FIELDS.map((f) =>
                      !namesEditable && registeredName ? (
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
                  {!namesEditable && registeredName ? (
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
                    label={organisation ? "PAN of the firm, company or trust" : "PAN"}
                    required
                    hint={organisation ? "For a proprietorship, the proprietor's own PAN." : undefined}
                    wrapperClassName={organisation ? "col-span-2" : "col-span-2 sm:col-span-1"}
                    value={pan}
                    onChange={(e) => {
                      setPan(cleanPan(e.target.value));
                      clearError("pan");
                    }}
                    onBlur={() => pan.length === 10 && setErrors((p) => ({ ...p, pan: panError(pan) || panKindError(pan) || undefined }))}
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
                  {organisation ? (
                    <span>
                      <span className="font-semibold">PAN needed:</span> please give the PAN of the firm, company or trust
                      — it goes on its 80G receipt.
                    </span>
                  ) : (
                    <span>
                      <span className="font-semibold">PAN needed:</span> with this gift, your donations in this financial
                      year ({fyLabel}) come to <Rupees amount={threshold} /> or more, so please provide your PAN — it's
                      required under government guidelines.
                    </span>
                  )}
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

/**
 * The Donor IDs on this number — a person and their proprietorship, a family, a firm… — to choose which
 * one gives, or another, new one. Shows only what the public status check gives: name, Donor ID, kind
 * and masked PAN.
 */
function AccountPicker({
  accounts,
  pending,
  value,
  onChange,
  error,
}: {
  accounts: DonorAccount[];
  pending: { name: string | null }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const card = (on: boolean) =>
    cn(
      "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl p-3 ring-inset transition-colors",
      "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson",
      on ? "bg-ink/[0.04] ring-2 ring-ink" : "bg-white ring-1 ring-ink/20 hover:ring-ink/45",
    );
  const waiting = pending.map((p) => titleCase(p.name)).filter(Boolean);
  return (
    <fieldset className="step-enter mt-4 min-w-0" {...describedBy("don-account", { error, hint: true })}>
      <legend className="font-sans text-[0.95rem] leading-tight font-semibold text-ink">
        Who is giving?
        <span className="ml-0.5 text-crimson" aria-hidden>
          *
        </span>
      </legend>
      <p id="don-account-hint" className="mt-1 text-sm text-ink-muted">
        {accounts.length > 1 ? `This number has ${accounts.length} Donor IDs. ` : ""}The gift and its receipt are in the
        name you choose.
      </p>
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {accounts.map((a, i) => {
          const Icon = a.type === "non_individual" ? Building2 : UserRound;
          return (
            <label key={a.donor_id} className={card(value === a.donor_id)}>
              <input
                type="radio"
                name="don-account"
                id={i === 0 ? "don-account" : undefined}
                value={a.donor_id}
                checked={value === a.donor_id}
                onChange={() => onChange(a.donor_id)}
                className="mt-1 size-4 shrink-0 accent-crimson"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <Icon className="size-4 shrink-0 text-ink-muted" aria-hidden />
                  <span className="truncate">{titleCase(a.name) || a.donor_id}</span>
                </span>
                <span className="block text-sm text-ink-muted">
                  <span className="tabular">{a.donor_id}</span>
                  {a.type === "check" ? "" : ` · ${a.type_label}`}
                  {a.pan ? ` · PAN ${a.pan}` : ""}
                </span>
              </span>
            </label>
          );
        })}
        <label className={card(value === NEW_ACCOUNT)}>
          <input
            type="radio"
            name="don-account"
            value={NEW_ACCOUNT}
            checked={value === NEW_ACCOUNT}
            onChange={() => onChange(NEW_ACCOUNT)}
            className="mt-1 size-4 shrink-0 accent-crimson"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-semibold text-ink">
              <Plus className="size-4 shrink-0 text-ink-muted" aria-hidden />
              Someone else on this number
            </span>
            <span className="block text-sm text-ink-muted">A firm, company or trust, or someone in the family — with a new Donor ID.</span>
          </span>
        </label>
      </div>
      {waiting.length ? (
        <p className="mt-2 text-sm text-ink-muted">Registered a moment ago, Donor ID on its way: {waiting.join(", ")}.</p>
      ) : null}
      {error ? (
        <p id={errorId("don-account")} className="mt-1.5 text-sm font-medium text-crimson">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Who a new Donor ID is for: a person, or a firm, company or trust (a proprietorship too). */
function KindChoice({ kind, onChange }: { kind: Kind; onChange: (kind: Kind) => void }) {
  const options = [
    { value: "person", label: "A person", Icon: UserRound },
    { value: "organisation", label: "A firm, company or trust", Icon: Building2 },
  ] as const;
  return (
    <div role="radiogroup" aria-labelledby="kind-label" className="step-enter mt-4">
      <GroupLabel id="kind-label" required={false}>
        Giving as
      </GroupLabel>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(({ value, label, Icon }) => (
          <label
            key={value}
            className={cn(
              pill(kind === value),
              "gap-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson",
            )}
          >
            <input type="radio" name="don-kind" value={value} checked={kind === value} onChange={() => onChange(value)} className="sr-only" />
            <Icon className="size-4" aria-hidden />
            {label}
          </label>
        ))}
      </div>
    </div>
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
    const n = check.status.accounts?.length ?? 1;
    text =
      n > 1
        ? `Welcome back — this number has ${n} Donor IDs. Choose who is giving below.`
        : "Welcome back — we've found your Donor ID. We'll add this gift to it.";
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
