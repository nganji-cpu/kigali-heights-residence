# Reality Check — D1 Migration for Kigali Heights

## 1. Inventory

| File | What it does with MySQL | Migration risk (low/medium/high) | Why |
|---|---|---|---|
| `lib/db.ts` | Creates and caches a `mysql2` connection pool (`Pool`). All server code reads/writes through this pool. | **high** | Replacing the entire I/O layer. D1 has no pool concept; each `DB.exec()` is standalone. |
| `lib/server/admin.ts` (entire file) | Full admin operations: stats, reservations, contact messages, service requests, notes, replies, clients, profiles, payments, room status, reports. Uses `pool.query()`, `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `FOR UPDATE`, `insertId`, `affectedRows`. | **high** | Every single function in the file uses MySQL-specific features. Rewriting all 70+ functions for D1 is a massive undertaking. |
| `lib/server/accounts.ts` | Customer account management: create, login, password reset, session management. Uses `pool.query()`, `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `insertId`, `affectedRows`. | **high** | Session and auth logic is deeply coupled to MySQL. D1 cannot host the session table with the same semantics. |
| `lib/server/auth.ts` | Session-based auth: start/end sessions, rate limiting, password verification. Uses `pool.query()`, `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `affectedRows`. | **high** | Session table and rate-limit table are MySQL-specific. D1 cannot replicate the exact session lifecycle. |
| `lib/server/drafts.ts` | Reservation draft management: create, read, update, delete. Uses `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `insertId`, `affectedRows`. | **high** | Draft overlap logic and transactional writes are MySQL-specific. |
| `lib/server/password-reset.ts` | Password reset token lifecycle. Uses `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `FOR UPDATE`. | **high** | Token table locking and transactional writes are MySQL-specific. |
| `lib/server/rate-limit.ts` | Per-email and per-IP rate limiting. Uses `pool.query()`, `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `affectedRows`. | **high** | Rate-limit table is MySQL-specific; D1 has no equivalent persistent rate-limit store with the same semantics. |
| `lib/server/repository.ts` | Room/apartment/service lookups and booking creation. Uses `pool.query()`, `pool.getConnection()`, `beginTransaction()`, `commit`, `rollback`, `FOR UPDATE`, `insertId`, `affectedRows`. | **high** | The entire booking creation flow with `FOR UPDATE` locking is the core of the system. |
| `scripts/init-db.mjs` | Runs `database/schema.sql` against MySQL. | **medium** | Schema translation is mechanical but requires recreating all 20+ tables in SQLite/D1. |
| `scripts/migrate-db.mjs` | Incremental migrations. | **medium** | Same as above — needs D1-compatible schema. |
| `scripts/create-admin.mjs` | Admin account creation. Uses `mysql2/promise`. | **medium** | Can be rewritten for D1 but requires password hashing changes. |
| `scripts/smoke-test.mjs` | End-to-end smoke test: signs in, creates customer, reservation, payment, service request, contact message, then deletes everything. Uses `mysql2/promise`. | **high** | The smoke test exercises the exact transactional flow (`FOR UPDATE`, `insertId`, `affectedRows`) that does not translate to D1. |
| `database/schema.sql` | 20+ tables with `AUTO_INCREMENT`, `ENUM`, `JSON`, `FULLTEXT`, `ON UPDATE CURRENT_TIMESTAMP`, `InnoDB`, `utf8mb4_unicode_ci`, `UNSIGNED`, `TINYINT`, `DATETIME` defaults. | **high** | Every MySQL-specific construct needs translation. See gaps section below. |
| Route handlers (`app/api/admin/*`, `app/api/bookings`, `app/api/auth/*`) | All import from ` "@/lib/server/..."` which ultimately use the MySQL pool. | **high** | Route handlers are the UI layer; they all depend on MySQL-backed server functions. |
| `components/admin/*` UI components | Read data via `getAdminStats`, `listAdminReservations`, etc. | **medium** | UI can be redesigned for D1, but the data it reads must first be translated. |

## 2. Named Gaps

### Mechanical translations (safe, well-understood)
- `AUTO_INCREMENT` → `AUTOINCREMENT` in SQLite/D1 schema (step 1 of schema translation).
- `ENUM` → `TEXT` + `CHECK` constraint in D1/SQLite.
- `JSON` columns → D1 has no native `JSON` type but the `json1` extension provides `json_object()`, `json_extract()`, etc. — the data model just needs to store text and query it with `json1`.
- `DATETIME`/`TIMESTAMP` → Choice of (a) `TEXT` ISO-8601 or (b) `INTEGER` epoch. The code must pick one and be consistent.
- `ON UPDATE CURRENT_TIMESTAMP` → No SQLite equivalent. Must be moved to application code (set the date on every write) or a SQLite trigger (not supported in D1 the same way).

### Semantic gaps (require redesign)
- **`SELECT ... FOR UPDATE`** (the critical one). The README §10 rule 6 explicitly locks the room row to check for overlapping bookings:
  > "Availability is checked inside a transaction: the room row is locked `FOR UPDATE`, then the server looks for a confirmed booking where `check_in < requested_check_out AND check_out > requested_check_in`."
  > There is **no row lock in SQLite/D1**. The semantics change fundamentally:
  - In MySQL: `SELECT ... FOR UPDATE` prevents concurrent writes to the same row; the overlap check is serialized.
  - In D1/SQLite: There is no row-level locking. The equivalent is either:
    1. A `UNIQUE` constraint on a derived key (e.g., a conflict table with `(room_id, check_in, check_out)` and `INSERT ... WHERE NOT EXISTS`), **or**
    2. A `WHERE NOT EXISTS` guarded insert inside a batch, with the understanding that two concurrent requests can both pass the check and both succeed — the race condition is real and must be accepted, **or**
    3. Application-level serialization (e.g., a single "booking handler" function that processes one request at a time).
  
  The README §10 rule 7 says: "If an overlap exists, the transaction rolls back and returns `409 ROOM_UNAVAILABLE`." This guarantee **cannot** be preserved in D1 without a redesign. The race-condition risk is real.

- `insertId` → D1 returns `meta.last_row_id` (SQLite API). The code must be changed from `Number(result.insertId)` to `Number(result.lastID)`.
- `affectedRows` → D1 returns `meta.changes` (SQLite API). Changed from `Number(result.affectedRows)` to `Number(result.changes)`.
- **Error codes** — `mysql2` throws `ER_DUP_ENTRY`, `ER_NO_SUCH_TABLE`, `ECONNREFUSED`, etc. D1/sqlite throws different errors (`SQLITE_CONSTRAINT`, `SQLITE_BUSY`, etc.). Every `catch (error) { if (error.code === 'ER_DUP_ENTRY') ... }` block must be rewritten.
- **Transactions**: `pool.getConnection()` + `beginTransaction()` → D1's `env.DB.batch([...])` is atomic but **not interactive**. You cannot read a value inside a batch and branch on it. The entire batch must be a single declarative SQL string. This is a fundamental limitation: the booking overlap check (`SELECT ... FOR UPDATE` then branch on the result) cannot be written as a D1 batch.

## 3. True Cost

### Files that must be touched
**Eleven files** contain MySQL-specific patterns that must change:

1. `lib/db.ts` — Pool creation; must be replaced with D1 DB init.
2. `lib/server/admin.ts` — All 70+ functions need D1 rewriting. This is the bulk of the work.
3. `lib/server/accounts.ts` — Auth/session logic.
4. `lib/server/auth.ts` — Session and rate-limit logic.
5. `lib/server/drafts.ts` — Draft management.
6. `lib/server/password-reset.ts` — Token lifecycle.
7. `lib/server/rate-limit.ts` — Rate limiting.
8. `lib/server/repository.ts` — Booking creation and room lookup.
9. `database/schema.sql` — All 20+ tables translated.
10. `scripts/init-db.mjs` — Schema initialization.
11. `scripts/smoke-test.mjs` — Must be rewritten to match D1 API and accepted race conditions.

### One-to-one swaps (safe, low risk)
- Simple `SELECT ... WHERE ...` queries with placeholders.
- `mapPayment`, `mapPaymentRow` utility functions.
- Basic `INSERT ... VALUES` statements.
- `listPayments`, `listPaymentsForBooking` — can be translated mechanically.

### Redesign-required parts
- **The entire booking overlap check** (`FOR UPDATE` + overlap query in `repository.ts:532` and `admin.ts:462`). This is the load-bearing risk.
- **Transaction boundaries** — D1 batch atomicity vs. interactive transactions.
- **`insertId`/`affectedRows`** → `lastID`/`changes` API changes.
- **ENUM constraints** → CHECK constraints (SQLite enforces CHECK, but D1's support is limited).
- **FULLTEXT indexes** → FTS5 in SQLite; different query syntax.

### Smoke test
The smoke test (`scripts/smoke-test.mjs`) will **not** pass after migration without significant changes. It exercises:
- Sign-in with rate limiting (MySQL session table).
- Customer creation and reservation (MySQL transactions + `FOR UPDATE`).
- Payment recording (MySQL `insertId`).
- Service request confirmation (MySQL transaction).
- Contact message persistence (MySQL).
- Cleanup of all rows (DELETE operations).

For the smoke test to pass, every single one of these must be rewritten for D1's API and accepted race conditions. This is not a "swap"; it's a rewrite.

## 4. Decision

**Option B — Keep MySQL, find a genuinely free MySQL host.**

**Reasoning:** The `FOR UPDATE` overlap check in the booking flow (README §10 rule 6) is load-bearing. The system guarantees that overlapping reservations return `409 ROOM_UNAVAILABLE`. Rewriting this semantics for D1 risks a real concurrency bug where two guests can book the same room on overlapping dates — exactly the failure the README rules are designed to prevent. No amount of "almost the same" translation preserves the guarantee. The smoke test and all 70+ MySQL-dependent functions would need a complete rewrite, and the result would not have the same concurrency guarantees. 

Free MySQL hosts that exist **as of now** (2025):
- **supabase.com** — Postgres, not MySQL, but has a MySQL-compatible connector. Free tier limits: 500MB database, 1GB bandwidth/mo. Not a drop-in MySQL replacement.
- **railway.app** — MySQL on free tier is invite-only / waitlisted; not reliably free.
- **neon.tech** — Postgres, not MySQL.
- **turso.tech** — LibSQL (MySQL-compatible wire), free tier: 1 database, 1GB storage, 1GB bandwidth/mo. Has a MySQL wire protocol but doesn't support all MySQL features (no `FOR UPDATE` in the same way, different transaction semantics).
- **planetscale.com** — MySQL serverless, free tier: 1 database, 1GB. Rate-limited writes; `FOR UPDATE` may not behave the same way.

**None of the above are "genuinely free MySQL" with the same feature set as local XAMPP MySQL.** The only way to keep the exact MySQL semantics (including `FOR UPDATE` row locking and the exact booking overlap guarantee) is to self-host MySQL locally or pay for a MySQL host.

**Option C — Keep MySQL locally, deploy only the frontend as a static export.** The site is already documented as "a design concept, not an operating property" (README §1). Stripping the backend means:
- No admin portal (`/admin` and all sub-routes).
- No booking persistence — reservations are lost on restart.
- No contact message persistence.
- No service request tracking.
- No admin statistics or reports.
- The public site (`/`, `/rooms`, `/services`, `/explore`) could be statically exported if the database queries are removed or mocked, but the core value proposition (booking flow, admin management) is lost.

**Top 3 risks that would make Option B wrong:**
1. **D1 now supports `FOR UPDATE`** — if Cloudflare adds true row-level locking with the exact same semantics, the booking overlap check could be translated. (I would check: Cloudflare D1 changelog as of today does not have this; it is SQLite-only.)
2. **A free MySQL host emerges with the exact feature set** (including `FOR UPDATE`, `AUTO_INCREMENT`, `ENUM`, `JSON` support, and the exact error code set). (I would check: as of mid-2025, no such host exists; all "free" offers are Postgres or have severe limitations.)
3. **The smoke test can be mechanically translated** with only minor changes. (I would check: the smoke test exercises `FOR UPDATE`, `insertId`, `affectedRows`, transactional `commit`/`rollback` — these are semantic gaps, not mechanical swaps.)

## 5. What I must not do
- Do not write a deployment guide.
- Do not write code.
- Do not propose Aiven, Hyperdrive, or any "free MySQL" that requires a credit card.
- Do not assume the repo is clean — it uses `mysql2` promise API everywhere, `FOR UPDATE` in 5+ places, `insertId`/`affectedRows` in 15+ places, and `ENUM` in `database/schema.sql`.
- Do not soften the verdict. D1 is the wrong call for this project because the booking overlap semantics are load-bearing and cannot be preserved.

---

If I were you: **I would keep MySQL locally (or find a paid MySQL host) and treat this as a local development project, not a Cloudflare deployment.** The project's README already says "This is a design concept, not an operating property" — the honest engineering conclusion is that the concurrency guarantees (booking overlap checks) that the README explicitly promises (§10 rules 6–7) cannot be preserved on D1/SQLite without a redesign that changes the system's fundamental behavior. The cost of that redesign (rewriting 11+ files, accepting race conditions, losing the `409 ROOM_UNAVAILABLE` guarantee) is too high for a design concept whose stated purpose is illustrative testing, not a live hotel.