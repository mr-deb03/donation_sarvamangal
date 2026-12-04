/**
 * What kind of donor a PAN belongs to, by its 4th letter — the same rule as the API
 * (sarvam_donation_management/src/donor/donor_by_mobile_helpers.js → panType). By PAN only
 * (owner's call, 4 Dec 2026): P is a person — an individual, or a proprietor, whose proprietorship
 * has no PAN of its own and uses theirs; the others are non-individuals; no PAN, or any other 4th
 * letter, is "PAN to check".
 */

export type PanGroup = "individual" | "non_individual" | "check";

export const PAN_HOLDERS: Record<string, string> = {
  P: "Individual",
  C: "Company",
  F: "Firm / LLP",
  T: "Trust",
  H: "HUF",
  A: "Association of persons",
  B: "Body of individuals",
  G: "Government",
  J: "Artificial juridical person",
  L: "Local authority",
};

export const PAN_GROUP_LABEL: Record<PanGroup, string> = {
  individual: "Individual",
  non_individual: "Non-individual",
  check: "PAN to check",
};

export function panType(raw: string | null | undefined): { group: PanGroup; label: string } {
  const pan = (raw ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!pan) return { group: "check", label: "No PAN" };
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan) || !PAN_HOLDERS[pan[3]]) return { group: "check", label: "PAN to check" };
  return { group: pan[3] === "P" ? "individual" : "non_individual", label: PAN_HOLDERS[pan[3]] };
}

/** "ABCPS1234K" → "ABCPS••••K", as the API shows it on the public status check. */
export function maskPan(raw: string | null | undefined): string | null {
  const pan = (raw ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return pan.length === 10 ? `${pan.slice(0, 5)}••••${pan.slice(9)}` : null;
}
