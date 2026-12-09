"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ContactMessageStatus } from "@/types";
import { patchJson } from "@/lib/api-client";

const options: Array<{ value: ContactMessageStatus; label: string }> = [
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" },
  { value: "handled", label: "Handled" },
  { value: "archived", label: "Archived" },
];

export function MessageStatusControl({
  id,
  status,
}: {
  id: number;
  status: ContactMessageStatus;
}) {
  const router = useRouter();
  const [value, setValue] = useState<ContactMessageStatus>(status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function update() {
    if (busy || value === status) return;
    setBusy(true);
    setError(null);

    const result = await patchJson<{ message: unknown }>(`/api/admin/messages/${id}`, {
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
          onChange={(event) => setValue(event.target.value as ContactMessageStatus)}
          disabled={busy}
          aria-label={`Status for message ${id}`}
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
