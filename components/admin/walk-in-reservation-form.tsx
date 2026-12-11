"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import { postJson } from "@/lib/api-client";
import { calculateNights, serviceAmount } from "@/lib/booking";
import { formatUSD } from "@/lib/utils";
import type { AdminClientSummary, BookingRecord, Room, Service } from "@/types";

type PaymentMethod = "cash" | "bank_transfer" | "card" | "mobile_money" | "other";
type PaymentStatus = "pending" | "completed" | "failed" | "refunded";

const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

const paymentStatuses: { value: PaymentStatus; label: string }[] = [
  { value: "completed", label: "Completed / received" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function WalkInReservationForm({
  rooms,
  services,
  clients,
}: {
  rooms: Room[];
  services: Service[];
  clients: AdminClientSummary[];
}) {
  const router = useRouter();
  const [clientQuery, setClientQuery] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<number | "">("");
  const [values, setValues] = useState({
    roomSlug: rooms[0]?.slug ?? "",
    checkIn: "",
    checkOut: "",
    guests: "2",
    fullName: "",
    email: "",
    phone: "",
    requests: "",
    status: "pending" as "pending" | "confirmed",
    serviceSlugs: [] as string[],
    // payment
    recordPayment: false,
    paymentAmount: "",
    paymentMethod: "cash" as PaymentMethod,
    paymentStatus: "completed" as PaymentStatus,
    paymentTransactionReference: "",
    paymentPaidAt: todayISO(),
    paymentNotes: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<BookingRecord | null>(null);

  function update<K extends keyof typeof values>(field: K, value: (typeof values)[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients.slice(0, 8);
    return clients
      .filter((c) => [c.fullName, c.email, c.phone].some((v) => v.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [clients, clientQuery]);

  const selectedRoom = useMemo(() => rooms.find((r) => r.slug === values.roomSlug) ?? null, [rooms, values.roomSlug]);
  const selectedServices = useMemo(
    () => services.filter((s) => values.serviceSlugs.includes(s.slug)),
    [services, values.serviceSlugs],
  );

  const nights = useMemo(() => {
    try {
      if (!values.checkIn || !values.checkOut) return 0;
      return calculateNights(values.checkIn, values.checkOut);
    } catch {
      return 0;
    }
  }, [values.checkIn, values.checkOut]);

  const estimate = useMemo(() => {
    if (!selectedRoom || nights < 1) return null;
    const guests = Math.max(1, Number.parseInt(values.guests || "1", 10) || 1);
    const roomTotal = selectedRoom.pricePerNight * nights;
    const servicesTotal = selectedServices.reduce((sum, s) => sum + serviceAmount(s, nights, guests), 0);
    const total = roomTotal + servicesTotal;
    return { roomTotal, servicesTotal, total };
  }, [selectedRoom, nights, selectedServices, values.guests]);

  const paidAmount = values.recordPayment ? Number.parseFloat(values.paymentAmount || "0") : 0;
  const balance = estimate ? Math.max(0, estimate.total - (Number.isFinite(paidAmount) ? paidAmount : 0)) : null;

  function pickClient(client: AdminClientSummary) {
    setSelectedClientId(client.id > 0 ? client.id : "");
    setClientQuery(client.fullName);
    setValues((current) => ({
      ...current,
      fullName: client.fullName,
      email: client.email,
      phone: client.phone || current.phone,
    }));
    setErrors((e) => {
      const next = { ...e };
      delete next.fullName;
      delete next.email;
      delete next.phone;
      delete next.userId;
      return next;
    });
  }

  function clearClient() {
    setSelectedClientId("");
    setClientQuery("");
  }

  function toggleService(slug: string) {
    setValues((current) => {
      const has = current.serviceSlugs.includes(slug);
      return { ...current, serviceSlugs: has ? current.serviceSlugs.filter((s) => s !== slug) : [...current.serviceSlugs, slug] };
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage(null);
    setErrors({});

    const payload = {
      roomSlug: values.roomSlug,
      checkIn: values.checkIn,
      checkOut: values.checkOut,
      guests: Number.parseInt(values.guests, 10),
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      requests: values.requests.trim(),
      serviceSlugs: values.serviceSlugs,
      userId: selectedClientId === "" ? null : selectedClientId,
      status: values.status,
      payment: values.recordPayment
        ? {
            amount: values.paymentAmount,
            method: values.paymentMethod,
            status: values.paymentStatus,
            transactionReference: values.paymentTransactionReference.trim(),
            paidAt: values.paymentPaidAt || null,
            notes: values.paymentNotes.trim(),
          }
        : null,
    };

    const result = await postJson<{ booking: BookingRecord }>("/api/admin/reservations", payload);
    if (!result.ok) {
      setMessage(result.message);
      if (result.fields) setErrors(result.fields);
      setSubmitting(false);
      return;
    }

    setCreated(result.data.booking);
    setSubmitting(false);
    router.refresh();
  }

  if (created) {
    const total = created.price.total;
    const paid = values.recordPayment && values.paymentStatus === "completed" ? Number(values.paymentAmount || 0) : 0;
    const remaining = Math.max(0, Math.round((total - paid) * 100) / 100);
    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="border border-stone/80 bg-canvas p-6 sm:p-8">
          <p className="text-[0.68rem] uppercase tracking-[0.14em] text-bronze">Reservation recorded</p>
          <h2 className="mt-3 font-display text-3xl text-charcoal">Walk-in reservation confirmed in the system.</h2>
          <p className="mt-3 max-w-2xl text-[0.9rem] leading-7 text-charcoal/72">
            The reservation was saved using the normal booking system and has been assigned a booking reference.
          </p>

          <dl className="mt-8 grid gap-4 border-t border-stone/60 pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Booking reference</dt>
              <dd className="mt-1 text-[1rem] font-medium text-charcoal">{created.reference}</dd>
            </div>
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Guest</dt>
              <dd className="mt-1 text-[0.92rem] text-charcoal">{created.guest.name}</dd>
              <dd className="text-[0.78rem] text-charcoal/65">{created.guest.email} · {created.guest.phone}</dd>
            </div>
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Apartment</dt>
              <dd className="mt-1 text-[0.92rem] text-charcoal">{created.room.name}</dd>
            </div>
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Stay</dt>
              <dd className="mt-1 text-[0.92rem] text-charcoal">{created.checkIn} to {created.checkOut}</dd>
              <dd className="text-[0.78rem] text-charcoal/65">{created.nights} night{created.nights === 1 ? "" : "s"} · {created.guests} guest{created.guests === 1 ? "" : "s"}</dd>
            </div>
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Total amount</dt>
              <dd className="mt-1 text-[0.92rem] text-charcoal">{formatUSD(total)}</dd>
            </div>
            <div>
              <dt className="text-[0.64rem] uppercase tracking-[0.12em] text-charcoal/55">Payment</dt>
              <dd className="mt-1 text-[0.92rem] text-charcoal">{values.recordPayment ? `${formatUSD(paid)} recorded` : "No payment recorded"}</dd>
              <dd className="text-[0.78rem] text-charcoal/65">Balance: {formatUSD(remaining)}</dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/admin/reservations/${created.reference}`} className="inline-flex items-center justify-center border border-charcoal bg-charcoal px-5 py-3 text-[0.82rem] font-medium text-ivory transition-colors hover:bg-ink">
              View reservation details
            </Link>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center justify-center border border-charcoal/25 px-5 py-3 text-[0.82rem] font-medium text-charcoal transition-colors hover:border-charcoal">
              Print confirmation
            </button>
            <Link href="/admin/reservations/new" className="inline-flex items-center justify-center border border-stone/80 px-5 py-3 text-[0.82rem] font-medium text-charcoal transition-colors hover:border-charcoal/30">
              Record another
            </Link>
            <Link href="/admin/reservations" className="inline-flex items-center justify-center px-2 py-3 text-[0.82rem] text-charcoal/70 underline-offset-4 hover:text-bronze hover:underline">
              Back to reservations
            </Link>
          </div>
        </div>

        <aside className="border border-stone/80 bg-canvas p-6">
          <h3 className="font-display text-2xl text-charcoal">Receipt / next steps</h3>
          <p className="mt-2 text-[0.84rem] leading-7 text-charcoal/68">
            Use “View reservation details” to record additional payments, update status, print details, or add internal notes. The payment record (if entered) is stored in the same system as other reservation payments.
          </p>
          <div className="mt-5 space-y-3 text-[0.8rem] text-charcoal/72">
            <p><span className="text-charcoal/55">Status:</span> {created.status}</p>
            <p><span className="text-charcoal/55">Source:</span> Walk-in (recorded by admin/staff)</p>
            <p><span className="text-charcoal/55">Created:</span> {new Date(created.createdAt).toLocaleString()}</p>
          </div>
        </aside>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]" noValidate>
      <div className="flex flex-col gap-6">
        {message ? <StatusMessage tone="error" title={message}>{null}</StatusMessage> : null}

        <section className="border border-stone/80 bg-canvas p-6">
          <p className="text-[0.64rem] uppercase tracking-[0.14em] text-bronze">Guest</p>
          <h2 className="mt-2 font-display text-2xl text-charcoal">Customer information</h2>
          <p className="mt-2 text-[0.84rem] text-charcoal/68">Select an existing customer or enter details for a walk-in guest. No website account is required.</p>

          <div className="mt-5 grid gap-4">
            <Field id="client-search" label="Find existing customer" hint="Optional — search by name, email, or phone">
              <Input id="client-search" value={clientQuery} onChange={(e) => { setClientQuery(e.target.value); if (selectedClientId !== "") setSelectedClientId(""); }} placeholder="Search existing customers..." />
            </Field>

            {clientQuery.trim() && selectedClientId === "" ? (
              <div className="border border-stone/70 bg-ivory/40">
                {filteredClients.length === 0 ? (
                  <p className="px-4 py-3 text-[0.8rem] text-charcoal/60">No matching customer found. You can continue with a new guest record below.</p>
                ) : (
                  <ul className="divide-y divide-stone/60">
                    {filteredClients.map((client) => (
                      <li key={`${client.email}-${client.id}`}>
                        <button type="button" onClick={() => pickClient(client)} className="flex w-full items-start justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-stone/10">
                          <span>
                            <span className="block text-[0.84rem] text-charcoal">{client.fullName}</span>
                            <span className="block text-[0.72rem] text-charcoal/60">{client.email}{client.phone ? ` · ${client.phone}` : ""}</span>
                          </span>
                          <span className="text-[0.68rem] uppercase tracking-[0.1em] text-charcoal/45">Use</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {selectedClientId !== "" ? (
              <div className="flex items-center justify-between gap-4 border border-sage/30 bg-sage/5 px-4 py-3 text-[0.8rem]">
                <span className="text-charcoal/75">Existing customer selected. The reservation will be linked to this customer record.</span>
                <button type="button" onClick={clearClient} className="text-bronze underline-offset-4 hover:underline">Clear</button>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="fullName" label="Full name" required error={errors.fullName} className="sm:col-span-2">
                <Input id="fullName" value={values.fullName} invalid={Boolean(errors.fullName)} onChange={(e) => update("fullName", e.target.value)} placeholder="Guest full name" />
              </Field>
              <Field id="email" label="Email address" required error={errors.email}>
                <Input id="email" type="email" value={values.email} invalid={Boolean(errors.email)} onChange={(e) => update("email", e.target.value)} placeholder="guest@example.com" />
              </Field>
              <Field id="phone" label="Phone number" required error={errors.phone}>
                <Input id="phone" value={values.phone} invalid={Boolean(errors.phone)} onChange={(e) => update("phone", e.target.value)} placeholder="+250 ..." />
              </Field>
            </div>
          </div>
        </section>

        <section className="border border-stone/80 bg-canvas p-6">
          <p className="text-[0.64rem] uppercase tracking-[0.14em] text-bronze">Stay</p>
          <h2 className="mt-2 font-display text-2xl text-charcoal">Reservation details</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field id="roomSlug" label="Apartment" required error={errors.roomSlug} className="sm:col-span-2">
              <Select id="roomSlug" value={values.roomSlug} invalid={Boolean(errors.roomSlug)} onChange={(e) => update("roomSlug", e.target.value)}>
                <option value="">Select an apartment</option>
                {rooms.map((room) => (
                  <option key={room.slug} value={room.slug}>
                    {room.name} ({room.category}, sleeps {room.capacity}) — {formatUSD(room.pricePerNight)}/night
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="checkIn" label="Check-in" required error={errors.checkIn}>
              <Input id="checkIn" type="date" min={todayISO()} value={values.checkIn} invalid={Boolean(errors.checkIn)} onChange={(e) => update("checkIn", e.target.value)} />
            </Field>
            <Field id="checkOut" label="Check-out" required error={errors.checkOut}>
              <Input id="checkOut" type="date" min={values.checkIn || todayISO()} value={values.checkOut} invalid={Boolean(errors.checkOut)} onChange={(e) => update("checkOut", e.target.value)} />
            </Field>
            <Field id="guests" label="Guests" required error={errors.guests}>
              <Input id="guests" type="number" min={1} max={selectedRoom?.capacity ?? 6} value={values.guests} invalid={Boolean(errors.guests)} onChange={(e) => update("guests", e.target.value)} />
            </Field>
            <Field id="status" label="Reservation status" required error={errors.status}>
              <Select id="status" value={values.status} invalid={Boolean(errors.status)} onChange={(e) => update("status", e.target.value as "pending" | "confirmed")}>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
              </Select>
            </Field>
            <Field id="requests" label="Special requests / notes" hint="Optional" error={errors.requests} className="sm:col-span-2">
              <Textarea id="requests" value={values.requests} invalid={Boolean(errors.requests)} onChange={(e) => update("requests", e.target.value)} placeholder="Any notes from the guest..." />
            </Field>
          </div>
        </section>

        <section className="border border-stone/80 bg-canvas p-6">
          <p className="text-[0.64rem] uppercase tracking-[0.14em] text-bronze">Services</p>
          <h2 className="mt-2 font-display text-2xl text-charcoal">Additional services</h2>
          <p className="mt-2 text-[0.84rem] text-charcoal/68">Optional. Same services and pricing rules as online reservations.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {services.map((service) => {
              const checked = values.serviceSlugs.includes(service.slug);
              return (
                <label key={service.slug} className={`flex cursor-pointer items-start gap-3 border px-4 py-3 transition-colors ${checked ? "border-bronze/50 bg-bronze/5" : "border-stone/70 hover:border-stone"}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleService(service.slug)} className="mt-1" />
                  <span>
                    <span className="block text-[0.84rem] text-charcoal">{service.name}</span>
                    <span className="block text-[0.72rem] text-charcoal/60">{formatUSD(service.samplePrice)} · {service.priceNote}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {errors.serviceSlugs ? <p className="mt-2 text-[0.74rem] text-bronze">{errors.serviceSlugs}</p> : null}
        </section>

        <section className="border border-stone/80 bg-canvas p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[0.64rem] uppercase tracking-[0.14em] text-bronze">Payment</p>
              <h2 className="mt-2 font-display text-2xl text-charcoal">Initial payment</h2>
              <p className="mt-2 text-[0.84rem] text-charcoal/68">Optional. Record only money actually received. The payment is saved with the reservation in one transaction.</p>
            </div>
            <label className="flex items-center gap-2 text-[0.8rem] text-charcoal/75">
              <input type="checkbox" checked={values.recordPayment} onChange={(e) => update("recordPayment", e.target.checked)} />
              Record payment
            </label>
          </div>

          {values.recordPayment ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field id="paymentAmount" label="Amount paid (USD)" required error={errors.paymentAmount}>
                <Input id="paymentAmount" type="number" min="0.01" step="0.01" value={values.paymentAmount} invalid={Boolean(errors.paymentAmount)} onChange={(e) => update("paymentAmount", e.target.value)} />
              </Field>
              <Field id="paymentMethod" label="Payment method" required error={errors.paymentMethod}>
                <Select id="paymentMethod" value={values.paymentMethod} invalid={Boolean(errors.paymentMethod)} onChange={(e) => update("paymentMethod", e.target.value as PaymentMethod)}>
                  {paymentMethods.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </Select>
              </Field>
              <Field id="paymentStatus" label="Payment status" required error={errors.paymentStatus}>
                <Select id="paymentStatus" value={values.paymentStatus} invalid={Boolean(errors.paymentStatus)} onChange={(e) => update("paymentStatus", e.target.value as PaymentStatus)}>
                  {paymentStatuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </Select>
              </Field>
              <Field id="paymentPaidAt" label="Payment date" hint="Optional" error={errors.paymentPaidAt}>
                <Input id="paymentPaidAt" type="date" value={values.paymentPaidAt} invalid={Boolean(errors.paymentPaidAt)} onChange={(e) => update("paymentPaidAt", e.target.value)} />
              </Field>
              <Field id="paymentTransactionReference" label="Transaction / receipt reference" hint="Optional" error={errors.paymentTransactionReference} className="sm:col-span-2">
                <Input id="paymentTransactionReference" value={values.paymentTransactionReference} invalid={Boolean(errors.paymentTransactionReference)} onChange={(e) => update("paymentTransactionReference", e.target.value)} placeholder="Receipt, transfer, or MoMo reference" />
              </Field>
              <Field id="paymentNotes" label="Payment notes" hint="Optional" error={errors.paymentNotes} className="sm:col-span-2">
                <Textarea id="paymentNotes" value={values.paymentNotes} invalid={Boolean(errors.paymentNotes)} onChange={(e) => update("paymentNotes", e.target.value)} placeholder="Internal note about the payment..." />
              </Field>
            </div>
          ) : null}
        </section>
      </div>

      <aside className="h-fit border border-stone/80 bg-canvas p-6 xl:sticky xl:top-24">
        <p className="text-[0.64rem] uppercase tracking-[0.14em] text-bronze">Summary</p>
        <h2 className="mt-2 font-display text-2xl text-charcoal">Before confirming</h2>
        <p className="mt-2 text-[0.82rem] leading-6 text-charcoal/68">The server recalculates prices and checks availability before saving. This preview uses the same pricing rules.</p>

        <dl className="mt-6 space-y-3 text-[0.84rem]">
          <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Apartment</dt><dd className="text-right text-charcoal">{selectedRoom?.name ?? "—"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Nights</dt><dd className="text-charcoal">{nights > 0 ? nights : "—"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Guests</dt><dd className="text-charcoal">{values.guests || "—"}</dd></div>
          <div className="flex justify-between gap-4 border-t border-stone/60 pt-3"><dt className="text-charcoal/65">Room total</dt><dd className="text-charcoal">{estimate ? formatUSD(estimate.roomTotal) : "—"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Services</dt><dd className="text-charcoal">{estimate ? formatUSD(estimate.servicesTotal) : "—"}</dd></div>
          <div className="flex justify-between gap-4 border-t border-stone/60 pt-3 font-medium"><dt>Total</dt><dd className="text-charcoal">{estimate ? formatUSD(estimate.total) : "—"}</dd></div>
          {values.recordPayment ? (
            <>
              <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Amount paid</dt><dd className="text-charcoal">{Number.isFinite(paidAmount) && paidAmount > 0 ? formatUSD(paidAmount) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-charcoal/65">Balance</dt><dd className={balance && balance > 0 ? "text-bronze" : "text-sage"}>{estimate && Number.isFinite(paidAmount) ? formatUSD(balance ?? 0) : "—"}</dd></div>
            </>
          ) : null}
        </dl>

        {errors.paymentAmount || errors.paymentMethod || errors.paymentStatus || errors.paymentTransactionReference || errors.paymentPaidAt || errors.paymentNotes ? (
          <p className="mt-4 text-[0.76rem] text-bronze">Check the payment fields before saving.</p>
        ) : null}

        <div className="mt-6 flex flex-col gap-3">
          <Button type="submit" loading={submitting} disabled={!estimate || submitting}>
            {submitting ? "Saving reservation" : "Confirm walk-in reservation"}
          </Button>
          <p className="text-[0.72rem] leading-5 text-charcoal/55">
            This creates a real reservation, assigns a KHR reference, and updates availability. Record payments only when actually received.
          </p>
        </div>
      </aside>
    </form>
  );
}
