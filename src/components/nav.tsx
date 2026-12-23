"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-5">
      {[["/quotes", "Quotes"], ["/price-list", "Price list"]].map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}
          className="border-b-2 border-transparent py-2.5 hover:text-white aria-[current=page]:border-white aria-[current=page]:font-semibold aria-[current=page]:text-white">
          {label}
        </Link>
      ))}
    </nav>
  );
}
