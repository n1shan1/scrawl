"use client";

import { useEffect, useRef, useState } from "react";
import { deletePhoto } from "@/lib/actions";
import { MAX_PHOTOS } from "@/lib/photo-limits";
import type { Photo } from "@/lib/store";
import { uploadPhoto } from "@/lib/upload-photo";

const SAMPLES = ["flashing", "shingles", "slope"];

/** Photos of the job, with what the draft saw in each kept apart from what it assumed. */
export function Photos({ quoteId, photos, onChange, onRemoved, onBusy, disabled, testMode }: {
  quoteId: string;
  photos: Photo[];
  onChange: (update: (all: Photo[]) => Photo[]) => void;
  onRemoved: (id: string) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
  testMode: boolean;
}) {
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const focusAdd = useRef(false);
  const locked = disabled || removing || !!progress;
  const full = photos.length >= MAX_PHOTOS;

  // At the limit the add button isn't there yet when a photo goes, so focus waits for it.
  useEffect(() => {
    if (!focusAdd.current || locked) return;
    focusAdd.current = false;
    input.current?.focus();
  }, [photos.length, locked]);

  /** Uploads one after another, and carries on past any that fail. */
  async function add(items: { name?: string; load: () => Promise<Blob> }[], sample: boolean) {
    const failed = new Map<string, string[]>();
    setErrors([]);
    onBusy(true);
    for (const [i, { name, load }] of items.entries()) {
      setProgress(`Adding photo ${i + 1} of ${items.length}…`);
      try {
        const photo = await uploadPhoto(quoteId, await load(), { sample });
        onChange((all) => [...all, photo]);
      } catch (error) {
        const { message } = error as Error;
        failed.set(message, [...(failed.get(message) ?? []), ...(name ? [name] : [])]);
      }
    }
    setProgress("");
    onBusy(false);
    setErrors([...failed].map(([message, names]) => (names.length ? `${names.join(", ")}: ${message}` : message)));
  }

  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = ""; // Lets the same file be chosen again.
    const extra = files.length - (MAX_PHOTOS - photos.length);
    setNotice(extra > 0 ? `Only ${MAX_PHOTOS} photos fit on a quote, so ${extra} ${extra === 1 ? "wasn't" : "weren't"} added.` : "");
    if (files.length) void add(files.slice(0, MAX_PHOTOS - photos.length).map((file) => ({ name: file.name, load: async () => file })), false);
  }

  function addSamples() {
    setNotice("");
    void add(SAMPLES.map((name) => ({
      load: async () => {
        const response = await fetch(`/samples/${name}.jpg`).catch(() => null);
        if (!response?.ok) throw new Error("The sample photos didn't load. Check your connection and try again.");
        return response.blob();
      },
    })), true);
  }

  async function remove(id: string) {
    setErrors([]);
    setNotice("");
    setRemoving(true);
    try {
      const result = await deletePhoto(id);
      if (!result.ok) return setErrors([result.error]);
      focusAdd.current = true;
      onChange((all) => all.filter((p) => p.id !== id));
      onRemoved(id);
    } catch {
      setErrors(["That photo wasn't removed. Check your connection and try again."]);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section aria-label="Photos" className="mt-6">
      <h2 className="text-xl font-bold text-white">Photos</h2>
      {photos.length === 0 && <p className="mt-1 text-sm">Add up to {MAX_PHOTOS} photos of the job. Avoid people and house numbers.</p>}
      {full ? <p className="mt-1 text-sm">This quote has {MAX_PHOTOS} photos, the most it can hold.</p> : (
        <label className="button on-desk file-button mt-3 w-full">
          <input ref={input} type="file" multiple accept="image/*" disabled={locked} onChange={choose} className="sr-only" />
          Add photos
        </label>
      )}
      {photos.length === 0 && (
        <>
          <button type="button" className="button on-desk mt-2 w-full" disabled={locked} onClick={addSamples}>Use 3 sample photos</button>
          <p className="mt-1 text-sm">The samples are drawings, not a real job.</p>
        </>
      )}
      <p role="status" className="mt-2 text-sm empty:hidden">{[progress, notice].filter(Boolean).join(" ")}</p>
      {errors.length > 0 && (
        <div role="alert" className="mt-2 space-y-1 bg-alarm px-3 py-2 text-sm break-words text-white">
          {errors.map((text) => <p key={text}>{text}</p>)}
        </div>
      )}
      <PhotoList quoteId={quoteId} photos={photos} action={(photo) => (
        <button type="button" aria-label={`Remove photo ${photo.number}`} disabled={locked} onClick={() => remove(photo.id)}
          className="min-h-11 text-sm font-semibold text-white underline underline-offset-4 disabled:opacity-60">
          Remove
        </button>
      )} />
      {testMode && photos.length > 0 && (
        <p className="mt-3 text-sm">Test mode: notes on the sample photos were written by hand. Your own photos aren&apos;t looked at.</p>
      )}
    </section>
  );
}

/** The photos on an approved quote, which can't change. */
export function PhotoStrip({ quoteId, photos }: { quoteId: string; photos: Photo[] }) {
  if (photos.length === 0) return null;
  return (
    <section aria-label="Photos">
      <h2 className="font-semibold text-white">Photos</h2>
      <p className="text-sm">For you only. They aren&apos;t in the PDF.</p>
      <PhotoList quoteId={quoteId} photos={photos} />
    </section>
  );
}

function PhotoList({ quoteId, photos, action }: { quoteId: string; photos: Photo[]; action?: (photo: Photo) => React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Photo | null>(null);
  const described = photos.some((p) => p.seen.length + p.assumed.length);
  const picture = (photo: Photo, className: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- The file is private, so the image optimizer can't fetch it.
    <img src={`/quotes/${quoteId}/photos/${photo.id}`} width={photo.width} height={photo.height} className={className}
      alt={[`Photo ${photo.number}`, photo.seen.join("; ")].filter(Boolean).join(": ")} />
  );
  return (
    <>
      <ul className={`mt-3 grid gap-x-4 gap-y-5 empty:hidden ${described ? "sm:grid-cols-2 lg:grid-cols-1" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-2"}`}>
        {photos.map((photo) => (
          <li key={photo.id} className={described ? "grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3" : "min-w-0"}>
            <div>
              <button type="button" className="block aspect-[4/3] w-full bg-desk-light" onClick={() => { setOpen(photo); dialog.current?.showModal(); }}>
                {picture(photo, "size-full object-cover")}
              </button>
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-2">
                <span className="text-sm font-semibold text-white">Photo {photo.number}</span>
                {action?.(photo)}
              </div>
            </div>
            {photo.seen.length + photo.assumed.length > 0 && (
              <div className="grid gap-2 text-sm">
                {photo.seen.length > 0 && (
                  <div className="border-l-4 border-white pl-2.5">
                    <h3 className="font-semibold text-white">Seen</h3>
                    <ul className="space-y-1">{photo.seen.map((text, i) => <li key={i} className="break-words">{text}</li>)}</ul>
                  </div>
                )}
                {photo.assumed.length > 0 && (
                  <div className="border border-dashed border-[#81949b] px-2.5 py-1.5">
                    <h3 className="font-semibold text-white">Assumed, check on site</h3>
                    <ul className="space-y-1 italic">{photo.assumed.map((text, i) => <li key={i} className="break-words">{text}</li>)}</ul>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <dialog ref={dialog} aria-label={open ? `Photo ${open.number}` : "Photo"} className="max-w-[calc(100vw-2rem)] p-4">
        <div className="mb-3 flex items-center justify-between gap-4">
          <p className="text-lg font-bold">Photo {open?.number}</p>
          <button type="button" className="button on-sheet" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {open && picture(open, "h-auto max-h-[75dvh] w-auto max-w-full")}
      </dialog>
    </>
  );
}
