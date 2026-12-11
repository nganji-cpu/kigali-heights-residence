import { connection, type NextRequest } from "next/server";
import { listAdminReservations } from "@/lib/server/admin";
import { requireApiRole } from "@/lib/server/auth";
import { assertSameOrigin, errorResponse, jsonOk, readJson } from "@/lib/server/http";
import { createWalkInBooking } from "@/lib/server/repository";
import { logAdminActivity } from "@/lib/server/admin";
import { notifyBookingReceived, notifyPaymentRecorded, runInBackground } from "@/lib/server/notifications";
import { parseAdminWalkInBookingBody, RESERVATION_STATUSES, type AdminReservationStatus } from "@/lib/server/validation";
import type { BookingStatus } from "@/types";

/** GET /api/admin/reservations – filtered reservations for admin and staff. */
export async function GET(request: NextRequest) {
  await connection();
  try {
    await requireApiRole(["admin", "staff"]);
    const searchParams = request.nextUrl.searchParams;
    const rawStatus = searchParams.get("status") ?? "all";
    const status =
      rawStatus === "all" || RESERVATION_STATUSES.includes(rawStatus as AdminReservationStatus)
        ? (rawStatus as BookingStatus | "all")
        : "all";
    const search = (searchParams.get("search") ?? "").trim().slice(0, 80) || undefined;

    const reservations = await listAdminReservations({ status, search });
    return jsonOk({ reservations });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * POST /api/admin/reservations – create a walk-in / in-person reservation.
 * Uses the same booking creation + reference generation + availability rules as online bookings.
 * If payment is included, it is recorded atomically with the reservation.
 */
export async function POST(request: NextRequest) {
  await connection();
  try {
    assertSameOrigin(request);
    const user = await requireApiRole(["admin", "staff"]);
    const input = parseAdminWalkInBookingBody(await readJson(request));

    const booking = await createWalkInBooking({
      roomSlug: input.roomSlug,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      requests: input.requests,
      serviceSlugs: input.serviceSlugs,
      userId: input.userId,
      source: "WALK_IN",
      createdByUserId: user.id,
      status: input.status,
      initialPayment: input.payment ?? undefined,
    });

    await logAdminActivity({
      userId: user.id,
      action: "booking.create.walk_in",
      entityType: "booking",
      entityId: booking.reference,
      details: {
        reference: booking.reference,
        guestEmail: booking.guest.email,
        room: booking.room.slug,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        total: booking.price.total,
        paymentRecorded: Boolean(input.payment),
      },
    });

    runInBackground(() => notifyBookingReceived(booking));
    if (input.payment && input.payment.status === "completed") {
      runInBackground(() =>
        notifyPaymentRecorded({
          id: 0,
          bookingReference: booking.reference,
          amount: input.payment!.amount,
          method: input.payment!.method,
          status: input.payment!.status,
          transactionReference: input.payment!.transactionReference,
          paidAt: input.payment!.paidAt,
          recordedByName: user.fullName,
          notes: input.payment!.notes,
          createdAt: new Date().toISOString(),
        }),
      );
    }

    return jsonOk({ booking }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
