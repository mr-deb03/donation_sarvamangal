/** Field rules — the same patterns the API checks (donor_by_mobile_helpers.js). */

import { INDIA_PLACES } from "./india-places";

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
/** Letters, spaces, dots, apostrophes and hyphens; initials ("K") allowed. */
export const NAME_RE = /^[A-Za-z][A-Za-z .'-]{0,49}$/;
export const MOBILE_RE = /^[6-9]\d{9}$/;

export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 99_99_999;

/** Uppercase letters and digits only, max 10 — what a PAN field should hold while typing. */
export const cleanPan = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10);
export const cleanDigits = (s: string, max: number) => s.replace(/\D/g, "").slice(0, max);

export function panError(pan: string): string {
  if (!pan) return "Enter your PAN.";
  if (!PAN_RE.test(pan)) return "A PAN has 10 characters: 5 letters, 4 numbers, then a letter — like ABCDE1234F.";
  return "";
}

export function nameError(value: string, what: string): string {
  const v = value.trim();
  if (!v) return `Enter your ${what}.`;
  if (!NAME_RE.test(v)) return "Use letters only.";
  return "";
}

/**
 * A firm's, company's or trust's name — as the API's cleanOrganisationName: letters, digits and
 * . , & ' ( ) / - ; at least two letters; up to 100 characters.
 */
export const ORGANISATION_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 .,&'()/-]{1,99}$/;

export function organisationNameError(value: string): string {
  const v = value.trim().replace(/\s+/g, " ");
  if (!v) return "Enter the name of the firm, company or trust.";
  if (!ORGANISATION_NAME_RE.test(v) || (v.match(/[A-Za-z]/g) ?? []).length < 2) {
    return "Use letters, numbers and . , & ' ( ) / - only.";
  }
  return "";
}

export function mobileError(value: string): string {
  if (!value) return "Enter your mobile number.";
  if (!MOBILE_RE.test(value)) return "Enter a 10-digit Indian mobile number (starting 6, 7, 8 or 9).";
  return "";
}

/** The API's limits (donor_by_mobile_helpers.js): the address line, the city, and all four joined with ", " (donors.address). */
export const ADDRESS_LINE_MAX = 200;
export const CITY_MAX = 60;
export const ADDRESS_MAX = 255;
export const PINCODE_RE = /^[1-9]\d{5}$/;

export function addressPartError(value: string, what: string): string {
  return value.trim() ? "" : `Enter your ${what}.`;
}

/**
 * The "City / district" choices for a state, from src/lib/india-places.ts (built by
 * scripts/build-india-places.mjs; the API checks the same list). null for a state without one
 * ("Other"), where the city or town is typed in.
 */
export function districtsFor(state: string): readonly string[] | null {
  return INDIA_PLACES[state]?.districts ?? null;
}

/** "Ladakh (UT)" → "Ladakh", "Delhi [National Capital Territory (NCT)]" → "Delhi" — for messages. */
export const shortStateName = (state: string) => state.replace(/\s*\[.*\]$/, "").replace(/\s*\(UT\)$/, "");

export function cityError(city: string, state: string): string {
  const list = districtsFor(state);
  if (!list) return city.trim() ? "" : state ? "Enter your city or town." : "Choose your state first.";
  return list.includes(city) ? "" : "Choose your city or district.";
}

/** A 6-digit pincode that, for a state with a list, starts the way that state's pincodes do (first 3 digits). */
export function pincodeError(value: string, state = ""): string {
  if (!value) return "Enter your pincode.";
  if (!PINCODE_RE.test(value)) return "Enter a 6-digit pincode.";
  const prefixes = INDIA_PLACES[state]?.pincodePrefixes;
  if (prefixes && !prefixes.includes(value.slice(0, 3))) {
    return `This pincode isn't in ${shortStateName(state)}. Check the pincode, or the state you chose.`;
  }
  return "";
}

export function amountError(raw: string): string {
  if (!raw) return "Enter the amount you'd like to give.";
  const n = Number(raw);
  if (!Number.isInteger(n) || n < MIN_AMOUNT) return "Enter an amount in whole rupees.";
  if (n > MAX_AMOUNT) return "Online donations can be up to ₹99,99,999. For more, please contact us.";
  return "";
}
