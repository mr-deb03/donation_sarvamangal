/**
 * The trust's donation receipt for a paid online donation, made in /admin (owner's call, 3 Dec 2026) — and,
 * from 4 Dec 2026, for a bank transfer or cheque entered there (same layout, number series and 80G notes).
 *
 * It follows the receipts the old admin panel makes (sarvam_donation_management/public/pdf_file.js):
 * A5 landscape; the trust's registration, PAN and contact at the top; the donor's name, Donor ID,
 * mobile, PAN and address; a table of receipt no., date, amount (in figures and words), donation type,
 * mode and transaction no.; and the same 80G notes, word for word.
 *
 * Receipt no. is "ONL-<donation no.>" (donation_online.id): its own series, so it never clashes with the
 * old panel's numbers, and the same donation always gets the same receipt — nothing is written to the
 * database. Receipt date is the donation's date.
 *
 * Drawn with jsPDF like the donor's acknowledgement (src/lib/acknowledgement-pdf.ts): Helvetica has no ₹,
 * so amounts read "Rs.", and text is kept to plain characters.
 */
import { trust } from "@/config";
import { logoDataUrl } from "@/lib/acknowledgement-pdf";
import { formatAmount } from "@/lib/format";

export interface DonationReceipt {
  donationId: number;
  /** YYYY-MM-DD: the donation's date, which is the receipt's. */
  date: string;
  donorName: string;
  donorId: string;
  mobile?: string | null;
  pan?: string | null;
  address?: string | null;
  amount: number;
  /** Shown as "Donation type": the cause's name, e.g. "Health". */
  cause: string;
  /** "UPI", "Net banking"… — or "Bank transfer" / "Cheque" for money paid straight to the trust. */
  mode: string;
  transactionNo?: string | null;
  /**
   * false: paid straight to the trust's bank account or by cheque, and entered in the admin (Dec 2026) —
   * the mode is printed as it is, not as "Online - …", and Easebuzz isn't named. Default true.
   */
  online?: boolean;
  /** A cheque: "Cheque No." instead of "Transaction No.". */
  cheque?: boolean;
}

/** The trust's 80G approval date, as printed on the old panel's receipts. */
const EIGHTY_G_DATED = "13-09-2024";

export const receiptNumber = (donationId: number) => `ONL-${donationId}`;

export const receiptFileName = (r: DonationReceipt) => `Sarvamangal-receipt-${receiptNumber(r.donationId)}-${r.donorId}.pdf`;

/* ------------------------------------------------------------------ amount in words (Indian system) */

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function belowThousand(n: number) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** 1500 → "One Thousand Five Hundred"; 1234567 → "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven". */
export function inWords(n: number): string {
  n = Math.floor(n);
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor(n / 1e5) % 100;
  const thousand = Math.floor(n / 1000) % 100;
  const rest = n % 1000;
  return [
    crore ? `${inWords(crore)} Crore` : "",
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    rest ? belowThousand(rest) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 1500 → "Rs. 1,500/- (Rupees One Thousand Five Hundred Only)"; paise, if any, are named too. */
export function amountLine(amount: number): string {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const words = `Rupees ${inWords(rupees)}${paise ? ` and ${belowHundred(paise)} Paise` : ""} Only`;
  const figures = paise ? `${formatAmount(rupees)}.${String(paise).padStart(2, "0")}` : formatAmount(rupees);
  return `Rs. ${figures}/- (${words})`;
}

/** Helvetica can only draw Latin-1: swap the usual typed punctuation for plain characters. */
function plain(s: string | null | undefined) {
  return (s ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/₹/g, "Rs.")
    .replace(/\s+/g, " ")
    .trim();
}

/** "2026-12-03" → "03-12-2026", as the old receipts print it. */
const ddmmyyyy = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split("-").reverse().join("-") : iso);

/* ------------------------------------------------------------------ the PDF */

type RGB = [number, number, number];
const INK: RGB = [23, 25, 59];
const MUTED: RGB = [94, 98, 131];
const CRIMSON: RGB = [200, 16, 58];
const RULE: RGB = [150, 154, 178];
const PAPER_2: RGB = [243, 246, 251];

export async function downloadReceiptPdf(r: DonationReceipt) {
  (await drawReceipt(r)).save(receiptFileName(r));
}

/** Exported for the receipt's own check (see the e2e script); the admin only downloads it. */
export async function drawReceipt(r: DonationReceipt) {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), logoDataUrl("/logo-mark.png").catch(() => null)]);

  const doc = new jsPDF({ unit: "mm", format: "a5", orientation: "landscape" });
  const W = 210;
  const M = 12;
  const right = W - M;
  const no = receiptNumber(r.donationId);

  doc.setProperties({ title: `Donation receipt ${no}`, author: trust.name, subject: "Donation receipt" });

  // Letterhead: the logo and name on the left; registration, PAN and contact on the right.
  if (logo) doc.addImage(logo, "PNG", M, 8, 18, 18, "logo", "FAST");
  const tx = logo ? M + 22 : M;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  doc.text(trust.wordmarkTop, tx, 15.5);
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(trust.wordmarkBottom, tx, 21);

  doc.setFontSize(8);
  const facts: [string, string][] = [
    ["Registration No.:", trust.legal.registrationNo],
    ["PAN No.:", trust.legal.pan],
    ["Email:", trust.email],
    ["Phone:", trust.phone],
  ];
  facts.forEach(([label, value], i) => {
    const y = 11 + i * 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...INK);
    doc.text(value, right, y, { align: "right" });
    const w = doc.getTextWidth(value);
    doc.setFont("helvetica", "bold");
    doc.text(label, right - w - 1.5, y, { align: "right" });
  });

  doc.setDrawColor(...CRIMSON);
  doc.setLineWidth(0.7);
  doc.line(M, 29, right, 29);

  // Title and thanks.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text("Donation receipt", M, 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const thanks = doc.splitTextToSize(
    "We extend our heartfelt thanks for your generous donation. Your support is invaluable to us and empowers us to continue our mission. Your kindness truly makes a tangible difference.",
    right - M,
  ) as string[];
  doc.text(thanks, M, 41.5);
  let y = 41.5 + thanks.length * 3.7 + 4;

  // The donor.
  const labelled = (label: string, value: string, x: number, at: number, width: number) => {
    doc.setFont("helvetica", "bold");
    doc.text(label, x, at);
    const lw = doc.getTextWidth(label) + 1.5;
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(value || "-", width - lw) as string[];
    doc.text(lines, x + lw, at);
    return lines.length;
  };
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  labelled("Name of Donor:", plain(r.donorName) || r.donorId, M, y, right - M);
  y += 5;
  const third = (right - M) / 3;
  labelled("Donor ID:", r.donorId, M, y, third);
  labelled("Mobile No.:", plain(r.mobile), M + third, y, third);
  labelled("PAN No.:", plain(r.pan).toUpperCase(), M + 2 * third, y, third);
  y += 5;
  const addressLines = labelled("Address:", plain(r.address), M, y, right - M);
  y += addressLines * 3.8 + 3;

  // The receipt's table.
  const labelW = 52;
  const rows: [string, string, boolean?][] = [
    ["Receipt No.", no, true],
    ["Receipt Date", ddmmyyyy(r.date)],
    ["Amount", amountLine(r.amount), true],
    ["Donation Type", plain(r.cause)],
    ["Mode Of Payment", r.online === false ? plain(r.mode) || "-" : `Online${r.mode ? ` - ${plain(r.mode)}` : ""}`],
    [r.cheque ? "Cheque No." : "Transaction No.", plain(r.transactionNo) || "-"],
  ];
  doc.setLineWidth(0.25);
  doc.setDrawColor(...RULE);
  for (const [label, value, bold] of rows) {
    doc.setFontSize(9);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines = doc.splitTextToSize(value, right - M - labelW - 6) as string[];
    const h = 6.2 + (lines.length - 1) * 3.8;
    doc.setFillColor(...PAPER_2);
    doc.rect(M, y, labelW, h, "F");
    doc.rect(M, y, right - M, h, "S");
    doc.line(M + labelW, y, M + labelW, y + h);
    doc.setTextColor(...INK);
    doc.text(lines, M + labelW + 3, y + 4.2);
    doc.setFont("helvetica", "bold");
    doc.text(label, M + 3, y + 4.2);
    y += h;
  }

  // The 80G notes, word for word from the old panel's receipts.
  y += 4.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...INK);
  const notes = [
    "1) Receipt is issued subject to realization of cheque or successful online payment.",
    `2) Income Tax Exemption (80-G) Number : ${trust.legal.eightyGNo} Dated ${EIGHTY_G_DATED}`,
    "3) Donations are exempt under Clause 11(i) of the first provision to sub-section (5) of section 80G of the Income Tax Act, 1961.",
  ].flatMap((n) => doc.splitTextToSize(n, right - M) as string[]);
  doc.text(notes, M, y);

  // Footer.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text("This is a computer-generated receipt.", M, 132);
  if (r.online !== false) doc.text("Payments processed by Easebuzz", right, 132, { align: "right" });
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(M, 135.5, right, 135.5);
  doc.setFontSize(8);
  doc.setTextColor(...INK);
  doc.text(plain(trust.address.join(", ")), W / 2, 140.5, { align: "center", maxWidth: right - M });

  return doc;
}
