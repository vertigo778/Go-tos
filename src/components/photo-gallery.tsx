"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addEntryPhoto, deleteEntryPhoto } from "@/app/actions";
import { CameraIcon } from "@/components/icons";
import { usePlaceExtras } from "@/components/use-place-photo";
import { resizeImage } from "@/lib/resize-image";
import type { EntryPhoto } from "@/lib/types";

const safeUrl = (u: string | null) => (u && /^https:\/\//.test(u) ? u : null);

/** "Photo: Jane Doe · CC BY-SA 4.0" with links, for photos whose license needs credit. */
export function PhotoCredit({ credit }: { credit: NonNullable<EntryPhoto["credit"]> }) {
  const by = safeUrl(credit.url);
  const lic = safeUrl(credit.licenseUrl);
  return (
    <>
      {credit.text && (
        <>
          {" · Photo: "}
          {by ? (
            <a href={by} target="_blank" rel="noopener noreferrer" className="underline">{credit.text}</a>
          ) : (
            credit.text
          )}
        </>
      )}
      {credit.license && (
        <>
          {" · "}
          {lic ? (
            <a href={lic} target="_blank" rel="noopener noreferrer" className="underline">{credit.license}</a>
          ) : (
            credit.license
          )}
        </>
      )}
    </>
  );
}

type Slide = { key: string; url: string; own?: EntryPhoto; author?: string | null; authorUri?: string | null };

/**
 * Pop-up gallery for one place on a list: the owner's photos first, then
 * Google's photo (credited). Owners can add several photos at once and delete
 * their own. Arrow keys move between photos; Esc closes.
 */
export function PhotoGallery({
  entryId,
  placeName,
  googlePlaceId,
  photos,
  canEdit,
  onChange,
  onClose,
}: {
  entryId: string;
  placeName: string;
  googlePlaceId: string | null;
  photos: EntryPhoto[];
  canEdit: boolean;
  onChange: (photos: EntryPhoto[]) => void;
  onClose: () => void;
}) {
  const { photo: google } = usePlaceExtras(googlePlaceId);
  const slides: Slide[] = [
    ...photos.map((p) => ({ key: p.id, url: p.url, own: p })),
    ...(google ? [{ key: "google", url: google.uri, author: google.author, authorUri: google.authorUri }] : []),
  ];
  const [index, setIndex] = useState(0);
  const at = Math.min(index, Math.max(slides.length - 1, 0));
  const slide = slides[at];
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const go = (d: number) => {
    if (slides.length < 2) return;
    setConfirmDelete(false);
    setIndex((at + d + slides.length) % slides.length);
  };

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
      else if (ev.key === "ArrowRight") go(1);
      else if (ev.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const upload = async (files: File[]) => {
    setError(null);
    let list = photos;
    for (let i = 0; i < files.length; i++) {
      setBusy(files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : "Adding…");
      const form = new FormData();
      form.set("entryId", entryId);
      form.set("photo", await resizeImage(files[i]));
      const res = await addEntryPhoto(form);
      if (res.error || !res.photo) {
        setError(res.error ?? "Couldn't add that photo");
        break;
      }
      list = [...list, res.photo];
      onChange(list);
    }
    setBusy(null);
    setIndex(Math.max(list.length - 1, 0));
  };

  const remove = async (p: EntryPhoto) => {
    setError(null);
    setBusy("Deleting…");
    const res = await deleteEntryPhoto(p.id);
    setBusy(null);
    setConfirmDelete(false);
    if (res.error) return setError(res.error);
    onChange(photos.filter((x) => x.id !== p.id));
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photos of ${placeName}`}
      className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-sm flex flex-col"
      onClick={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <div className="flex items-center gap-3 px-4 sm:px-6 py-3 text-white">
        <div className="min-w-0 flex-1">
          <div className="font-display text-[20px] font-semibold truncate">{placeName}</div>
          <div className="text-[12px] text-white/60">
            {slides.length ? `${at + 1} of ${slides.length}` : "No photos yet"}
            {slide?.own?.credit && <PhotoCredit credit={slide.own.credit} />}
            {slide && !slide.own && slide.author && (
              <>
                {" · Photo: "}
                {slide.authorUri ? (
                  <a href={slide.authorUri} target="_blank" rel="noopener noreferrer" className="underline">{slide.author}</a>
                ) : (
                  slide.author
                )}{" "}
                via Google
              </>
            )}
          </div>
        </div>
        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!!busy}
              className="h-9 px-3.5 rounded-full bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <CameraIcon size={15} /> Add photos
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              aria-label={`Photo files for ${placeName}`}
              className="hidden"
              onChange={(ev) => {
                const files = Array.from(ev.target.files ?? []);
                ev.target.value = "";
                if (files.length) upload(files);
              }}
            />
          </>
        )}
        <button
          ref={closeRef}
          type="button"
          aria-label="Close photos"
          onClick={onClose}
          className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 text-white text-[20px] leading-none"
        >
          ×
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-4 sm:px-16" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
        {slide ? (
          // eslint-disable-next-line @next/next/no-img-element -- user or Google photo
          <img key={slide.key} src={slide.url} alt={`${placeName}, photo ${at + 1}`} referrerPolicy="no-referrer" className="max-w-full max-h-full object-contain rounded-lg" />
        ) : (
          <div className="text-center text-white/70">
            <CameraIcon size={40} className="mx-auto mb-3 opacity-60" />
            <p className="text-[15px]">{canEdit ? "Add photos of this place to show them here." : "No photos of this place yet."}</p>
          </div>
        )}
        {slides.length > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/10 hover:bg-white/25 text-white text-[26px] leading-none">
              ‹
            </button>
            <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/10 hover:bg-white/25 text-white text-[26px] leading-none">
              ›
            </button>
          </>
        )}
        {busy && <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-paper text-ink text-[13px] font-semibold px-3 py-1.5 shadow">{busy}</div>}
      </div>

      <div className="px-4 sm:px-6 py-3 flex items-center gap-3 min-h-[76px]">
        <div className="flex gap-2 overflow-x-auto flex-1 min-w-0">
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === at}
              onClick={() => {
                setConfirmDelete(false);
                setIndex(i);
              }}
              className={`shrink-0 w-14 h-14 rounded-md overflow-hidden border-2 ${i === at ? "border-accent" : "border-transparent opacity-60 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail */}
              <img src={s.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
        {error && <p role="alert" className="text-[13px] text-heat">{error}</p>}
        {canEdit && slide?.own &&
          (confirmDelete ? (
            <span className="flex items-center gap-2 text-[13px] text-white whitespace-nowrap">
              Delete this photo?
              <button type="button" onClick={() => remove(slide.own!)} disabled={!!busy} className="h-8 px-3 rounded-full bg-heat text-white font-semibold">
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-8 px-3 rounded-full bg-white/10 font-semibold">
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-[13px] font-semibold whitespace-nowrap">
              Delete photo
            </button>
          ))}
      </div>
    </div>,
    document.body,
  );
}
