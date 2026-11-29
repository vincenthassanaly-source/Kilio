"use client";

import { FadeInImage } from "@/components/FadeInImage";
import { formaterPrix, type Envie } from "@/lib/wishlist/envies";
import { ArticleIcon } from "./icones";

/**
 * Une envie : vignette, nom, prix estimé. Toute la ligne ouvre la fiche
 * (modification, suppression) ; pas d'autre action ici, la liste se parcourt
 * d'un coup d'œil. Le prix est calé à droite en chiffres tabulaires : avec le
 * tri « Prix », la colonne se lit de haut en bas sans chercher le montant.
 * Le nom accessible est le contenu visible (nom, destinataire, prix) suivi de
 * « modifier », pour que le lecteur d'écran annonce aussi le prix.
 */
export function EnvieLigne({ envie, onOuvrir }: { envie: Envie; onOuvrir: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOuvrir}
        className="flex min-h-[84px] w-full items-center gap-3.5 rounded-row border border-line bg-surface p-3 text-left shadow-card transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        <span
          className={`relative flex size-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-alt text-ink-3 ${
            envie.image_url ? "outline outline-1 -outline-offset-1 outline-ink/10" : ""
          }`}
        >
          {envie.image_url ? (
            <FadeInImage src={envie.image_url} alt="" fill sizes="60px" className="object-cover" />
          ) : (
            <ArticleIcon />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 break-words text-body font-semibold leading-snug text-ink text-balance">{envie.nom}</span>
          {envie.pour && <span className="truncate text-small text-ink-2">Pour {envie.pour}</span>}
        </span>
        {envie.prix_estime !== null && (
          <span className="shrink-0 pl-1 text-body font-semibold text-ink tabular-nums">{formaterPrix(envie.prix_estime)}</span>
        )}
        <span className="sr-only">, modifier</span>
      </button>
    </li>
  );
}
