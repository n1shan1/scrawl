"use client";

import { useRef, useState, useTransition } from "react";

/** A button that asks first. `action` returns an error to show, or nothing when it worked. */
export function Confirm({ label, title, text, confirm, className, danger, action }: {
  label: string; title: string; text: string; confirm: string; className: string; danger?: boolean;
  action: () => Promise<{ ok: boolean; error?: string } | void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className={className} onClick={() => { setError(""); dialog.current?.showModal(); }}>{label}</button>
      <dialog ref={dialog} aria-label={title} className="w-[min(28rem,calc(100vw-2rem))] p-6">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-2">{text}</p>
        {error && <p role="alert" className="mt-3 font-semibold text-alarm">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="button on-sheet" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" disabled={pending} className={`button ${danger ? "danger" : "primary"}`}
            onClick={() => start(async () => {
              const result = await action();
              if (result?.error) setError(result.error);
              else dialog.current?.close();
            })}>
            {confirm}
          </button>
        </div>
      </dialog>
    </>
  );
}
