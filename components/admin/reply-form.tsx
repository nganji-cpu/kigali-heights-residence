"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/api-client";

/**
 * Records a persistent reply against a reservation or a contact message.
 * Both endpoints accept POST { message } and return { reply }.
 */
export function ReplyForm({
  endpoint,
  title = "Reply",
  description,
  placeholder = "Write the reply the guest will receive...",
  successMessage = "Reply recorded.",
}: {
  endpoint: string;
  title?: string;
  description?: string;
  placeholder?: string;
  successMessage?: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmed = message.trim();
    if (trimmed.length < 2) {
      setError("Please write a slightly longer reply.");
      return;
    }

    setBusy(true);
    setError(null);
    setStatus(null);
    const result = await postJson<{ reply: unknown }>(endpoint, { message: trimmed });

    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }

    setMessage("");
    setStatus(successMessage);
    setBusy(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-2xl">{title}</h2>
        {description ? (
          <p className="mt-1 text-[0.82rem] leading-relaxed text-charcoal/60">{description}</p>
        ) : null}
      </div>

      <label className="flex flex-col gap-1.5 text-[0.7rem] uppercase tracking-[0.1em] text-charcoal/55">
        Message
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={5}
          placeholder={placeholder}
          className="border border-stone/90 bg-canvas px-3 py-2.5 text-[0.86rem] normal-case tracking-normal text-charcoal focus:border-bronze focus:outline-none"
        />
      </label>

      {error ? <p className="text-[0.76rem] text-red-700">{error}</p> : null}
      {status ? <p className="text-[0.76rem] text-sage">{status}</p> : null}

      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.7rem] text-charcoal/50">
          Stored in the portal and emailed when SMTP is configured.
        </p>
        <button
          type="submit"
          disabled={busy}
          className="border border-charcoal bg-charcoal px-4 py-2 text-[0.76rem] text-ivory transition-colors hover:bg-ink disabled:opacity-50"
        >
          {busy ? "Sending" : "Save reply"}
        </button>
      </div>
    </form>
  );
}
