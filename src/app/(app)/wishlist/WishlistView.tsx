"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supprimerEnvie } from "@/app/actions/wishlist";
import { ErrorInline } from "@/components/ErrorInline";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useBackClose } from "@/hooks/useBackClose";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, emptyState, textButton, zoneTapPill } from "@/lib/ui";
import {
  cleTexte,
  destinatairesConnus,
  estCadeau,
  etiquettesConnues,
  filtrerEnvies,
  trierEnvies,
  type Envie,
  type Tri,
} from "@/lib/wishlist/envies";
import { MESSAGE_SANS_RESEAU, chargerEnvies } from "./chargerEnvies";
import { EnvieForm } from "./EnvieForm";
import { EnvieLigne } from "./EnvieLigne";
import { CHIP_ACTIF, CHIP_BASE, CHIP_INACTIF } from "./pastilles";

const TYPE_MASQUE = "wishlist";

const OPTIONS_TRI: readonly { value: Tri; label: string }[] = [
  { value: "recents", label: "Récents" },
  { value: "prix", label: "Prix" },
];

/**
 * Rangée de pastilles « Tous » + une par valeur ; toucher la pastille active retire le filtre.
 * Le fondu du bord droit signale les pastilles hors écran (il ne couvre que la marge sinon).
 * Le défilement horizontal rogne aussi en vertical : `py-2` (compensé par `-my-2`)
 * laisse la place à la zone de tap étendue (`zoneTapPill`) et à l'anneau de focus.
 */
function PastillesFiltre({
  libelle,
  tous = "Tous",
  valeurs,
  actif,
  onChoisir,
}: {
  libelle: string;
  /** Libellé de la pastille qui retire le filtre. */
  tous?: string;
  valeurs: readonly string[];
  /** Valeur choisie, `""` pour « Tous ». */
  actif: string;
  onChoisir: (valeur: string) => void;
}) {
  return (
    <div role="group" aria-label={libelle} className="-mx-4 -my-2 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-1rem),transparent)]">
      <button
        type="button"
        onClick={() => onChoisir("")}
        aria-pressed={actif === ""}
        className={`${CHIP_BASE} ${zoneTapPill} whitespace-nowrap ${actif === "" ? CHIP_ACTIF : CHIP_INACTIF}`}
      >
        {tous}
      </button>
      {valeurs.map((valeur) => (
        <button
          key={valeur}
          type="button"
          onClick={() => onChoisir(valeur === actif ? "" : valeur)}
          aria-pressed={valeur === actif}
          className={`${CHIP_BASE} ${zoneTapPill} whitespace-nowrap ${valeur === actif ? CHIP_ACTIF : CHIP_INACTIF}`}
        >
          {valeur}
        </button>
      ))}
    </div>
  );
}

/**
 * Feuille ouverte (`envie` à `null` : création), ou `null` si elle est fermée.
 * `ouverture` change à chaque ouverture : rouvrir pendant l'animation de fermeture
 * repart d'un formulaire neuf, au lieu de garder la saisie de l'article précédent,
 * et un envoi lent ne referme que sa propre feuille.
 */
type Feuille = { envie: Envie | null; ouverture: number } | null;

export function WishlistView() {
  const queryClient = useQueryClient();
  const [tri, setTri] = useState<Tri>("recents");
  const [etiquette, setEtiquette] = useState("");
  const [pour, setPour] = useState("");
  const [feuille, setFeuille] = useState<Feuille>(null);
  const ouvertures = useRef(0);
  const masques = useMasques(TYPE_MASQUE);

  const requete = useQuery({ queryKey: queryKeys.wishlist, queryFn: chargerEnvies });

  // Un article en cours de suppression (toast « Annuler ») disparaît tout de suite.
  const envies = useMemo(() => (requete.data ?? []).filter((e) => !masques.has(e.id)), [requete.data, masques]);
  const etiquettes = useMemo(() => etiquettesConnues(envies), [envies]);
  const destinataires = useMemo(() => destinatairesConnus(envies), [envies]);
  // Une étiquette ou un destinataire choisi qui n'existe plus (dernier article
  // supprimé) ne filtre plus rien. Le filtre par personne n'existe qu'avec « Cadeaux ».
  const etiquetteActive = etiquettes.find((e) => cleTexte(e) === cleTexte(etiquette)) ?? "";
  const cadeauxActif = etiquetteActive !== "" && estCadeau([etiquetteActive]);
  const pourActif = cadeauxActif ? (destinataires.find((d) => cleTexte(d) === cleTexte(pour)) ?? "") : "";
  const visibles = useMemo(
    () => trierEnvies(filtrerEnvies(envies, etiquetteActive, pourActif), tri),
    [envies, etiquetteActive, pourActif, tri]
  );

  // Annoncé aux lecteurs d'écran : la liste change sans que le focus bouge.
  const annonceFiltre = etiquetteActive ? `${visibles.length} article${visibles.length > 1 ? "s" : ""}` : "";

  const ouvrir = (envie: Envie | null) => setFeuille({ envie, ouverture: ++ouvertures.current });
  const fermer = () => setFeuille(null);
  // Le retour système ferme la feuille au lieu de quitter l'écran.
  useBackClose(feuille !== null, fermer);

  async function apresEnregistrement(envie: Envie, origine: NonNullable<Feuille>) {
    setFeuille((f) => (f?.ouverture === origine.ouverture ? null : f));
    // Un nouvel article caché par le filtre en cours semblerait perdu.
    if (origine.envie === null && filtrerEnvies([envie], etiquetteActive, pourActif).length === 0) {
      setEtiquette("");
      setPour("");
    }
    // Une lecture partie avant l'écriture ne doit pas effacer le changement. Si la
    // liste n'est pas encore chargée, on ne crée pas un cache d'un seul article qui
    // cacherait les autres : la relecture suffit.
    await queryClient.cancelQueries({ queryKey: queryKeys.wishlist });
    queryClient.setQueryData<Envie[]>(queryKeys.wishlist, (avant) => avant && [envie, ...avant.filter((e) => e.id !== envie.id)]);
    void queryClient.invalidateQueries({ queryKey: queryKeys.wishlist });
  }

  function supprimer(envie: Envie) {
    fermer();
    supprimerAvecAnnulation({
      texte: `Supprimé : ${envie.nom}`,
      ariaLabel: `Annuler la suppression de ${envie.nom}`,
      masque: { type: TYPE_MASQUE, id: envie.id },
      supprimer: () => supprimerEnvie(envie.id),
      erreur: `Impossible de supprimer ${envie.nom}. Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.wishlist }),
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={() => ouvrir(null)} className={addCard}>
        <span className={addCardIcon}>
          <PlusIcon />
        </span>
        <span className="flex flex-col">
          <span className={addCardTitre}>Ajouter un article</span>
          {/* Le mode d'emploi ne sert qu'au premier article : ensuite la liste passe avant. */}
          {requete.data && envies.length === 0 && (
            <span className={addCardSousTitre}>Un nom suffit, le prix et la photo sont facultatifs</span>
          )}
        </span>
      </button>

      {/* Une relecture ratée ne cache pas les articles déjà chargés : elle se signale au-dessus. */}
      {requete.data && requete.isError && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-3 text-small text-ink-2">
          <p>La liste n&apos;est peut-être pas à jour.</p>
          <button type="button" onClick={() => void requete.refetch()} className={textButton}>
            Réessayer
          </button>
        </div>
      )}

      {!requete.data && requete.isPaused ? (
        // Hors ligne, TanStack Query attend le réseau puis reprend seul.
        <ErrorInline niveau={2} message={MESSAGE_SANS_RESEAU} />
      ) : !requete.data && requete.error ? (
        <ErrorInline niveau={2} message={requete.error.message} retry={() => void requete.refetch()} />
      ) : !requete.data ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-11 w-full rounded-2xl" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[116px] w-full rounded-row" />
          ))}
        </div>
      ) : envies.length === 0 ? (
        <p className={emptyState}>Rien dans ta wishlist pour l&apos;instant. Ajoute ce que tu aimerais acheter, avec une photo pour le reconnaître.</p>
      ) : (
        <>
          {/* Le tri d'abord : il ne bouge pas quand la rangée des destinataires apparaît sous « Cadeaux ». */}
          {envies.length > 1 && <SegmentedControl options={OPTIONS_TRI} value={tri} onChange={setTri} ariaLabel="Trier les articles" glissant />}
          {/* Les deux rangées de pastilles restent à 16 px l'une de l'autre : leurs
              zones de tap étendues (8 px de chaque côté) ne se chevauchent pas. */}
          {etiquettes.length > 0 && (
            <div className="flex flex-col gap-4">
              <PastillesFiltre
                libelle="Filtrer par étiquette"
                valeurs={etiquettes}
                actif={etiquetteActive}
                onChoisir={(valeur) => {
                  setEtiquette(valeur);
                  setPour("");
                }}
              />
              {cadeauxActif && destinataires.length > 0 && (
                <PastillesFiltre libelle="Filtrer par destinataire" tous="Tout le monde" valeurs={destinataires} actif={pourActif} onChoisir={setPour} />
              )}
            </div>
          )}
          <p role="status" className="sr-only">
            {annonceFiltre}
          </p>
          {visibles.length === 0 ? (
            <p className={emptyState}>Aucun article ne correspond à ce filtre.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {visibles.map((envie) => (
                <EnvieLigne key={envie.id} envie={envie} onOuvrir={() => ouvrir(envie)} />
              ))}
            </ul>
          )}
        </>
      )}

      <AnimatePresence>
        {feuille !== null && (
          <Modal key="feuille-envie" title={feuille.envie ? "Modifier l'article" : "Nouvel article"} onClose={fermer}>
            <EnvieForm
              key={feuille.ouverture}
              envie={feuille.envie}
              etiquettesConnues={etiquettes}
              destinatairesConnus={destinataires}
              onFerme={fermer}
              onEnregistre={(envie) => void apresEnregistrement(envie, feuille)}
              onSupprimer={supprimer}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
