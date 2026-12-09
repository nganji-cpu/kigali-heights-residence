/**
 * End-to-end smoke test against a running instance.
 *
 * It exercises the real HTTP routes with real MySQL rows, then removes
 * everything it created. Run it against a development database only.
 *
 * Usage:
 *   # terminal 1
 *   npm run dev
 *   # terminal 2
 *   npm run smoke
 *
 * Optional:
 *   SMOKE_BASE_URL=http://localhost:3100 npm run smoke
 *
 * Administrator credentials are read from ADMIN_EMAIL / ADMIN_PASSWORD in
 * .env.local. The password is never printed.
 */
import { loadEnvFile } from "node:process";
import path from "node:path";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..");

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.join(root, file));
    break;
  } catch {
    // Defaults below are used when no env file exists.
  }
}

const base = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const adminEmail = process.env.ADMIN_EMAIL?.trim() ?? "";
const adminPassword = process.env.ADMIN_PASSWORD ?? "";

if (!adminEmail || !adminPassword) {
  console.error(
    "ADMIN_EMAIL and ADMIN_PASSWORD must be present in .env.local before running the smoke test.",
  );
  process.exit(1);
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "kigali_heights_residence",
  charset: "utf8mb4",
});

const startedAt = new Date();
const runId = Date.now().toString(36);
const created = {
  bookingReference: null,
  contactMessageIds: [],
  customerEmails: [],
  emails: [adminEmail],
};

const results = [];

function record(ok, label, detail = "") {
  results.push({ ok, label, detail });
  const prefix = ok ? "PASS" : "FAIL";
  console.log(`${prefix}  ${label}${detail ? ` — ${detail}` : ""}`);
}

function check(condition, label, detail = "") {
  record(Boolean(condition), label, detail);
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() ?? [];
  return raw.map((value) => value.split(";")[0]).join("; ");
}

async function call(method, route, { body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    redirect: "manual",
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(cookie ? { cookie } : {}),
      ...(method === "GET" ? {} : { origin: base }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let text = "";
  try {
    text = await response.text();
  } catch {
    text = "";
  }

  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    status: response.status,
    location: response.headers.get("location"),
    cookie: cookieFrom(response),
    text,
    json,
  };
}

function futureDate(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const password = "SmokeTest!2026";

try {
  // -------------------------------------------------------------------------
  // Public surface and unauthenticated protection
  // -------------------------------------------------------------------------
  const home = await call("GET", "/");
  check(home.status === 200, "Public home page returns 200", `status ${home.status}`);

  const guarded = await call("GET", "/admin");
  check(
    (guarded.status === 307 || guarded.status === 302 || guarded.status === 303) &&
      (guarded.location ?? "").includes("/admin/login"),
    "Anonymous /admin redirects to /admin/login",
    `status ${guarded.status} -> ${guarded.location ?? "no location"}`,
  );

  const anonymousStats = await call("GET", "/api/admin/stats");
  check(
    anonymousStats.status === 401 || anonymousStats.status === 403,
    "Admin API rejects anonymous requests",
    `status ${anonymousStats.status}`,
  );

  for (const [label, route] of [
    ["about", "/about"],
    ["contact", "/contact"],
    ["credits", "/credits"],
    ["discover", "/discover"],
    ["explore", "/explore"],
    ["rooms", "/rooms"],
    ["room detail", "/rooms/standard-city-apartment"],
    ["services", "/services"],
    ["login", "/login"],
    ["register", "/register"],
    ["forgot password", "/forgot-password"],
    ["admin login", "/admin/login"],
  ]) {
    const response = await call("GET", route);
    check(response.status === 200, `Public ${label} page renders`, `${route} status ${response.status}`);
  }

  const bookPage = await call("GET", "/book");
  check(
    bookPage.status >= 300 &&
      bookPage.status < 400 &&
      (bookPage.location ?? "").includes("/login"),
    "Booking page requires a customer account",
    `status ${bookPage.status} -> ${bookPage.location ?? "no location"}`,
  );

  // -------------------------------------------------------------------------
  // Administrator sign-in
  // -------------------------------------------------------------------------
  const badLogin = await call("POST", "/api/admin/auth/login", {
    body: { email: adminEmail, password: `${password}-wrong` },
  });
  check(badLogin.status === 401, "Wrong administrator password is rejected", `status ${badLogin.status}`);

  const adminLogin = await call("POST", "/api/admin/auth/login", {
    body: { email: adminEmail, password: adminPassword },
  });
  check(
    adminLogin.status === 200 && adminLogin.cookie.includes("khr_session="),
    "Administrator signs in and receives a session cookie",
    `status ${adminLogin.status}`,
  );
  const adminCookie = adminLogin.cookie;

  const adminHome = await call("GET", "/admin", { cookie: adminCookie });
  check(adminHome.status === 200, "Signed-in administrator can open /admin", `status ${adminHome.status}`);

  for (const [label, route] of [
    ["dashboard stats", "/api/admin/stats"],
    ["reservations", "/api/admin/reservations"],
    ["clients", "/api/admin/clients"],
    ["messages", "/api/admin/messages"],
    ["service requests", "/api/admin/service-requests"],
    ["payments", "/api/admin/payments"],
    ["reports", "/api/admin/reports"],
    ["session", "/api/admin/auth/session"],
  ]) {
    const response = await call("GET", route, { cookie: adminCookie });
    check(response.status === 200, `Admin ${label} API responds`, `${route} status ${response.status}`);
  }

  for (const [label, route] of [
    ["reservations", "/admin/reservations"],
    ["clients", "/admin/clients"],
    ["messages", "/admin/messages"],
    ["service requests", "/admin/service-requests"],
    ["payments", "/admin/payments"],
    ["reports", "/admin/reports"],
    ["rooms", "/admin/rooms"],
    ["staff", "/admin/staff"],
    ["settings", "/admin/settings"],
  ]) {
    const response = await call("GET", route, { cookie: adminCookie });
    check(response.status === 200, `Admin ${label} page renders`, `${route} status ${response.status}`);
  }

  const alias = await call("GET", "/admin/bookings", { cookie: adminCookie });
  check(
    alias.status >= 300 && alias.status < 400 && (alias.location ?? "").includes("/admin/reservations"),
    "/admin/bookings redirects to /admin/reservations",
    `status ${alias.status}`,
  );

  // -------------------------------------------------------------------------
  // Customer registration and a real reservation
  // -------------------------------------------------------------------------
  const [roomRows] = await db.query(
    "SELECT slug, capacity, price_per_night FROM rooms ORDER BY id LIMIT 1",
  );
  const [serviceRows] = await db.query("SELECT slug FROM services ORDER BY id LIMIT 2");
  const room = roomRows[0];
  const service = serviceRows[0];
  const extraService = serviceRows[1] ?? serviceRows[0];

  const customerOne = `smoke-${runId}-one@example.com`;
  const customerTwo = `smoke-${runId}-two@example.com`;
  created.customerEmails.push(customerOne, customerTwo);
  created.emails.push(customerOne, customerTwo);

  const registerOne = await call("POST", "/api/auth/register", {
    body: {
      fullName: "Smoke Test One",
      email: customerOne,
      phone: "+250 788 000 111",
      password,
    },
  });
  check(
    registerOne.status === 201 && registerOne.cookie.includes("khr_session="),
    "Customer registers and is signed in",
    `status ${registerOne.status}`,
  );
  const customerOneCookie = registerOne.cookie;

  const customerPortalLogin = await call("POST", "/api/admin/auth/login", {
    body: { email: customerOne, password },
  });
  check(
    customerPortalLogin.status === 403,
    "Customer account cannot sign in to the operations portal",
    `status ${customerPortalLogin.status}`,
  );

  const customerAdminPage = await call("GET", "/admin", { cookie: customerOneCookie });
  // Next may stream the document shell before a server-component redirect, which
  // turns the redirect into <meta http-equiv="refresh" url="/dashboard">. Either
  // outcome is fine as long as no portal content is rendered.
  const customerPushedAway =
    (customerAdminPage.status >= 300 &&
      customerAdminPage.status < 400 &&
      (customerAdminPage.location ?? "").includes("/dashboard")) ||
    (customerAdminPage.status === 200 &&
      /http-equiv="refresh"[^>]*url=\/dashboard/i.test(customerAdminPage.text));
  check(
    customerPushedAway &&
      !customerAdminPage.text.includes("Needs attention") &&
      !customerAdminPage.text.includes("Live figures"),
    "Customer session is sent away from /admin without portal content",
    `status ${customerAdminPage.status} -> ${customerAdminPage.location ?? "meta refresh"}`,
  );

  const customerLoginPage = await call("GET", "/admin/login", { cookie: customerOneCookie });
  check(
    customerLoginPage.status === 200 && customerLoginPage.text.includes("Administration Portal"),
    "Signed-in customer can open the portal sign-in form to switch accounts",
    `status ${customerLoginPage.status}`,
  );

  const customerAdminApi = await call("GET", "/api/admin/stats", { cookie: customerOneCookie });
  check(
    customerAdminApi.status === 401 || customerAdminApi.status === 403,
    "Customer session is rejected by admin APIs",
    `status ${customerAdminApi.status}`,
  );

  for (const [label, route] of [
    ["overview", "/dashboard"],
    ["reservations", "/dashboard/reservations"],
    ["drafts", "/dashboard/drafts"],
    ["profile", "/dashboard/profile"],
  ]) {
    const response = await call("GET", route, { cookie: customerOneCookie });
    check(response.status === 200, `Customer ${label} page renders`, `${route} status ${response.status}`);
  }

  const registerTwo = await call("POST", "/api/auth/register", {
    body: {
      fullName: "Smoke Test Two",
      email: customerTwo,
      phone: "+250 788 000 222",
      password,
    },
  });
  check(
    registerTwo.status === 201 && registerTwo.cookie.includes("khr_session="),
    "Second customer registers",
    `status ${registerTwo.status}`,
  );
  const customerTwoCookie = registerTwo.cookie;

  const checkout = futureDate(403);
  const createBooking = await call("POST", "/api/bookings", {
    cookie: customerOneCookie,
    body: {
      roomSlug: room.slug,
      checkIn: futureDate(400),
      checkOut: checkout,
      guests: Math.min(2, Number(room.capacity)),
      fullName: "Smoke Test One",
      email: customerOne,
      phone: "+250 788 000 111",
      requests: "Smoke test reservation. Safe to delete.",
      serviceSlugs: [service.slug],
    },
  });
  const reference = createBooking.json?.booking?.reference ?? null;
  created.bookingReference = reference;
  check(
    createBooking.status === 201 && typeof reference === "string",
    "Customer creates a reservation with a server total",
    `status ${createBooking.status}, ref ${reference ?? "missing"}`,
  );

  const anonBooking = await call("GET", `/api/bookings/${reference}`);
  check(
    anonBooking.status === 401 || anonBooking.status === 403,
    "Reservation lookup requires sign-in",
    `status ${anonBooking.status}`,
  );

  const otherCustomerRead = await call("GET", `/api/bookings?reference=${reference}`, {
    cookie: customerTwoCookie,
  });
  check(
    otherCustomerRead.status === 404 || otherCustomerRead.status === 403,
    "Another customer cannot read the reservation",
    `status ${otherCustomerRead.status}`,
  );

  const ownerRead = await call("GET", `/api/bookings?reference=${reference}`, {
    cookie: customerOneCookie,
  });
  check(ownerRead.status === 200, "Owner can read the reservation", `status ${ownerRead.status}`);

  const adminDetail = await call("GET", `/api/admin/bookings/${reference}`, { cookie: adminCookie });
  check(adminDetail.status === 200, "Admin can load full reservation detail", `status ${adminDetail.status}`);

  const confirm = await call("PATCH", `/api/admin/bookings/${reference}`, {
    cookie: adminCookie,
    body: { status: "confirmed" },
  });
  check(confirm.status === 200, "Admin confirms the reservation", `status ${confirm.status}`);

  const reply = await call("POST", `/api/admin/bookings/${reference}/reply`, {
    cookie: adminCookie,
    body: { message: "Smoke test reply from the residence team." },
  });
  check(reply.status === 200 || reply.status === 201, "Admin reply is stored", `status ${reply.status}`);

  const note = await call("POST", "/api/admin/notes", {
    cookie: adminCookie,
    body: { note: "Smoke test internal note.", bookingReference: reference },
  });
  check(note.status === 200 || note.status === 201, "Admin note is stored", `status ${note.status}`);

  const payment = await call("POST", "/api/admin/payments", {
    cookie: adminCookie,
    body: {
      bookingReference: reference,
      amount: 50,
      method: "bank_transfer",
      status: "completed",
      transactionReference: `SMOKE-${runId}`,
    },
  });
  check(payment.status === 201, "Admin records a payment", `status ${payment.status}`);

  const detailAfter = await call("GET", `/api/admin/bookings/${reference}`, { cookie: adminCookie });
  const detail = detailAfter.json?.bookingDetails;
  check(
    detailAfter.status === 200 &&
      (detail?.payments?.length ?? 0) > 0 &&
      (detail?.replies?.length ?? 0) > 0 &&
      (detail?.notes?.length ?? 0) > 0,
    "Detail view includes payments, replies and notes",
  );

  const serviceRequest = await call("POST", "/api/service-requests", {
    cookie: customerOneCookie,
    body: { reference, serviceSlug: extraService.slug },
  });
  check(serviceRequest.status === 201, "Customer adds a service request", `status ${serviceRequest.status}`);

  const serviceList = await call("GET", "/api/admin/service-requests", { cookie: adminCookie });
  const requestRow = serviceList.json?.serviceRequests?.find(
    (row) => row.bookingReference === reference && row.status === "requested",
  );
  if (requestRow) {
    const requestUpdate = await call("PATCH", `/api/admin/service-requests/${requestRow.id}`, {
      cookie: adminCookie,
      body: { status: "confirmed" },
    });
    check(
      requestUpdate.status === 200,
      "Admin updates the service request",
      `status ${requestUpdate.status}`,
    );
  } else {
    check(false, "Service request appears in the admin list");
  }

  const customerDetailPage = await call("GET", `/dashboard/reservations/${reference}`, {
    cookie: customerOneCookie,
  });
  check(
    customerDetailPage.status === 200,
    "Customer reservation page renders",
    `status ${customerDetailPage.status}`,
  );

  const customerList = await call("GET", "/api/admin/clients", { cookie: adminCookie });
  const client = customerList.json?.clients?.find((row) => row.email === customerOne);
  if (client) {
    const clientDetail = await call("GET", `/api/admin/clients/${encodeURIComponent(customerOne)}`, {
      cookie: adminCookie,
    });
    check(
      clientDetail.status === 200,
      "Admin opens the client profile",
      `status ${clientDetail.status}`,
    );
  } else {
    check(false, "New customer appears in the client directory");
  }

  // -------------------------------------------------------------------------
  // Contact inbox and request throttling
  // -------------------------------------------------------------------------
  const badContact = await call("POST", "/api/contact", {
    body: { name: "Smoke", email: "not-an-email", subject: "unknown", message: "" },
  });
  check(badContact.status === 422, "Invalid contact message is rejected", `status ${badContact.status}`);

  const validContact = await call("POST", "/api/contact", {
    body: {
      name: "Smoke Test",
      email: customerOne,
      subject: "general",
      message: "Smoke test enquiry. Safe to delete.",
    },
  });
  const messageId = validContact.json?.message?.id ?? null;
  if (messageId) created.contactMessageIds.push(messageId);
  check(validContact.status === 201, "Contact form saves a message", `status ${validContact.status}`);

  if (messageId) {
    const readMessage = await call("GET", `/api/admin/messages/${messageId}`, { cookie: adminCookie });
    check(readMessage.status === 200, "Admin opens the contact message", `status ${readMessage.status}`);

    const setHandled = await call("PATCH", `/api/admin/messages/${messageId}`, {
      cookie: adminCookie,
      body: { status: "handled" },
    });
    check(setHandled.status === 200, "Admin updates message status", `status ${setHandled.status}`);

    const messageReply = await call("POST", `/api/admin/messages/${messageId}/reply`, {
      cookie: adminCookie,
      body: { message: "Smoke test reply to the enquiry." },
    });
    check(
      messageReply.status === 200 || messageReply.status === 201,
      "Admin replies to the contact message",
      `status ${messageReply.status}`,
    );

    const messageNote = await call("POST", "/api/admin/notes", {
      cookie: adminCookie,
      body: { note: "Smoke test note on message.", contactMessageId: messageId },
    });
    check(
      messageNote.status === 200 || messageNote.status === 201,
      "Admin adds a note to the message",
      `status ${messageNote.status}`,
    );
  }

  let limited = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await call("POST", "/api/contact", {
      body: {
        name: "Smoke Test",
        email: customerOne,
        subject: "general",
        message: `Smoke test throttling message ${attempt + 1}.`,
      },
    });
    if (response.json?.message?.id) created.contactMessageIds.push(response.json.message.id);
    if (response.status === 429) {
      limited = true;
      break;
    }
  }
  check(limited, "Contact endpoint throttles repeated submissions with 429");

  // -------------------------------------------------------------------------
  // Sign-out
  // -------------------------------------------------------------------------
  const logout = await call("POST", "/api/admin/auth/logout", { cookie: adminCookie, body: {} });
  check(logout.status === 200, "Administrator signs out", `status ${logout.status}`);

  const afterLogout = await call("GET", "/admin");
  check(
    afterLogout.status >= 300 && afterLogout.status < 400 && (afterLogout.location ?? "").includes("/admin/login"),
    "Signed-out /admin redirects to sign-in",
    `status ${afterLogout.status}`,
  );
} catch (error) {
  record(false, "Smoke test crashed", error instanceof Error ? error.message : String(error));
} finally {
  // -------------------------------------------------------------------------
  // Cleanup: remove only rows created by this run.
  // -------------------------------------------------------------------------
  try {
    const [bookingRows] = await db.query("SELECT id FROM bookings WHERE reference = ?", [
      created.bookingReference ?? "",
    ]);
    const bookingId = bookingRows[0]?.id ?? null;

    if (bookingId) {
      await db.query("DELETE FROM payments WHERE booking_id = ?", [bookingId]);
      await db.query("DELETE FROM admin_notes WHERE booking_id = ?", [bookingId]);
      await db.query("DELETE FROM admin_replies WHERE booking_id = ?", [bookingId]);
      await db.query("DELETE FROM bookings WHERE id = ?", [bookingId]);
    }

    if (created.contactMessageIds.length > 0) {
      await db.query("DELETE FROM admin_notes WHERE contact_message_id IN (?)", [
        created.contactMessageIds,
      ]);
      await db.query("DELETE FROM admin_replies WHERE contact_message_id IN (?)", [
        created.contactMessageIds,
      ]);
      await db.query("DELETE FROM contact_messages WHERE id IN (?)", [
        created.contactMessageIds,
      ]);
    }

    const [userRows] = await db.query("SELECT id FROM users WHERE email IN (?)", [
      created.customerEmails,
    ]);
    const userIds = userRows.map((row) => row.id);
    if (userIds.length > 0) {
      await db.query("DELETE FROM admin_notes WHERE client_user_id IN (?)", [userIds]);
      await db.query("DELETE FROM admin_activity_logs WHERE user_id IN (?)", [userIds]);
      await db.query("DELETE FROM users WHERE id IN (?)", [userIds]);
    }

    if (created.bookingReference) {
      await db.query("DELETE FROM admin_activity_logs WHERE entity_id = ?", [
        created.bookingReference,
      ]);
    }

    await db.query(
      "DELETE FROM request_rate_limits WHERE bucket IN ('contact', 'register') AND created_at >= ?",
      [startedAt],
    );
    await db.query("DELETE FROM login_attempts WHERE email IN (?) AND attempted_at >= ?", [
      created.emails,
      startedAt,
    ]);

    console.log("\nSmoke data removed from the development database.");
  } catch (error) {
    console.error("Cleanup failed. Remove the smoke test rows manually:", error);
  }

  await db.end();

  const failed = results.filter((result) => !result.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed === 0 ? 0 : 1);
}
