// Où en est une mission, et son bilan. Tout se lit dans les semaines jouées ; ce que les choix du joueur ont produit se
// mesure contre la même mission jouée sans rien changer (le moteur est déterministe : l'écart ne vient que des choix).
// Module neutre (ni "use server" ni "use client").

import type { Centimes } from "../argent";
import type { PointHistorique } from "../dto";
import type { EtatOfficine } from "../moteur/etat";
import { simulerSemaines, type RapportSemaine } from "../moteur/semaine";
import type { EcartMission, MesureMission, MissionJouable } from "./definitions";
import { preparerMission } from "./scenario";

export type PointMission = Pick<PointHistorique, "chiffreAffaires" | "margeBruteGlobale" | "tresorerie" | "tauxDeService">;

export type AvancementMission = {
  semaine: number;
  /** Valeur de l'objectif aujourd'hui (null avant la première semaine, sauf la marge cumulée : 0). */
  valeur: number | null;
  condition: { valeur: number | null; tenue: boolean } | null;
  statut: "enCours" | "reussie" | "ratee";
  /** Pourquoi la mission est ratée. */
  causes: ("objectif" | "condition")[];
};

export const pointDuRapport = (r: RapportSemaine): PointMission => ({
  chiffreAffaires: r.chiffreAffaires,
  margeBruteGlobale: r.margeBruteGlobale,
  tresorerie: r.tresorerie,
  tauxDeService: r.tauxDeService,
});

/** Suite des valeurs d'une mesure, semaine après semaine. */
function serie(mesure: MesureMission, points: readonly PointMission[]): number[] {
  if (mesure === "tresorerie") return points.map((p) => p.tresorerie);
  if (mesure === "tauxDeService") return points.map((p) => p.tauxDeService ?? 0);
  let cumul = 0;
  return points.map((p) => (cumul += p.margeBruteGlobale));
}

/** Une valeur atteint son seuil telle qu'elle s'affiche : les taux au dixième de point (« 98,0 % » vaut 98 %). */
const atteint = (mesure: MesureMission, valeur: number, seuil: number): boolean =>
  mesure === "tauxDeService" ? Math.round(valeur * 1000) >= Math.round(seuil * 1000) : valeur >= seuil;

/** Avancement d'une mission après ces semaines (de la première à la dernière jouée). */
export function evaluerMission({ definition }: MissionJouable, points: readonly PointMission[]): AvancementMission {
  const { objectif, condition, duree } = definition;
  const semaine = points.length;
  const cumulee = objectif.mesure === "margeCumulee";
  const valeur = serie(objectif.mesure, points).at(-1) ?? (cumulee ? 0 : null);
  const valeursCondition = condition ? serie(condition.mesure, points) : [];
  const tenue = !condition
    ? true
    : condition.quand === "toujours"
      ? valeursCondition.every((v) => atteint(condition.mesure, v, condition.seuil))
      : atteint(condition.mesure, valeursCondition.at(-1) ?? condition.seuil, condition.seuil);
  const finie = semaine >= duree;
  const but = valeur !== null && atteint(objectif.mesure, valeur, objectif.seuil);
  const rompue = condition?.quand === "toujours" && !tenue;
  return {
    semaine,
    valeur,
    condition: condition ? { valeur: valeursCondition.at(-1) ?? null, tenue } : null,
    statut: finie && but && tenue ? "reussie" : finie || rompue ? "ratee" : "enCours",
    causes: rompue && !finie ? ["condition"] : finie ? [...(but ? [] : ["objectif" as const]), ...(tenue ? [] : ["condition" as const])] : [],
  };
}

/**
 * Marge cumulée en fin de mission si le joueur garde ses réglages actuels, calculée par le moteur : la moyenne des semaines
 * jouées tromperait (les premières semaines de février vendent plus que les suivantes). Null pour les autres objectifs : la
 * mission y apprend justement que l'effet arrive tard.
 */
export function projeterMission({ definition }: MissionJouable, points: readonly PointMission[], etat: EtatOfficine): Centimes | null {
  const restantes = definition.duree - points.length;
  if (definition.objectif.mesure !== "margeCumulee" || restantes <= 0) return null;
  return serie("margeCumulee", [...points, ...simulerSemaines(etat, restantes).rapports.map(pointDuRapport)]).at(-1) ?? null;
}

export type BilanMission = {
  /** L'objectif semaine par semaine : avec les choix du joueur, et sans rien changer. */
  toi: number[];
  sansRienChanger: number[];
  /** Écarts en euros dus aux choix du joueur : cumuls (marge, ventes), et niveaux de fin (stock, banque). */
  ecarts: Record<EcartMission, Centimes>;
};

export function bilanMission(mission: MissionJouable, points: readonly PointMission[], etatFinal: EtatOfficine): BilanMission {
  const { mesure } = mission.definition.objectif;
  const { etat, rapports } = simulerSemaines(preparerMission(mission).etat, points.length);
  const temoins = rapports.map(pointDuRapport);
  const cumul = (liste: readonly PointMission[], cle: "margeBruteGlobale" | "chiffreAffaires") => liste.reduce((s, p) => s + p[cle], 0);
  return {
    toi: serie(mesure, points),
    sansRienChanger: serie(mesure, temoins),
    ecarts: {
      marge: cumul(points, "margeBruteGlobale") - cumul(temoins, "margeBruteGlobale"),
      ventes: cumul(points, "chiffreAffaires") - cumul(temoins, "chiffreAffaires"),
      stock: etatFinal.stockCout - etat.stockCout,
      tresorerie: (etatFinal.soldes["512"] ?? 0) - (etat.soldes["512"] ?? 0),
    },
  };
}
