# Kigali Heights Residence

An editorial hospitality concept for six apartments in Kigali, Rwanda, built with Next.js, React and a local MySQL database.

> **This is a design concept, not an operating property.** The building, apartments, rates, services and availability are illustrative. Reservations really are written to the database so the booking flow can be tested, but they do not hold a real apartment and no payment is taken online.
>
> The site is a private project, not a live hotel. It is marked `noindex` and `robots.ts` disallows crawling.

---

## 1. What is real

- A MySQL / MariaDB schema with twenty tables, foreign keys, indexes, seed data and idempotent initialisation.
- Database-backed apartment listings, room details, amenities, services and homepage features.
- Customer accounts with registration, sign-in, password reset and a private dashboard.
- A staff and administrator portal at `/admin`, protected on the server by a database-backed session and a role check.
- A four-step booking flow that validates on the server and persists reservations, with transactional overlap protection.
- Server-calculated totals from database prices. The browser cannot submit a total.
- Persisted contact messages, administrator replies and internal notes.
- Persisted service requests attached to existing bookings, with a confirmation workflow in the portal.
- Optional outbound email (SMTP). When it is not configured, every workflow still works and each skipped message is logged.
- Real loading, empty, validation and server-error states.

## 2. What is illustrative

- The property, its location within Kigali, rooms, dimensions, amenities, services and rates.
- Availability is based only on confirmed bookings in this database. There is no channel manager, housekeeping inventory or real calendar.
- Photography is licensed stock imagery from Wikimedia Commons. It does not depict this residence.
- No payment provider is connected. Administrators can record an offline payment; no card details are collected or stored.
- The ALU Kigali360 tour on `/explore` is an external campus walkthrough, not Kigali Heights Residence.
- The Spline scene is optional and falls back to a designed architectural graphic.

---

## 3. Stack

| Piece | Choice |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Turbopack, cache components) |
| Language | TypeScript `^5` |
| UI | React `19.3.0` |
| Styling | Tailwind CSS `v4` |
| Icons | `lucide-react` |
| Database | MySQL 8 / MariaDB 10.4+ (tested on MariaDB 10.11) |
| Driver | `mysql2` promise API with a connection pool |
| Passwords | `bcryptjs`, 12 rounds |
| Fonts | Newsreader and Inter via `next/font/google` |
| 3D | `@splinetool/react-spline`, optional and environment-driven |

The Next.js security upgrade is applied and pinned: `next` and `eslint-config-next` are `16.4.6`, and `experimental.agentUpgrade` is set to `security` in `next.config.ts`.

---

## 4. Quick start

### Prerequisites

- Node.js 22 or newer.
- MySQL or MariaDB running locally (XAMPP works).
- A database user that can create the `kigali_heights_residence` database.

### Install and configure

```powershell
npm install
Copy-Item .env.example .env.local
```

Generate a real session secret and put it in `.env.local`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The database defaults match a standard XAMPP installation:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=kigali_heights_residence
AUTH_SECRET=<the random hex value>
```

`.env.local` is git-ignored. Never expose these values to the browser and never add a `NEXT_PUBLIC_` prefix to a secret.

### Create the database

Start MySQL, then run:

```powershell
npm run db:init
```

The script applies `database/schema.sql`, which is safe to rerun. It uses `CREATE TABLE IF NOT EXISTS` and upserts reference rows by unique key, so existing reservations, accounts and messages are preserved.

Expected seed counts:

```text
Apartments: 4
Rooms: 6
Amenities: 30
Room images: 25
Services: 8
```

For an existing installation, apply incremental column, index and constraint changes with:

```powershell
npm run db:migrate
```

### Create the first administrator

There are no default credentials and no automatic promotion of accounts.

```powershell
# Optional: set these first. Leave ADMIN_PASSWORD empty to generate a strong
# password once and print it.
$env:ADMIN_NAME="Residence Administrator"
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PHONE="+250 788 000 000"
$env:ADMIN_PASSWORD=""

npm run admin:create
```

The script hashes the password with bcrypt and creates or promotes the account. Sign in at **`/admin/login`**, then change the password at `/dashboard/profile`. Keep generated credentials in `.env.local` (ignored) or a password manager — never in source control.

### Run the app

```powershell
npm run dev
```

Open <http://localhost:3000>. The public site does not sign anyone in automatically; `/` stays public and `/admin` redirects anonymous visitors to `/admin/login`.

Production check:

```powershell
npm run lint
npx tsc --noEmit
npm run build
npm run start
```

### Smoke test

With the app running in another terminal:

```powershell
npm run smoke
# or against a different port
$env:SMOKE_BASE_URL="http://localhost:3100"; npm run smoke
```

`scripts/smoke-test.mjs` signs in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, creates a customer, a reservation, a payment, a service request and a contact message through the real HTTP routes, then removes every row it created. Use it against a development database only.

---

## 5. Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Yes | MySQL connection. Server-only. |
| `AUTH_SECRET` | Yes in production | Salt for session-token and rate-limit hashes. Use a random 32-byte hex value. |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical origin used in email links and same-origin checks. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD` | Only for `admin:create` | Bootstrap values. `ADMIN_PASSWORD` may be left empty. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Optional | Outbound mail. Leave `SMTP_HOST` empty to disable delivery. |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | Optional | Sender identity. |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | Inbox for operational alerts. Defaults to `EMAIL_FROM`. |
| `SMTP_TIMEOUT_MS` | Optional | Mail timeout, default `15000`, capped at `60000`. |
| `SMTP_TLS_REJECT_UNAUTHORIZED` | Optional | Set `false` only for a local test SMTP server with a self-signed certificate. |
| `NEXT_PUBLIC_SPLINE_SCENE_URL` | Optional | Public Spline scene URL for `/explore`. Public by design. |

### Email

Email is optional. When SMTP is unconfigured the portal records everything and logs each skipped message; a mail outage never blocks an account, reservation or payment.

| Event | Sent to |
| --- | --- |
| New account | Customer welcome + admin alert |
| Booking created | Guest confirmation + admin alert |
| Reservation confirmed / cancelled | Guest |
| Payment recorded | Guest receipt |
| Contact form message | Admin inbox |
| Administrator reply | Guest or enquirer |
| Password reset requested / completed | Account owner |

Customers reset passwords at `/forgot-password`; staff and administrators use the same page from `/admin/login`. Reset links are single-use and expire after 30 minutes. Only a SHA-256 hash of the token is stored.

---

## 6. Accounts and roles

| Role | Access |
| --- | --- |
| `customer` | Public site, own dashboard, own reservations and drafts. Created through `/register`. Cannot enter `/admin`. |
| `staff` | `/admin` operations (reservations, clients, messages, service requests, payments, rooms) but not staff administration. Created by an administrator. |
| `admin` | Full portal, including staff management. Created by `npm run admin:create`. |

Role checks happen on the server in page layouts, route handlers and data-access functions. A cookie alone is not authorisation: the session token is hashed, looked up in `sessions`, checked for expiry, and the user's current `role` and `status` are read from the database on every request.

---

## 7. Database

Database: `kigali_heights_residence`, InnoDB, `utf8mb4` / `utf8mb4_unicode_ci`.

| Table | Purpose |
| --- | --- |
| `apartments` | Four categories: Standard, Deluxe, Executive, Penthouse. |
| `rooms` | Six bookable apartment units with price, capacity, floor, size, bedding and view. |
| `amenities` | Shared amenity list. |
| `room_amenities` | Many-to-many link between rooms and amenities. |
| `room_images` | Ordered gallery images for each room. |
| `services` | Eight optional guest services with pricing rules. |
| `users` | Customers, staff and administrators with hashed passwords and status. |
| `sessions` | Database-backed sessions; only a SHA-256 token hash is stored. |
| `login_attempts` | Failed sign-ins for per-email and per-IP throttling. IPs are hashed. |
| `request_rate_limits` | Throttling for registration and contact submissions. IPs are hashed. |
| `password_reset_tokens` | Single-use reset tokens, stored as hashes. |
| `bookings` | Reservations with server-calculated totals. |
| `booking_services` | Services attached to a reservation, with stored line amounts and status. |
| `reservation_drafts` | Unfinished reservations. A draft never holds availability. |
| `reservation_draft_services` | Selected services for a draft. |
| `payments` | Offline payments recorded by the team. No card details. |
| `contact_messages` | Contact-form submissions with read / handled / archived state. |
| `admin_activity_logs` | Audit trail of administrative actions. |
| `admin_notes` | Internal notes on reservations, messages and clients. |
| `admin_replies` | Persistent conversation history for reservations and enquiries. |

`bookings.reference` is the customer-facing reference, for example `KHR-3D86E162`. Totals and service amounts are always written by the server, never by the browser.

### Useful commands

```powershell
# Open a MySQL shell
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 kigali_heights_residence

# Inspect rooms
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 kigali_heights_residence -e "SELECT id, slug, name, price_per_night, capacity FROM rooms ORDER BY id;"

# Inspect reservations
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 kigali_heights_residence -e "SELECT reference, check_in, check_out, guests, total, status FROM bookings ORDER BY id DESC;"
```

Deleting a reservation cascades its services, notes, replies and payments.

To rebuild a **local development database from scratch** (this destroys data):

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 -e "DROP DATABASE IF EXISTS kigali_heights_residence;"
npm run db:init
```

Do not run the drop command against a database that contains work you want to keep.

---

## 8. Routes

### Public

| Route | Purpose |
| --- | --- |
| `/` | Hero, introduction, featured apartments and a booking call to action. |
| `/rooms` | Filterable apartment index, backed by the database. |
| `/rooms/[slug]` | Apartment detail with gallery, specifications, amenities and a booking card. |
| `/book` | Four-step booking flow: stay, services, details, review. Requires a customer account; anonymous visitors are redirected to `/login`. |
| `/services` | Service planner and the form for adding a service to an existing booking. |
| `/explore` | Interactive residence explorer, the external ALU tour and level summaries. |
| `/about` | Concept, principles and an explicit “what is real and what is not” section. |
| `/discover` | Editorial impressions of Kigali and Rwanda. |
| `/contact` | Persisted contact form and common questions. |
| `/credits` | Wikimedia Commons licence attributions. |

### Customer account

| Route | Purpose |
| --- | --- |
| `/register`, `/login` | Create or open a customer account. |
| `/forgot-password`, `/reset-password` | Single-use password reset. |
| `/dashboard` | Account overview. |
| `/dashboard/reservations` | The customer's reservations. |
| `/dashboard/reservations/[reference]` | One reservation with price breakdown, payments and messages from the team. |
| `/dashboard/drafts` | Unfinished reservation drafts. |
| `/dashboard/profile` | Update name, email, phone and password. |

### Operations portal

`/admin` and everything below it requires an `admin` or `staff` session. Anonymous visitors are redirected to `/admin/login?next=…`.

| Route | Purpose |
| --- | --- |
| `/admin` | Live figures and a “needs attention” row: unread messages, pending service requests, upcoming arrivals and client count. |
| `/admin/reservations` | Search and filter reservations; confirm or cancel from the list. |
| `/admin/reservations/[reference]` | Stay, guest, price breakdown, payments, replies, internal notes and status actions. |
| `/admin/clients` | Registered customers and guest bookers grouped by email. |
| `/admin/clients/[email]` | Client profile with reservations, messages and internal notes. |
| `/admin/messages` | Contact inbox with status and topic filters. |
| `/admin/messages/[id]` | Enquiry, reply history, reply form, notes and status control. |
| `/admin/service-requests` | Confirm or cancel add-on services requested by guests. |
| `/admin/payments` | Recorded payments and a form to record an offline payment. |
| `/admin/rooms` | Apartment availability and status. |
| `/admin/staff` | Staff directory; administrators can create staff accounts. |
| `/admin/reports` | Occupancy, revenue and reservation reporting. |
| `/admin/settings` | Read-only deployment status: database health, session settings and email configuration. Secrets are never displayed. |

Legacy aliases redirect permanently at the routing layer:

- `/admin/bookings` → `/admin/reservations`
- `/admin/customers` → `/admin/clients`

---

## 9. API

All endpoints are same-origin Next.js route handlers and return JSON. Validation, pricing and authorisation happen on the server.

### Public

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/rooms` | List apartments. Optional `category`, `level`, `guests`, `featured=true`, `limit`. |
| `GET` | `/api/rooms/meta` | Categories, amenities and per-level counts. |
| `GET` | `/api/rooms/[slug]` | One apartment with amenities, images and related apartments. |
| `GET` | `/api/services` | Guest services and category counts. |
| `GET` | `/api/availability` | Check availability for an apartment and date range. |
| `POST` | `/api/contact` | Persist a contact message. Throttled to 5 per address per hour. |

### Authentication and account

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create a `customer` account and start a session. Throttled. |
| `POST` | `/api/auth/login` | Customer sign-in with rate limiting. |
| `POST` | `/api/auth/logout` | End the current session. |
| `GET` | `/api/auth/session` | Current user or `null`. |
| `POST` | `/api/auth/forgot-password` | Request a single-use reset link. |
| `POST` | `/api/auth/reset-password` | Consume a reset token and set a new password. |
| `PATCH` | `/api/account/profile` | Update the signed-in user's profile. |
| `POST` | `/api/account/password` | Change the signed-in user's password. |
| `GET`, `POST` | `/api/drafts` | List or save the signed-in customer's reservation drafts. |
| `GET`, `DELETE` | `/api/drafts/[id]` | Read or delete one draft. |

### Reservations and services

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/bookings` | Validate, price and persist a reservation. Requires a customer account. |
| `GET` | `/api/bookings` | Customers see their own; staff and administrators see all. Optional `limit` and `reference`. |
| `GET` | `/api/bookings/[reference]` | One reservation with the same ownership rule. |
| `POST` | `/api/service-requests` | Add a service to an owned reservation and recalculate totals. |

### Operations portal

All routes below require an `admin` or `staff` session.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/admin/auth/login` | Portal sign-in. Rejects customer accounts. |
| `POST` | `/api/admin/auth/logout` | End the portal session. |
| `GET` | `/api/admin/auth/session` | Current portal user. |
| `GET` | `/api/admin/stats` | Dashboard totals. |
| `GET` | `/api/admin/dashboard` | Dashboard data. |
| `GET` | `/api/admin/reservations` | Reservation list with filters. |
| `PATCH` | `/api/admin/reservations/[reference]` | Confirm, reopen or cancel. |
| `GET`, `PATCH` | `/api/admin/bookings/[reference]` | Reservation detail; status update alias. |
| `POST` | `/api/admin/bookings/[reference]/reply` | Reply to the guest. |
| `GET` | `/api/admin/clients` | Client directory. |
| `GET` | `/api/admin/clients/[id]` | Client profile by email. |
| `GET` | `/api/admin/messages` | Contact inbox. |
| `GET`, `PATCH` | `/api/admin/messages/[id]` | Message detail; update status. |
| `POST` | `/api/admin/messages/[id]/reply` | Reply and mark handled. |
| `POST` | `/api/admin/notes` | Save an internal note. |
| `GET`, `POST` | `/api/admin/service-requests` | List or create service requests. |
| `PATCH` | `/api/admin/service-requests/[id]` | Confirm or cancel a service request. |
| `GET`, `POST` | `/api/admin/payments` | List or record a payment. |
| `GET` | `/api/admin/reports` | Reporting data. |
| `PATCH` | `/api/admin/rooms/[slug]` | Update apartment status. |
| `GET`, `POST` | `/api/admin/staff` | List or create staff. Administrator only. |
| `PATCH` | `/api/admin/staff/[id]` | Update staff status. Administrator only. |

### Error shape

```json
{
  "error": {
    "message": "Please check the highlighted fields and try again.",
    "code": "VALIDATION_ERROR",
    "fields": {
      "checkOut": "Departure must be at least one night after arrival."
    }
  }
}
```

| Status | Meaning |
| --- | --- |
| `200` | OK. |
| `201` | Account, reservation, service request, message, note, reply or payment created. |
| `400` | Malformed JSON, query parameter or reference format. |
| `401` | Not signed in. |
| `403` | Signed in but not allowed, or a rejected origin. |
| `404` | Unknown apartment, reservation, client or message. |
| `409` | Overlap (`ROOM_UNAVAILABLE`) or duplicate service (`SERVICE_ALREADY_ADDED`). |
| `422` | Field validation failed. |
| `429` | Rate limited. |
| `500` | Unexpected server error. SQL text and credentials are never returned. |
| `503` | Session or dependency unavailable; the action is reported as failed rather than half-completed. |

### Create a booking

Requires a signed-in customer. Required fields: `roomSlug`, `checkIn`, `checkOut`, `guests`, `fullName`, `phone`. The account email always wins over the request body. Optional: `requests`, `serviceSlugs` (array). Do not send prices.

```powershell
$body = @{
  roomSlug     = "standard-city-apartment"
  checkIn      = "2027-01-10"
  checkOut     = "2027-01-13"
  guests       = 2
  fullName     = "Amina Uwase"
  phone        = "+250 788 123 456"
  requests     = "Quiet room away from the lift, please."
  serviceSlugs = @("airport-pickup")
} | ConvertTo-Json -Depth 5

$response = Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:3000/api/bookings" `
  -ContentType "application/json" `
  -Body $body `
  -WebSession $session

$response.booking.reference
$response.booking.price
```

A successful response is `201` with a generated reference, the apartment, the services and a server-calculated price breakdown.

---

## 10. Booking rules

1. Check-in cannot be earlier than the server's local date.
2. Checkout must be after check-in.
3. Guests must be between 1 and 6 overall and within the selected apartment's capacity.
4. Name, a valid email and a phone number are required. The account email is authoritative.
5. Optional service slugs are deduplicated, limited to 20 and must exist.
6. Availability is checked inside a transaction: the room row is locked `FOR UPDATE`, then the server looks for a confirmed booking where `check_in < requested_check_out AND check_out > requested_check_in`.
7. If an overlap exists, the transaction rolls back and returns `409 ROOM_UNAVAILABLE`.
8. Totals are `nights × rooms.price_per_night` plus each service's server-side amount. The browser estimate is never trusted.
9. References are generated as `KHR-` plus 8 uppercase hexadecimal characters with a unique constraint.
10. New reservations start `pending`. Confirming checks for an overlap again; cancelling releases the dates and cancels outstanding service requests.
11. Service requests are attached in the same transaction as the total recalculation.
12. Drafts never hold availability and are excluded from overlap checks.

---

## 11. Security

- **No default administrator.** `npm run admin:create` uses environment variables or generated passwords. Nothing is hard-coded and no visitor is auto-logged in.
- **Server-side authorisation.** Layouts, route handlers and data-access functions all check the session and role. The sidebar only hides links; it is not the security boundary.
- **Password storage.** bcrypt with 12 rounds. Sign-in compares against a dummy hash when the email is unknown so timing does not reveal account existence.
- **Sessions.** 32 random bytes, stored as a SHA-256 hash in `sessions`. The cookie is HTTP-only, `SameSite=Lax`, `Secure` in production, and expires after 7 days. `startSession` fails closed with `503` instead of reporting a sign-in that was not persisted.
- **Rate limiting.** Database-backed limits for sign-in (per email and per hashed IP), registration and contact submissions. Raw IP addresses are never stored.
- **CSRF defence.** State-changing API routes verify `Origin` against the request host or `NEXT_PUBLIC_SITE_URL`.
- **Input handling.** All SQL uses `mysql2` placeholders. Filters are assembled from static fragments. `LIMIT` values are bounded. Unknown errors are logged and replaced with a generic message.
- **Response headers.** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, a conservative `Content-Security-Policy`, and `Strict-Transport-Security` in production. `X-Powered-By` is disabled.
- **Secrets.** `.env.local` is git-ignored. `.env.example` contains placeholders only. Never commit credentials, and rotate anything that was ever exposed.

---

## 12. Frontend

Primary navigation is limited to Apartments, Residence, Explore, Services and Contact, plus a Reserve action. The footer links to image credits and the concept disclosure. Signed-in customers also see an account menu; administrators and staff see the portal link.

The visual direction is editorial: Newsreader display type, Inter body copy, an ivory/charcoal palette with clay accents, hairlines instead of card shadows, asymmetrical image grids and restrained motion.

### Loading and error behaviour

- Database-backed sections stream inside `<Suspense>`.
- `/rooms`, `/book` and `/services` show clear, non-technical retry states if the database is unavailable.
- The global error boundary catches unexpected render errors.
- `lib/api-client.ts` normalises network and API errors for client forms.
- Booking field errors from the server are mapped back to the relevant inputs.
- Forms only report success after the API returns a success status.

---

## 13. ALU tour and Spline

The ALU tour on `/explore` is the public [ALU Kigali360](https://alu.kigali360.net/) campus tour. It is clearly labelled as an external reference, not Kigali Heights Residence. The iframe is lazy-loaded and includes a reload control, a new-tab link and a fallback for blocked or slow frames. The URL is a single constant in `components/explore/alu-tour.tsx`.

The optional Spline scene is configured with:

```dotenv
NEXT_PUBLIC_SPLINE_SCENE_URL=https://prod.spline.design/XXXXXXXXXXXX/scene.splinecode
```

If the variable is unset or the scene fails, the designed architectural fallback is used. The Spline slot is independent of the ALU iframe and the database.

---

## 14. Verification

Checked in this repository against a local MariaDB 10.11 instance and the production Next.js server.

### Static checks

```text
npm run lint        passes
npx tsc --noEmit    no type errors
npm run build       compiles, type-checks and generates every route
npm audit           0 vulnerabilities
npm run db:init     idempotent; seed counts unchanged on rerun
```

### End-to-end smoke test

`npm run smoke` against a running server exercised 70 checks, including:

| Area | Checks |
| --- | --- |
| Public site | Home and every public page return `200`; `/book` redirects an anonymous visitor to `/login`; anonymous `/admin` redirects to `/admin/login`; anonymous admin API is `401`. |
| Administrator | Wrong password rejected; correct sign-in sets a session; nine portal pages and eight admin APIs return `200`; sign-out re-protects `/admin`; legacy `/admin/bookings` and `/admin/customers` redirect to their canonical routes. |
| Customers | Registration signs in; a second customer is created; a customer cannot sign in to the portal (`403`); a customer session can still open `/admin/login` to switch accounts, but is sent away from `/admin` without portal content and rejected by admin APIs; the four dashboard pages render. |
| Reservations | Creation with a server total; anonymous and non-owner reads refused; admin detail; confirmation; reply; internal note; payment; service request; admin confirmation; customer detail page. |
| Clients | New customer appears in the directory; admin profile opens. |
| Contact inbox | Invalid payload `422`; valid message `201`; admin read, status update, reply and note; repeated submissions `429`. |
| Cleanup | Every row created by the test is deleted afterwards. |

Email delivery was **not** verified because no SMTP server is configured in this environment. The application logs each skipped message and continues normally.

### Security spot checks

- `/` remains public with no session.
- No route auto-signs in an administrator.
- Admin page access is enforced on the server, not only by hiding navigation.
- Cookie-presence alone does not grant access; expired and unknown tokens are rejected.
- Cross-origin state-changing requests are rejected.
- SQL errors and credentials are never returned to the browser.

---

## 15. Troubleshooting

### `ECONNREFUSED 127.0.0.1:3306`

MySQL is not running. Start it in XAMPP or with the normal `mysqld` command, then retry.

### `ER_ACCESS_DENIED_ERROR`

Check `DB_USER` and `DB_PASSWORD` in `.env.local`. XAMPP's default is `root` with an empty password.

### `ER_BAD_DB_ERROR` or `ER_NO_SUCH_TABLE`

Run `npm run db:init`, then `npm run db:migrate` if the database already contained data.

### `npm run admin:create` says the account already exists

The script promotes an existing account with that email to `admin`. If you do not know its password, reset it from `/forgot-password` or create a different administrator email.

### Port already in use

```powershell
npm run dev -- -p 3001
# or
npm run start -- -p 3100
```

### Opening /admin/login takes me somewhere else

If you are already signed in as an administrator or staff member, `/admin/login` sends you to `/admin`. If you were signed in as a customer, earlier builds sent you to `/dashboard`; the portal sign-in form is now reachable while signed in as a customer so you can switch accounts. Sign out from `/dashboard` if you want a clean start. Customer accounts can never sign in to the portal (`403`).

### The ALU frame is blank

Some browsers, extensions, corporate networks or third-party cookie settings block cross-origin iframes. Use **Open tour in a new tab**. The app intentionally does not proxy or scrape the tour.

### A reservation shows as unavailable

Those dates overlap an existing confirmed reservation for that apartment. Choose different dates or another apartment.

### The smoke test cannot sign in

`ADMIN_EMAIL` and `ADMIN_PASSWORD` must be present in `.env.local` and match an active administrator. Run `npm run admin:create` first. The test never prints the password.

---

## 16. Project structure

```text
app/
├─ about/, book/, contact/, credits/, discover/, explore/, rooms/, services/
├─ login/, register/, forgot-password/, reset-password/
├─ dashboard/            customer account area
├─ admin/                operations portal and /admin/login
├─ api/                  public, auth, account, admin route handlers
├─ layout.tsx, globals.css, error.tsx, not-found.tsx, loading.tsx, robots.ts
components/
├─ admin/                portal tables, forms and status controls
├─ booking/, contact/, dashboard/, explore/, home/, layout/, rooms/, services/, ui/
database/
├─ schema.sql            idempotent schema and reference data
└─ migrations/           incremental changes for existing installations
lib/
├─ api-client.ts, db.ts, booking.ts, client-store.ts, utils.ts
└─ server/               auth, repository, admin, validation, email, notifications
scripts/
├─ init-db.mjs
├─ migrate-db.mjs
├─ create-admin.mjs
└─ smoke-test.mjs
data/
types/index.ts
public/images/
```

---

## 17. Deployment note

This project is a design concept and a local full-stack study. Before using it as a live hotel system you still need a real availability source, a payment provider, a monitored inbox with working SMTP, backups, monitoring and a reviewed deployment-specific CSP. Do not expose it publicly with `.env.example` values, a shared database account, or an administrator password that has ever been written down in a repository.

The site sets `noindex` and disallows crawling.
