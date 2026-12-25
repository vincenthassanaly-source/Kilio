"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImageLightbox } from "@/components/ImageLightbox";
import { queryKeys } from "@/lib/query/keys";
import { IconePhoto } from "./BoutonPhoto";

/** Photo d'une capture ; un tap l'agrandit. `url` : signée (elle expire), ou locale. */
export function VignettePhoto({ url, legende, grande = false }: { url: string | null; legende: string; grande?: boolean }) {
  const queryClient = useQueryClient();
  // Chaque réponse du serveur apporte une nouvelle URL pour la même photo : on garde
  // celle qui est affichée tant qu'elle marche, sinon l'image clignoterait.
  const [affichee, setAffichee] = useState(url);
  const [cassee, setCassee] = useState(false);
  const [ouverte, setOuverte] = useState(false);
  const relue = useRef(false);
  if (url && url !== affichee && (cassee || !affichee)) {
    setAffichee(url);
    setCassee(false);
  }

  function enErreur() {
    setCassee(true);
    // URL sans doute expirée (accueil resté ouvert) : une seule nouvelle demande.
    if (relue.current || !navigator.onLine) return;
    relue.current = true;
    void queryClient.invalidateQueries({ queryKey: queryKeys.captures });
  }

  const cadre = `shrink-0 overflow-hidden rounded-2xl border border-line bg-surface-alt ${grande ? "h-40 w-full" : "h-16 w-16"}`;
  if (!affichee || cassee) {
    return (
      <span role="img" aria-label="Photo indisponible pour l'instant" className={`${cadre} flex items-center justify-center text-ink-3`}>
        <IconePhoto />
      </span>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOuverte(true)} aria-label={`Agrandir la photo « ${legende} »`} className={`${cadre} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo privée (URL signée ou blob), jamais par l'optimiseur */}
        <img src={affichee} alt="" className={`h-full w-full ${grande ? "object-contain" : "object-cover"}`} onError={enErreur} />
      </button>
      {ouverte && <ImageLightbox src={affichee} alt={legende} directe onClose={() => setOuverte(false)} />}
    </>
  );
}
