"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BookingServiceStatus } from "@/types";
import { patchJson } from "@/lib/api-client";

const options: Array<{ value: BookingServiceStatus; label: string }> = [
  { value: "requested", label: "Requested" },
  { value: "confirmed", label: "Confirmed" },
  { value: "cancelled", label: "Cancelled" },
];

export function ServiceRequestStatusControl({
  id,
  status,
}: {
  id: number;
  status: BookingServiceStatus;
}) {
  const router = useRouter();
  const [value, setValue] = useState<BookingServiceStatus>(status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function update() {
    if (busy || value === status) return;
    setBusy(true);
    setError(null);

    const result = await patchJson<{ ok: boolean }>(`/api/admin/service-requests/${id}`, {
      status: value,
    });

    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }

    router.refresh();
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={value}
          onChange={(event) => setValue(event.target.value as BookingServiceStatus)}
          disabled={busy}
          aria-label={`Status for service request ${id}`}
          className="border border-stone/90 bg-canvas px-2.5 py-1.5 text-[0.76rem] text-charcoal focus:border-bronze focus:outline-none"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={update}
          disabled={busy || value === status}
          className="border border-charcoal/25 px-2.5 py-1.5 text-[0.72rem] transition-colors hover:border-charcoal hover:bg-charcoal hover:text-ivory disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Saving" : "Update"}
        </button>
      </div>
      {error ? <span className="text-[0.7rem] text-red-700">{error}</span> : null}
    </div>
  );
}
