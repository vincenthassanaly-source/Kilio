"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { showErrorToast } from "@/components/toast/toast-store";
import type { ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/runAction";

const MESSAGE_ECHEC = "Le réglage n'a pas pu être enregistré. Réessaie.";

const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const heureValide = (heure: string) => HEURE_REGEX.test(heure);

type Valeurs = Record<string, string | number | boolean>;

const identiques = <T extends Valeurs>(a: T, b: T) => Object.keys(b).every((cle) => a[cle] === b[cle]);

/**
 * État d'une ligne de réglage enregistrée sans bouton. Trois valeurs, à ne pas confondre :
 * - `valeur` : ce qui est affiché, y compris une heure en cours de frappe ;
 * - `voulu` : le dernier choix validé ;
 * - `confirme` : le dernier état que le serveur a accepté.
 *
 * Un seul envoi à la fois : un choix fait pendant un envoi part ensuite, et c'est
 * toujours sur `confirme` qu'un échec ramène l'écran. (Chaque geste gardait avant
 * son propre « état précédent » : l'échec du premier effaçait le second à l'écran,
 * alors que le serveur l'avait enregistré.)
 */
export function useReglage<T extends Valeurs>({
  serveur,
  enregistrer,
  valide = () => true,
  onEnregistre,
}: {
  /** Valeurs lues par la page ; relues par `router.refresh()` au retour au premier plan. */
  serveur: T;
  enregistrer: (suivant: T) => Promise<ActionResult>;
  valide?: (valeur: T) => boolean;
  /** Après chaque enregistrement réussi, avec l'état confirmé juste avant. */
  onEnregistre?: (suivant: T, precedent: T) => void;
}) {
  const [valeur, setValeur] = useState(serveur);
  const [erreur, setErreur] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const affiche = useRef(serveur);
  const voulu = useRef(serveur);
  const confirme = useRef(serveur);
  const enVol = useRef(false);
  const monte = useRef(true);

  function afficher(suivant: T) {
    affiche.current = suivant;
    setValeur(suivant);
  }

  /** Frappe en cours : affichée, pas encore enregistrée. */
  function saisir(modification: Partial<T>) {
    afficher({ ...affiche.current, ...modification });
  }

  /**
   * Valide ce qui est affiché, plus `modification`. Une saisie incomplète (heure
   * vidée) est rétablie sans faire perdre le geste qui l'accompagne.
   */
  function demander(modification: Partial<T> = {}) {
    let suivant = { ...affiche.current, ...modification };
    if (!valide(suivant)) suivant = { ...voulu.current, ...modification };
    afficher(suivant);
    if (identiques(suivant, voulu.current)) return;
    voulu.current = suivant;
    setErreur(null);
    if (!enVol.current) startTransition(envoyer);
  }

  async function envoyer() {
    enVol.current = true;
    try {
      while (!identiques(voulu.current, confirme.current)) {
        const cible = voulu.current;
        const resultat = await runAction(() => enregistrer(cible), { silencieux: true, erreur: MESSAGE_ECHEC });
        if (resultat.ok) {
          const precedent = confirme.current;
          confirme.current = cible;
          onEnregistre?.(cible, precedent);
        } else if (voulu.current === cible) {
          // Rien de plus récent à tenter : retour au dernier état accepté, sauf
          // les champs retouchés depuis (une heure en cours de frappe reste).
          voulu.current = confirme.current;
          const retour: Valeurs = { ...affiche.current };
          for (const cle of Object.keys(cible)) {
            if (retour[cle] === cible[cle]) retour[cle] = confirme.current[cle];
          }
          afficher(retour as T);
          setErreur(resultat.error);
          // Page quittée entre-temps : le message sous la ligne ne serait pas vu.
          if (!monte.current) showErrorToast(resultat.error);
        }
      }
    } finally {
      enVol.current = false;
    }
  }

  // Le réglage a changé ailleurs (autre appareil, puis retour au premier plan) :
  // on l'adopte, sinon le prochain geste réécrirait l'ancienne valeur. Un envoi en
  // cours l'emporte, et un champ en cours de frappe garde sa saisie.
  const cleServeur = JSON.stringify(serveur);
  const cleVue = useRef(cleServeur);
  useEffect(() => {
    if (cleVue.current === cleServeur) return;
    cleVue.current = cleServeur;
    if (enVol.current) return;
    const recu = JSON.parse(cleServeur) as T;
    const suivant: Valeurs = { ...recu };
    for (const cle of Object.keys(recu)) {
      if (affiche.current[cle] !== voulu.current[cle]) suivant[cle] = affiche.current[cle];
    }
    voulu.current = recu;
    confirme.current = recu;
    affiche.current = suivant as T;
    setValeur(suivant as T);
  }, [cleServeur]);

  // Les champs s'enregistrent à la sortie, mais React n'émet pas de `blur` quand la
  // page est quittée (geste Retour, balayage d'onglet) ou l'app fermée : l'heure
  // choisie juste avant était perdue sans un mot.
  const demanderRef = useRef(demander);
  useEffect(() => {
    demanderRef.current = demander;
  });
  useEffect(() => {
    monte.current = true;
    const auMasquage = () => {
      if (document.visibilityState === "hidden") demanderRef.current();
    };
    document.addEventListener("visibilitychange", auMasquage);
    return () => {
      document.removeEventListener("visibilitychange", auMasquage);
      monte.current = false;
      demanderRef.current();
    };
  }, []);

  return { valeur, erreur, saisir, demander };
}
