/**
 * "Share on WhatsApp" for a confirmed donation's acknowledgement.
 * Where the browser can share files (phones; Chrome or Edge on Windows; Safari on a Mac): the device's
 * share menu with the acknowledgement PDF, and the donor picks WhatsApp there.
 * Elsewhere (and for WhatsApp Web, which a website can't send a file to): the PDF is saved to the
 * device and WhatsApp opens with the acknowledgement as a message, for the donor to attach the PDF.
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
 * Whether this browser can hand the PDF itself to another app — WhatsApp among them — through the
 * device's share menu: phones (Android Chrome, iPhone Safari), and on computers Chrome or Edge on
 * Windows and Safari on a Mac, where the WhatsApp app is installed. Not Firefox on a computer.
 * A website can't attach a file to WhatsApp any other way: WhatsApp Web takes only a message.
 */
export function canShareAcknowledgementFile(): boolean {
  try {
    if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
    return navigator.canShare({ files: [new File(["%PDF-1.3"], "check.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}

/** A computer (mouse or trackpad), where many people use WhatsApp Web — which the share menu can't reach. */
export function onComputer(): boolean {
  try {
    return !window.matchMedia?.("(pointer: coarse)").matches;
  } catch {
    return true;
  }
}

/** Saves an already-made file to the device's downloads, straight from the click. */
export function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
