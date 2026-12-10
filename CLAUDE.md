# Kigali Heights Residence — CLAUDE.md

## Purpose
Editorial hospitality concept for six apartments in Kigali, Rwanda. Next.js 16.4.6 with MySQL/MariaDB backend. DESIGN CONCEPT — not an operating property. Reservations written to database for testing flow only; no real payment taken.

**DO NOT modify application source code during analysis phase.** This file is for AI session guidance only.

## Technology Stack
- **Framework:** Next.js 16.4.6 (App Router, Turbopack, cache components)
- **Language:** TypeScript `^5`
- **UI:** React 19.3.0
- **Styling:** Tailwind CSS `v4`
- **Icons:** `lucide-react`
- **Database:** MySQL 8 / MariaDB 10.4+ (tested on MariaDB 10.11)
- **Driver:** `mysql2` promise API with connection pool
- **Passwords:** `bcryptjs`, 12 rounds
- **3D:** `@splinetool/react-spline`, optional and environment-driven
- **Package Manager:** npm

## Key Dependencies (from package.json)
- `next@16.4.6`, `react@19.3.0`, `react-dom@19.3.0`
- `mysql2@3.24.6`, `bcryptjs@3.0.3`, `lucide-react@1.55.0`
- `@splinetool/react-spline@4.1.0`, `tailwindcss@4`
- `@tailwindcss/turbopack@4`, `eslint@9`, `eslint-config-next@16.4.6`
- `@types/node`, `@types/react`, `@types/react-dom`, `typescript@5`

## Architecture Overview
- **App Router structure:** `app/layout.tsx` → root layout
- **30+ pages** in `app/` directory:
  - `/` — Home page with apartment listings
  - `/explore` — ALU Kigali360 virtual tour (external campus walkthrough, optional Spline scene)
  - `/rooms` — Apartment room listings with filters
  - `/services` — Hotel services
  - `/booking` — Four-step booking flow
  - `/admin` — Staff/administrator portal (role-checked)
  - `/login`, `/register`, `/forgot-password`, `/reset-password` — Auth flows
  - `/contact` — Contact form
  - `/dashboard` — Private customer dashboard
  - `/not-found` — 404 page
- **Database:** MySQL/MariaDB with 20+ tables (`database/schema.sql`)
  - `apartments`, `rooms`, `amenities`, `services`, `bookings`, `customers`, `payments`
  - `contact_messages`, `service_requests`
  - Seed data with upsert-based idempotent initialization
- **Four-step booking flow:** Server-validated, transactional overlap protection
  - Server-calculated totals from database prices (browser CANNOT submit a total)
  - Persisted reservations with status tracking
- **Admin portal** at `/admin`: Protected by database-backed session and role check
  - UI hiding is NOT authorization — server-side role checks required
  - Four-step booking flow management
  - Contact message replies
  - Service request confirmations
- **Optional outbound email (SMTP):** Full workflow works without it; skipped messages logged
- **Spline scene** for `/explore`: Optional, environment-driven, falls back to architectural graphic
- **Security headers** in `next.config.ts`:
  - X-Content-Type-Options: nosniff
  - X-Frame-Options: SAMEORIGIN
  - Referrer-Policy: strict-origin-when-cross-origin
  - Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  - Content-Security-Policy: base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'
  - Strict-Transport-Security: max-age=31536000; includeSubDomains (production only)

## Environment Conventions (MUST FOLLOW)
- **`.env.local`** — Git-ignored, local development only. Never commit to repository.
  - Copy from `.env.example` and adjust MySQL settings
  - `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD=` (empty by default), `DB_NAME=kigali_heights_residence`
  - `AUTH_SECRET=replace-with-a-random-32-byte-hex-string` — generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  - Admin bootstrap (leave `ADMIN_PASSWORD` empty; script generates strong password once and prints it):
    - `ADMIN_NAME="Residence Administrator"`
    - `ADMIN_EMAIL="admin@kigaliheights.com"`
    - `ADMIN_PHONE="+250 788 123 456"`
  - `NEXT_PUBLIC_SITE_URL=http://localhost:3000`
  - SMTP optional (leave `SMTP_HOST=` empty to run without email — full workflow still works)
  - `EMAIL_FROM="Kigali Heights Residence <reservations@example.com>"`

- **`NEXT_PUBLIC_PREVIEW_OPEN_COHORT`** — Not a kigali-heights convention (that's umurage-labs). Remove if present.

## Database Conventions (MUST FOLLOW)
- **Idempotent initialization:** `npm run db:init` creates database and runs `database/schema.sql`
  - All tables use `IF NOT EXISTS`
  - All seed data uses `INSERT ... ON DUPLICATE KEY UPDATE` (upsert-safe, re-running does NOT duplicate)
  - Run from project root: `mysql -u root -p < database/schema.sql` or `npm run db:init`
- **Bcryptjs with 12 rounds** for password hashing — never fewer, never different
- **Primary keys:** `INT UNSIGNED NOT NULL AUTO_INCREMENT` on all tables
- **Money/prices:** `DECIMAL(10, 2)` — e.g., `price_per_night DECIMAL(10, 2) NOT NULL`
- **ENUM for categories:** `category ENUM('standard', 'deluxe', 'executive', 'penthouse')` on rooms
- **Charset/collation:** `utf8mb4_unicode_ci` on all tables
- **Foreign keys:** Present on all relevant tables (enforced referential integrity)
- **No payment card data** stored — illustrative project only, no connected payment provider
- **No card details collected or stored** at any point

## Four-Step Booking Flow Conventions (MUST FOLLOW)
1. **Step 1:** Select apartment/room, validate availability against confirmed bookings in DB
2. **Step 2:** Enter guest details, server-validate, calculate total from DB prices
3. **Step 3:** Confirm booking, server-side transaction with overlap protection
4. **Step 4:** Persist reservation, send confirmation (or log if SMTP not configured)

- **Server-calculated totals only** — browser cannot submit a total
- **Transactional overlap protection** — prevent double-booking same room/timeslot
- **Status tracking** through all 4 steps

## Admin Portal Conventions (MUST FOLLOW)
- Protected by **database-backed session** AND **role check** on every route
- **UI hiding is NOT authorization** — server-side role checks required
- Admin routes typically under `/admin/` prefix
- Common admin functions: manage bookings/customers, view contact messages, confirm service requests

## Email Convention (MUST FOLLOW)
- **SMTP optional** — `SMTP_HOST=` empty means run without email
- Full workflow still works; each skipped message is logged
- When configured: `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false` (or true for port 465)
- `SMTP_USER`, `SMTP_PASSWORD` as needed
- `EMAIL_FROM="Kigali Heights Residence <reservations@example.com>"`
- `ADMIN_NOTIFICATION_EMAIL` — defaults to `EMAIL_FROM` if not set
- **Never commit real SMTP credentials** — `.env.local` is git-ignored

## Spline Scene Convention (MUST FOLLOW)
- `@splinetool/react-spline` for `/explore` page
- Falls back to designed architectural graphic if unset
- `NEXT_PUBLIC_SPLINE_SCENE_URL` — leave unset to keep designed fallback
- This value is **public** (sent to browser); do NOT put secrets here

## Safe Change Patterns
1. **Never commit `.env.local`** — git-ignored, contains real credentials if populated
2. **Don't modify database schema** without understanding seed data implications (upsert-based idempotency)
3. **Maintain bcrypt 12 rounds** for any password hashing
4. **Keep four-step booking flow** with server-side validation and overlap protection
5. **Keep admin portal role checks server-side** (UI hiding is NOT sufficient)
6. **Keep `NEXT_PUBLIC_SITE_URL`** consistent with deployment
7. **Keep security headers** in `next.config.ts` (the security upgrade is pinned: next@16.4.6, eslint-config-next@16.4.6, experimental.agentUpgrade=security)
8. **Don't store card details** — project is illustrative only

## What NOT to do
- Do NOT commit `.env.local` with real credentials (git-ignored, never committed to repo)
- Do NOT use `AUTH_SECRET` from `.env.example` in production — generate fresh
- Do NOT modify database schema without understanding seed data (upsert-based idempotency breaks)
- Do NOT rely on client-side role checks in admin portal (server-side required)
- Do NOT store payment card data (illustrative project, no provider connected)
- Do NOT omit security headers from `next.config.ts` (pinned security upgrade)
- Do NOT use bcrypt rounds other than 12 (project convention)
- Do NOT omit the four-step booking flow server-side validation
- Do NOT set `NEXT_PUBLIC_PREVIEW_OPEN_COHORT` (that's umurage-labs, not this project)

## Development Commands
```bash
# Install
npm install

# Database initialization (MySQL/MariaDB running)
npm run db:init  # Creates DB, runs schema.sql with idempotent seed data

# Generate auth secret (once)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Put result in .env.local as AUTH_SECRET

# Development
npm run dev  # http://localhost:3000 (Turbopack)

# Build & start production
npm run build && npm start

# Lint
npm run lint  # eslint

# Database migration (if needed)
npm run db:migrate  # node scripts/migrate-db.mjs
npm run admin:create  # node scripts/create-admin.mjs (generates admin password)

# Smoke test
npm run smoke  # node scripts/smoke-test.mjs
```

## Attribution
Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>