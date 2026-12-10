"use client";

import { useEffect, useState } from "react";
import { postJson } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type BadgeProps = {
  /** The API endpoint to fetch count from */
  endpoint: string;
  /** The ARIA label for the badge */
  label: string;
  /** Optional className overrides */
  className?: string;
};

export function NotificationBadge({
  endpoint,
  label,
  className,
}: BadgeProps) {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch count on mount
  useEffect(() => {
    async function fetchCount() {
      try {
        const result = await postJson<{ counts: { unreadMessages: number } }>(endpoint, {});
        if (!result.ok) {
          setCount(null);
          setLoading(false);
          return;
        }
        setCount(result.data.counts.unreadMessages);
        setLoading(false);
      } catch (error) {
        console.warn("Failed to fetch notification count:", error);
        setLoading(false);
      }
    }

    fetchCount();

    // Poll every 30 seconds
    const intervalId = setInterval(fetchCount, 30000);
    return () => clearInterval(intervalId);
  }, [endpoint]);

  return (
    <span
      className={cn(
        "inline-flex items-center -mr-1 rounded-full bg-red-500/10 text-red-600 text-[0.65rem] font-semibold px-2.5 py-0.5 transition-colors outline-none focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-canvas data-[state=disabled]:pointer-events-none data-[state=disabled]:opacity-40",
        className
      )}
      aria-label={`${label}: ${count ?? 0} unread`}
    >
      <span className="items-center justify-center min-w-[1.2em]">{count ?? 0}</span>
    </span>
  );
}