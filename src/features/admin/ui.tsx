/** Components the admin pages share: errors, loading, status badges, cards, tables, pagination. */
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

import type { PaymentStatus } from "./adminApi";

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

export function Card({ title, children, className, actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6", className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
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
    <div className={cn("-mx-5 overflow-x-auto sm:-mx-6", busy && "opacity-60 transition-opacity")} aria-busy={busy || undefined}>
      <div className="inline-block min-w-full px-5 align-middle sm:px-6">{children}</div>
    </div>
  );
}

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
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <label className="flex items-center gap-2 text-ink-muted">
        Rows per page
        <select
          className="min-h-11 rounded-lg border border-ink/20 bg-white px-2 text-ink"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {[25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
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
