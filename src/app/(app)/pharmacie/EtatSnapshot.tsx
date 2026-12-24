"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { card, errorText, screenTitle, textButton } from "@/lib/ui";
import { dateDeCopie } from "@/lib/pharmacie/format";
import { useSnapshotPharmacie } from "@/lib/pharmacie/useSnapshotPharmacie";
import type { PharmaSnapshot } from "@/lib/pharmacie/types";
import { ErrorInline } from "@/components/ErrorInline";

/** `recherche` : l'écran n'a pas encore rendu son champ de recherche (chargement
 * de la route), le squelette en garde la place. Sous un champ déjà affiché
 * (coquilles `Avec…`), il ne le double pas. */
export function PharmacieSkeleton({ recherche = false }: { recherche?: boolean }) {
  return (
    // Annoncé une fois aux lecteurs d'écran (les blocs gris sont muets).
    <div className="flex flex-col gap-3">
      <span className="sr-only" role="status">
        Chargement…
      </span>
      {recherche && <Skeleton className="h-[46px] w-full rounded-2xl" />}
      <Skeleton className="h-28 w-full rounded-hero" />
      <Skeleton className="h-20 w-full rounded-row" />
      <Skeleton className="h-20 w-full rounded-row" />
    </div>
  );
}

/** Copie locale affichée faute de serveur : on le dit, avec sa date. Même bandeau que Tâches et Courses. */
export function BandeauCopieLocale({ snapshot, reessayer }: { snapshot: { copieLocale?: boolean; genereLe: string }; reessayer: () => void }) {
  if (!snapshot.copieLocale) return null;
  const date = dateDeCopie(snapshot.genereLe);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p role="status" className={errorText}>
        Actualisation impossible : {date ? `données du ${date}` : "dernières données affichées"}.
      </p>
      <button type="button" onClick={reessayer} className={textButton}>
        Réessayer
      </button>
    </div>
  );
}

// Coquille commune aux écrans du module : chargement, erreur, puis rendu du
// contenu avec l'instantané (jamais de rendu partiel).
export function AvecSnapshot({ children }: { children: (snapshot: PharmaSnapshot) => ReactNode }) {
  const { data, isLoading, isError, refetch } = useSnapshotPharmacie();

  if (isLoading) return <PharmacieSkeleton />;
  if (isError || !data) {
    return <ErrorInline message="Impossible de charger la Pharmacie. Vérifie ta connexion." retry={() => refetch()} />;
  }
  return (
    <>
      <BandeauCopieLocale snapshot={data} reessayer={() => void refetch()} />
      {children(data)}
    </>
  );
}

/** Carte d'état vide ou « introuvable ». `titre` ajoute le `<h1>` de la page
 * quand elle remplace un écran de détail (sans lui, la page n'aurait aucun titre). */
export function IntrouvableCarte({ message, titre }: { message: string; titre?: string }) {
  return (
    <>
      {titre && <h1 className={screenTitle}>{titre}</h1>}
      <div className={`${card} text-body text-ink-2`} role="status">
        {message}
      </div>
    </>
  );
}
