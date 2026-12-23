"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold text-white">This page didn&rsquo;t load</h1>
      <p className="mt-3">Check your connection, then try again. Saved quotes are safe.</p>
      <button type="button" onClick={reset} className="button primary mt-6">Try again</button>
    </main>
  );
}
