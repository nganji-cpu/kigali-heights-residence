import type { Metadata } from "next";
import { connection } from "next/server";
import { requireAdminPage } from "@/lib/server/auth";
import { listAdminClients } from "@/lib/server/admin";
import { listRooms, listServices } from "@/lib/server/repository";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { WalkInReservationForm } from "@/components/admin/walk-in-reservation-form";

export const metadata: Metadata = {
  title: "New Walk-in Reservation | Kigali Heights Admin",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function NewWalkInReservationPage() {
  await connection();
  await requireAdminPage();
  const [rooms, services, clients] = await Promise.all([
    listRooms(),
    listServices(),
    listAdminClients(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Reservations"
        title="Walk-in reservation."
        description="Record an in-person reservation on behalf of a guest. The booking uses the same availability, pricing, reference, and payment system as online reservations."
      />
      <WalkInReservationForm rooms={rooms} services={services} clients={clients} />
    </div>
  );
}
