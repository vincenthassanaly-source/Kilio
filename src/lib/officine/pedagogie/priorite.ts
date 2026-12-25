// « Ce qui compte cette semaine » : une seule chose à regarder ou à faire, avec l'endroit où agir. Même diagnostic que
// le conseil du débrief (`diagnostiquer`), dit plus court. Fonctions pures et déterministes. Module neutre.

import type { PartieDetail } from "../dto";
import { pourcentage } from "../format";
import { engagementTenu, LABORATOIRES } from "../moteur/fournisseurs";
import { diagnostiquer, type Diagnostic } from "./indicateurs";

/** Endroit de l'écran « Décider » où agir. */
export type CibleDecision = "leviers" | "joursStockCible" | "coefficientPrixNonRemboursable" | "partDirectGeneriques" | "labos";

export type Priorite = {
  /** `alerte` : déjà grave ; `attention` : encore réparable ; `calme` : rien d'urgent. */
  ton: "alerte" | "attention" | "calme";
  titre: string;
  phrase: string;
  action: { libelle: string; vers: CibleDecision };
};

/** Alertes du moteur que la priorité redit déjà : « Ce qui a changé » ne les répète pas. */
const ALERTES_DITES: Partial<Record<Diagnostic, string>> = {
  decouvert: "Découvert bancaire",
  stockBas: "Stock bas",
  stockEleve: "Stock élevé",
  rejet: "Rejet de factures",
};

/** Vrai si cette alerte dit la même chose que la priorité affichée au-dessus. */
export function alerteDejaDite(detail: Pick<PartieDetail, "dernierRapport" | "etat">, alerte: string): boolean {
  if (!detail.dernierRapport) return false;
  const debut = ALERTES_DITES[diagnostiquer({ rapport: detail.dernierRapport, etat: detail.etat })];
  return debut !== undefined && alerte.startsWith(debut);
}

export function prioriteDeLaSemaine({ dernierRapport: rapport, etat }: Pick<PartieDetail, "dernierRapport" | "etat">): Priorite {
  if (!rapport) {
    return {
      ton: "calme",
      titre: "Fais tes premiers choix",
      phrase: "Regarde ton stock, tes prix et tes achats, puis joue ta première semaine.",
      action: { libelle: "Voir mes choix", vers: "leviers" },
    };
  }
  const jours = Math.round(rapport.joursDeStock);
  const cible = etat.decisions.joursStockCible;
  switch (diagnostiquer({ rapport, etat })) {
    case "decouvert":
      return {
        ton: "alerte",
        titre: "Ton compte est à découvert",
        phrase: "La trésorerie est négative. Un stock visé plus bas libère de l'argent en quelques semaines.",
        action: { libelle: "Baisser le stock visé", vers: "joursStockCible" },
      };
    case "stockBas":
      return {
        ton: "attention",
        titre: "Ton stock est trop bas",
        // Cible déjà relevée : le stock la rejoint d'un quart de l'écart par semaine, inutile de la relever encore.
        phrase:
          cible >= 40
            ? `Avec ${jours} jours d'avance, des ventes sont perdues. Tu vises déjà ${cible} jours : le stock remonte peu à peu.`
            : `Avec ${jours} jours d'avance, des ventes sont perdues : ${pourcentage(rapport.tauxDeService)} des demandes sont servies tout de suite.`,
        action: { libelle: cible >= 40 ? "Revoir le stock visé" : "Relever le stock visé", vers: "joursStockCible" },
      };
    case "stockEleve":
      return {
        ton: "attention",
        titre: "Ton stock dort",
        phrase: `Il couvre ${jours} jours de ventes : de l'argent est immobilisé dans les rayons.`,
        action: { libelle: "Baisser le stock visé", vers: "joursStockCible" },
      };
    case "rejet":
      return {
        ton: "attention",
        titre: "Des paiements arrivent en retard",
        phrase: "Des complémentaires santé ont rejeté des factures : leur paiement est différé de cinq semaines. Garde de l'argent d'avance.",
        action: { libelle: "Revoir le stock visé", vers: "joursStockCible" },
      };
    case "promesse": {
      const part = etat.decisions.partDirectGeneriques;
      const labo = LABORATOIRES.find((l) => {
        const promis = etat.fournisseurs[l.id]?.engagement ?? 0;
        return promis > 0 && !engagementTenu(part, promis);
      });
      return {
        ton: "attention",
        titre: "Une promesse n'est pas tenue",
        phrase: `Tu as promis ${pourcentage(etat.fournisseurs[labo?.id ?? ""]?.engagement ?? 0, 0)} d'achats en direct à ${labo?.nom ?? "un laboratoire"}, tu es à ${pourcentage(part, 0)}. Sa remise baissera au bilan annuel.`,
        action: { libelle: "Relever l'achat direct", vers: "partDirectGeneriques" },
      };
    }
    case "remiseBasse":
      return {
        ton: "attention",
        titre: "Tes remises sont faibles",
        phrase: `Tu obtiens ${pourcentage(Math.max(0, etat.decisions.remiseGeneriques))} sur les génériques : les laboratoires accordent souvent plus.`,
        action: { libelle: "Négocier avec un labo", vers: "labos" },
      };
    case "rien":
      return {
        ton: "calme",
        titre: "Rien d'urgent",
        phrase: "Joue la semaine suivante, ou teste un choix : son effet s'affiche avant de jouer.",
        action: { libelle: "Tester un choix", vers: "leviers" },
      };
  }
}
