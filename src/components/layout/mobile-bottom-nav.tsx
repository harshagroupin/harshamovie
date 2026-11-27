"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Home, Film, Gift, Ticket } from "lucide-react";

const HIDDEN_PREFIXES = [
  "/admin",
  "/booking/seats",
  "/booking/checkout",
  "/booking/payment-status",
  "/booking/voucher-status",
];

function MobileBottomNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  const items = [
    {
      label: "Home",
      href: "/",
      icon: Home,
      active: pathname === "/" && tab !== "offers",
    },
    {
      label: "Movies",
      href: "/movies",
      icon: Film,
      active: pathname === "/movies" || pathname.startsWith("/movie/"),
    },
    {
      label: "Offers",
      href: "/?tab=offers",
      icon: Gift,
      active: (pathname === "/" && tab === "offers") || pathname.startsWith("/offers"),
    },
    {
      label: "Tickets",
      href: "/profile",
      icon: Ticket,
      active: pathname === "/profile" || pathname === "/login",
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="print:hidden lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-[#E8E8EA] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-safe"
    >
      <div className="grid grid-cols-4 h-[56px] max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 no-underline transition-colors relative ${
                item.active ? "text-[#0B70D5]" : "text-[#8E8E93] active:text-[#131316]"
              }`}
            >
              {item.active && (
                <span className="absolute top-0 w-7 h-[2.5px] rounded-b-full bg-[#0B70D5]" />
              )}
              <Icon className={`w-5 h-5 ${item.active ? "stroke-[2.3px]" : "stroke-[1.8px]"}`} />
              <span className={`text-[10px] leading-none ${item.active ? "font-bold" : "font-medium"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <MobileBottomNavInner />
    </Suspense>
  );
}
