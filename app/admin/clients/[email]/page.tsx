import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getAdminClientProfile } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import {
  AdminPageHeader,
  DetailField,
  DetailPanel,
  EmptyState,
  NoteList,
  StatusBadge,
} from "@/components/admin/admin-ui";
import { NoteForm } from "@/components/admin/note-form";
import { formatDateLong, formatUSD } from "@/lib/utils";

export const instant = false;

export default async function AdminClientDetailPage({
  params,
}: PageProps<"/admin/clients/[email]">) {
  await connection();
  await requireAdminPage();
  const { email: rawEmail } = await params;

  let email = rawEmail;
  try {
    email = decodeURIComponent(rawEmail);
  } catch {
    // Next.js normally decodes route params; keep the raw value if it is not
    // valid percent-encoding rather than failing the page.
  }

  const profile = await getAdminClientProfile(email);
  if (!profile) notFound();

  const { client, reservations, messages, notes } = profile;

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Client profile"
        title={client.fullName}
        description={`${client.email}${client.phone ? ` · ${client.phone}` : ""}`}
        action={
          <Link
            href="/admin/clients"
            className="text-[0.78rem] text-charcoal/65 underline-offset-4 hover:text-bronze hover:underline"
          >
            ← All clients
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DetailPanel title="Account" className="gap-3">
          <StatusBadge status={client.status} />
          <dl className="grid gap-3">
            <DetailField label="Type">
              {client.id > 0 ? "Registered customer" : "Guest booker (no account)"}
            </DetailField>
            <DetailField label="Joined">
              {new Date(client.createdAt).toLocaleDateString()}
            </DetailField>
          </dl>
        </DetailPanel>
        <DetailPanel title="Contact" className="gap-3">
          <dl className="grid gap-3">
            <DetailField label="Email">
              <a
                href={`mailto:${client.email}`}
                className="break-all underline-offset-4 hover:text-bronze hover:underline"
              >
                {client.email}
              </a>
            </DetailField>
            <DetailField label="Phone">{client.phone || "—"}</DetailField>
          </dl>
        </DetailPanel>
        <DetailPanel title="Reservations" className="gap-3">
          <dl className="grid gap-3">
            <DetailField label="Total">{client.totalReservations}</DetailField>
            <DetailField label="Active (pending or confirmed)">
              {client.activeReservations}
            </DetailField>
          </dl>
        </DetailPanel>
        <DetailPanel title="Value" className="gap-3">
          <dl className="grid gap-3">
            <DetailField label="Active booking value">{formatUSD(client.totalSpent)}</DetailField>
            <DetailField label="Latest reservation">
              {client.latestReservationDate
                ? new Date(client.latestReservationDate).toLocaleDateString()
                : "—"}
            </DetailField>
          </dl>
        </DetailPanel>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <DetailPanel title="Reservations">
            {reservations.length === 0 ? (
              <EmptyState>No reservations are linked to this email.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-left text-[0.84rem]">
                  <thead>
                    <tr className="border-b border-stone/70 text-[0.62rem] uppercase tracking-[0.12em] text-charcoal/55">
                      <th className="px-3 py-2 font-medium">Reference</th>
                      <th className="px-3 py-2 font-medium">Apartment</th>
                      <th className="px-3 py-2 font-medium">Stay</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reservations.map((reservation) => (
                      <tr
                        key={reservation.reference}
                        className="border-b border-stone/50 last:border-b-0"
                      >
                        <td className="px-3 py-3">
                          <Link
                            href={`/admin/reservations/${reservation.reference}`}
                            className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
                          >
                            {reservation.reference}
                          </Link>
                        </td>
                        <td className="px-3 py-3 text-charcoal/70">{reservation.roomName}</td>
                        <td className="px-3 py-3 text-[0.76rem] text-charcoal/70">
                          {formatDateLong(reservation.checkIn)} –{" "}
                          {formatDateLong(reservation.checkOut)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={reservation.status} />
                        </td>
                        <td className="px-3 py-3 text-right">{formatUSD(reservation.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DetailPanel>

          <DetailPanel title="Messages">
            {messages.length === 0 ? (
              <p className="text-[0.84rem] text-charcoal/60">
                No contact messages from this email address.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {messages.map((message) => (
                  <li
                    key={message.id}
                    className="flex flex-wrap items-start justify-between gap-3 border border-stone/70 bg-stone/10 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[0.82rem] font-medium capitalize text-charcoal">
                        {message.subject.replace("-", " ")}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[0.8rem] text-charcoal/65">
                        {message.message}
                      </p>
                      <p className="mt-1 text-[0.68rem] text-charcoal/50">
                        {new Date(message.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={message.status} />
                      <Link
                        href={`/admin/messages/${message.id}`}
                        className="text-[0.74rem] text-charcoal underline-offset-4 hover:text-bronze hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </DetailPanel>

          <DetailPanel title="Internal notes">
            <NoteList notes={notes} />
            <div className="border-t border-stone/60 pt-5">
              {client.id > 0 ? (
                <NoteForm clientUserId={client.id} title="Add a note" />
              ) : (
                <p className="text-[0.8rem] text-charcoal/55">
                  Guest bookers do not have an account, so notes can be added against their
                  individual reservations instead.
                </p>
              )}
            </div>
          </DetailPanel>
        </div>

        <aside className="flex flex-col gap-6">
          <DetailPanel title="Quick actions">
            <div className="flex flex-col gap-2 text-[0.8rem]">
              <Link
                href={`/admin/reservations?search=${encodeURIComponent(client.email)}`}
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Filter reservations by this email
              </Link>
              <Link
                href={`/admin/messages?search=${encodeURIComponent(client.email)}`}
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Filter messages by this email
              </Link>
              <Link
                href="/admin/payments"
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Record a payment
              </Link>
            </div>
          </DetailPanel>
        </aside>
      </div>
    </div>
  );
}
