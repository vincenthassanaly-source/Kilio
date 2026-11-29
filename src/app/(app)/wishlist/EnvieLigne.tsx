"use client";

import { FadeInImage } from "@/components/FadeInImage";
import { formaterPrix, type Envie } from "@/lib/wishlist/envies";
import { ArticleIcon } from "./icones";

/**
 * Une envie : vignette, nom, prix estimé. Toute la ligne ouvre la fiche
 * (modification, suppression) ; pas d'autre action ici, la liste se parcourt
 * d'un coup d'œil.
 */
export function EnvieLigne({ envie, onOuvrir }: { envie: Envie; onOuvrir: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOuvrir}
        aria-label={`Modifier ${envie.nom}`}
        className="flex min-h-[84px] w-full items-center gap-3.5 rounded-row border border-line bg-surface p-3 text-left shadow-card transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
      >
        <span className="relative flex size-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-alt text-ink-3 outline outline-1 -outline-offset-1 outline-black/10">
          {envie.image_url ? (
            <FadeInImage src={envie.image_url} alt="" fill sizes="60px" className="object-cover" />
          ) : (
            <ArticleIcon />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 break-words text-body font-semibold leading-snug text-ink text-balance">{envie.nom}</span>
          {envie.pour && <span className="truncate text-small text-ink-2">Pour {envie.pour}</span>}
          {envie.prix_estime !== null && (
            <span className="text-small font-medium text-ink-2 tabular-nums">{formaterPrix(envie.prix_estime)}</span>
          )}
        </span>
      </button>
    </li>
  );
}
