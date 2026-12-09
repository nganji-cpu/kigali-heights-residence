"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, UserRound, X } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Wordmark } from "@/components/layout/wordmark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { notifySessionChanged, useSession } from "@/components/auth/use-session";
import { primaryNav } from "@/data/site";
import { postJson } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const customerNav = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/reservations", label: "Reservations" },
  { href: "/dashboard/drafts", label: "Saved drafts" },
  { href: "/dashboard/profile", label: "Profile" },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  const base = href.split("?")[0];
  if (base === "/") return pathname === "/";
  return pathname === base || pathname.startsWith(`${base}/`);
}

function isActiveDashboardPath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useSession();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isStaffOrAdmin = user?.role === "admin" || user?.role === "staff";
  const showCustomerHeader = isDashboardRoute && !isStaffOrAdmin;
  const accountHref = user?.role === "customer" ? "/dashboard" : "/admin";
  const accountLabel = user?.role === "customer" ? "My account" : "Operations portal";
  const customerName = user?.fullName?.trim() || "My account";
  const customerEmail = user?.email ?? "";

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await postJson("/api/auth/logout", {});
    notifySessionChanged();
    setOpen(false);
    router.push("/");
    router.refresh();
    setSigningOut(false);
  }

  // Escape to close + lock background scrolling while the mobile menu is open.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-stone/70 bg-ivory/95 backdrop-blur-sm">
      <div className="shell flex h-17 items-center justify-between gap-6 lg:h-19">
        <Wordmark compact />

        <nav aria-label={showCustomerHeader ? "Account" : "Primary"} className="hidden lg:block">
          <ul className="flex items-center gap-7 xl:gap-9">
            {(showCustomerHeader ? customerNav : primaryNav).map((item) => {
              const active = showCustomerHeader
                ? isActiveDashboardPath(pathname, item.href)
                : isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative py-2 text-[0.82rem] transition-colors duration-300",
                      active ? "text-charcoal" : "text-charcoal/65 hover:text-charcoal",
                    )}
                  >
                    {item.label}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -bottom-0.5 left-0 h-px w-full origin-left scale-x-0 bg-charcoal transition-transform duration-500",
                        active && "scale-x-100",
                      )}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {showCustomerHeader ? (
            <div className="hidden items-center gap-3 lg:flex">
              <div className="hidden max-w-[14rem] items-center gap-2 border-l border-stone/80 pl-5 xl:flex">
                <span className="flex size-8 items-center justify-center rounded-full bg-sand/80 text-charcoal/70">
                  <UserRound aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[0.76rem] font-medium text-charcoal">{customerName}</p>
                  {customerEmail ? (
                    <p className="truncate text-[0.68rem] text-charcoal/55">{customerEmail}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center gap-2 px-3 py-2 text-[0.82rem] text-charcoal/75 transition-colors hover:text-charcoal disabled:opacity-45"
              >
                <LogOut aria-hidden="true" className="size-4" />
                <span>{signingOut ? "Signing out..." : "Log out"}</span>
              </button>
            </div>
          ) : user ? (
            <>
              <Link
                href={accountHref}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-2 text-[0.82rem] text-charcoal/75 transition-colors hover:text-charcoal"
              >
                <UserRound aria-hidden="true" className="size-4 text-charcoal/60" />
                <span className="max-w-[10rem] truncate">
                  {user.role === "customer" ? customerName : accountLabel}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="hidden sm:inline-flex items-center px-3 py-2 text-[0.82rem] text-charcoal/75 transition-colors hover:text-charcoal disabled:opacity-45"
              >
                {signingOut ? "Signing out..." : "Log out"}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center px-3 py-2 text-[0.82rem] text-charcoal/75 transition-colors hover:text-charcoal"
            >
              Sign in
            </Link>
          )}

          {!showCustomerHeader ? (
            <ButtonLink href="/book" size="sm" className="hidden sm:inline-flex">
              Reserve
            </ButtonLink>
          ) : null}

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            aria-label={open ? "Close menu" : "Open menu"}
            className="flex size-11 items-center justify-center border border-charcoal/20 text-charcoal transition-colors duration-300 hover:border-bronze hover:text-bronze lg:hidden"
          >
            {open ? (
              <X aria-hidden="true" className="size-5" />
            ) : (
              <Menu aria-hidden="true" className="size-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      <div
        id="mobile-navigation"
        hidden={!open}
        className={cn(
          "fixed inset-0 z-40 overflow-y-auto bg-ivory pb-14 pt-24 transition-opacity duration-500 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <nav aria-label="Mobile" className="shell">
          {showCustomerHeader ? (
            <div className="border-y border-stone/70">
              <div className="border-b border-stone/70 py-5">
                <p className="eyebrow text-bronze">Your account</p>
                <p className="mt-3 font-display text-3xl leading-none text-charcoal">{customerName}</p>
                {customerEmail ? (
                  <p className="mt-2 text-[0.82rem] text-charcoal/65">{customerEmail}</p>
                ) : null}
              </div>
              <ul className="flex flex-col divide-y divide-stone/70">
                {customerNav.map((item) => {
                  const active = isActiveDashboardPath(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        tabIndex={open ? undefined : -1}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex items-center justify-between py-5 font-display text-3xl leading-none",
                          active ? "text-bronze" : "text-charcoal",
                        )}
                      >
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-stone/70 border-y border-stone/70">
              {primaryNav.map((item) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      tabIndex={open ? undefined : -1}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className="flex flex-col gap-1.5 py-5"
                    >
                      <span
                        className={cn(
                          "font-display text-3xl leading-none",
                          active ? "text-bronze" : "text-charcoal",
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="text-[0.8rem] leading-relaxed text-charcoal/70">
                        {item.description}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-8 flex items-center justify-between border border-stone/70 px-4 py-3 sm:hidden">
            <span className="text-[0.82rem] text-charcoal/75">Appearance</span>
            <ThemeToggle />
          </div>

          <div className="mt-4 space-y-3 sm:mt-8">
            {user ? (
              <>
                {!showCustomerHeader ? (
                  <ButtonLink
                    href={accountHref}
                    variant="secondary"
                    size="lg"
                    tabIndex={open ? undefined : -1}
                    onClick={() => setOpen(false)}
                    className="w-full"
                  >
                    {accountLabel}
                  </ButtonLink>
                ) : null}
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  tabIndex={open ? undefined : -1}
                  className="w-full border border-stone px-8 py-4 text-[0.88rem] text-charcoal/75 transition-colors hover:border-charcoal hover:text-charcoal disabled:opacity-45"
                >
                  {signingOut ? "Signing out..." : "Log out"}
                </button>
              </>
            ) : (
              <ButtonLink
                href="/login"
                variant="secondary"
                size="lg"
                tabIndex={open ? undefined : -1}
                onClick={() => setOpen(false)}
                className="w-full"
              >
                Sign in
              </ButtonLink>
            )}

            {!showCustomerHeader ? (
              <ButtonLink
                href="/book"
                size="lg"
                tabIndex={open ? undefined : -1}
                onClick={() => setOpen(false)}
                className="w-full"
              >
                Reserve your stay
              </ButtonLink>
            ) : null}
          </div>
        </nav>
      </div>
    </header>
  );
}
