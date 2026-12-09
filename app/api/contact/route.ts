import { connection, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/errors";
import { assertSameOrigin, errorResponse, jsonOk, readJson } from "@/lib/server/http";
import { notifyAdminNewMessage, runInBackground } from "@/lib/server/notifications";
import { checkRequestRateLimit } from "@/lib/server/rate-limit";
import { createContactMessage } from "@/lib/server/repository";
import { parseContactBody } from "@/lib/server/validation";

/** Five enquiries per hour from one address is generous for a real visitor. */
const CONTACT_LIMIT = 5;
const CONTACT_WINDOW_MINUTES = 60;

/**
 * POST /api/contact
 * Body: { name, email, subject, message }
 *
 * Persists a contact message and alerts the administrator inbox. Basic
 * per-address throttling and same-origin checks keep the public form from being
 * used as an anonymous spam relay.
 */
export async function POST(request: NextRequest) {
  await connection();
  try {
    assertSameOrigin(request);

    const limit = await checkRequestRateLimit({
      bucket: "contact",
      key: getClientIp(request),
      limit: CONTACT_LIMIT,
      windowMinutes: CONTACT_WINDOW_MINUTES,
    });
    if (limit.limited) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        "We have received several messages from this connection. Please wait a little while before sending another.",
      );
    }

    const body = await readJson(request);
    const input = parseContactBody(body);
    const message = await createContactMessage(input);
    runInBackground(() => notifyAdminNewMessage(input));
    return jsonOk({ message }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
