"use client";

import { useActionState } from "react";
import { startDemo } from "@/lib/actions";

export function StartDemo({ small = false }: { small?: boolean }) {
  const [state, action, pending] = useActionState(startDemo, null);
  return (
    <form action={action}>
      <button disabled={pending} className={small ? "button primary px-4 text-base" : "button primary px-6 text-lg"}>
        {pending ? "Opening the demo" : "Try the demo"}
      </button>
      {state?.error && <p role="alert" className="mt-3 w-fit gap-mark">{state.error}</p>}
    </form>
  );
}
