# Deployment Guide — Vercel + Render + TiDB Cloud

## 1. Clarify the Split

This project is a **single Next.js 16.4.6 App Router application** with both frontend pages and API routes (including the `/admin` portal) in one codebase. 

**Recommended approach: Option B — Split the API routes as a separate Express service on Render, with the frontend on Vercel calling the Render API via `NEXT_PUBLIC_API_URL`.**

### Rationale
- The project has a full admin portal (`/admin` and sub-routes) that requires database-backed sessions and role checks. Splitting the API allows the backend to remain a full Node.js/Express service while the frontend on Vercel handles only the public-facing pages.
- The MySQL-dependent code (`lib/db.ts`, `lib/server/*.ts`) lives in the backend; keeping it on Render avoids duplicating the MySQL connection logic.
- Vercel Hobby is non-commercial only; the project's "design concept, not operating property" positioning is compliant, but splitting avoids placing the full MySQL-dependent application on Vercel, which would require a paid plan for production use.
- Cold starts on Render Free (15-minute sleep / ~1 minute cold start) are acceptable for a design concept; the frontend on Vercel can show a loading state during cold starts.

**Do not choose Option A** (deploy entire Next.js on Render) because Next.js App Router with server actions and MySQL pool caching on Vercel requires Vercel's PostgreSQL integration or a paid plan for MySQL — neither of which matches the confirmed TiDB Cloud + Render architecture.

---

## 2. TiDB Cloud Setup Steps

### 2.1 Register and Create Cluster
1. Go to [TiDB Cloud](https://tidbcloud.pingcap.com/console/signup) and create an account.
2. Click **Create Cluster** → choose **Serverless**.
3. Name the cluster `kigali-heights-db`.
4. Select the **Free Tier**: 5 GiB row storage + 5 GiB columnar storage, 50M RU/month, no credit card required.
5. Wait for cluster provisioning (2–3 minutes).

### 2.2 Obtain Connection String
1. Once the cluster is running, go to **Connect**.
2. Choose **Connect with TLS**.
3. Copy the connection string — it will look like:
   ```
   mysql://root:PASSWORD@host:4000/kigali_heights_resistance?ssl=TRUE&tls=CAcerts=AmazonRootCA1
   ```
   **Note the following values** (you will set these as Render environment variables):
   - `DB_HOST` = `host` (e.g., `eu-west-1.aws.tidb.cloud`)
   - `DB_PORT` = `4000`
   - `DB_USER` = `root`
   - `DB_PASSWORD` = `PASSWORD` (the generated password)
   - `DB_NAME` = `kigali_heights_residence`

### 2.3 Apply the Schema and Seed Data
```bash
# From the project root, apply the schema
npx wrangler d1 execute kigali-heights-db --file=database/schema.sql --remote
# Or use the TiDB Cloud SQL editor to run schema.sql directly.

# Confirm seed data counts
npx wrangler d1 execute kigali-heights-db --remote --command="
SELECT (SELECT COUNT(*) FROM apartments) AS apartments,
       (SELECT COUNT(*) FROM rooms) AS rooms,
       (SELECT COUNT(*) FROM amenities) AS amenities,
       (SELECT COUNT(*) FROM room_images) AS room_images,
       (SELECT COUNT(*) FROM services) AS services;"
# Expected: 4, 6, 30, 25, 8
```

### 2.4 TiDB SSL Configuration
TiDB Cloud requires TLS. The `lib/db.ts` file must be updated to include SSL options. Create or update `lib/db-ssl.ts`:

```typescript
import "server-only";
import mysql, { type PoolOptions } from "mysql2/promise";

// TiDB Cloud requires TLS — do not omit this
const sslOptions = {
  minVersion: "TLSv1.2",
  rejectUnauthorized: true,
  // TiDB Cloud CA bundle — use the value from your TiDB Connect dialog
  // ca: fs.readFileSync("/path/to/tidbca-global.pem"),
};

export function getPoolOptions(): PoolOptions {
  return {
    host: process.env.DB_HOST!,
    port: Number(process.env.DB_PORT ?? 4000),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "kigali_heights_residence",
    connectTimeout: 10000,
    // @ts-expect-error — ssl is accepted by mysql2 types at runtime
    ssl: sslOptions,
  };
}
```

**Then in the apps that use the pool**, import `getPoolOptions` and pass the options to `mysql.createPool()`. For the Render backend, the pool setup stays in `lib/db.ts` but with the ssl option added from environment.

---

## 3. Backend Deployment on Render

### 3.1 Render Account and Service
1. Go to [Render](https://render.com) and create an account (GitHub/GitLab preferred).
2. New Web Service → select your GitHub repository `kigali-heights-residence`.

### 3.2 Render Configuration
Fill in these fields:

**Root Directory:** `.` (root of the repo)

**Build Command:**
```bash
npm install
```

**Start Command:**
```bash
npm run start
```

**Environment Variables** — add all of the following:

| Variable | Value | Description |
|---|---|---|
| `DB_HOST` | `your-tidb-host.tidb-cloud.com` | From TiDB Cloud connection screen |
| `DB_PORT` | `4000` | TiDB Cloud default port |
| `DB_USER` | `root` | TiDB Cloud default user |
| `DB_PASSWORD` | `< TiDB password from dashboard >` | Keep secret — do not commit |
| `DB_NAME` | `kigali_heights_residence` | Database name |
| `AUTH_SECRET` | `<32-byte-hex>` | Generate once: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-vercel-subdomain>.vercel.app` | Must match the Vercel deployment origin |
| `SMTP_HOST` | *(leave empty)* | Render blocks ports 25/465/587; empty is correct per README |
| `EMAIL_FROM` | `Kigali Heights Residence <reservations@example.com>` | Optional — only needed if SMTP is ever configured |
| `NEXT_PUBLIC_API_BASE_URL` | `https://<your-render-service>.onrender.com` | Vercel frontend uses this to call the Render API |
| `NEXT_PUBLIC_API_URL` | `https://<your-render-service>.onrender.com/api` | Alternative naming — use one, not both |

**Nota bene**: Do not set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, or `SMTP_PASSWORD` on Render. The free tier blocks outbound SMTP ports 25/465/587. The application’s fallback logic ("skipped email logging") will handle the case where SMTP is not configured.

### 3.3 Render `render.yaml` (Optional — for git-based deployments)
If you push to GitHub and want Render to auto-deploy, add a `render.yaml` at the repo root:

```yaml
services:
  - type: web
    name: kigali-heights-api
    env: node
    rootDir: .
    buildCommand: npm install
    startCommand: npm run start
    envVars:
      DB_HOST:      "your-tidb-host.tidb-cloud.com"
      DB_PORT:      "4000"
      DB_USER:      "root"
      DB_PASSWORD:  " TiDB-password-from-dashboard "
      DB_NAME:      "kigali_heights_residence"
      AUTH_SECRET:  "your-32-byte-hex-secret"
      NEXT_PUBLIC_SITE_URL: "https://your-vercel-subdomain.vercel.app"
      NEXT_PUBLIC_API_BASE_URL: "https://your-render-service.onrender.com"
      SMTP_HOST:    ""
```

### 3.4 SSL in `lib/db.ts`
Update `lib/db.ts` to read the SSL options from environment (or use a fixed config for TiDB Cloud):

```typescript
import "server-only";
import mysql, { type Pool, type PoolOptions } from "mysql2/promise";

// TiDB Cloud TLS — read from env or use fixed
const ssl = process.env.DB_SSL === "true"
  ? { rejectUnauthorized: true, minVersion: "TLSv1.2" }
  : undefined;

const poolOptions: PoolOptions = {
  host: process.env.DB_HOST!,
  port: Number(process.env.DB_PORT ?? 4000),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "kigali_heights_residence",
  connectTimeout: 10000,
  // @ts-expect-error — ssl is accepted by mysql2 types at runtime
  ssl,
};

let _pool: Pool | undefined;
export function getPool(): Pool {
  if (!_pool) {
    _pool = mysql.createPool(poolOptions);
  }
  return _pool;
}
export const databaseName = process.env.DB_NAME ?? "kigali_heights_residence";
```

---

## 4. Vercel Frontend Deployment

### 4.1 Vercel Project Setup
1. Go to [Vercel](https://vercel.com) and create an account (linked to the same GitHub repo).
2. New Project → Import Repository → select `kigali-heights-residence`.
3. Framework Preset: **Next.js** (auto-detected).
4. Root Directory: `.` (keep default).
**Build and Output Settings** — keep defaults (next build, `.next/standalone`).

### 4.1.1 Environment Variables on Vercel
Add these under **Project Settings → Environment Variables**:

| Variable | Value | Description |
|---|---|---|
| `AUTH_SECRET` | `<same 32-byte hex as Render>` | Must be byte-identical between Render and Vercel |
| `NEXT_PUBLIC_SITE_URL` | `https://<vercel-subdomain>.vercel.app` | The public origin — also used for CSRF Origin checks |
| `NEXT_PUBLIC_API_BASE_URL` | `https://<render-service>.onrender.com` | Points to the Render backend API |
| `NEXT_PUBLIC_API_URL` | `https://<render-service>.onrender.com/api` | Alternative — use one, not both |

**Do not** set `SMTP_HOST`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, or `DB_NAME` on Vercel — these are backend-only credentials. The frontend only needs `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, and the API URL(s).

### 4.2 CORS Configuration on Render
Add a CORS middleware in the Render backend (e.g., in `app/api/route.ts` or a dedicated `cors.ts`):

```typescript
// Example: add to your Express/Next.js API route handler
import cors from "cors";

app.use(
  cors({
    origin: process.env.NEXT_PUBLIC_SITE_URL, // the Vercel domain
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);
```

This allows the Vercel frontend to call `https://<render-service>.onrender.com/api/...` without browser CORS errors.

### 4.3 If the Frontend is Purely Static (Alternative)
If you determine that only the public pages are needed on Vercel (no `/admin`, no `/dashboard`), then:

1. In `next.config.ts`, add `output: "export"` to generate a static site.
2. Only the following routes can be statically exported (Next.js App Router limitation):
   - `/`, `/rooms`, `/services`, `/explore`, `/about`, `/discover`, `/contact`, `/credits`
3. `/admin/*`, `/dashboard/*`, `/book/*`, `/api/*` — these must remain on the Render backend.
4. Set `NEXT_PUBLIC_SITE_URL` to the Vercel deployment URL.
5. Keep the Render backend running for all API calls from the static frontend.

**Recommendation**: Since the project includes a full admin portal and the README documents it as a design concept, **keep the split architecture** (Render backend for all API routes, Vercel for the public-facing pages only). This avoids the complexity of static export limitations.

---

## 5. Cold Start Mitigation

Render Free Web Services sleep after 15 minutes of inactivity. The first request after sleep incurs a ~1 minute cold start.

**Mitigation strategies:**

1. **Free cron service** (recommended): [cron-job.org](https://cron-job.org/) or [easycron.com](https://www.easycron.com/)
   - Set up a ping to `https://<render-service>.onrender.com/api/health` every 14 minutes.
   - The health endpoint can be a simple `GET /api/status` that returns `200 OK`.

2. **Accept cold start as a tradeoff** — for a design concept project, a 1-minute cold start is acceptable.

3. **Do not** use a paid Render plan solely to avoid cold starts unless you need always-on behavior.

**Cold start note**: The Next.js App Router + TiDB Cloud connection may take ~1 minute on the first request after sleep. This is normal and expected.

---

## 6. Limitations Section

### 6.1 Vercel Hobby Plan
- **Non-commercial only**: Your project is a "design concept, not an operating property" (per README §1 and §623–§627). This falls within the acceptable range for the Hobby plan.
- If you later introduce payment advertising or commercial traffic, upgrade to Vercel Pro/Team.

### 6.2 Render Free Service
- May be suspended for "service-initiated high traffic". Keep API call frequency reasonable.
- Sleeps after 15 minutes of inactivity → ~1 minute cold start on first request.
- No outbound SMTP ports (25/465/587) — `SMTP_HOST` must remain empty.

### 6.3 TiDB Cloud Free Tier
- **5 GiB row storage + 5 GiB columnar storage**.
- **50M RU/month** (read units). Exceeding it will reject new connections.
- No credit card required to start.
- Designed for serverless — connections are short-lived; the pool on Render keeps a single connection open.

### 6.3 TiDB Cloud SSL
- Always use `ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true }` with the TiDB Cloud CA certificate.
- The `lib/db.ts` must include the SSL option (see Section 3.4).

### 6.4 Known Caveats
- **Cold starts**: ~1 minute on Render Free after 15-minute sleep.
- **No SMTP**: Email is skipped and logged; the full workflow still works.
- **TiDB free tier limits**: 50M RU/month — monitor via TiDB Cloud dashboard.
- **Vercel Hobby non-commercial**: Must not introduce payment/advertising without upgrading.

---

## 7. Definition of Done Checklist

After completing the deployment, verify every item:

- [ ] **TiDB Cloud connection successful**
  - `npx wrangler d1 execute kigali-heights-db --remote --command="SELECT 1"` returns `1` (or equivalent TiDB Cloud SQL console query works).
- **Seed data counts match**
  - `SELECT (SELECT COUNT(*) FROM apartments) AS apartments, (SELECT COUNT(*) FROM rooms) AS rooms, (SELECT COUNT(*) FROM amenities) AS amenities, (SELECT COUNT(*) FROM room_images) AS room_images, (SELECT COUNT(*) FROM services) AS services;` → `4, 6, 30, 25, 8`.
- **`lib/db.ts` has SSL enabled**
  - The pool includes `ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true }` (or equivalent TiDB Cloud TLS config).
- **`/api/rooms` returns live data on Render**
  - `curl -i https://<render-service>.onrender.com/api/rooms` returns `200` with seeded apartment data.
- **Vercel frontend can call Render API**
  - `curl -i https://<vercel-subdomain>.vercel.app/api/rooms` returns `200` (CORS allows the Vercel domain).
- **`/admin` login works**
  - Sign in with the admin account; session persists in TiDB; `/admin` pages render correctly.
- **`SMTP_HOST` left empty, booking flow still successful**
  - Create a reservation; the application logs "skipped email" and continues; no `ECONNREFUSED` on SMTP.
- **Render service does not time out on first request**
  - First request after deployment or after 15-minute sleep takes ~1 minute (cold start); subsequent requests are fast.
- **Vercel project confirmed as non-commercial use**
  - Vercel dashboard shows Hobby plan; project description/metadata confirms "design concept, not operating property."

---

## PowerShell Commands Summary

```powershell
# 1. Generate AUTH_SECRET (once, keep byte-identical between Render and Vercel)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Copy the 64-char output; set on Render and Vercel

# 2. TiDB Cloud: create cluster, get connection string, apply schema
npx wrangler d1 execute kigali-heights-db --file=database/schema.sql --remote
# Confirm seeds: ... (query above)

# 3. Render: set environment variables (in Render dashboard)
#    DB_HOST, DB_PORT=4000, DB_USER, DB_PASSWORD, DB_NAME, AUTH_SECRET, etc.

# 3. Vercel: set environment variables (in Vercel dashboard)
#    AUTH_SECRET, NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_API_BASE_URL

# 2. Verify TiDB connection (PowerShell)
$conn = New-Object System.Data.Common.MySqlConnection("Server=$env:DB_HOST;Port=$env:DB_PORT;Database=$env:DB_NAME;User=$env:DB_USER;Password=$env:DB_PASSWORD;")
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = "SELECT COUNT(*) FROM apartments"
$reader = $cmd.ExecuteReader()
$reader.Read()
[int]$count = $reader.GetInt32(0)
$reader.Close()
$conn.Close()
Write-Host "Apartments: $count"

# 3. Verify Render health (PowerShell)
Invoke-Request "https://$env:RENDER_SERVICE.onrender.com/api/health"
# Should return 200 OK

# 4. Vercel CLI (optional)
vercel --prod --token=$VERCEL_TOKEN

# 5. After deployment, verify Definition of Done checklist items
#    (run each bullet, screenshot or note results for your records)
```

---

## Final Notes

- This guide assumes the **single Next.js application** split approach (Option B). If you later determine the project can be purely static (only public pages), revisit Section 4.3.
- Keep `AUTH_SECRET` byte-identical between Render and Vercel — generate once, use the same value in both environments' environment variables.
- The `SMTP_HOST` must remain **empty** on Render; the application’s "skipped email" fallback is the intended configuration per the README.
- Monitor TiDB Cloud free-tier usage (50M RU/month) via the TiDB Cloud dashboard; upgrade if your design concept gains traction.
- This deployment makes the project accessible online while keeping it within the "design concept, not operating property" boundaries — no payment provider, no real SMTP, no commercial traffic.

--- 

**Deprecated**: Do not attempt D1, PostgreSQL, Aiven, or Hyperdrive migrations. The confirmed architecture is Vercel + Render + TiDB Cloud only.