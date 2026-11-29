"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getEnvies, supprimerEnvie } from "@/app/actions/wishlist";
import { ErrorInline } from "@/components/ErrorInline";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useBackClose } from "@/hooks/useBackClose";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { lireResultat } from "@/lib/films/lire";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, emptyState } from "@/lib/ui";
import { trierEnvies, type Envie, type Tri } from "@/lib/wishlist/envies";
import { EnvieForm } from "./EnvieForm";
import { EnvieLigne } from "./EnvieLigne";

const TYPE_MASQUE = "wishlist";

const OPTIONS_TRI: readonly { value: Tri; label: string }[] = [
  { value: "recents", label: "Récents" },
  { value: "prix", label: "Prix" },
];

/** `null` : feuille fermée ; `"nouveau"` : création ; une envie : modification. */
type Feuille = Envie | "nouveau" | null;

export function WishlistView() {
  const queryClient = useQueryClient();
  const [tri, setTri] = useState<Tri>("recents");
  const [feuille, setFeuille] = useState<Feuille>(null);
  const masques = useMasques(TYPE_MASQUE);

  const requete = useQuery({ queryKey: queryKeys.wishlist, queryFn: () => lireResultat(getEnvies()) });

  // Un article en cours de suppression (toast « Annuler ») disparaît tout de suite.
  const envies = useMemo(() => (requete.data ?? []).filter((e) => !masques.has(e.id)), [requete.data, masques]);
  const visibles = useMemo(() => trierEnvies(envies, tri), [envies, tri]);

  const fermer = () => setFeuille(null);
  // Le retour système ferme la feuille au lieu de quitter l'écran.
  useBackClose(feuille !== null, fermer);

  function apresEnregistrement(envie: Envie) {
    queryClient.setQueryData<Envie[]>(queryKeys.wishlist, (avant = []) => [envie, ...avant.filter((e) => e.id !== envie.id)]);
    fermer();
  }

  function supprimer(envie: Envie) {
    fermer();
    supprimerAvecAnnulation({
      texte: `${envie.nom} supprimé`,
      ariaLabel: `Annuler la suppression de ${envie.nom}`,
      masque: { type: TYPE_MASQUE, id: envie.id },
      supprimer: () => supprimerEnvie(envie.id),
      erreur: `Impossible de supprimer ${envie.nom}. Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.wishlist }),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={() => setFeuille("nouveau")} className={addCard}>
        <span className={addCardIcon}>
          <PlusIcon />
        </span>
        <span className="flex flex-col">
          <span className={addCardTitre}>Ajouter un article</span>
          <span className={addCardSousTitre}>Un nom suffit, le prix et la photo sont facultatifs</span>
        </span>
      </button>

      {requete.error ? (
        <ErrorInline niveau={2} message={requete.error.message} retry={() => void requete.refetch()} />
      ) : !requete.data ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-11 w-full rounded-2xl" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[84px] w-full rounded-row" />
          ))}
        </div>
      ) : envies.length === 0 ? (
        <p className={emptyState}>Rien dans ta wishlist pour l&apos;instant. Ajoute ce que tu aimerais acheter, avec une photo pour le reconnaître.</p>
      ) : (
        <>
          {envies.length > 1 && <SegmentedControl options={OPTIONS_TRI} value={tri} onChange={setTri} ariaLabel="Trier les articles" glissant />}
          <ul className="flex flex-col gap-2.5">
            {visibles.map((envie) => (
              <EnvieLigne key={envie.id} envie={envie} onOuvrir={() => setFeuille(envie)} />
            ))}
          </ul>
        </>
      )}

      <AnimatePresence>
        {feuille !== null && (
          <Modal key="feuille-envie" title={feuille === "nouveau" ? "Nouvel article" : "Modifier l'article"} onClose={fermer}>
            <EnvieForm
              envie={feuille === "nouveau" ? null : feuille}
              onFerme={fermer}
              onEnregistre={apresEnregistrement}
              onSupprimer={supprimer}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
