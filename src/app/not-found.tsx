import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold text-white">There&rsquo;s nothing at this address</h1>
      <p className="mt-3">The quote may have been deleted, or the demo may have been reset.</p>
      <Link href="/quotes" className="button primary mt-6">See all quotes</Link>
    </main>
  );
}
