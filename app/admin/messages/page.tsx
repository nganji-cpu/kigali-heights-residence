import Link from "next/link";
import { connection } from "next/server";
import { listAdminContactMessages } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import { AdminPageHeader, EmptyState, StatusBadge } from "@/components/admin/admin-ui";
import { CONTACT_MESSAGE_STATUSES, CONTACT_SUBJECTS } from "@/lib/server/validation";

export const instant = false;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function label(value: string): string {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function AdminMessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;

  const rawStatus = firstValue(params.status);
  const status = CONTACT_MESSAGE_STATUSES.includes(
    rawStatus as (typeof CONTACT_MESSAGE_STATUSES)[number],
  )
    ? rawStatus
    : "all";
  const rawSubject = firstValue(params.subject);
  const subject = CONTACT_SUBJECTS.includes(rawSubject as (typeof CONTACT_SUBJECTS)[number])
    ? rawSubject
    : "all";
  const search = firstValue(params.search).trim().slice(0, 80);

  const messages = await listAdminContactMessages({
    status,
    subject,
    search: search || undefined,
  });

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Messages"
        title="Guest enquiries."
        description="Every contact-form message is stored here. Opening one marks it read; reply to update it to handled."
      />

      <form method="get" className="flex flex-wrap items-end gap-3 border border-stone/80 bg-canvas p-4">
        <label className="flex flex-col gap-1.5 text-[0.7rem] text-charcoal/65">
          Status
          <select
            name="status"
            defaultValue={status}
            className="border border-stone/90 bg-canvas px-3 py-2 text-[0.82rem] text-charcoal focus:border-bronze focus:outline-none"
          >
            <option value="all">All statuses</option>
            {CONTACT_MESSAGE_STATUSES.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[0.7rem] text-charcoal/65">
          Topic
          <select
            name="subject"
            defaultValue={subject}
            className="border border-stone/90 bg-canvas px-3 py-2 text-[0.82rem] text-charcoal focus:border-bronze focus:outline-none"
          >
            <option value="all">All topics</option>
            {CONTACT_SUBJECTS.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[0.7rem] text-charcoal/65">
          Search
          <input
            name="search"
            defaultValue={search}
            placeholder="Name, email or message"
            className="w-64 border border-stone/90 bg-canvas px-3 py-2 text-[0.82rem] text-charcoal focus:border-bronze focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="border border-charcoal bg-charcoal px-4 py-2.5 text-[0.78rem] text-ivory transition-colors hover:bg-ink"
        >
          Filter
        </button>
      </form>

      {messages.length === 0 ? (
        <EmptyState>No messages match those filters.</EmptyState>
      ) : (
        <div className="overflow-x-auto border border-stone/80 bg-canvas">
          <table className="w-full min-w-[58rem] border-collapse text-left text-[0.84rem]">
            <thead>
              <tr className="border-b border-stone/70 text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">
                <th className="px-4 py-3 font-medium">Sender</th>
                <th className="px-4 py-3 font-medium">Topic</th>
                <th className="px-4 py-3 font-medium">Message</th>
                <th className="px-4 py-3 font-medium">Received</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Open</th>
              </tr>
            </thead>
            <tbody>
              {messages.map((message) => (
                <tr key={message.id} className="border-b border-stone/50 last:border-b-0">
                  <td className="px-4 py-4">
                    <p className="font-medium text-charcoal">{message.name}</p>
                    <p className="text-[0.7rem] text-charcoal/55">{message.email}</p>
                  </td>
                  <td className="px-4 py-4 capitalize text-charcoal/75">
                    {label(message.subject)}
                  </td>
                  <td className="max-w-md px-4 py-4 text-charcoal/70">
                    <p className="line-clamp-2">{message.message}</p>
                  </td>
                  <td className="px-4 py-4 text-[0.74rem] text-charcoal/60">
                    {new Date(message.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={message.status} />
                  </td>
                  <td className="px-4 py-4 text-right">
                    <Link
                      href={`/admin/messages/${message.id}`}
                      className="text-[0.76rem] text-charcoal underline-offset-4 hover:text-bronze hover:underline"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
