import Link from "next/link";
import { connection } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool, databaseName } from "@/lib/db";
import { getEmailConfigStatus } from "@/lib/server/email";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  requireAdminPage,
} from "@/lib/server/auth";
import { AdminPageHeader, DetailField, DetailPanel, StatCard } from "@/components/admin/admin-ui";

export const instant = false;

interface SettingsRow extends RowDataPacket {
  version: string;
  name: string | null;
  serverTime: string;
  users: number;
  customers: number;
  bookings: number;
  messages: number;
  payments: number;
}

export default async function AdminSettingsPage() {
  await connection();
  const user = await requireAdminPage();

  const pool = getPool();
  const [rows] = await pool.query<SettingsRow[]>(
    `SELECT
       VERSION() AS version,
       DATABASE() AS name,
       NOW() AS serverTime,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
       (SELECT COUNT(*) FROM bookings) AS bookings,
       (SELECT COUNT(*) FROM contact_messages) AS messages,
       (SELECT COUNT(*) FROM payments) AS payments`,
  );
  const status = rows[0];
  const email = getEmailConfigStatus();

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        eyebrow="Settings"
        title="Portal settings."
        description="Deployment configuration is read from server environment variables. This screen reports the live status without exposing credentials."
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Database"
          value="Connected"
          hint={status?.name ?? databaseName}
        />
        <StatCard label="Accounts" value={Number(status?.users ?? 0)} hint="All portal and customer users" />
        <StatCard label="Reservations" value={Number(status?.bookings ?? 0)} hint="All statuses" />
        <StatCard
          label="Email"
          value={email.configured ? "Configured" : "Not configured"}
          hint={email.configured ? "SMTP is ready" : "Notifications are skipped"}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <DetailPanel title="Signed-in account">
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailField label="Name">{user.fullName}</DetailField>
            <DetailField label="Role" className="capitalize">
              {user.role}
            </DetailField>
            <DetailField label="Email">
              <span className="break-all">{user.email}</span>
            </DetailField>
            <DetailField label="Phone">{user.phone}</DetailField>
            <DetailField label="Account created">
              {new Date(user.createdAt).toLocaleDateString()}
            </DetailField>
            <DetailField label="Session length">
              {Math.round(SESSION_MAX_AGE_SECONDS / 86400)} days
            </DetailField>
          </dl>
          <div className="flex flex-wrap gap-4 border-t border-stone/60 pt-4 text-[0.78rem]">
            <Link
              href="/dashboard/profile"
              className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
            >
              Update your profile and password
            </Link>
            <Link
              href="/admin/login"
              className="text-charcoal underline-offset-4 hover:text-bronze hover:underline"
            >
              Administrator sign-in page
            </Link>
          </div>
          <p className="text-[0.74rem] leading-relaxed text-charcoal/55">
            Session cookie: <code>{SESSION_COOKIE_NAME}</code>, HTTP-only, SameSite=Lax, and secure
            in production.
          </p>
        </DetailPanel>

        <DetailPanel title="Database health">
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailField label="Status">
              <span className="text-sage">Connected</span>
            </DetailField>
            <DetailField label="Database">{status?.name ?? databaseName}</DetailField>
            <DetailField label="Server version">{status?.version ?? "Unknown"}</DetailField>
            <DetailField label="Server time">
              {status?.serverTime
                ? new Date(status.serverTime).toLocaleString()
                : new Date().toLocaleString()}
            </DetailField>
            <DetailField label="Customer accounts">{Number(status?.customers ?? 0)}</DetailField>
            <DetailField label="Contact messages">{Number(status?.messages ?? 0)}</DetailField>
            <DetailField label="Payments">{Number(status?.payments ?? 0)}</DetailField>
            <DetailField label="Reservations">{Number(status?.bookings ?? 0)}</DetailField>
          </dl>
          <p className="border-t border-stone/60 pt-4 text-[0.74rem] leading-relaxed text-charcoal/55">
            Credentials are read from <code>DB_HOST</code>, <code>DB_PORT</code>,{" "}
            <code>DB_USER</code>, <code>DB_PASSWORD</code> and <code>DB_NAME</code>. Never commit
            them to the repository.
          </p>
        </DetailPanel>

        <DetailPanel title="Email notifications">
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailField label="Status">
              {email.configured ? (
                <span className="text-sage">Configured</span>
              ) : (
                <span className="text-bronze">Not configured</span>
              )}
            </DetailField>
            <DetailField label="SMTP host">{email.host ?? "—"}</DetailField>
            <DetailField label="Port">{email.port ?? "—"}</DetailField>
            <DetailField label="TLS mode">
              {email.secure === null ? "—" : email.secure ? "Implicit TLS" : "STARTTLS / plain"}
            </DetailField>
            <DetailField label="From address">{email.from ?? "—"}</DetailField>
            <DetailField label="Admin inbox">{email.adminNotification ?? "—"}</DetailField>
          </dl>
          <p className="border-t border-stone/60 pt-4 text-[0.74rem] leading-relaxed text-charcoal/55">
            {email.configured
              ? "Booking, payment, account and reply notifications will be sent through this SMTP server."
              : "Without SMTP_HOST and EMAIL_FROM, the portal still records everything, but no email is delivered. Configure them in .env.local to enable delivery."}
          </p>
        </DetailPanel>

        <DetailPanel title="How configuration works">
          <p className="text-[0.86rem] leading-relaxed text-charcoal/70">
            This project keeps deployment configuration in environment variables rather than a
            mutable settings table, so infrastructure secrets never live in the database or in
            source control. Copy <code>.env.example</code> to <code>.env.local</code>, fill in the
            values, then restart the server.
          </p>
          <ul className="flex flex-col gap-2 text-[0.82rem] text-charcoal/70">
            <li>
              <code>AUTH_SECRET</code> — random 32-byte hex value used to hash sessions and login
              attempts.
            </li>
            <li>
              <code>NEXT_PUBLIC_SITE_URL</code> — canonical origin used in emails and origin checks.
            </li>
            <li>
              <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>,{" "}
              <code>SMTP_PASSWORD</code>, <code>EMAIL_FROM</code> — outbound email.
            </li>
            <li>
              <code>ADMIN_NOTIFICATION_EMAIL</code> — where operational alerts are sent.
            </li>
          </ul>
          <p className="border-t border-stone/60 pt-4 text-[0.74rem] leading-relaxed text-charcoal/55">
            See the README for MySQL setup, administrator creation, migrations and deployment
            checks.
          </p>
        </DetailPanel>
      </div>
    </div>
  );
}
