"use client";

import Image from "next/image";
import { errorText, label as labelClass } from "@/lib/ui";
import type { useTacheImages } from "./useTacheImages";

function ImageIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.6" />
      <path d="M3.8 16.5l5-5a1.8 1.8 0 0 1 2.5 0l3.4 3.4M14.5 12.7l1.4-1.4a1.8 1.8 0 0 1 2.5 0l2.4 2.4" />
    </svg>
  );
}

function ImageThumb({
  src,
  onRemove,
  removeLabel,
  disabled,
}: {
  src: string;
  onRemove: () => void;
  removeLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="relative h-14 w-14 shrink-0">
      <Image
        src={src}
        alt=""
        width={56}
        height={56}
        className="h-14 w-14 rounded-2xl border border-line object-cover"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={onRemove}
        aria-label={removeLabel}
        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-alert text-on-accent after:absolute after:-inset-3 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        {/* Tracé plutôt que le glyphe × (rendu dépendant de la police). */}
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

export function TacheImagesField({ uid, images }: { uid: string; images: ReturnType<typeof useTacheImages> }) {
  const {
    fileInputRef,
    selectedFiles,
    imagesError,
    enPreparation,
    previews,
    existingImages,
    handleFilesChange,
    removeSelectedFile,
    removeExistingImage,
  } = images;
  return (
    <div className="flex flex-col gap-1">
      <span className={labelClass}>Images (optionnel)</span>
      {/* `relative` : contient le champ masqué (position absolue) dans la
          zone qui défile ; sans lui, le focus faisait défiler la page entière. */}
      <div className="relative flex flex-wrap items-center gap-2">
        {/* Champ visuellement masqué mais focalisable (et non `hidden`) :
            la tuile reste atteignable au clavier, anneau de focus compris. */}
        <input
          ref={fileInputRef}
          type="file"
          id={`${uid}-tache-images`}
          name="images"
          accept="image/*"
          multiple
          disabled={enPreparation}
          aria-label="Ajouter des images"
          className="peer sr-only"
          onChange={handleFilesChange}
        />
        <label
          htmlFor={`${uid}-tache-images`}
          className="flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-dashed border-control-border text-ink-2 transition-colors hover:bg-surface-alt peer-focus-visible:ring-2 peer-focus-visible:ring-kcal peer-focus-visible:ring-offset-2"
        >
          <ImageIcon />
        </label>

        {existingImages.map((image) => (
          <ImageThumb
            key={image.id}
            src={image.url}
            onRemove={() => removeExistingImage(image.id)}
            removeLabel="Supprimer cette image"
          />
        ))}

        {selectedFiles.map(
          (file, index) =>
            previews[index] && (
              <ImageThumb
                key={`${file.name}-${index}`}
                src={previews[index]}
                onRemove={() => removeSelectedFile(index)}
                removeLabel="Retirer cette image de la sélection"
              />
            )
        )}
      </div>
      <p className="text-caption text-ink-2 empty:hidden" role="status">
        {enPreparation ? "Préparation des photos…" : ""}
      </p>
      {imagesError && (
        <p className={errorText} role="alert">
          {imagesError}
        </p>
      )}
    </div>
  );
}
