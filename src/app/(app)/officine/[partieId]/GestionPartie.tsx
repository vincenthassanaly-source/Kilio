"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { forkerPartie, renommerPartie, supprimerPartie } from "@/app/actions/officine";
import { MenuActions } from "@/components/MenuActions";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import type { PartieResume } from "@/lib/officine/dto";
import { periodeDeJeu, retourVers } from "@/lib/officine/format";
import { queryKeys } from "@/lib/query/keys";
import { dangerPleinButton, input, label, metaText, primaryButton, secondaryButton } from "@/lib/ui";
import { apresFermeture } from "../apresFermeture";
import { CompteurNom, compteurVisible, LONGUEUR_MAX_NOM } from "../CompteurNom";

type Feuille = "renommer" | "revenir" | "copier" | "supprimer";

const TITRES: Record<Feuille, string> = {
  renommer: "Renommer la partie",
  revenir: "Revenir en arrière",
  copier: "Copier la partie",
  supprimer: "Supprimer la partie",
};

/** Bouton qui reste focalisable quand il est inactif (`aria-disabled`) : le clic est ignoré par son gestionnaire. */
const inactivable = "aria-disabled:opacity-60";

/**
 * Gestion d'une partie (renommer, revenir en arrière, copier, supprimer), rangée dans le menu « … » de l'en-tête. Chaque
 * action s'ouvre dans une feuille qui dit ce qu'elle fait avant de la faire.
 */
export function GestionPartie({
  partie,
  enCours,
  onRevenir,
  onRevenue,
}: {
  partie: PartieResume;
  /** Un calcul est en cours : aucune action ne part. */
  enCours: boolean;
  /** Ramène la partie à cette semaine ; vrai si c'est fait. L'écran de la partie s'en charge (file des réglages, annonce). */
  onRevenir: (cible: number) => Promise<boolean>;
  /** Partie ramenée et feuille refermée : l'écran peut changer d'onglet (avant, l'adresse serait celle de la feuille). */
  onRevenue: () => void;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const racine = useRef<HTMLDivElement>(null);
  const [feuille, setFeuille] = useState<Feuille | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [nom, setNom] = useState(partie.nom);
  const [cible, setCible] = useState(0);
  const bloque = occupe || enCours;
  const fermer = () => setFeuille(null);
  useBackClose(feuille !== null, fermer);

  function ouvrir(f: Feuille) {
    // Le choix du menu disparaît : le focus passe d'abord sur « … », où la feuille le rendra en se fermant.
    racine.current?.querySelector("button")?.focus();
    setNom(partie.nom);
    setCible(Math.max(0, partie.semaine - 4));
    setFeuille(f);
  }

  const nomPropre = nom.trim();
  const nomModifiable = nomPropre.length > 0 && nomPropre.length <= LONGUEUR_MAX_NOM && nomPropre !== partie.nom;

  async function renommer(e: FormEvent) {
    e.preventDefault();
    if (!nomModifiable || bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => renommerPartie(partie.id, nomPropre));
    if (resultat.ok) await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    setOccupe(false);
    if (resultat.ok) fermer();
  }

  async function revenir() {
    if (bloque || cible < 0 || cible >= partie.semaine) return;
    setOccupe(true);
    const fait = await onRevenir(cible);
    setOccupe(false);
    if (fait) apresFermeture(fermer, onRevenue);
  }

  async function copier() {
    if (bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => forkerPartie(partie.id, { nom: `${partie.nom} (copie)` }));
    // Le bouton reste verrouillé jusqu'à la navigation : un second tap créerait une seconde copie.
    if (!resultat.ok) return setOccupe(false);
    void queryClient.invalidateQueries({ queryKey: queryKeys.officineAccueil });
    apresFermeture(fermer, () => {
      setOccupe(false);
      router.push(`/officine/${resultat.data.id}`);
    });
  }

  async function supprimer() {
    if (bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => supprimerPartie(partie.id));
    if (!resultat.ok) return setOccupe(false);
    // On quitte d'abord la partie, sans la relire : relue, elle afficherait « Partie introuvable » avant la liste.
    apresFermeture(fermer, () => {
      router.push("/officine");
      void queryClient.invalidateQueries({ queryKey: queryKeys.officineAccueil });
    });
  }

  const semainesEffacees = partie.semaine - cible;
  const s = semainesEffacees > 1 ? "s" : "";

  return (
    <div ref={racine} className="shrink-0">
      <MenuActions
        libelle="Gérer la partie"
        libelleMenu="Gérer la partie"
        actions={[
          { libelle: "Renommer", onSelect: () => ouvrir("renommer") },
          // Rien à défaire avant la première semaine jouée.
          { libelle: "Revenir en arrière…", onSelect: () => ouvrir("revenir"), disabled: partie.semaine === 0 },
          { libelle: "Créer une copie", onSelect: () => ouvrir("copier") },
          { libelle: "Supprimer la partie…", onSelect: () => ouvrir("supprimer") },
        ]}
      />
      <AnimatePresence>
        {feuille ? (
          <Modal key={feuille} title={TITRES[feuille]} onClose={fermer}>
            {feuille === "renommer" ? (
              <form onSubmit={renommer} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="partie-nom" className={label}>
                    Nom de la partie
                  </label>
                  <input
                    id="partie-nom"
                    className={input}
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    maxLength={LONGUEUR_MAX_NOM}
                    aria-describedby={compteurVisible(nom.length) ? "partie-nom-compteur" : undefined}
                  />
                  <CompteurNom id="partie-nom-compteur" longueur={nom.length} />
                </div>
                <button type="submit" className={`${primaryButton} ${inactivable}`} aria-disabled={!nomModifiable || bloque}>
                  Renommer
                </button>
              </form>
            ) : feuille === "revenir" ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="retour-semaine" className={label}>
                    Revenir à
                  </label>
                  {/* Les semaines au format de l'en-tête (« Année 1 · semaine 36 ») : aucun numéro à traduire de tête. */}
                  <select id="retour-semaine" className={input} value={cible} aria-describedby="retour-semaine-aide" onChange={(e) => setCible(Number(e.target.value))}>
                    {Array.from({ length: partie.semaine }, (_, i) => partie.semaine - 1 - i).map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "Début de la partie" : periodeDeJeu(n)}
                      </option>
                    ))}
                  </select>
                  <p id="retour-semaine-aide" className={metaText}>
                    La partie est en {periodeDeJeu(partie.semaine)}.
                  </p>
                </div>
                <p aria-live="polite" className="text-body text-ink">
                  Revenir {retourVers(cible, true)} efface définitivement {semainesEffacees} semaine{s} jouée{s} : leurs rapports, leurs écritures
                  comptables et les réglages enregistrés depuis. Cette action ne peut pas être annulée.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${secondaryButton} ${inactivable}`} aria-disabled={occupe} onClick={() => (occupe ? undefined : fermer())}>
                    Annuler
                  </button>
                  <button type="button" className={dangerPleinButton} aria-disabled={bloque} onClick={revenir}>
                    Revenir {retourVers(cible)}
                  </button>
                </div>
              </div>
            ) : feuille === "copier" ? (
              <div className="flex flex-col gap-3">
                <p className="text-body text-ink-2">
                  Une copie part de la même semaine, avec les mêmes chiffres : de quoi tester une autre stratégie sans toucher à cette partie.
                </p>
                <button type="button" className={`${primaryButton} ${inactivable}`} aria-disabled={bloque} onClick={copier}>
                  Créer la copie
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-body text-ink">Supprimer définitivement cette partie et tout son historique ?</p>
                <div className="flex gap-2">
                  <button type="button" className={`${secondaryButton} ${inactivable}`} aria-disabled={occupe} onClick={() => (occupe ? undefined : fermer())}>
                    Annuler
                  </button>
                  <button type="button" className={dangerPleinButton} aria-disabled={bloque} onClick={supprimer}>
                    Supprimer
                  </button>
                </div>
              </div>
            )}
          </Modal>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
