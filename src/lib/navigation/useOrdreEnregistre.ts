"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { showErrorToast } from "@/components/toast/toast-store";
import { memeOrdre, type ResultatOrdre } from "@/lib/navigation/ordre";
import { isNetworkError } from "@/lib/network";

export const MESSAGE_ORDRE_HORS_LIGNE = "Pas de connexion : la disposition d'avant est rétablie. Réessaie une fois en ligne.";
export const MESSAGE_ORDRE_PERIME = "La disposition avait changé ailleurs : elle vient d'être actualisée. Refais ton déplacement.";

/**
 * Liste réordonnable affichée tout de suite puis enregistrée (grille « Plus »,
 * barre du bas).
 *
 * - Les écritures partent une par une, dans l'ordre des gestes (CLICK-PATH-102).
 * - Chacune transmet le dernier ordre CONFIRMÉ par le serveur : s'il ne
 *   correspond plus à la base (autre appareil, page en cache, ordre par défaut
 *   affiché pendant une panne), rien n'est écrasé et l'ordre réel s'affiche.
 * - Un échec ne compte que pour le dernier geste (chaque écriture porte la
 *   liste entière, la suivante rattrape donc la précédente) et ramène à l'ordre
 *   confirmé, jamais à celui d'un geste lui-même échoué (CLICK-PATH-101).
 */
export function useOrdreEnregistre(
  initial: string[],
  enregistrer: (liste: string[], base: string[]) => Promise<ResultatOrdre>,
  messageEchec: string
) {
  const [liste, setListe] = useState(initial);
  const [recu, setRecu] = useState(initial);
  const [enCours, setEnCours] = useState(0);

  const confirme = useRef(initial);
  const file = useRef<Promise<void>>(Promise.resolve());
  const enAttente = useRef(0);
  // Augmente quand la base contredit l'écran : les gestes déjà en file, faits
  // sur l'ancien ordre, ne doivent plus partir.
  const generation = useRef(0);

  // Le serveur a renvoyé un autre ordre (retour au premier plan, écriture en
  // base) : on l'affiche, sauf si un geste local n'est pas encore enregistré.
  if (!memeOrdre(recu, initial)) {
    setRecu(initial);
    if (enCours === 0) setListe(initial);
  }
  useEffect(() => {
    if (enAttente.current === 0) confirme.current = initial;
  }, [initial]);

  const changer = useCallback(
    (suivante: string[]) => {
      setListe(suivante);
      enAttente.current += 1;
      setEnCours((n) => n + 1);
      const generationDuGeste = generation.current;

      file.current = file.current.then(async () => {
        try {
          if (generationDuGeste !== generation.current) return;
          const resultat = await enregistrer(suivante, confirme.current);
          if (resultat.statut === "enregistre") {
            confirme.current = suivante;
            return;
          }
          generation.current += 1;
          confirme.current = resultat.actuel;
          setListe(resultat.actuel);
          showErrorToast(MESSAGE_ORDRE_PERIME);
        } catch (erreur) {
          if (enAttente.current > 1) return;
          setListe(confirme.current);
          showErrorToast(isNetworkError(erreur) ? MESSAGE_ORDRE_HORS_LIGNE : messageEchec);
        } finally {
          enAttente.current -= 1;
          setEnCours((n) => n - 1);
        }
      });
    },
    [enregistrer, messageEchec]
  );

  return [liste, changer] as const;
}
