// Progression dans les missions, déduite des parties enregistrées : une mission est réussie tant qu'il existe une partie
// qui porte ce verdict. Aucune table à part ; en échange, la dernière partie réussie de chaque mission n'est jamais
// supprimée (`demarrerMission`, `supprimerPartie`). Module neutre (ni "use server" ni "use client").

import type { MarqueMission } from "../moteur/etat";
import { MISSIONS, missionJouable } from "./definitions";

/** Une partie de mission enregistrée. */
export type PartieDeMission = { id: string; semaine: number; majLe: string; mission: MarqueMission };

export type EtatMission = {
  id: string;
  etat: "reussie" | "a_faire" | "verrouillee" | "bientot";
  /** Tentative commencée et pas finie. */
  enCours: { id: string; semaine: number } | null;
  /** Partie réussie la plus récente : son bilan se relit. */
  reussie: string | null;
  /** Vrai si la dernière tentative a été ratée. */
  ratee: boolean;
};

/** Forme attendue d'une marque lue en base ; null sinon. */
export function lireMarque(brut: unknown): MarqueMission | null {
  if (typeof brut !== "object" || brut === null) return null;
  const { id, issue } = brut as Record<string, unknown>;
  if (typeof id !== "string") return null;
  return issue === "reussie" || issue === "ratee" ? { id, issue } : { id };
}

export function progression(parties: readonly PartieDeMission[]): EtatMission[] {
  const recentes = [...parties].sort((a, b) => (a.majLe < b.majLe ? 1 : a.majLe > b.majLe ? -1 : 0));
  let ouverte = true;
  return MISSIONS.map((m) => {
    const siennes = recentes.filter((p) => p.mission.id === m.id);
    const reussie = siennes.find((p) => p.mission.issue === "reussie") ?? null;
    const enCours = siennes.find((p) => p.mission.issue === undefined) ?? null;
    const etat = !missionJouable(m) ? "bientot" : reussie ? "reussie" : ouverte ? "a_faire" : "verrouillee";
    // Déblocage dans l'ordre : la suivante attend que celle-ci soit réussie.
    ouverte = ouverte && reussie !== null;
    return {
      id: m.id,
      etat,
      enCours: enCours && { id: enCours.id, semaine: enCours.semaine },
      reussie: reussie?.id ?? null,
      ratee: siennes[0]?.mission.issue === "ratee",
    };
  });
}

/** Mission à proposer en grand : la première à faire ; null quand toutes les missions jouables sont réussies. */
export const prochaineMission = (missions: readonly EtatMission[]): EtatMission | null => missions.find((m) => m.etat === "a_faire") ?? null;
