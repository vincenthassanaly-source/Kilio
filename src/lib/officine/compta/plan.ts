// Plan comptable du module Officine, inspiré du plan comptable général (PCG).
// Aucune source dédiée aux officines n'a été trouvée en libre accès (confiance N) :
// c'est un plan pédagogique à faire relire par un expert-comptable. Il garde les
// distinctions utiles à une officine : ventes par régime de TVA, honoraires de
// dispensation, tiers payant (assurance maladie et complémentaires), remises
// obtenues sur achats (génériques), rémunération et cotisations de l'exploitant.
// Module neutre (ni "use server" ni "use client").

type NatureCompte = "actif" | "passif" | "charge" | "produit";

type PosteBilan =
  | "fonds_commercial"
  | "immobilisations_corporelles"
  | "stocks"
  | "creances_tiers_payant"
  | "creances_fiscales"
  | "disponibilites"
  | "capital"
  | "reserves_report"
  | "resultat"
  | "emprunts"
  | "concours_bancaires"
  | "fournisseurs"
  | "dettes_fiscales_sociales"
  | "comptes_courants";

/** Postes de bilan, plus ceux créés par le reclassement des soldes anormaux. */
export type PosteAffiche = PosteBilan | "autres_creances" | "autres_dettes" | "resultat_en_cours";

export type Compte = {
  numero: string;
  libelle: string;
  nature: NatureCompte;
  /** Poste de bilan des comptes d'actif et de passif. */
  poste?: PosteBilan;
};

export type CompteVente = "7061" | "7062" | "7071" | "7072" | "7073";
export type CompteAchat = "6071" | "6072" | "6073";

export const PLAN_COMPTABLE: readonly Compte[] = [
  // Classe 1 : capitaux
  { numero: "101", libelle: "Capital", nature: "passif", poste: "capital" },
  { numero: "110", libelle: "Report à nouveau", nature: "passif", poste: "reserves_report" },
  { numero: "120", libelle: "Résultat de l'exercice", nature: "passif", poste: "resultat" },
  { numero: "164", libelle: "Emprunts auprès des établissements de crédit", nature: "passif", poste: "emprunts" },
  // Classe 2 : immobilisations
  { numero: "207", libelle: "Fonds commercial", nature: "actif", poste: "fonds_commercial" },
  { numero: "215", libelle: "Installations techniques, matériel et outillage", nature: "actif", poste: "immobilisations_corporelles" },
  { numero: "218", libelle: "Autres immobilisations corporelles", nature: "actif", poste: "immobilisations_corporelles" },
  { numero: "2815", libelle: "Amortissements du matériel et de l'outillage", nature: "actif", poste: "immobilisations_corporelles" },
  { numero: "2818", libelle: "Amortissements des autres immobilisations corporelles", nature: "actif", poste: "immobilisations_corporelles" },
  // Classe 3 : stocks
  { numero: "37", libelle: "Stocks de marchandises", nature: "actif", poste: "stocks" },
  { numero: "397", libelle: "Dépréciation des stocks de marchandises", nature: "actif", poste: "stocks" },
  // Classe 4 : tiers
  { numero: "401", libelle: "Fournisseurs", nature: "passif", poste: "fournisseurs" },
  { numero: "4111", libelle: "Assurance maladie obligatoire (tiers payant)", nature: "actif", poste: "creances_tiers_payant" },
  { numero: "4112", libelle: "Organismes complémentaires (tiers payant)", nature: "actif", poste: "creances_tiers_payant" },
  { numero: "421", libelle: "Personnel, rémunérations dues", nature: "passif", poste: "dettes_fiscales_sociales" },
  { numero: "431", libelle: "Sécurité sociale et organismes sociaux", nature: "passif", poste: "dettes_fiscales_sociales" },
  { numero: "444", libelle: "État, impôt sur les bénéfices", nature: "passif", poste: "dettes_fiscales_sociales" },
  { numero: "44551", libelle: "TVA à décaisser", nature: "passif", poste: "dettes_fiscales_sociales" },
  { numero: "44562", libelle: "TVA déductible sur immobilisations", nature: "actif", poste: "creances_fiscales" },
  { numero: "44566", libelle: "TVA déductible sur autres biens et services", nature: "actif", poste: "creances_fiscales" },
  { numero: "44567", libelle: "Crédit de TVA à reporter", nature: "actif", poste: "creances_fiscales" },
  { numero: "44571", libelle: "TVA collectée", nature: "passif", poste: "dettes_fiscales_sociales" },
  { numero: "455", libelle: "Associés, comptes courants", nature: "passif", poste: "comptes_courants" },
  // Classe 5 : financier
  { numero: "512", libelle: "Banque", nature: "actif", poste: "disponibilites" },
  // Classe 6 : charges
  { numero: "606", libelle: "Achats non stockés de matières et fournitures", nature: "charge" },
  { numero: "6037", libelle: "Variation des stocks de marchandises", nature: "charge" },
  { numero: "6071", libelle: "Achats de médicaments remboursables", nature: "charge" },
  { numero: "6072", libelle: "Achats de médicaments non remboursables", nature: "charge" },
  { numero: "6073", libelle: "Achats de parapharmacie et de dispositifs médicaux", nature: "charge" },
  { numero: "609", libelle: "Rabais, remises et ristournes obtenus sur achats", nature: "charge" },
  { numero: "613", libelle: "Locations", nature: "charge" },
  { numero: "615", libelle: "Entretien et réparations", nature: "charge" },
  { numero: "616", libelle: "Primes d'assurance", nature: "charge" },
  { numero: "622", libelle: "Rémunérations d'intermédiaires et honoraires", nature: "charge" },
  { numero: "626", libelle: "Frais postaux et de télécommunications", nature: "charge" },
  { numero: "635", libelle: "Autres impôts, taxes et versements assimilés", nature: "charge" },
  { numero: "641", libelle: "Rémunérations du personnel", nature: "charge" },
  { numero: "644", libelle: "Rémunération du travail de l'exploitant", nature: "charge" },
  { numero: "645", libelle: "Charges de sécurité sociale et de prévoyance", nature: "charge" },
  { numero: "646", libelle: "Cotisations sociales personnelles de l'exploitant", nature: "charge" },
  { numero: "661", libelle: "Charges d'intérêts", nature: "charge" },
  { numero: "681", libelle: "Dotations aux amortissements", nature: "charge" },
  { numero: "695", libelle: "Impôts sur les bénéfices", nature: "charge" },
  // Classe 7 : produits
  { numero: "7061", libelle: "Honoraires de dispensation", nature: "produit" },
  { numero: "7062", libelle: "Autres prestations (vaccination, tests, entretiens)", nature: "produit" },
  { numero: "7071", libelle: "Ventes de médicaments remboursables", nature: "produit" },
  { numero: "7072", libelle: "Ventes de médicaments non remboursables", nature: "produit" },
  { numero: "7073", libelle: "Ventes de parapharmacie, dispositifs médicaux et autres", nature: "produit" },
];

const PAR_NUMERO: ReadonlyMap<string, Compte> = new Map(PLAN_COMPTABLE.map((c) => [c.numero, c]));

export function compteParNumero(numero: string): Compte | undefined {
  return PAR_NUMERO.get(numero);
}

export const LIBELLES_POSTES: Record<PosteAffiche, string> = {
  fonds_commercial: "Fonds commercial",
  immobilisations_corporelles: "Immobilisations corporelles nettes",
  stocks: "Stocks de marchandises",
  creances_tiers_payant: "Créances sur le tiers payant",
  creances_fiscales: "TVA déductible et crédits de TVA",
  disponibilites: "Disponibilités",
  autres_creances: "Autres créances",
  capital: "Capital",
  reserves_report: "Report à nouveau",
  // Compte 120 : résultat des exercices déjà clos. Le résultat de l'exercice en cours (produits − charges non soldés) est un poste à part.
  resultat: "Résultat des exercices clos",
  resultat_en_cours: "Résultat de l'exercice en cours",
  emprunts: "Emprunts bancaires",
  concours_bancaires: "Concours bancaires",
  fournisseurs: "Fournisseurs",
  dettes_fiscales_sociales: "Dettes fiscales et sociales",
  comptes_courants: "Comptes courants d'associés",
  autres_dettes: "Autres dettes",
};

export const ORDRE_ACTIF: readonly PosteAffiche[] = [
  "fonds_commercial",
  "immobilisations_corporelles",
  "stocks",
  "creances_tiers_payant",
  "creances_fiscales",
  "autres_creances",
  "disponibilites",
];

export const ORDRE_PASSIF: readonly PosteAffiche[] = [
  "capital",
  "reserves_report",
  "resultat",
  "resultat_en_cours",
  "emprunts",
  "concours_bancaires",
  "fournisseurs",
  "dettes_fiscales_sociales",
  "comptes_courants",
  "autres_dettes",
];
