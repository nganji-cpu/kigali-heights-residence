import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getDetailedBookingByReference } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import {
  AdminPageHeader,
  DetailField,
  DetailPanel,
  NoteList,
  ReplyList,
  StatusBadge,
} from "@/components/admin/admin-ui";
import { NoteForm } from "@/components/admin/note-form";
import { PaymentForm } from "@/components/admin/payment-form";
import { ReplyForm } from "@/components/admin/reply-form";
import { ReservationStatusControl } from "@/components/admin/reservation-status-control";
import { formatDateLong, formatUSD } from "@/lib/utils";

export const instant = false;

function formatMethod(value: string): string {
  return value.replace("_", " ");
}

export default async function AdminReservationDetailPage({
  params,
}: PageProps<"/admin/reservations/[reference]">) {
  await connection();
  await requireAdminPage();
  const { reference: rawReference } = await params;
  const reference = rawReference.toUpperCase();

  const detail = await getDetailedBookingByReference(reference);
  if (!detail) notFound();

  const { booking, payments, notes, replies } = detail;
  const paidTotal = payments
    .filter((payment) => payment.status === "completed")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const balance = Math.round((booking.price.total - paidTotal) * 100) / 100;

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Reservation detail"
        title={booking.reference}
        description={`${booking.guest.name} · ${booking.room.name} · ${formatDateLong(
          booking.checkIn,
        )} to ${formatDateLong(booking.checkOut)}`}
        action={
          <Link
            href="/admin/reservations"
            className="text-[0.78rem] text-charcoal/65 underline-offset-4 hover:text-bronze hover:underline"
          >
            ← All reservations
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <DetailPanel
            title="Stay"
            action={<StatusBadge status={booking.status} />}
          >
            <dl className="grid gap-4 sm:grid-cols-3">
              <DetailField label="Apartment">{booking.room.name}</DetailField>
              <DetailField label="Check in">{formatDateLong(booking.checkIn)}</DetailField>
              <DetailField label="Check out">{formatDateLong(booking.checkOut)}</DetailField>
              <DetailField label="Nights">{booking.nights}</DetailField>
              <DetailField label="Guests">{booking.guests}</DetailField>
              <DetailField label="Booked">
                {new Date(booking.createdAt).toLocaleString()}
              </DetailField>
            </dl>
            {booking.guest.requests ? (
              <div className="border-t border-stone/60 pt-4">
                <DetailField label="Guest requests">{booking.guest.requests}</DetailField>
              </div>
            ) : null}
          </DetailPanel>

          <DetailPanel title="Guest">
            <dl className="grid gap-4 sm:grid-cols-3">
              <DetailField label="Name">{booking.guest.name}</DetailField>
              <DetailField label="Email">
                <a
                  href={`mailto:${booking.guest.email}`}
                  className="break-all underline-offset-4 hover:text-bronze hover:underline"
                >
                  {booking.guest.email}
                </a>
              </DetailField>
              <DetailField label="Phone">{booking.guest.phone}</DetailField>
            </dl>
            <div className="flex flex-wrap gap-4 border-t border-stone/60 pt-4 text-[0.78rem]">
              <Link
                href={`/admin/clients/${encodeURIComponent(booking.guest.email)}`}
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Open client profile
              </Link>
              {booking.customerId ? (
                <span className="text-charcoal/50">Registered customer #{booking.customerId}</span>
              ) : (
                <span className="text-charcoal/50">Guest booking (no account)</span>
              )}
            </div>
          </DetailPanel>

          <DetailPanel title="Price breakdown">
            <dl className="grid gap-3 text-[0.86rem]">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-charcoal/65">
                  {booking.room.name} · {booking.nights}{" "}
                  {booking.nights === 1 ? "night" : "nights"}
                </dt>
                <dd>{formatUSD(booking.price.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-charcoal/65">Services</dt>
                <dd>{formatUSD(booking.price.servicesTotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-stone/60 pt-3 font-medium">
                <dt>Total</dt>
                <dd>{formatUSD(booking.price.total)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-charcoal/65">Paid</dt>
                <dd>{formatUSD(paidTotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-charcoal/65">Balance</dt>
                <dd className={balance > 0 ? "text-bronze" : "text-sage"}>
                  {formatUSD(balance)}
                </dd>
              </div>
            </dl>

            {booking.services.length > 0 ? (
              <div className="border-t border-stone/60 pt-4">
                <p className="mb-3 text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/50">
                  Services requested
                </p>
                <ul className="flex flex-col gap-2">
                  {booking.services.map((service) => (
                    <li
                      key={service.slug}
                      className="flex flex-wrap items-center justify-between gap-3 border border-stone/70 bg-stone/10 px-3 py-2 text-[0.82rem]"
                    >
                      <span>
                        {service.name}
                        <span className="ml-2 text-[0.68rem] capitalize text-charcoal/50">
                          {service.pricingType.replace(/-/g, " ")}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <StatusBadge status={service.status} />
                        <span>{formatUSD(service.amount)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </DetailPanel>

          <DetailPanel title="Payments">
            {payments.length === 0 ? (
              <p className="text-[0.84rem] text-charcoal/60">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-left text-[0.82rem]">
                  <thead>
                    <tr className="border-b border-stone/70 text-[0.62rem] uppercase tracking-[0.12em] text-charcoal/55">
                      <th className="px-3 py-2 font-medium">Method</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Reference</th>
                      <th className="px-3 py-2 font-medium">Recorded</th>
                      <th className="px-3 py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b border-stone/50 last:border-b-0">
                        <td className="px-3 py-3 capitalize text-charcoal/75">
                          {formatMethod(payment.method)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={payment.status} />
                        </td>
                        <td className="px-3 py-3 text-[0.72rem] text-charcoal/60">
                          {payment.transactionReference || "—"}
                        </td>
                        <td className="px-3 py-3 text-[0.72rem] text-charcoal/60">
                          {payment.recordedByName ?? "System"}
                          <br />
                          {payment.paidAt
                            ? new Date(payment.paidAt).toLocaleDateString()
                            : new Date(payment.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-3 text-right">{formatUSD(payment.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-stone/60 pt-5">
              <h3 className="mb-4 font-display text-xl">Record a payment</h3>
              <PaymentForm references={[booking.reference]} />
            </div>
          </DetailPanel>

          <DetailPanel title="Conversation">
            <ReplyList replies={replies} />
            <div className="border-t border-stone/60 pt-5">
              <ReplyForm
                endpoint={`/api/admin/bookings/${booking.reference}/reply`}
                title="Reply to the guest"
                description="Replies are stored here and emailed to the guest when SMTP is configured."
              />
            </div>
          </DetailPanel>

          <DetailPanel title="Internal notes">
            <NoteList notes={notes} />
            <div className="border-t border-stone/60 pt-5">
              <NoteForm bookingReference={booking.reference} title="Add a note" />
            </div>
          </DetailPanel>
        </div>

        <aside className="flex flex-col gap-6">
          <DetailPanel title="Reservation status">
            <ReservationStatusControl
              reference={booking.reference}
              status={booking.status}
            />
            <p className="text-[0.78rem] leading-relaxed text-charcoal/60">
              Confirming checks for an overlapping confirmed stay in the same apartment. Cancelling
              releases the dates and cancels outstanding service requests.
            </p>
            <dl className="grid grid-cols-2 gap-4 border-t border-stone/60 pt-4">
              <DetailField label="Confirmed">
                {booking.confirmedAt
                  ? new Date(booking.confirmedAt).toLocaleDateString()
                  : "—"}
              </DetailField>
              <DetailField label="Cancelled">
                {booking.cancelledAt
                  ? new Date(booking.cancelledAt).toLocaleDateString()
                  : "—"}
              </DetailField>
            </dl>
          </DetailPanel>

          <DetailPanel title="Quick actions">
            <div className="flex flex-col gap-2 text-[0.8rem]">
              <Link
                href={`/admin/payments?reference=${encodeURIComponent(booking.reference)}`}
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Open payments register
              </Link>
              <Link
                href={`/admin/service-requests?search=${encodeURIComponent(booking.reference)}`}
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Service requests for this booking
              </Link>
              <Link
                href="/admin/rooms"
                className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
              >
                Apartment availability
              </Link>
            </div>
          </DetailPanel>
        </aside>
      </div>
    </div>
  );
}
