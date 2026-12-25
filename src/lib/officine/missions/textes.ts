// Phrases d'une mission : objectif, condition, verdict. Pures ; les seuils viennent des définitions, aucun montant n'est
// recopié. Module neutre (ni "use server" ni "use client").

import { eurosEntiers, pourcentage } from "../format";
import type { DefinitionMission, MesureMission } from "./definitions";
import type { AvancementMission } from "./evaluation";

export const NOM_MESURE: Record<MesureMission, string> = {
  margeCumulee: "Marge gagnée depuis le début",
  tauxDeService: "Demandes servies tout de suite",
  tresorerie: "Argent en banque",
};

export const ecrireMesure = (mesure: MesureMission, valeur: number, decimales = 1): string =>
  mesure === "tauxDeService" ? pourcentage(valeur, decimales) : eurosEntiers(valeur);

/** « 95 000 € » : le seuil à atteindre. */
export const ecrireSeuil = ({ objectif }: DefinitionMission): string => ecrireMesure(objectif.mesure, objectif.seuil, 0);

/** « 95 000 € de marge en 8 semaines » */
export const direBut = (d: DefinitionMission): string => `${ecrireSeuil(d)} ${d.but}`;

/** Condition de la mission et où elle en est, en une ligne. */
export function direCondition({ condition }: DefinitionMission, { condition: suivi }: AvancementMission): string | null {
  if (!condition) return null;
  const actuel = suivi?.valeur == null ? "" : ` : ${ecrireMesure(condition.mesure, suivi.valeur)} aujourd'hui`;
  return condition.mesure === "tresorerie" ? `Jamais à découvert${actuel}` : `Au moins ${ecrireMesure(condition.mesure, condition.seuil, 0)} de demandes servies à la fin${actuel}`;
}

/** Promesse non tenue : ce qu'elle a déjà coûté à la marge. */
export const direRemiseARendre = (aRendre: number): string => `Promesse non tenue : ${eurosEntiers(aRendre)} de remise à rendre, déjà retirés de ta marge.`;

/** Pourquoi la mission est ratée : une phrase par cause. */
export function direEchec({ objectif, condition }: DefinitionMission, a: AvancementMission): string[] {
  return a.causes.map((cause) => {
    if (cause === "objectif") {
      const manque = objectif.seuil - (a.valeur ?? 0);
      const pourquoi = [
        ...(a.aRendre > 0 ? [direRemiseARendre(a.aRendre)] : []),
        ...(objectif.mesure === "tresorerie" && a.bloque > 0 ? [`Des factures rejetées bloquent encore ${eurosEntiers(a.bloque)}.`] : []),
      ];
      return objectif.mesure === "tauxDeService"
        ? `Il manquait ${(manque * 100).toFixed(1).replace(".", ",")} point${manque >= 0.02 ? "s" : ""} de demandes servies.`
        : [`Il manquait ${eurosEntiers(manque)}.`, ...pourquoi].join(" ");
    }
    if (condition?.mesure === "tresorerie") return `Ton compte est passé à découvert en semaine ${a.semaine}.`;
    return `Seulement ${pourcentage(a.condition?.valeur ?? 0)} des demandes étaient servies à la fin, pour ${pourcentage(condition?.seuil ?? 0, 0)} demandés.`;
  });
}
