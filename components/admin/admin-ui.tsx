import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { AdminNoteRecord, AdminReplyRecord } from "@/types";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 border-b border-stone/70 pb-6">
      <div className="flex flex-col gap-2">
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">{title}</h1>
        {description ? (
          <p className="max-w-2xl text-[0.9rem] leading-relaxed text-charcoal/65">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-3">{action}</div> : null}
    </header>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-2 border border-stone/80 bg-canvas p-5">
      <span className="text-[0.66rem] uppercase tracking-[0.12em] text-charcoal/55">{label}</span>
      <span className="font-display text-3xl leading-none">{value}</span>
      {hint ? <span className="text-[0.72rem] text-charcoal/60">{hint}</span> : null}
    </div>
  );
}

const statusTones: Record<string, string> = {
  pending: "border-amber-700/25 bg-amber-50 text-amber-900",
  confirmed: "border-sage/40 bg-sage/10 text-sage",
  cancelled: "border-red-700/25 bg-red-50 text-red-800",
  available: "border-sage/40 bg-sage/10 text-sage",
  occupied: "border-bronze/30 bg-bronze/10 text-bronze",
  maintenance: "border-amber-700/25 bg-amber-50 text-amber-900",
  inactive: "border-charcoal/20 bg-stone/30 text-charcoal/60",
  active: "border-sage/40 bg-sage/10 text-sage",
  suspended: "border-red-700/25 bg-red-50 text-red-800",
  completed: "border-sage/40 bg-sage/10 text-sage",
  failed: "border-red-700/25 bg-red-50 text-red-800",
  refunded: "border-bronze/30 bg-bronze/10 text-bronze",
  unread: "border-amber-700/35 bg-amber-50 text-amber-900 font-medium",
  read: "border-stone/80 bg-stone/20 text-charcoal/70",
  handled: "border-sage/40 bg-sage/10 text-sage",
  archived: "border-stone/60 bg-stone/10 text-charcoal/50",
  requested: "border-amber-700/25 bg-amber-50 text-amber-900",
  admin: "border-charcoal/30 bg-charcoal/8 text-charcoal",
  staff: "border-bronze/30 bg-bronze/10 text-bronze",
  customer: "border-stone bg-stone/20 text-charcoal/70",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border px-2.5 py-1 text-[0.66rem] uppercase tracking-[0.1em]",
        statusTones[status] ?? "border-stone bg-stone/20 text-charcoal/70",
      )}
    >
      {status}
    </span>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="border border-stone/80 bg-canvas p-8 text-[0.9rem] text-charcoal/65">
      {children}
    </div>
  );
}

/** A definition-list style detail row for record pages. */
export function DetailField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/50">{label}</dt>
      <dd className="text-[0.88rem] leading-relaxed text-charcoal">{children}</dd>
    </div>
  );
}

/** Shared panel wrapper for detail screens. */
export function DetailPanel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 border border-stone/80 bg-canvas p-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function ReplyList({ replies }: { replies: AdminReplyRecord[] }) {
  if (replies.length === 0) {
    return <p className="text-[0.84rem] text-charcoal/60">No replies recorded yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {replies.map((reply) => {
        const fromTeam = reply.senderType !== "customer";
        return (
          <li
            key={reply.id}
            className={cn(
              "border px-4 py-3",
              fromTeam ? "border-bronze/30 bg-bronze/5" : "border-stone/70 bg-stone/10",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[0.8rem] font-medium text-charcoal">
                {reply.senderName}
                <span className="ml-2 text-[0.64rem] uppercase tracking-[0.1em] text-charcoal/45">
                  {reply.senderType}
                </span>
              </p>
              <p className="text-[0.68rem] text-charcoal/50">{formatTimestamp(reply.createdAt)}</p>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[0.86rem] leading-relaxed text-charcoal/80">
              {reply.message}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function NoteList({ notes }: { notes: AdminNoteRecord[] }) {
  if (notes.length === 0) {
    return <p className="text-[0.84rem] text-charcoal/60">No internal notes recorded yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {notes.map((note) => (
        <li key={note.id} className="border border-stone/70 bg-stone/10 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.8rem] font-medium text-charcoal">{note.userName}</p>
            <p className="text-[0.68rem] text-charcoal/50">{formatTimestamp(note.createdAt)}</p>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-[0.86rem] leading-relaxed text-charcoal/80">
            {note.note}
          </p>
        </li>
      ))}
    </ul>
  );
}

