import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getAdminContactMessage } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import {
  AdminPageHeader,
  DetailField,
  DetailPanel,
  NoteList,
  ReplyList,
  StatusBadge,
} from "@/components/admin/admin-ui";
import { MessageStatusControl } from "@/components/admin/message-status-control";
import { NoteForm } from "@/components/admin/note-form";
import { ReplyForm } from "@/components/admin/reply-form";

export const instant = false;

function label(value: string): string {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function AdminMessageDetailPage({
  params,
}: PageProps<"/admin/messages/[id]">) {
  await connection();
  await requireAdminPage();
  const { id } = await params;
  const messageId = Number.parseInt(id, 10);

  if (!Number.isFinite(messageId) || messageId < 1 || String(messageId) !== id) {
    notFound();
  }

  const message = await getAdminContactMessage(messageId);
  if (!message) notFound();

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Message detail"
        title={label(message.subject)}
        description={`Received from ${message.name} on ${new Date(message.createdAt).toLocaleString()}.`}
        action={
          <Link
            href="/admin/messages"
            className="text-[0.78rem] text-charcoal/65 underline-offset-4 hover:text-bronze hover:underline"
          >
            ← All messages
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <DetailPanel
            title="Enquiry"
            action={<StatusBadge status={message.status} />}
          >
            <dl className="grid gap-4 sm:grid-cols-3">
              <DetailField label="Name">{message.name}</DetailField>
              <DetailField label="Email">
                <a
                  href={`mailto:${message.email}`}
                  className="underline-offset-4 hover:text-bronze hover:underline"
                >
                  {message.email}
                </a>
              </DetailField>
              <DetailField label="Topic">{label(message.subject)}</DetailField>
            </dl>
            <p className="whitespace-pre-wrap border-t border-stone/60 pt-4 text-[0.9rem] leading-relaxed text-charcoal/80">
              {message.message}
            </p>
          </DetailPanel>

          <DetailPanel title="Conversation">
            <ReplyList replies={message.replies ?? []} />
            <div className="border-t border-stone/60 pt-5">
              <ReplyForm
                endpoint={`/api/admin/messages/${message.id}/reply`}
                title="Write a reply"
                description="Saving a reply marks this enquiry as handled and emails the sender when SMTP is configured."
              />
            </div>
          </DetailPanel>

          <DetailPanel title="Internal notes">
            <NoteList notes={message.notes ?? []} />
            <div className="border-t border-stone/60 pt-5">
              <NoteForm contactMessageId={message.id} title="Add a note" />
            </div>
          </DetailPanel>
        </div>

        <aside className="flex flex-col gap-6">
          <DetailPanel title="Status">
            <MessageStatusControl id={message.id} status={message.status} />
            <dl className="grid grid-cols-2 gap-4 border-t border-stone/60 pt-4">
              <DetailField label="Received">
                {new Date(message.createdAt).toLocaleDateString()}
              </DetailField>
              <DetailField label="Read">
                {message.readAt ? new Date(message.readAt).toLocaleDateString() : "—"}
              </DetailField>
              <DetailField label="Handled">
                {message.handledAt ? new Date(message.handledAt).toLocaleDateString() : "—"}
              </DetailField>
              <DetailField label="Archived">
                {message.archivedAt ? new Date(message.archivedAt).toLocaleDateString() : "—"}
              </DetailField>
            </dl>
          </DetailPanel>

          <DetailPanel title="Next steps">
            <p className="text-[0.84rem] leading-relaxed text-charcoal/65">
              Reply to the guest, then archive the message once no further action is needed. Any
              reservation mentioned can be found under{" "}
              <Link
                href="/admin/reservations"
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Reservations
              </Link>
              .
            </p>
          </DetailPanel>
        </aside>
      </div>
    </div>
  );
}
