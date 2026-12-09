"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/api-client";

/** Saves a private internal note against a booking, message or client. */
export function NoteForm({
  bookingReference,
  contactMessageId,
  clientUserId,
  title = "Internal note",
}: {
  bookingReference?: string;
  contactMessageId?: number;
  clientUserId?: number;
  title?: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmed = note.trim();
    if (!trimmed) {
      setError("Please enter a note.");
      return;
    }

    setBusy(true);
    setError(null);
    setStatus(null);

    const result = await postJson<{ note: unknown }>("/api/admin/notes", {
      note: trimmed,
      ...(bookingReference ? { bookingReference } : {}),
      ...(contactMessageId ? { contactMessageId } : {}),
      ...(clientUserId ? { clientUserId } : {}),
    });

    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }

    setNote("");
    setStatus("Note saved.");
    setBusy(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h2 className="font-display text-2xl">{title}</h2>
      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={4}
        placeholder="Visible to administrators and staff only."
        aria-label="Internal note"
        className="border border-stone/90 bg-canvas px-3 py-2.5 text-[0.86rem] text-charcoal focus:border-bronze focus:outline-none"
      />
      {error ? <p className="text-[0.76rem] text-red-700">{error}</p> : null}
      {status ? <p className="text-[0.76rem] text-sage">{status}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="self-start border border-charcoal/25 px-4 py-2 text-[0.76rem] transition-colors hover:border-charcoal hover:bg-charcoal hover:text-ivory disabled:opacity-50"
      >
        {busy ? "Saving" : "Add note"}
      </button>
    </form>
  );
}
