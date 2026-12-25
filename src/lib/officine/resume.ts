// Résumé d'une série de semaines jouées d'un coup (« +4 », « +13 ») : ce que « Ma semaine », qui ne montre que la
// dernière semaine, ferait disparaître (alertes et réformes des semaines sautées, évolution des chiffres).
// Pur : lit l'historique déjà chargé. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { PointHistorique } from "./dto";

/** Semaines de référence avant la série : de quoi comparer des moyennes, pas deux semaines isolées. */
const SEMAINES_DE_REFERENCE = 4;
/** Une semaine normale compte six jours d'ouverture (du lundi au samedi). */
const JOURS_OUVRES_PLEINS = 6;

type EvolutionPeriode = {
  libelle: string;
  /** Valeur de référence avant la série (null si on ne la connaît pas). */
  avant: Centimes | null;
  apres: Centimes;
};

/** Situation à la reprise, pour une série jouée depuis la semaine 0 (aucune semaine avant elle dans l'historique). */
export type DepartPeriode = { tresorerie: Centimes | null; chiffreAffairesHebdo: Centimes; margeHebdo: Centimes };

export type ResumePeriode = {
  semaines: number;
  /** Cumul du chiffre d'affaires des semaines jouées. */
  chiffreAffaires: Centimes;
  /** Trésorerie : dernière semaine contre la semaine d'avant la série. CA et marge : moyennes par semaine. */
  evolutions: EvolutionPeriode[];
  /** Base de comparaison : les N semaines précédant la série, ou la situation de reprise ; null sans base. */
  reference: { type: "semaines"; nombre: number } | { type: "reprise" } | null;
  /** Semaines de la série avec moins de six jours d'ouverture (jours fériés) : leur CA est mécaniquement plus bas. */
  semainesIncompletes: { semaine: number; debut: string; joursOuvres: number }[];
  /** Alertes distinctes, à la première semaine où elles apparaissent, avec la dernière et le nombre de semaines concernées. */
  alertes: { semaine: number; derniere: number; nombre: number; texte: string }[];
};

const moyenne = (valeurs: readonly number[]) => Math.round(valeurs.reduce((s, v) => s + v, 0) / valeurs.length);

/**
 * Résume les semaines `depuis + 1` à `jusqua` (numéros de semaines jouées) à partir de l'historique.
 * `depart` sert de point de comparaison quand la série part du début de la partie.
 * Renvoie null s'il y a moins de deux semaines : une seule semaine se lit déjà dans « Ma semaine ».
 */
export function resumerPeriode(
  historique: readonly PointHistorique[],
  depuis: number,
  jusqua: number,
  depart?: DepartPeriode,
): ResumePeriode | null {
  const jouees = historique.filter((p) => p.semaine > depuis && p.semaine <= jusqua);
  if (jouees.length < 2) return null;
  const precedentes = historique.filter((p) => p.semaine <= depuis && p.semaine > depuis - SEMAINES_DE_REFERENCE);
  const derniere = jouees[jouees.length - 1];

  let reference: ResumePeriode["reference"] = null;
  let avant: { tresorerie: Centimes | null; ca: Centimes | null; marge: Centimes | null } = { tresorerie: null, ca: null, marge: null };
  if (precedentes.length > 0) {
    reference = { type: "semaines", nombre: precedentes.length };
    avant = {
      tresorerie: precedentes[precedentes.length - 1].tresorerie,
      ca: moyenne(precedentes.map((p) => p.chiffreAffaires)),
      marge: moyenne(precedentes.map((p) => p.margeBruteGlobale)),
    };
  } else if (depart) {
    reference = { type: "reprise" };
    avant = { tresorerie: depart.tresorerie, ca: depart.chiffreAffairesHebdo, marge: depart.margeHebdo };
  }

  // Une alerte qui revient (découvert pendant 8 semaines) n'est listée qu'une fois, mais sa durée est dite.
  const vues = new Map<string, ResumePeriode["alertes"][number]>();
  const alertes: ResumePeriode["alertes"] = [];
  for (const point of jouees) {
    for (const texte of new Set(point.alertes ?? [])) {
      const deja = vues.get(texte);
      if (deja) {
        deja.derniere = point.semaine;
        deja.nombre += 1;
        continue;
      }
      const alerte = { semaine: point.semaine, derniere: point.semaine, nombre: 1, texte };
      vues.set(texte, alerte);
      alertes.push(alerte);
    }
  }

  return {
    semaines: jouees.length,
    chiffreAffaires: jouees.reduce((somme, p) => somme + p.chiffreAffaires, 0),
    evolutions: [
      { libelle: "Trésorerie", avant: avant.tresorerie, apres: derniere.tresorerie },
      { libelle: "Chiffre d'affaires moyen par semaine", avant: avant.ca, apres: moyenne(jouees.map((p) => p.chiffreAffaires)) },
      { libelle: "Marge brute globale moyenne par semaine", avant: avant.marge, apres: moyenne(jouees.map((p) => p.margeBruteGlobale)) },
    ],
    reference,
    semainesIncompletes: jouees
      .filter((p) => p.joursOuvres !== undefined && p.joursOuvres < JOURS_OUVRES_PLEINS)
      .map((p) => ({ semaine: p.semaine, debut: p.debut, joursOuvres: p.joursOuvres! })),
    alertes,
  };
}
