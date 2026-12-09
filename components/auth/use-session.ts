"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AuthUser } from "@/types";

interface SessionResponse {
  user: AuthUser | null;
}

export const SESSION_CHANGED_EVENT = "khr:session-changed";

/** Notify mounted session readers (e.g. the header) that auth state changed. */
export function notifySessionChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  }
}

/**
 * Reads the current session for client-side chrome (header, guards). The server
 * always re-checks authorization, so this is display state only.
 */
export function useSession() {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const handleChange = () => {
      setVersion((value) => value + 1);
    };
    window.addEventListener(SESSION_CHANGED_EVENT, handleChange);
    return () => window.removeEventListener(SESSION_CHANGED_EVENT, handleChange);
  }, []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        if (!active) return;
        if (!response.ok) {
          setUser(null);
          return;
        }
        const payload = (await response.json()) as SessionResponse;
        if (!active) return;
        setUser(payload.user ?? null);
      } catch {
        // Keep the previous display state if the session cannot be read.
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [pathname, version]);

  return { user, loading };
}
