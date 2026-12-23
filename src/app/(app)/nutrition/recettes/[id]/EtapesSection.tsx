"use client";

import { useState } from "react";
import type { Tables } from "@/lib/supabase/types";
import { ghostButton, sectionTitle } from "@/lib/ui";
import { EtapesManager } from "./EtapesManager";

/**
 * Étapes de la recette. HelloFresh : section toujours là. Recette manuelle sans
 * étape : un simple bouton, pour ne pas afficher une section vide.
 */
export function EtapesSection({
  recetteId,
  etapes,
  toujours,
}: {
  recetteId: string;
  etapes: Tables<"recette_etapes">[];
  toujours: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);

  if (!toujours && !ouverte && etapes.length === 0) {
    return (
      <button type="button" onClick={() => setOuverte(true)} className={`self-start ${ghostButton}`}>
        Ajouter des étapes
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Le bouton touché a disparu : le titre reprend le focus. */}
      <h2 ref={ouverte ? (titre) => titre?.focus() : undefined} tabIndex={ouverte ? -1 : undefined} className={`${sectionTitle} focus:outline-none`}>
        Étapes
      </h2>
      <EtapesManager recetteId={recetteId} etapes={etapes} />
    </div>
  );
}
