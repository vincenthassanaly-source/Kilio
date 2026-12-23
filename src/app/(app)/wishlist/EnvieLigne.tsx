"use client";

import { useState } from "react";
import { FadeInImage } from "@/components/FadeInImage";
import { formaterPrix, type Envie } from "@/lib/wishlist/envies";
import { ArticleIcon, CadeauIcon } from "./icones";

/**
 * Une envie : grande vignette, puis nom, destinataire et prix empilés. Toute la
 * ligne ouvre la fiche (modification, suppression) ; pas d'autre action ici. Le
 * prix reste au même endroit d'une ligne à l'autre : avec le tri « Prix », la
 * colonne se lit de haut en bas. La framboise du module ne marque que des
 * indicateurs (prix, cadeau, vignette sans photo), jamais un contrôle (One Accent
 * Rule, DESIGN.md). La vignette suit le rayon de la ligne moins son retrait
 * (20 - 10 px), pour des coins concentriques. Le nom accessible est le contenu
 * visible suivi de « modifier », pour que le lecteur d'écran annonce aussi le prix.
 * Une photo qui ne charge pas (hors ligne, fichier absent) laisse place au pictogramme.
 */
export function EnvieLigne({ envie, onOuvrir }: { envie: Envie; onOuvrir: () => void }) {
  const [urlEnEchec, setUrlEnEchec] = useState<string | null>(null);
  const photo = envie.image_url !== urlEnEchec ? envie.image_url : null;

  return (
    <li>
      <button
        type="button"
        onClick={onOuvrir}
        className="flex min-h-[116px] w-full items-center gap-3.5 rounded-row border border-line bg-surface p-2.5 text-left shadow-card transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        <span
          className={`relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-[10px] ${
            photo ? "bg-surface-alt outline outline-1 -outline-offset-1 outline-ink/10" : "bg-wishlist/12 text-wishlist"
          }`}
        >
          {photo ? (
            <FadeInImage src={photo} alt="" fill sizes="96px" className="object-cover" onError={() => setUrlEnEchec(photo)} />
          ) : (
            <ArticleIcon taille={32} />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="line-clamp-2 break-words text-body font-semibold leading-snug text-ink">{envie.nom}</span>
          {envie.pour && (
            <span className="flex min-w-0 items-center gap-1.5 text-small text-ink-2">
              <CadeauIcon />
              <span className="truncate">Pour {envie.pour}</span>
            </span>
          )}
          {envie.prix_estime !== null && (
            <span className="text-body font-bold tabular-nums text-[color-mix(in_oklab,var(--accent-wishlist)_85%,var(--ink))]">
              {formaterPrix(envie.prix_estime)}
            </span>
          )}
        </span>
        <span className="sr-only">, modifier</span>
      </button>
    </li>
  );
}
