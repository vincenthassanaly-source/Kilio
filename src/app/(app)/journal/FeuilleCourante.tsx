"use client";

import { useState } from "react";
import { FeuilleView } from "./FeuilleView";

/**
 * Feuille ouverte sur « aujourd'hui ». À minuit, l'app se rafraîchit et `aujourdhui` change : la
 * feuille en cours ne doit pas être remplacée par une page blanche sous le stylet. On reste sur le
 * jour ouvert, avec de quoi passer au nouveau. Le reverrouillage (15 minutes sans activité) démonte
 * ce composant : le lendemain, l'écran repart donc bien du jour courant.
 */
export function FeuilleCourante({ aujourdhui }: { aujourdhui: string }) {
  const [jour, setJour] = useState(aujourdhui);
  return (
    <FeuilleView
      key={jour}
      jour={jour}
      retour={{ href: "/plus", libelle: "Plus" }}
      onAujourdhui={jour === aujourdhui ? undefined : () => setJour(aujourdhui)}
    />
  );
}
