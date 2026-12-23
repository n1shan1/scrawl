import Link from "next/link";
import { Confirm } from "@/components/confirm";
import { Nav } from "@/components/nav";
import { resetDemo } from "@/lib/actions";
import { COMPANY } from "@/lib/company";

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3 focus:text-ink">Skip to content</a>
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 pt-3 sm:px-6">
        <Link href="/quotes" className="py-2 text-lg font-bold text-white">{COMPANY.name}</Link>
        <Nav />
        <div className="ml-auto">
          <Confirm label="Reset demo" title="Reset the demo?" confirm="Reset demo" danger action={resetDemo}
            text="This deletes your changes and brings back the original price list and quotes. It can't be undone."
            className="min-h-11 text-sm underline underline-offset-4 hover:text-white" />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </>
  );
}
