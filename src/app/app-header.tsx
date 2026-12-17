"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { TOUR_TARGET_CLASSES } from "@/features/tour/steps";
import { useTourStore } from "@/features/tour/store/tour-store";

const LINKS = [
  { href: "/", label: "Converter" },
  { href: "/history", label: "Recent" },
] as const;

const ITEM =
  "block rounded-vf-md px-3 py-1.5 text-sm text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset";

const isCurrent = (pathname: string, href: string) => pathname === href || pathname === `${href}/`;

/**
 * Product name, the two screens (the converter and recent conversions) and
 * the Tour button, which replays the guided tour on the converter.
 */
export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const startTour = () => {
    useTourStore.getState().start();
    // The tour lives on the converter; the store keeps it open across the
    // client-side navigation.
    if (!isCurrent(pathname, "/")) router.push("/");
  };

  return (
    <header className="border-b border-vf-border bg-vf-surface">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <p className="text-base font-semibold tracking-tight">VectorForge Browser</p>
        <nav aria-label="Main">
          <ul className="flex gap-1">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  // Next 16's static export names segment prefetch files differently
                  // from what its client requests, so prefetching 404s; the page
                  // itself loads fine on navigation.
                  prefetch={false}
                  aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
                  data-tour={link.href === "/history" ? "recent" : undefined}
                  className={`${ITEM} aria-[current=page]:bg-vf-accent-soft aria-[current=page]:font-medium aria-[current=page]:text-vf-accent ${link.href === "/history" ? TOUR_TARGET_CLASSES : ""}`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={startTour} title="Replay the guided tour" className={ITEM}>
                Tour
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
