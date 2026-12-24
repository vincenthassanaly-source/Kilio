"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { creerPartie, listerParties } from "@/app/actions/officine";
import { ErrorInline } from "@/components/ErrorInline";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { lireResultat } from "@/lib/films/lire";
import { ChevronIcon, PlusIcon } from "@/components/icons";
import { avancementPartie, dateLongue, erreurGraine, resumeTypologie, valeurGraine } from "@/lib/officine/format";
import { fail } from "@/lib/actions/result";
import { isNetworkError } from "@/lib/network";
import { TYPOLOGIES, TYPOLOGIES_ORDRE, type Typologie } from "@/lib/officine/scenarios/typologies";
import { OPTIONS_LECTURE } from "@/lib/officine/optionsLecture";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, card, emptyState, errorText, input, label, metaText, primaryButton } from "@/lib/ui";
import { BandeauActualisation } from "./BandeauActualisation";
import { CompteurNom, compteurVisible, LONGUEUR_MAX_NOM } from "./CompteurNom";

// Ligne d'une partie dans le registre : un seul panneau posé, des filets entre les lignes (pas une carte par partie).
// Retour au toucher en teinte (le panneau groupe plusieurs lignes : pas d'échelle) ; l'anneau de focus se replie à l'intérieur de la ligne.
const LIGNE_PARTIE =
  "flex min-h-16 items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal";

function NouvellePartie({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [nom, setNom] = useState("");
  const [typologie, setTypologie] = useState<Typologie>("urbain");
  const [graine, setGraine] = useState("");
  const [enCours, setEnCours] = useState(false);
  const erreur = erreurGraine(graine);

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    if (enCours || erreur) return;
    setEnCours(true);
    const resultat = await runAction(() => creerPartie({ nom: nom.trim(), typologie, graine: valeurGraine(graine) }));
    // Le bouton reste verrouillé jusqu'à la navigation : un second tap créerait un doublon.
    if (!resultat.ok) {
      setEnCours(false);
      return;
    }
    // La liste se rafraîchit à l'arrivée sur l'écran : ne pas attendre ce rechargement pour naviguer (il se met en pause hors ligne).
    void queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    const url = `/officine/${resultat.data.id}`;
    // useBackClose referme la feuille par un history.back() asynchrone ; naviguer avant ferait annuler le push par ce retour
    // arrière (l'écran revenait sur la liste, feuille ouverte). On attend son popstate, avec un repli si aucun n'arrive.
    let fait = false;
    const aller = () => {
      if (fait) return;
      fait = true;
      window.removeEventListener("popstate", aller);
      clearTimeout(repli);
      router.push(url);
    };
    const repli = setTimeout(aller, 400);
    window.addEventListener("popstate", aller);
    onClose();
  }

  return (
    <Modal title="Nouvelle partie" onClose={onClose}>
      <form onSubmit={creer} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="officine-nom" className={label}>
            Nom de la partie
          </label>
          <input
            id="officine-nom"
            className={input}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Ma première officine"
            maxLength={LONGUEUR_MAX_NOM}
            aria-describedby={compteurVisible(nom.length) ? "officine-nom-compteur" : undefined}
            required
          />
          <CompteurNom id="officine-nom-compteur" longueur={nom.length} />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className={label}>Type d&apos;officine</legend>
          {TYPOLOGIES_ORDRE.map((id) => TYPOLOGIES[id]).map((t) => (
            // La carte choisie porte une bordure et un fond propres (pas seulement le point de la radio), en vert Kcal comme
            // les autres cartes à cocher (jamais la couleur du module pour l'actif) ; la teinte officine reste sur le point de
            // la radio (accent-color, DESIGN.md). L'anneau de focus est posé sur la carte quand la radio a le focus clavier.
            <label
              key={t.id}
              className={`${card} flex cursor-pointer items-center gap-3 transition-colors has-[:checked]:border-kcal/50 has-[:checked]:bg-kcal-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-kcal has-[:focus-visible]:ring-offset-2`}
            >
              <input
                type="radio"
                name="typologie"
                value={t.id}
                checked={typologie === t.id}
                onChange={() => setTypologie(t.id)}
                aria-describedby={`officine-type-${t.id}`}
                className="shrink-0 accent-[var(--accent-officine)] focus-visible:outline-none"
              />
              <span className="flex flex-col">
                <span className="text-body font-semibold text-ink">{t.libelle}</span>
                <span id={`officine-type-${t.id}`} className={metaText}>
                  {resumeTypologie(t)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        {/* La graine sert aux joueurs qui veulent rejouer à l'identique : repliée pour un premier joueur. */}
        <details className="group">
          <summary
            // Graine invalide : la section reste ouverte, sinon « Ajouter » serait désactivé sans explication visible.
            onClick={(e) => {
              if (erreur) e.preventDefault();
            }}
            className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl text-label font-semibold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
            <ChevronIcon sens="droite" size={16} className="shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] group-open:rotate-90" />
            Options avancées
          </summary>
          <div className="flex flex-col gap-1.5 pt-1">
            <label htmlFor="officine-graine" className={label}>
              Graine du hasard (facultatif)
            </label>
            <input
              id="officine-graine"
              className={input}
              inputMode="numeric"
              value={graine}
              // Pas de filtre ni de longueur maximale : un collage (« 1.5 », « -5 », « 12 345 678 901 ») est refusé avec
              // un message, jamais réécrit ou tronqué en silence.
              onChange={(e) => setGraine(e.target.value)}
              placeholder="Aléatoire"
              aria-invalid={erreur !== null}
              aria-describedby={erreur ? "officine-graine-erreur officine-graine-aide" : "officine-graine-aide"}
            />
            {erreur ? (
              <p id="officine-graine-erreur" className={errorText}>
                {erreur}
              </p>
            ) : null}
            <p id="officine-graine-aide" className={metaText}>
              Deux parties avec la même graine et les mêmes choix donnent exactement les mêmes résultats.
            </p>
          </div>
        </details>

        {/* Collé au bas de la feuille : sous quatre types d'officine (ou le clavier ouvert), « Ajouter » restait hors de vue. */}
        <div className="sticky -bottom-5 -mx-4 -mb-2 flex flex-col bg-surface px-4 pt-2 pb-2">
          <button type="submit" className={primaryButton} disabled={enCours || nom.trim() === "" || erreur !== null} aria-busy={enCours}>
            {enCours ? "Ajout…" : "Ajouter"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Liste des parties et création d'une nouvelle. */
export function OfficineAccueil() {
  const [creation, setCreation] = useState(false);
  useBackClose(creation, () => setCreation(false));
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.officineParties,
    // Une erreur levée (réseau, réponse inattendue) devient un message français : seuls ceux de `fail()` s'affichent.
    queryFn: () =>
      lireResultat(
        listerParties().catch((e: unknown) =>
          fail(isNetworkError(e) ? "Pas de connexion : les parties n'ont pas pu être chargées." : "Impossible de charger les parties. Réessaie."),
        ),
      ),
    ...OPTIONS_LECTURE,
  });

  return (
    <div className="flex flex-col gap-4">
      <button type="button" className={addCard} onClick={() => setCreation(true)}>
        <span className={addCardIcon}>
          <PlusIcon size={18} />
        </span>
        <span className="flex flex-col items-start gap-[1px]">
          <span className={addCardTitre}>Ajouter une partie</span>
          <span className={addCardSousTitre}>Reprends une officine et pilote-la semaine après semaine</span>
        </span>
      </button>

      {error && data ? <BandeauActualisation reessayer={() => void refetch()} /> : null}
      {isPending ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-[100px] w-full rounded-card" />
          <Skeleton className="h-[100px] w-full rounded-card" />
        </div>
      ) : !data ? (
        <ErrorInline niveau={2} message={error?.message ?? "Impossible de charger les parties. Réessaie."} retry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className={emptyState}>Aucune partie pour le moment. Ajoute-en une pour apprendre la gestion d&apos;une pharmacie.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {data.map((p) => (
            <li key={p.id}>
              <Link href={`/officine/${p.id}`} className={LIGNE_PARTIE}>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body font-semibold text-ink">{p.nom}</span>
                  <span className={metaText}>
                    {TYPOLOGIES[p.typologie].libelle} · {avancementPartie(p.semaine)}
                  </span>
                  <span className={metaText}>Prochaine semaine : {dateLongue(p.dateJeu)}</span>
                </span>
                <ChevronIcon sens="droite" size={18} className="shrink-0 text-ink-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>{creation ? <NouvellePartie onClose={() => setCreation(false)} /> : null}</AnimatePresence>
    </div>
  );
}
