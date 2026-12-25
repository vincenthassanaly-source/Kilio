// Boucle hebdomadaire du moteur : `avancerSemaine` joue une semaine de l'officine
// (demande, ventes, achats, tiers payant, règlements, clôtures mensuelle et
// annuelle) et renvoie le nouvel état, les pièces comptables et le rapport.
// Pure et déterministe : même état, mêmes réglages = même résultat. Aucune lecture
// d'horloge ni de base. Ne modifie pas l'état reçu.

import { appliquerTaux, arrondir, repartir, type Centimes } from "../argent";
import { flux } from "../alea";
import {
  estFinDExercice,
  estJourOuvre,
  finsDeMoisDansLaSemaine,
  joursDeLaSemaine,
  lundiDeSemaineDeJeu,
  type DateISO,
} from "../calendrier";
import {
  ecritureAchats,
  ecritureAmortissement,
  ecritureCharge,
  ecritureCloture,
  ecritureEcheanceEmprunt,
  ecritureImpotSocietes,
  ecritureLiquidationTva,
  ecriturePaie,
  ecritureReglement,
  ecritureRegularisationRemise,
  ecritureRemunerationExploitant,
  ecritureVariationStock,
  ecritureVentes,
  type LigneAchat,
  type LigneVente,
  type Piece,
} from "../compta/ecritures";
import { cotisationsTitulaire } from "../regles/cotisations";
import { impotSurLesSocietes } from "../regles/impots";
import { honoraireHt, tauxTva } from "../regles/marge";
import { reformesDeLaSemaine } from "../regles/reformes";
import { echeancier } from "../scenarios/pret";
import { appliquerPiece, type Echeance, type EtatOfficine } from "./etat";
import { BOITES_PAR_ORDONNANCE } from "./marche";
import { bilanAnnuel, cumulerTropPercu } from "./fournisseurs";
import { conditionsEffectives, coutBoite, prixVenteHt, remiseBoite, CONDITIONS_DEFAUT, type Conditions, type SegmentRemboursable } from "./prix";
import { indiceSaisonnier } from "./saison";

const SEMAINES_PAR_AN = 365 / 7;
const JOURS_OUVRES_MOYENS = 5.81;
const BRUIT_COMMUN = 0.035;
const BRUIT_SEGMENT = 0.03;
/**
 * Clients de la vente libre selon le prix (hypothèse de jeu N, sans source : `docs/officine/etat-v1.md`). Jusqu'au prix de
 * référence, l'élasticité est constante. Au-delà, les départs s'accélèrent avec le carré de l'écart : sans cela, monter
 * rapporterait toujours plus. La marge a donc un sommet, un peu au-dessus de la référence, puis elle baisse.
 */
const ELASTICITE_PRIX = 1.5;
const DEPARTS_AU_DELA_DE_LA_REFERENCE = 6;
/** Poids des jours de la semaine (lundi à dimanche) dans le chiffre d'affaires. */
const POIDS_JOURS = [1.12, 1, 1, 0.98, 1.08, 0.9, 0];
const PART_AMO = 0.62;
const PART_AMC = 0.28;
const PROBABILITE_REJET = 0.04;
const TAUX_SALARIAL = 0.22;
const TAUX_PATRONAL = 0.4;
const REMUNERATION_EXPLOITANT_PART_CA = 0.0241;
const ASSIETTE_SOCIALE_SUR_REMUNERATION = 1.7;
const DOTATIONS_PART_CA = 0.0099;
const DEMARQUE_MENSUELLE = 0.003;
const REPARTITION_CHARGES_EXTERNES: Record<string, number> = { "606": 0.55, "622": 0.25, "616": 0.2 };
const SEGMENTS_REMBOURSABLES: SegmentRemboursable[] = ["generiques", "standard", "chers"];

export type RapportSemaine = {
  semaine: number;
  debut: DateISO;
  fin: DateISO;
  joursOuvres: number;
  /** Ventes HT par famille ; « honoraires » et « prestations » sont des produits de services. */
  ventes: Record<SegmentRemboursable | "otc" | "para" | "honoraires" | "prestations", Centimes>;
  chiffreAffaires: Centimes;
  boites: number;
  ordonnances: number;
  coutMarchandises: Centimes;
  margeCommerciale: Centimes;
  margeBruteGlobale: Centimes;
  achats: Centimes;
  joursDeStock: number;
  tauxDeService: number;
  tresorerie: Centimes;
  creancesTiersPayant: Centimes;
  dettesFournisseurs: Centimes;
  parJour: { date: DateISO; chiffreAffaires: Centimes }[];
  reformes: { id: string; titre: string; resume: string }[];
  alertes: string[];
  nombrePieces: number;
};

export type ResultatSemaine = { etat: EtatOfficine; pieces: Piece[]; rapport: RapportSemaine };

const moyenne = (valeurs: readonly number[]) => valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
const borner = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Boîtes de vente libre vendues à ce prix, rapportées à celles vendues au prix de référence (1 = autant). */
export function volumeVenteLibre(coefficient: number): number {
  const ecart = Math.max(0, coefficient - 1);
  return Math.pow(coefficient, -ELASTICITE_PRIX) * Math.exp(-DEPARTS_AU_DELA_DE_LA_REFERENCE * ecart * ecart);
}

export function avancerSemaine(etatEntree: EtatOfficine): ResultatSemaine {
  const etat = structuredClone(etatEntree);
  const { graine, semaine, profil, marche, decisions } = etat;
  const lundi = lundiDeSemaineDeJeu(etat.dateDebut, semaine);
  const jours = joursDeLaSemaine(lundi);
  const ouvres = jours.filter(estJourOuvre);
  const dateOp = ouvres.length > 0 ? ouvres[ouvres.length - 1] : lundi;
  // Semaine à cheval sur deux exercices (31 décembre en semaine) : chaque opération est datée dans son exercice,
  // au prorata des jours ouvrés de part et d'autre. La part de l'exercice qui se termine est passée avant la
  // clôture (datée de son dernier jour ouvré), celle du nouvel exercice après (datée du dernier jour ouvré de la semaine).
  const finExercice = jours.find(estFinDExercice);
  const ouvresAvant = finExercice ? ouvres.filter((j) => j <= finExercice) : ouvres;
  const aCheval = ouvresAvant.length > 0 && ouvresAvant.length < ouvres.length;
  const dateAvant = aCheval ? ouvresAvant[ouvresAvant.length - 1] : dateOp;
  const poidsDuJour = (j: DateISO) => POIDS_JOURS[jours.indexOf(j)];
  const prorata = [ouvresAvant.reduce((s, j) => s + poidsDuJour(j), 0), ouvres.filter((j) => !ouvresAvant.includes(j)).reduce((s, j) => s + poidsDuJour(j), 0)];
  /** Montant découpé entre l'exercice qui se termine et le suivant (tout dans le premier hors semaine à cheval). */
  const decouper = (montant: Centimes): [Centimes, Centimes] => (aCheval ? (repartir(montant, prorata) as [Centimes, Centimes]) : [montant, 0]);

  const pieces: Piece[] = [];
  /** Pièces du nouvel exercice, passées après la clôture de l'ancien. */
  const apresCloture: Piece[] = [];
  const alertes: string[] = [];
  const solde = (compte: string) => etat.soldes[compte] ?? 0;
  const ajouter = (piece: Piece | null) => {
    if (!piece) return;
    pieces.push(piece);
    appliquerPiece(etat.soldes, piece);
  };
  let compteur = 0;
  const id = (type: string) => `S${semaine}-${type}-${++compteur}`;

  // 1. Échéances arrivées : encaissements du tiers payant, règlements fournisseurs et organismes.
  const regler = (liste: Echeance[], sens: "encaissement" | "decaissement"): Echeance[] => {
    const parCompte = new Map<string, Centimes>();
    for (const e of liste.filter((x) => x.semaine <= semaine)) parCompte.set(e.compte, (parCompte.get(e.compte) ?? 0) + e.montant);
    for (const [compte, montant] of parCompte) {
      if (montant > 0) ajouter(ecritureReglement({ id: id("REG"), date: dateAvant, compte, montant, sens }));
    }
    return liste.filter((x) => x.semaine > semaine);
  };
  etat.encaissements = regler(etat.encaissements, "encaissement");
  etat.decaissements = regler(etat.decaissements, "decaissement");

  // 2. Demande de la semaine.
  const alea = flux(graine, semaine, "demande");
  const choc = Math.exp(alea.normale(0, BRUIT_COMMUN));
  const coutMoyen = moyenne(etat.coutsRecents);
  const joursDeStock = etat.stockCout / (coutMoyen / 7);
  const tauxDeService = borner(1 - 0.005 - 0.004 * Math.max(0, 40 - joursDeStock), 0.8, 0.995);
  const facteurJours = ouvres.length / JOURS_OUVRES_MOYENS;
  const attendu = (annuel: Centimes, segment: Parameters<typeof indiceSaisonnier>[0]) =>
    (annuel / SEMAINES_PAR_AN) * indiceSaisonnier(segment, lundi) * facteurJours * choc * Math.exp(alea.normale(0, BRUIT_SEGMENT));

  // 3. Ventes et coût d'achat des marchandises vendues.
  const conditions: Conditions = conditionsEffectives(
    { remiseGeneriques: decisions.remiseGeneriques, remiseAutres: CONDITIONS_DEFAUT.remiseAutres, partDirectGeneriques: decisions.partDirectGeneriques },
    dateOp,
  );
  const ventes = { generiques: 0, standard: 0, chers: 0, otc: 0, para: 0, honoraires: 0, prestations: 0 };
  let boites = 0;
  let coutRemboursables = 0;
  let remisesRemboursables = 0;
  for (const segment of SEGMENTS_REMBOURSABLES) {
    const m = marche.remboursables[segment];
    const ht = arrondir(attendu(m.ventesAnnuelles, segment) * tauxDeService);
    const nb = ht / prixVenteHt(m.pfht, dateOp);
    ventes[segment] = ht;
    boites += nb;
    coutRemboursables += nb * coutBoite(segment, m.pfht, dateOp, conditions);
    remisesRemboursables += nb * remiseBoite(segment, m.pfht, dateOp, conditions);
    // Engagements de volume non tenus cette semaine : la remise perçue en trop s'accumule jusqu'au bilan annuel.
    if (segment === "generiques") cumulerTropPercu(etat, nb * m.pfht, dateOp);
  }

  const coefficient = decisions.coefficientPrixNonRemboursable;
  const margeLibre = 1 - (1 - marche.tauxMargeNonRemboursable) / coefficient;
  const venteLibre = (annuel: Centimes, segment: "otc" | "para") =>
    arrondir(attendu(annuel, segment) * tauxDeService * coefficient * volumeVenteLibre(coefficient));
  ventes.otc = venteLibre(marche.otcAnnuel, "otc");
  ventes.para = venteLibre(marche.paraAnnuel, "para");
  const coutOtc = ventes.otc * (1 - margeLibre);
  const coutPara = ventes.para * (1 - margeLibre);

  const ordonnances = boites / BOITES_PAR_ORDONNANCE;
  ventes.honoraires = arrondir(boites * honoraireHt("HB", dateOp) + ordonnances * marche.honoraireOrdonnanceMoyen);
  ventes.prestations = arrondir(attendu(marche.prestationsAnnuelles, "prestations"));

  const ventesRemboursables = ventes.generiques + ventes.standard + ventes.chers;
  const coutMarchandises = arrondir(coutRemboursables + coutOtc + coutPara);
  const chiffreAffaires = ventesRemboursables + ventes.otc + ventes.para + ventes.honoraires + ventes.prestations;

  const lignesVente: LigneVente[] = [
    { compte: "7071", ht: ventesRemboursables, categorieTva: "remboursable" },
    { compte: "7072", ht: ventes.otc, categorieTva: "non_remboursable_amm" },
    { compte: "7073", ht: ventes.para, categorieTva: "parapharmacie" },
    { compte: "7061", ht: ventes.honoraires, categorieTva: "honoraires" },
    { compte: "7062", ht: ventes.prestations, categorieTva: null },
  ];
  let tiersPayantAmo = 0;
  let tiersPayantAmc = 0;
  const ventesDatees = (lignes: LigneVente[], date: DateISO): Piece => {
    const ht = (compte: string) => lignes.find((l) => l.compte === compte)?.ht ?? 0;
    const ttc = (montant: Centimes, categorie: "remboursable" | "honoraires") => montant + appliquerTaux(montant, tauxTva(categorie, date));
    const ttcRembourse = ttc(ht("7071"), "remboursable") + ttc(ht("7061"), "honoraires");
    const amo = arrondir(ttcRembourse * PART_AMO);
    const amc = arrondir(ttcRembourse * PART_AMC);
    tiersPayantAmo += amo;
    tiersPayantAmc += amc;
    return ecritureVentes({ id: id("VE"), date, lignes, tiersPayantAmo: amo, tiersPayantAmc: amc });
  };
  if (aCheval) {
    const coupees = lignesVente.map((l) => ({ l, parts: decouper(l.ht) }));
    ajouter(ventesDatees(coupees.map(({ l, parts }) => ({ ...l, ht: parts[0] })), dateAvant));
    apresCloture.push(ventesDatees(coupees.map(({ l, parts }) => ({ ...l, ht: parts[1] })), dateOp));
  } else {
    ajouter(ventesDatees(lignesVente, dateOp));
  }

  const rejet = alea.bernoulli(PROBABILITE_REJET);
  etat.encaissements.push({ semaine: semaine + 1, compte: "4111", montant: tiersPayantAmo });
  etat.encaissements.push({ semaine: semaine + (rejet ? 6 : 1), compte: "4112", montant: tiersPayantAmc });
  if (rejet) alertes.push("Rejet de factures par les complémentaires santé : leur paiement est différé de cinq semaines.");

  // 4. Achats : on rachète ce qui a été vendu et on rapproche le stock de sa cible.
  const cibleStock = (decisions.joursStockCible * coutMoyen) / 7;
  const achats = coutMarchandises > 0 ? Math.max(0, arrondir(coutMarchandises + (cibleStock - etat.stockCout) / 4)) : 0;
  if (achats > 0) {
    const f = achats / coutMarchandises;
    const ligne = (compte: LigneAchat["compte"], net: number, remise: number, categorieTva: LigneAchat["categorieTva"]): LigneAchat => ({
      compte,
      htBrut: arrondir((net + remise) * f),
      remiseHt: arrondir(remise * f),
      categorieTva,
    });
    const lignes = [
      ligne("6071", coutRemboursables, remisesRemboursables, "remboursable"),
      ligne("6072", coutOtc, 0, "non_remboursable_amm"),
      ligne("6073", coutPara, 0, "parapharmacie"),
    ];
    const dettes: Piece[] = [];
    if (aCheval) {
      const coupees = lignes.map((l) => ({ l, brut: decouper(l.htBrut), remise: decouper(l.remiseHt) }));
      const avant = ecritureAchats({ id: id("AC"), date: dateAvant, lignes: coupees.map(({ l, brut, remise }) => ({ ...l, htBrut: brut[0], remiseHt: remise[0] })) });
      const apres = ecritureAchats({ id: id("AC"), date: dateOp, lignes: coupees.map(({ l, brut, remise }) => ({ ...l, htBrut: brut[1], remiseHt: remise[1] })) });
      ajouter(avant);
      apresCloture.push(apres);
      dettes.push(avant, apres);
    } else {
      const piece = ecritureAchats({ id: id("AC"), date: dateOp, lignes });
      ajouter(piece);
      dettes.push(piece);
    }
    const dette = dettes.reduce((s, p) => s + (p.lignes.find((l) => l.compte === "401")?.credit ?? 0), 0);
    const [precoce, tardif] = repartir(dette, [40, 60]);
    etat.decaissements.push({ semaine: semaine + 5, compte: "401", montant: precoce }, { semaine: semaine + 6, compte: "401", montant: tardif });
  }
  // Stock : la part de la semaine qui revient au nouvel exercice n'entre qu'après l'inventaire du 31 décembre.
  const [achatsAvant, achatsApres] = decouper(achats);
  const [coutAvant, coutApres] = decouper(coutMarchandises);
  etat.stockCout += achatsAvant - coutAvant;
  etat.coutsRecents = [...etat.coutsRecents.slice(1), coutMarchandises];

  // 4 bis. Bilan annuel des engagements de volume (dernière semaine de chaque année de jeu), avant les clôtures :
  // la remise perçue en trop est refacturée dans l'exercice où elle a été obtenue.
  const bilan = semaine % 52 === 51 ? bilanAnnuel(etat, dateAvant) : { alertes: [], regularisations: [] };
  for (const r of bilan.regularisations) {
    const piece = ecritureRegularisationRemise({
      id: id("RGL"),
      date: dateAvant,
      libelle: `Régularisation de remise : ${r.nom}`,
      montantHt: r.montant,
      categorieTva: "remboursable",
    });
    ajouter(piece);
    etat.decaissements.push({ semaine: semaine + 5, compte: "401", montant: piece.lignes.find((l) => l.compte === "401")?.credit ?? 0 });
  }

  // 5. Clôture mensuelle (et annuelle) si la semaine contient une fin de mois.
  for (const dateFin of finsDeMoisDansLaSemaine(lundi)) {
    const mensuel = (annuel: Centimes) => arrondir(annuel / 12);
    const charge = (compte: string, annuel: Centimes, categorieTva: Parameters<typeof ecritureCharge>[0]["categorieTva"], libelle?: string) =>
      ajouter(ecritureCharge({ id: id("CH"), date: dateFin, compte, libelle, ht: mensuel(annuel), categorieTva, reglement: "banque" }));

    charge("613", profil.loyer, null, "Loyer");
    const autresCharges = profil.chargesExternes - profil.loyer;
    for (const [compte, part] of Object.entries(REPARTITION_CHARGES_EXTERNES)) {
      charge(compte, arrondir(autresCharges * part), compte === "616" ? null : "parapharmacie");
    }
    charge("635", profil.impotsTaxes, null, "Impôts et taxes");

    const brut = mensuel(arrondir(profil.fraisPersonnel / (1 + TAUX_PATRONAL)));
    const chargesSalariales = arrondir(brut * TAUX_SALARIAL);
    const chargesPatronales = arrondir(brut * TAUX_PATRONAL);
    ajouter(ecriturePaie({ id: id("PAIE"), date: dateFin, brut, chargesSalariales, chargesPatronales }));

    const remuneration = mensuel(arrondir(etat.chiffreAffaires * REMUNERATION_EXPLOITANT_PART_CA));
    const cotisations = mensuel(cotisationsTitulaire(arrondir(remuneration * 12 * ASSIETTE_SOCIALE_SUR_REMUNERATION), dateFin).total);
    ajouter(ecritureRemunerationExploitant({ id: id("EXP"), date: dateFin, remuneration, cotisations }));

    const salairesDus = -solde("421");
    if (salairesDus > 0) ajouter(ecritureReglement({ id: id("REG"), date: dateFin, compte: "421", montant: salairesDus, sens: "decaissement" }));
    etat.decaissements.push({ semaine: semaine + 3, compte: "431", montant: chargesSalariales + chargesPatronales + cotisations });

    ajouter(ecritureAmortissement({ id: id("AMO"), date: dateFin, dotation: mensuel(arrondir(etat.chiffreAffaires * DOTATIONS_PART_CA)), compteAmortissement: "2815" }));

    const echeance = echeancier(etat.pret).find((l) => l.date === dateFin);
    if (echeance) ajouter(ecritureEcheanceEmprunt({ id: id("EMP"), date: dateFin, capital: echeance.capital, interets: echeance.interets }));

    etat.stockCout -= arrondir(etat.stockCout * DEMARQUE_MENSUELLE);
    ajouter(ecritureVariationStock({ id: id("STK"), date: dateFin, stockInitial: solde("37"), stockFinal: etat.stockCout }));

    ajouter(
      ecritureLiquidationTva({
        id: id("TVA"),
        date: dateFin,
        collectee: -solde("44571"),
        deductibleBiensServices: solde("44566"),
        deductibleImmobilisations: solde("44562"),
        creditAnterieur: solde("44567"),
      }),
    );
    const tvaADecaisser = -solde("44551");
    if (tvaADecaisser > 0) etat.decaissements.push({ semaine: semaine + 3, compte: "44551", montant: tvaADecaisser });

    if (estFinDExercice(dateFin)) {
      const resultatAvantImpot = -Object.entries(etat.soldes).reduce((s, [compte, net]) => (/^[67]/.test(compte) ? s + net : s), 0);
      const impot = impotSurLesSocietes(resultatAvantImpot, dateFin);
      if (impot > 0) {
        ajouter(ecritureImpotSocietes({ id: id("IS"), date: dateFin, impot }));
        etat.decaissements.push({ semaine: semaine + 12, compte: "444", montant: impot });
      }
      ajouter(ecritureCloture({ id: id("CLO"), date: dateFin, soldes: new Map(Object.entries(etat.soldes)) }));
    }
  }

  // Part de la semaine qui revient au nouvel exercice (semaine à cheval sur le 31 décembre).
  for (const piece of apresCloture) ajouter(piece);
  etat.stockCout += achatsApres - coutApres;

  // 6. Rapport.
  const reformes = reformesDeLaSemaine(lundi).map(({ id: idReforme, titre, resume }) => ({ id: idReforme, titre, resume }));
  for (const r of reformes) alertes.push(`Réforme en vigueur : ${r.titre}.`);
  alertes.push(...bilan.alertes);
  if (solde("512") < 0) alertes.push("Découvert bancaire : la trésorerie est négative.");
  if (joursDeStock < 30) alertes.push("Stock bas : le taux de service baisse, des ventes sont perdues.");
  if (joursDeStock > 70) alertes.push("Stock élevé : de la trésorerie est immobilisée.");

  const poids = ouvres.length > 0 ? jours.map((j, i) => (estJourOuvre(j) ? POIDS_JOURS[i] : 0)) : [1, 0, 0, 0, 0, 0, 0];
  const partsParJour = repartir(chiffreAffaires, poids);
  const margeCommerciale = ventesRemboursables + ventes.otc + ventes.para - coutMarchandises;

  etat.semaine = semaine + 1;
  return {
    etat,
    pieces,
    rapport: {
      semaine,
      debut: lundi,
      fin: jours[6],
      joursOuvres: ouvres.length,
      ventes,
      chiffreAffaires,
      boites,
      ordonnances,
      coutMarchandises,
      margeCommerciale,
      margeBruteGlobale: margeCommerciale + ventes.honoraires + ventes.prestations,
      achats,
      joursDeStock,
      tauxDeService,
      tresorerie: solde("512"),
      creancesTiersPayant: solde("4111") + solde("4112"),
      dettesFournisseurs: -solde("401"),
      parJour: jours.map((date, i) => ({ date, chiffreAffaires: partsParJour[i] })),
      reformes,
      alertes,
      nombrePieces: pieces.length,
    },
  };
}

/** Joue plusieurs semaines d'affilée (essais, calibrage, reprise après un retour en arrière). */
export function simulerSemaines(etat: EtatOfficine, nombre: number): { etat: EtatOfficine; pieces: Piece[]; rapports: RapportSemaine[] } {
  let courant = etat;
  const pieces: Piece[] = [];
  const rapports: RapportSemaine[] = [];
  for (let i = 0; i < nombre; i++) {
    const r = avancerSemaine(courant);
    courant = r.etat;
    pieces.push(...r.pieces);
    rapports.push(r.rapport);
  }
  return { etat: courant, pieces, rapports };
}
