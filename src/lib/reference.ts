/**
 * The causes a donor can give to — the main site's four causes plus an open gift.
 *
 * `slug` must match the main site's cause slugs (Sarvamangal → seedCauses / CMS Causes):
 * its Donate links send ?cause=<slug> (donateHref()). `value` is what's saved in
 * donation_online.purpose_of_donation; "General Donation" is the value the API already uses
 * for an open gift. Taglines are the main site's.
 *
 * "Mental Health" was "Spirituality" until 2 Dec 2026 (owner: "we don't use the word
 * Spirituality"). Only the name changed: like the main site, its slug stays `spirituality`, and
 * the saved value stays "Spirituality", so earlier donations, the API and the old admin panel
 * all keep matching it. causeLabel() shows it as Mental Health everywhere a donor or admin reads it.
 */
export const CAUSES = [
  { slug: "health", value: "Health", label: "Health", tagline: "Care that comes to you" },
  { slug: "education", value: "Education", label: "Education", tagline: "Tools, skills and confidence" },
  { slug: "society", value: "Society", label: "Society", tagline: "Cleaner streets, kinder neighbourhoods" },
  { slug: "spirituality", value: "Spirituality", label: "Mental Health", tagline: "Calm minds, steady hearts" },
  {
    slug: "general",
    value: "General Donation",
    label: "General donation",
    tagline: "We'll put it towards the next camp on the register.",
  },
] as const;

export type Cause = (typeof CAUSES)[number];
export const DEFAULT_CAUSE: Cause = CAUSES[CAUSES.length - 1];

/** ?cause=health / ?cause=Health → the cause; unknown → undefined. */
export function causeFromParam(param: string | null | undefined): Cause | undefined {
  const p = (param ?? "").trim().toLowerCase();
  if (!p) return undefined;
  return CAUSES.find((c) => c.slug === p || c.value.toLowerCase() === p);
}

/** A saved purpose_of_donation → how it reads to a donor. Older values (e.g. "Stationary") pass through. */
export function causeLabel(value: string | null | undefined): string {
  if (!value) return "";
  const v = value.trim().toLowerCase();
  if (v === "general donation") return "General donation";
  return CAUSES.find((c) => c.value.toLowerCase() === v)?.label ?? value;
}

/** Suggested amounts — the main site's donation tiers (Sarvamangal seedDonationTiers). */
export const SUGGESTED_AMOUNTS = [500, 1500, 5000];

/**
 * States, exactly as the API accepts them — keep in step with
 * sarvam_donation_management/constants/app_global_constants.yaml → INDIAN_STATES_LIST
 * (the old form's list, served by metadata/get_state_options). register_donor_by_mobile
 * refuses a state that isn't on it.
 */
export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Maharashtra",
  "Madhya Pradesh",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Tripura",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman & Nicobar (UT)",
  "Chandigarh (UT)",
  "Dadra & Nagar Haveli and Daman & Diu (UT)",
  "Delhi [National Capital Territory (NCT)]",
  "Jammu & Kashmir (UT)",
  "Ladakh (UT)",
  "Lakshadweep (UT)",
  "Puducherry (UT)",
  "Other",
] as const;

/** Fallback for the API's pan_required_from (PAN at ₹1,000 or more), used until the number is checked. */
export const PAN_REQUIRED_FROM = 1000;
