"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/runAction";

/**
 * Édition sur place d'une ligne de recette (ingrédient, étape). Le bouton touché
 * disparaît à chaque bascule : le focus passe au premier champ à l'ouverture et
 * revient sur « Modifier » à la fermeture. `remplir` recopie les valeurs
 * enregistrées dans les champs : elles ont pu changer depuis le premier rendu.
 */
export function useEditionLigne(remplir: () => void) {
  const [edition, setEdition] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();
  const formulaire = useRef<HTMLFormElement>(null);
  const boutonModifier = useRef<HTMLButtonElement>(null);
  const etaitOuverte = useRef(false);

  useEffect(() => {
    if (edition === etaitOuverte.current) return;
    etaitOuverte.current = edition;
    if (edition) formulaire.current?.querySelector<HTMLElement>("input, textarea")?.focus();
    else boutonModifier.current?.focus();
  }, [edition]);

  return {
    edition,
    erreur,
    enCours,
    formulaire,
    boutonModifier,
    ouvrir() {
      remplir();
      setErreur(null);
      setEdition(true);
    },
    fermer() {
      setErreur(null);
      setEdition(false);
    },
    /** `onSubmit` du formulaire de la ligne : Entrée enregistre aussi. */
    enregistrer(action: () => Promise<ActionResult<unknown> | unknown>) {
      return (e: FormEvent) => {
        e.preventDefault();
        if (enCours) return;
        setErreur(null);
        startTransition(async () => {
          // `runAction` : l'échec (retourné ou réseau) devient un message,
          // jamais une exception qui remonterait à l'écran d'erreur.
          const resultat = await runAction(action, { silencieux: true });
          if (resultat.ok) setEdition(false);
          else setErreur(resultat.error);
        });
      };
    },
  };
}
