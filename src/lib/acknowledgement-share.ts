/**
 * "Share on WhatsApp" for a confirmed donation's acknowledgement.
 * Phones: the share sheet, with the acknowledgement PDF attached (the donor picks WhatsApp there).
 * Computers: WhatsApp (web or app) opens with the acknowledgement as a message.
 * Like the PDF, it's offered only once the API has recorded the payment as successful.
 */
import { trust } from "@/config";

import type { Acknowledgement } from "./acknowledgement-pdf";
import { formatAmount } from "./format";

/** The acknowledgement as a WhatsApp message (WhatsApp shows *…* in bold). */
export function acknowledgementMessage(a: Acknowledgement): string {
  const rows: [string, string | undefined][] = [
    ["Donor", a.donorName],
    ["Donor ID", a.donorId],
    ["Amount", `₹${formatAmount(a.amount)}`],
    ["Cause", a.cause || "General donation"],
    ["Date", a.date],
    ["Payment reference", a.reference],
  ];
  return [
    `*Donation acknowledgement — ${trust.name}*`,
    "",
    ...rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    "",
    "Payment confirmed.",
  ].join("\n");
}

/** WhatsApp with the message ready, the donor choosing who to send it to. */
export const whatsappShareHref = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/**
 * Whether to use the share sheet with the PDF: a touch device whose browser can share PDF files
 * (Android Chrome, iPhone Safari…). Elsewhere the share sheet often has no WhatsApp in it.
 */
export function canShareAcknowledgementFile(): boolean {
  try {
    if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
    if (!window.matchMedia?.("(pointer: coarse)").matches) return false;
    return navigator.canShare({ files: [new File(["%PDF-1.3"], "check.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}
