"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Converter" },
  { href: "/history", label: "Recent" },
] as const;

/** Product name and the two screens: the converter and recent conversions. */
export function AppHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-vf-border bg-vf-surface">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <p className="text-base font-semibold tracking-tight">VectorForge Browser</p>
        <nav aria-label="Main">
          <ul className="flex gap-1">
            {LINKS.map((link) => {
              const current = pathname === link.href || pathname === `${link.href}/`;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    // Next 16's static export names segment prefetch files differently
                    // from what its client requests, so prefetching 404s; the page
                    // itself loads fine on navigation.
                    prefetch={false}
                    aria-current={current ? "page" : undefined}
                    className="rounded-vf-md px-3 py-1.5 text-sm text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset aria-[current=page]:bg-vf-accent-soft aria-[current=page]:font-medium aria-[current=page]:text-vf-accent"
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
