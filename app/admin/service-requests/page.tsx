import Link from "next/link";
import { connection } from "next/server";
import { listAdminServiceRequests } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import { AdminPageHeader, EmptyState, StatusBadge } from "@/components/admin/admin-ui";
import { ServiceRequestStatusControl } from "@/components/admin/service-request-status-control";
import { SERVICE_REQUEST_STATUSES } from "@/lib/server/validation";
import { formatUSD } from "@/lib/utils";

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

export default async function AdminServiceRequestsPage({
  searchParams,
}: PageProps<"/admin/service-requests">) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;

  const rawStatus = firstValue(params.status);
  const status = SERVICE_REQUEST_STATUSES.includes(
    rawStatus as (typeof SERVICE_REQUEST_STATUSES)[number],
  )
    ? rawStatus
    : "all";
  const search = firstValue(params.search).trim().slice(0, 80);

  const requests = await listAdminServiceRequests({ status, search: search || undefined });
  const pipelineValue = requests
    .filter((request) => request.status !== "cancelled")
    .reduce((sum, request) => sum + request.amount, 0);

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Service requests"
        title="Add-on requests."
        description="Confirm or cancel the services guests requested with a stay. Cancelling a request removes its amount from the reservation total."
        action={
          <p className="text-[0.78rem] text-charcoal/60">
            {formatUSD(pipelineValue)} active value in this list
          </p>
        }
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
            {SERVICE_REQUEST_STATUSES.map((option) => (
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
            placeholder="Reference, guest or service"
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

      {requests.length === 0 ? (
        <EmptyState>No service requests match those filters.</EmptyState>
      ) : (
        <div className="overflow-x-auto border border-stone/80 bg-canvas">
          <table className="w-full min-w-[64rem] border-collapse text-left text-[0.84rem]">
            <thead>
              <tr className="border-b border-stone/70 text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">
                <th className="px-4 py-3 font-medium">Booking</th>
                <th className="px-4 py-3 font-medium">Guest</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Requested</th>
                <th className="px-4 py-3 font-medium">Notes</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Update</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id} className="border-b border-stone/50 last:border-b-0">
                  <td className="px-4 py-4">
                    <Link
                      href={`/admin/reservations/${request.bookingReference}`}
                      className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
                    >
                      {request.bookingReference}
                    </Link>
                  </td>
                  <td className="px-4 py-4">
                    <p>{request.guestName}</p>
                    <p className="text-[0.7rem] text-charcoal/55">{request.guestEmail}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p>{request.serviceName}</p>
                    <p className="text-[0.7rem] capitalize text-charcoal/55">
                      {label(request.serviceCategory)} · {request.quantity} ×{" "}
                      {formatUSD(request.unitPrice)}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-[0.74rem] text-charcoal/60">
                    {new Date(request.createdAt).toLocaleDateString()}
                  </td>
                  <td className="max-w-xs px-4 py-4 text-[0.76rem] text-charcoal/65">
                    {request.notes || "—"}
                  </td>
                  <td className="px-4 py-4 text-right">{formatUSD(request.amount)}</td>
                  <td className="px-4 py-4">
                    <StatusBadge status={request.status} />
                  </td>
                  <td className="px-4 py-4">
                    <ServiceRequestStatusControl id={request.id} status={request.status} />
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
