import Link from "next/link";
import { connection } from "next/server";
import { listAdminClients } from "@/lib/server/admin";
import { requireAdminPage } from "@/lib/server/auth";
import { AdminPageHeader, EmptyState, StatusBadge } from "@/components/admin/admin-ui";
import { formatUSD } from "@/lib/utils";

export const instant = false;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function AdminClientsPage({ searchParams }: PageProps<"/admin/clients">) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const search = firstValue(params.search).trim().slice(0, 80);

  const clients = await listAdminClients(search || undefined);

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Clients"
        title="Client directory."
        description="Registered customers and guest-only bookers, grouped by email address. Open a client to see their reservations, messages and internal notes."
      />

      <form method="get" className="flex flex-wrap items-end gap-3 border border-stone/80 bg-canvas p-4">
        <label className="flex flex-col gap-1.5 text-[0.7rem] text-charcoal/65">
          Search
          <input
            name="search"
            defaultValue={search}
            placeholder="Name, email or phone"
            className="w-72 border border-stone/90 bg-canvas px-3 py-2 text-[0.82rem] text-charcoal focus:border-bronze focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="border border-charcoal bg-charcoal px-4 py-2.5 text-[0.78rem] text-ivory transition-colors hover:bg-ink"
        >
          Search
        </button>
        <p className="ml-auto text-[0.76rem] text-charcoal/55">
          {clients.length} {clients.length === 1 ? "client" : "clients"}
        </p>
      </form>

      {clients.length === 0 ? (
        <EmptyState>No clients match that search.</EmptyState>
      ) : (
        <div className="overflow-x-auto border border-stone/80 bg-canvas">
          <table className="w-full min-w-[56rem] border-collapse text-left text-[0.85rem]">
            <thead>
              <tr className="border-b border-stone/70 text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Reservations</th>
                <th className="px-4 py-3 text-right font-medium">Value</th>
                <th className="px-4 py-3 text-right font-medium">Open</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.email} className="border-b border-stone/50 last:border-b-0">
                  <td className="px-4 py-4">
                    <p className="font-medium text-charcoal">{client.fullName}</p>
                    <p className="text-[0.68rem] text-charcoal/50">
                      {client.id > 0 ? "Registered account" : "Guest booker"}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-charcoal/75">{client.email}</p>
                    <p className="text-[0.7rem] text-charcoal/55">{client.phone || "—"}</p>
                  </td>
                  <td className="px-4 py-4 text-charcoal/70">
                    {new Date(client.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={client.status} />
                  </td>
                  <td className="px-4 py-4 text-right">
                    <p>{client.totalReservations}</p>
                    <p className="text-[0.68rem] text-charcoal/55">
                      {client.activeReservations} active
                    </p>
                  </td>
                  <td className="px-4 py-4 text-right">{formatUSD(client.totalSpent)}</td>
                  <td className="px-4 py-4 text-right">
                    <Link
                      href={`/admin/clients/${encodeURIComponent(client.email)}`}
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
