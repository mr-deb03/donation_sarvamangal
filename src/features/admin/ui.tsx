/** Components the admin pages share: page header, figures, badges, cards, tables, filters, drawer, paging. */
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  LoaderCircle,
  Minus,
  TriangleAlert,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

import { initials } from "./admin-utils";
import type { PanType, PaymentStatus } from "./adminApi";

/* ------------------------------------------------------------------ page */

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] font-semibold sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-end gap-3">{actions}</div> : null}
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Alert tone="error" role="alert" className="mt-6">
      <p>{error}</p>
      <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p role="status" className="mt-8 flex items-center gap-2 text-ink-muted">
      <LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden />
      {label}
    </p>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-paper-2 text-ink-muted">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="mt-3 font-semibold text-ink">{title}</p>
      {children ? <div className="mt-1 max-w-sm text-sm text-ink-muted">{children}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ figures */

/**
 * A headline figure: label, value, a note, and (optionally) the change against a named
 * period — up green with ↗, down crimson with ↘, never colour alone.
 */
export function StatTile({
  icon: Icon,
  label,
  value,
  note,
  delta,
  href,
  tone = "ink",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note?: ReactNode;
  delta?: { pct: number | null; against: string } | null;
  href?: string;
  tone?: "ink" | "success" | "marigold" | "crimson";
}) {
  const chip = {
    ink: "bg-ink/[0.07] text-ink",
    success: "bg-success-soft text-success",
    marigold: "bg-marigold-soft text-ink",
    crimson: "bg-crimson/[0.08] text-crimson-deep",
  }[tone];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-ink-muted">{label}</p>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", chip)}>
          <Icon className="size-[1.1rem]" aria-hidden />
        </span>
      </div>
      <p className="mt-1 text-[1.6rem] leading-tight font-semibold text-ink sm:text-[1.75rem]">{value}</p>
      {note ? <p className="mt-1 text-sm text-ink-muted">{note}</p> : null}
      {delta ? <Delta {...delta} /> : null}
    </>
  );
  const box = "block rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5";
  return href ? (
    <Link to={href} className={cn(box, "group transition-shadow hover:shadow-[0_8px_24px_-12px_rgb(23_25_59/0.25)] hover:ring-ink/25")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

function Delta({ pct, against }: { pct: number | null; against: string }) {
  if (pct === null) {
    return <p className="mt-2 text-xs text-ink-muted">Nothing to compare with {against}</p>;
  }
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="mt-2 flex items-center gap-1 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
          flat ? "bg-paper-2 text-ink-soft" : up ? "bg-success-soft text-success" : "bg-crimson/[0.08] text-crimson-deep",
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {flat ? "Same" : `${up ? "+" : "−"}${Math.abs(Math.round(pct))}%`}
      </span>
      <span className="text-ink-muted">vs {against}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ people and values */

export function Avatar({ name, size = "md" }: { name: string | null | undefined; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-ink/[0.07] font-semibold text-ink",
        size === "lg" ? "size-16 text-xl" : "size-9 text-sm",
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Copies a value (a Donor ID, an order id) and says so for a moment. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(value).then(() => setDone(true), () => {})}
      className="relative -m-2 inline-grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-paper-2 hover:text-ink"
      aria-label={done ? `${label} copied` : `Copy ${label}`}
      title={done ? "Copied" : `Copy ${label}`}
    >
      {done ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
    </button>
  );
}

const STATUS = {
  success: { label: "Paid", Icon: CircleCheck, className: "bg-success-soft text-success" },
  pending: { label: "Pending", Icon: Clock, className: "bg-marigold-soft text-ink" },
  failed: { label: "Failed", Icon: CircleX, className: "bg-crimson/[0.08] text-crimson-deep" },
} as const;

export function StatusBadge({ status }: { status: PaymentStatus }) {
  const s = STATUS[status] ?? STATUS.pending;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap", s.className)}>
      <s.Icon className="size-3.5" aria-hidden />
      {s.label}
    </span>
  );
}

/** A donor's kind, by their PAN's 4th letter: Individual, Company, Trust…; "No PAN" / "PAN to check". */
export function PanTypeBadge({ type }: { type: PanType }) {
  const Icon = type.group === "individual" ? UserRound : type.group === "non_individual" ? Building2 : TriangleAlert;
  const look =
    type.group === "non_individual"
      ? "bg-ink/[0.07] text-ink"
      : type.group === "individual"
        ? "bg-paper-2 text-ink-soft ring-1 ring-line ring-inset"
        : type.label === "No PAN"
          ? "text-ink-muted"
          : "bg-marigold-soft text-ink";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap", look)}>
      {type.label === "No PAN" ? null : <Icon className="size-3.5" aria-hidden />}
      {type.label}
    </span>
  );
}

export function Card({
  title,
  children,
  className,
  actions,
  flush,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
  /** No inner padding below the title (for tables and lists that run edge to edge). */
  flush?: boolean;
}) {
  return (
    <section className={cn("rounded-2xl bg-white ring-1 ring-line", flush ? "overflow-hidden" : "p-5 sm:p-6", className)}>
      {title || actions ? (
        <div className={cn("flex flex-wrap items-center justify-between gap-3", flush ? "px-5 pt-5 pb-3 sm:px-6" : "mb-4")}>
          {title ? <h2 className="text-xl font-semibold">{title}</h2> : null}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A table that scrolls sideways inside its card on narrow screens (never the page). */
export function TableWrap({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className={cn("overflow-x-auto", busy && "opacity-60 transition-opacity")} aria-busy={busy || undefined}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ filters */

/** One-tap choices (status, PAN…) — a radio group that looks like tabs. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
        <div className="inline-flex rounded-full bg-paper-2 p-1 ring-1 ring-line ring-inset">
          {options.map((o) => (
            <label key={o.value} className="cursor-pointer">
              <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="peer sr-only" />
              <span className="inline-flex min-h-11 items-center rounded-full px-4 text-[0.95rem] font-semibold whitespace-nowrap text-ink-muted transition-colors peer-checked:bg-white peer-checked:text-ink peer-checked:shadow-[0_1px_3px_rgb(23_25_59/0.15)] peer-focus-visible:ring-2 peer-focus-visible:ring-ink/40 hover:text-ink">
                {o.label}
              </span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

/** The filters in use, each removable, plus "Clear all". */
export function FilterChips({ chips, onClearAll }: { chips: { key: string; label: string; onRemove: () => void }[]; onClearAll: () => void }) {
  if (!chips.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Filters in use">
      {chips.map((c) => (
        <li key={c.key}>
          <button
            type="button"
            onClick={c.onRemove}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-medium text-ink ring-1 ring-ink/15 ring-inset hover:bg-paper-2"
            aria-label={`Remove filter: ${c.label}`}
          >
            {c.label}
            <X className="size-3.5 text-ink-muted" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button type="button" onClick={onClearAll} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-ink underline-offset-4 hover:underline">
          Clear all
        </button>
      </li>
    </ul>
  );
}

/* ------------------------------------------------------------------ drawer */

/** A side panel over the page (a dialog): Esc, the backdrop or × closes it; focus returns where it was. */
export function Drawer({ title, open, onClose, children }: { title: ReactNode; open: boolean; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panel.current) {
        // Keep Tab inside the panel.
        const f = [...panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")];
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ink/40 motion-safe:animate-[fade-in_150ms_ease-out]" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl outline-none motion-safe:animate-[slide-in_200ms_var(--ease-out-soft)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 sm:px-6">
          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 grid size-11 place-items-center rounded-full text-ink-muted hover:bg-paper-2 hover:text-ink"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ paging */

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (Math.min(page, pages) - 1) * pageSize + 1 : 0;
  const to = Math.min(total, Math.min(page, pages) * pageSize);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm sm:px-6">
      <div className="flex items-center gap-4">
        <span className="text-ink-muted tabular-nums">
          {from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
        </span>
        <label className="flex items-center gap-2 text-ink-muted">
          <span className="hidden sm:inline">Rows</span>
          <select
            className="min-h-11 rounded-lg border border-ink/20 bg-white px-2 text-ink"
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            aria-label="Rows per page"
          >
            {[25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft aria-hidden />
        </Button>
        <span className="tabular-nums text-ink-soft">
          Page {Math.min(page, pages)} of {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
