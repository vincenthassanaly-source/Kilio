// Officine de départ d'une mission : une reprise ordinaire dont le stock, la banque et les factures en attente sont
// déplacés pour poser le problème. Le bilan d'ouverture reste équilibré : la différence passe dans l'apport (compte 101).
// Pur et déterministe. Module neutre (ni "use server" ni "use client").

import { creerEtatInitial, validerDecisions, type EtatOfficine } from "../moteur/etat";
import { fournisseursInitiaux, remiseMoyenne } from "../moteur/fournisseurs";
import { genererOfficine, type OfficineReprise } from "../scenarios/reprise";
import type { Mission } from "./definitions";

/** Même TVA moyenne que les dettes fournisseurs d'une reprise (`reprise.ts`). */
const TVA_MOYENNE = 0.03;

export function preparerMission(mission: Mission): { officine: OfficineReprise; etat: EtatOfficine } {
  const { scenario } = mission.definition;
  const { typologie, graine, dateOuverture, chiffreAffaires } = scenario;
  const reprise = genererOfficine({ typologie, graine, dateOuverture, chiffreAffaires });
  const achatsParJour = reprise.profil.achatsMarchandises / 365;

  const acquisition = { ...reprise.acquisition };
  if (scenario.joursDeStock !== undefined) acquisition.stock = Math.round(achatsParJour * scenario.joursDeStock);
  if (scenario.tresorerie !== undefined) acquisition.tresorerieInitiale = scenario.tresorerie;
  if (scenario.joursDeDettes !== undefined) acquisition.fournisseurs = Math.round(achatsParJour * (1 + TVA_MOYENNE) * scenario.joursDeDettes);

  const soldes: Record<string, number> = { ...reprise.soldesOuverture, "37": acquisition.stock, "512": acquisition.tresorerieInitiale, "401": -acquisition.fournisseurs };
  const sansApport = Object.entries(soldes).reduce((s, [compte, solde]) => (compte === "101" ? s : s + solde), 0);
  if (sansApport <= 0) throw new RangeError("Scénario de mission incohérent : apport négatif");
  acquisition.apport = sansApport;
  const officine: OfficineReprise = { ...reprise, acquisition, soldesOuverture: { ...soldes, "101": -sansApport } };

  const etat = creerEtatInitial(officine);
  if (scenario.remiseGeneriques !== undefined) {
    etat.fournisseurs = fournisseursInitiaux(scenario.remiseGeneriques);
    etat.decisions.remiseGeneriques = remiseMoyenne(etat.fournisseurs);
  }
  return { officine, etat: { ...etat, decisions: validerDecisions(etat.decisions, scenario.decisions ?? {}), mission: { id: mission.id } } };
}
