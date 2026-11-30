// Builds the address dropdown data: each state's districts (the "City / district" list) and the first
// three digits its pincodes can start with. Writes the same data for the form and for the API:
//   src/lib/india-places.ts                                   (this app)
//   ../sarvam_donation_management/constants/india_places.json  (register_donor_by_mobile checks it too)
//
// Run it by hand when districts change (new ones, renames), then copy the JSON to the API server:
//   curl -L -o IN.zip https://download.geonames.org/export/zip/IN.zip && unzip IN.zip   → IN.txt
//   curl -L -o districts.wikitext "https://en.wikipedia.org/w/index.php?title=List_of_districts_in_India&action=raw"
//   node scripts/build-india-places.mjs IN.txt districts.wikitext
//
// Sources: districts — Wikipedia, "List of districts in India", with the official renames below;
// pincode prefixes — GeoNames' postal codes for India (India Post's pincode directory).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const API = path.resolve(APP, "../sarvam_donation_management");
const [geonamesFile, wikiFile] = process.argv.slice(2);
if (!geonamesFile || !wikiFile) {
  console.error("usage: node scripts/build-india-places.mjs <IN.txt> <districts.wikitext>");
  process.exit(1);
}

// The states as the form and the API list them (src/lib/reference.ts → INDIAN_STATES).
const referenceTs = fs.readFileSync(path.join(APP, "src/lib/reference.ts"), "utf8");
const STATES = [...referenceTs.match(/INDIAN_STATES = \[([\s\S]*?)\] as const/)[1].matchAll(/"([^"]+)"/g)]
  .map((m) => m[1])
  .filter((s) => s !== "Other"); // "Other": city typed in, any pincode

// Wikipedia section → our state name (where they differ).
const WIKI_SECTION = {
  "Andaman and Nicobar": "Andaman & Nicobar (UT)",
  Chandigarh: "Chandigarh (UT)",
  "Dadra and Nagar Haveli and Daman and Diu": "Dadra & Nagar Haveli and Daman & Diu (UT)",
  "National Capital Territory of Delhi": "Delhi [National Capital Territory (NCT)]",
  "Jammu and Kashmir": "Jammu & Kashmir (UT)",
  Ladakh: "Ladakh (UT)",
  Lakshadweep: "Lakshadweep (UT)",
  Puducherry: "Puducherry (UT)",
};
// GeoNames state → our state name (where they differ). GeoNames files Ladakh under Jammu & Kashmir.
const GEONAMES_STATE = {
  "Andaman & Nicobar Islands": "Andaman & Nicobar (UT)",
  Chandigarh: "Chandigarh (UT)",
  "Dadra and Nagar Haveli and Daman and Diu": "Dadra & Nagar Haveli and Daman & Diu (UT)",
  Delhi: "Delhi [National Capital Territory (NCT)]",
  "Jammu & Kashmir": "Jammu & Kashmir (UT)",
  Lakshadweep: "Lakshadweep (UT)",
  Pondicherry: "Puducherry (UT)",
};
const EXTRA_PREFIXES = { "Ladakh (UT)": ["194"] }; // Leh 194101, Kargil 194103

// Official renames the Wikipedia table doesn't show yet; the old name stays in brackets so donors find either.
const RENAMES = {
  Maharashtra: {
    Ahmednagar: "Ahilyanagar (Ahmednagar)",
    Aurangabad: "Chhatrapati Sambhajinagar (Aurangabad)",
    Osmanabad: "Dharashiv (Osmanabad)",
  },
  "Madhya Pradesh": { Hoshangabad: "Narmadapuram (Hoshangabad)" },
  Karnataka: {
    "Bangalore Rural": "Bengaluru Rural",
    "Bangalore Urban": "Bengaluru Urban",
    "Bengaluru South": "Bengaluru South (Ramanagara)",
    Bijapur: "Vijayapura (Bijapur)",
    Chikmagalur: "Chikkamagaluru",
    Gadaga: "Gadag",
    Mysore: "Mysuru",
    Shimoga: "Shivamogga",
  },
  Punjab: {
    "Sahibzada Ajit Singh Nagar": "Sahibzada Ajit Singh Nagar (Mohali)",
    "Shahid Bhagat Singh Nagar": "Shahid Bhagat Singh Nagar (Nawanshahr)",
  },
  Mizoram: { Saiha: "Siaha" },
};

// ---- districts from the wikitext ----------------------------------------------------------------
const clean = (cell) =>
  cell
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/\[\[([^|\]]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/^\s*(style|class|align|rowspan|colspan|data-sort-value)=[^|]*\|/i, "")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const districts = {};
{
  let inStates = false;
  let section = null;
  let col = -1;
  let header = [];
  let row = [];
  const flush = () => {
    if (section && col >= 0 && row.length > col) {
      const name = clean(row[col]);
      if (name && !/^total/i.test(name)) (districts[section] ??= []).push(name);
    }
    row = [];
  };
  for (const line of fs.readFileSync(wikiFile, "utf8").split("\n")) {
    if (/^== States ==/.test(line)) inStates = true;
    if (/^== See also/.test(line)) {
      flush();
      inStates = false;
    }
    if (!inStates) continue;
    const heading = line.match(/^===\s*(.+?)\s*(\([A-Z]{2}\))?\s*===/);
    if (heading) {
      flush();
      section = WIKI_SECTION[heading[1]] ?? heading[1];
      col = -1;
      continue;
    }
    if (line.startsWith("{|")) {
      header = [];
      continue;
    }
    if (line.startsWith("!")) {
      // Header cells come one per line ("! #", "! Code", "! District"…) or several per line ("!!").
      header.push(...line.slice(1).split("!!").map(clean));
      col = header.findIndex((c) => /^District/i.test(c));
      continue;
    }
    if (line.startsWith("|-") || line.startsWith("|}")) {
      flush();
      continue;
    }
    if (line.startsWith("|") && !line.startsWith("|+")) row.push(...line.slice(1).split("||"));
  }
  flush();
}

// ---- pincode prefixes from GeoNames -------------------------------------------------------------
const prefixes = {};
for (const line of fs.readFileSync(geonamesFile, "utf8").split("\n")) {
  const cols = line.split("\t");
  if (cols.length < 4 || !/^\d{6}$/.test(cols[1])) continue;
  const state = GEONAMES_STATE[cols[3]] ?? cols[3];
  (prefixes[state] ??= new Set()).add(cols[1].slice(0, 3));
}
for (const [state, extra] of Object.entries(EXTRA_PREFIXES)) for (const p of extra) (prefixes[state] ??= new Set()).add(p);

// ---- put together and check ---------------------------------------------------------------------
const byName = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });
const places = {};
const problems = [];
for (const state of STATES) {
  const renames = RENAMES[state] ?? {};
  for (const old of Object.keys(renames)) {
    if (!(districts[state] ?? []).includes(old)) problems.push(`${state}: rename "${old}" not found in the Wikipedia list`);
  }
  const list = [...new Set((districts[state] ?? []).map((d) => renames[d] ?? d))].sort(byName);
  const pre = [...(prefixes[state] ?? [])].sort();
  if (!list.length) problems.push(`${state}: no districts`);
  if (!pre.length) problems.push(`${state}: no pincode prefixes`);
  if (list.some((d) => d.length > 60)) problems.push(`${state}: a district name is over 60 characters`);
  places[state] = { districts: list, pincode_prefixes: pre };
}
for (const s of Object.keys(districts)) if (!STATES.includes(s)) problems.push(`Wikipedia section "${s}" isn't one of our states`);
for (const s of Object.keys(prefixes)) if (!STATES.includes(s)) problems.push(`GeoNames state "${s}" isn't one of our states`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
const about =
  `Districts (the address form's "City / district" list) and the first three digits each state's pincodes start with. ` +
  `Built ${today} by donation_sarvamangal/scripts/build-india-places.mjs from Wikipedia's "List of districts in India" ` +
  `(with official renames) and GeoNames' postal codes for India. The same data is in donation_sarvamangal/src/lib/india-places.ts ` +
  `and sarvam_donation_management/constants/india_places.json - rebuild both together, don't edit by hand.`;

fs.writeFileSync(path.join(API, "constants/india_places.json"), JSON.stringify({ about, states: places }, null, 1) + "\n");

const ts = `/**
 * ${about}
 */
export interface StatePlaces {
  districts: readonly string[];
  pincodePrefixes: readonly string[];
}

export const INDIA_PLACES: Readonly<Record<string, StatePlaces>> = {
${Object.entries(places)
  .map(
    ([state, p]) =>
      `  ${JSON.stringify(state)}: {\n    districts: ${JSON.stringify(p.districts)},\n    pincodePrefixes: ${JSON.stringify(p.pincode_prefixes)},\n  },`,
  )
  .join("\n")}
};
`;
fs.writeFileSync(path.join(APP, "src/lib/india-places.ts"), ts);

const total = Object.values(places).reduce((n, p) => n + p.districts.length, 0);
console.log(`${Object.keys(places).length} states and union territories, ${total} districts — written for the app and the API.`);
