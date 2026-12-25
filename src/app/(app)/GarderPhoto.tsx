"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCollectionsAvecApercu } from "@/app/actions/collections";
import { queryKeys } from "@/lib/query/keys";
import { errorText, linkButton, metaText, secondaryButton } from "@/lib/ui";

const VERS_DOCUMENTS = "documents";

/** Contenu de la feuille « Garder la photo » : Documents, ou une collection. */
export function GarderPhoto({ onGarder }: { onGarder: (collectionId: string | null) => Promise<string | null> }) {
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const { data: collections, isError, refetch } = useQuery({ queryKey: queryKeys.collections, queryFn: getCollectionsAvecApercu });

  async function garder(cible: string) {
    setEnCours(cible);
    setErreur(null);
    setErreur(await onGarder(cible === VERS_DOCUMENTS ? null : cible));
    setEnCours(null);
  }

  const bouton = (cible: string, nom: string) => (
    <button
      type="button"
      onClick={() => void garder(cible)}
      disabled={enCours !== null}
      aria-busy={enCours === cible || undefined}
      className={`${secondaryButton} min-h-11 w-full break-words py-2 text-left text-label`}
    >
      {enCours === cible ? "Copie…" : nom}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className={metaText}>Sans ça, la photo est effacée un jour après le classement de tout ce qu&apos;elle contient.</p>
      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}
      {bouton(VERS_DOCUMENTS, "Documents, à trier")}
      <section aria-labelledby="garder-collections" className="flex flex-col gap-2">
        <h3 id="garder-collections" className="text-label font-medium text-ink">
          Dans une collection
        </h3>
        {isError ? (
          <p role="alert" className={errorText}>
            Impossible de charger tes collections.{" "}
            <button type="button" onClick={() => void refetch()} className={linkButton}>
              Réessayer
            </button>
          </p>
        ) : !collections ? (
          <p role="status" className={metaText}>
            Chargement…
          </p>
        ) : collections.length === 0 ? (
          <p className={metaText}>Aucune collection pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {collections.map((c) => (
              <li key={c.id}>{bouton(c.id, c.nom)}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
