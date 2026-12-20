"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header links; the current section gets a soft pill. */
export function NavLinks({ links }: { links: { href: string; label: string; wideOnly?: boolean }[] }) {
  const path = usePathname();
  return (
    <div className="flex gap-1 text-[14px] sm:text-[15px] font-semibold flex-1 min-w-0 overflow-x-auto [scrollbar-width:none]">
      {links.map((l) => {
        const on = path === l.href || (l.href !== "/" && path.startsWith(`${l.href}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`h-9 px-3 sm:px-3.5 shrink-0 whitespace-nowrap rounded-full items-center ${l.wideOnly ? "hidden sm:inline-flex" : "inline-flex"} ${on ? "bg-accent-soft text-accent-ink" : "text-ink-2"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}
