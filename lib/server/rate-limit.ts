import "server-only";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { hashIp } from "./auth";

interface CountRow extends RowDataPacket {
  total: number;
}

export interface RateLimitOptions {
  /** Logical action, e.g. "contact" or "register". */
  bucket: string;
  /** Raw client identifier (normally the IP address). It is hashed before storage. */
  key: string;
  /** Maximum requests allowed inside the window. */
  limit: number;
  /** Window length in minutes. */
  windowMinutes: number;
}

export interface RateLimitResult {
  limited: boolean;
  retryAfterSeconds: number;
}

/**
 * Database-backed throttle for public write endpoints.
 *
 * The check is intentionally fail-open: if MySQL is unavailable the request is
 * allowed through, matching the rest of the application's degraded-mode
 * behaviour. Database availability is never used as an authorization decision.
 */
export async function checkRequestRateLimit({
  bucket,
  key,
  limit,
  windowMinutes,
}: RateLimitOptions): Promise<RateLimitResult> {
  try {
    const pool = getPool();
    const keyHash = hashIp(key);

    const [rows] = await pool.query<CountRow[]>(
      `SELECT COUNT(*) AS total
         FROM request_rate_limits
        WHERE bucket = ?
          AND key_hash = ?
          AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [bucket, keyHash, windowMinutes],
    );

    const total = Number(rows[0]?.total ?? 0);
    if (total >= limit) {
      return { limited: true, retryAfterSeconds: windowMinutes * 60 };
    }

    await pool.query(
      "INSERT INTO request_rate_limits (bucket, key_hash) VALUES (?, ?)",
      [bucket, keyHash],
    );

    // Occasionally prune rows that can no longer affect any window.
    if (Math.random() < 0.02) {
      await pool.query(
        "DELETE FROM request_rate_limits WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)",
      );
    }

    return { limited: false, retryAfterSeconds: 0 };
  } catch (error) {
    console.warn("Rate limit check skipped because the database is unavailable:", error);
    return { limited: false, retryAfterSeconds: 0 };
  }
}
