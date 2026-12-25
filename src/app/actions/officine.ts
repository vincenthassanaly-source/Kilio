"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { lundiDeSemaineDeJeu } from "@/lib/officine/calendrier";
import { balance, bilan, compteDeResultat, ratiosSurCa, tresorerie } from "@/lib/officine/compta/etats";
import { exercices, piecesDeLExercice, piecesJusquaLaFin } from "@/lib/officine/compta/exercices";
import { PIECES_JOURNAL, dernieresPieces } from "@/lib/officine/compta/presentation";
import type { AccueilOfficine, ComptabiliteDto, PartieDetail, PartieResume, PointHistorique } from "@/lib/officine/dto";
import { GRAINE_MAX, MESSAGE_GRAINE, periodeDeJeu } from "@/lib/officine/format";
import { creerEtatInitial, LIMITES_DECISIONS, validerDecisions, type Decisions, type EtatOfficine } from "@/lib/officine/moteur/etat";
import {
  accepter as accepterProposition,
  LABORATOIRES,
  proposer as proposerAuLabo,
  prochaineNegociation,
  type ResultatNegociation,
} from "@/lib/officine/moteur/fournisseurs";
import { missionJouable, MISSIONS, nomDeMission, trouverMission } from "@/lib/officine/missions/definitions";
import { evaluerMission, pointDuRapport, type PointMission } from "@/lib/officine/missions/evaluation";
import { lireMarque, progression, type PartieDeMission } from "@/lib/officine/missions/progression";
import { preparerMission } from "@/lib/officine/missions/scenario";
import { avancerSemaine, type RapportSemaine } from "@/lib/officine/moteur/semaine";
import { lignesPourBase, lireEtat, piecesDepuisLignes, type LigneEcritureBase } from "@/lib/officine/persistance";
import { genererOfficine, pieceOuvertureReprise } from "@/lib/officine/scenarios/reprise";
import { TYPOLOGIES_ORDRE, type Typologie } from "@/lib/officine/scenarios/typologies";
import { fluxDeTresorerie } from "@/lib/officine/tresorerie";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/pagination";
import type { Json } from "@/lib/supabase/types";
import { estUuid } from "@/lib/uuid";

// Module Officine (tables officine_*, fonctions SQL officine_creer_partie,
// officine_avancer_semaine, officine_revenir_semaine et officine_forker_partie :
// scripts/migration-officine-parties-2026-11-29.sql). Le moteur tourne ici, côté
// serveur ; la base ne fait que garder l'état, les rapports et le journal
// comptable, et refuser une semaine rejouée ou une pièce déséquilibrée.

const DATE_DEBUT_PAR_DEFAUT = "2027-01-04";
const NOMBRE_MAX_SEMAINES = 13;
const LONGUEUR_MAX_NOM = 60;
const PIECES_JOURNAL_MAX = 2000;
const CHAMPS_PARTIE = "id, nom, typologie, semaine, date_debut, parent_id, updated_at";
// Un an d'historique : seulement les champs tracés, extraits par Postgres (un rapport complet pèse sept fois plus).
const CHAMPS_HISTORIQUE =
  "semaine, debut:rapport->debut, chiffreAffaires:rapport->chiffreAffaires, margeBruteGlobale:rapport->margeBruteGlobale, tresorerie:rapport->tresorerie, alertes:rapport->alertes, joursOuvres:rapport->joursOuvres, tauxDeService:rapport->tauxDeService";

type Supabase = ReturnType<typeof createAdminClient>;
type LignePartie = {
  id: string;
  nom: string;
  typologie: string;
  semaine: number;
  date_debut: string;
  parent_id: string | null;
  updated_at: string;
};

function revalider(partieId?: string) {
  revalidatePath("/officine");
  if (partieId) revalidatePath(`/officine/${partieId}`);
}

function versResume(ligne: LignePartie): PartieResume {
  return {
    id: ligne.id,
    nom: ligne.nom,
    typologie: ligne.typologie as Typologie,
    semaine: ligne.semaine,
    dateDebut: ligne.date_debut,
    dateJeu: lundiDeSemaineDeJeu(ligne.date_debut, ligne.semaine),
    parentId: ligne.parent_id,
    majLe: ligne.updated_at,
  };
}

function nomValide(nom: unknown): string | null {
  if (typeof nom !== "string") return null;
  const net = nom.trim();
  return net.length > 0 && net.length <= LONGUEUR_MAX_NOM ? net : null;
}

/** Exécute une action en transformant toute exception inattendue en échec lisible (jamais d'écran d'erreur global). */
async function proteger<T>(nom: string, message: string, corps: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await corps();
  } catch (erreur) {
    console.error(`${nom}:`, erreur instanceof Error ? erreur.message : erreur);
    return fail(message);
  }
}

async function lirePartieEtEtat(supabase: Supabase, partieId: string): Promise<{ partie: LignePartie; etat: EtatOfficine } | string> {
  const { data: partie, error } = await supabase.from("officine_parties").select(CHAMPS_PARTIE).eq("id", partieId).maybeSingle();
  if (error) return "Impossible de charger la partie. Réessaie.";
  if (!partie) return "Partie introuvable.";
  const { data: ligne, error: erreurEtat } = await supabase
    .from("officine_etats")
    .select("etat")
    .eq("partie_id", partieId)
    .eq("semaine", partie.semaine)
    .maybeSingle();
  if (erreurEtat || !ligne) return "L'état de la partie est introuvable.";
  let etat: EtatOfficine;
  try {
    etat = lireEtat(ligne.etat);
  } catch (erreur) {
    // État stocké illisible (format inattendu) : message clair plutôt qu'un échec générique.
    console.error("lirePartieEtEtat:", erreur instanceof Error ? erreur.message : erreur);
    return "L'état de la partie est illisible. Elle ne peut pas être ouverte.";
  }
  if (etat.semaine !== partie.semaine) return "L'état de la partie est incohérent.";
  return { partie, etat };
}

/**
 * Parties de mission enregistrées, avec leur verdict. Une partie de mission se reconnaît à la marque de son état de départ
 * (semaine 0) ; le verdict est dans son état courant. Rien n'est stocké à part : la progression s'en déduit.
 */
async function lirePartiesDeMission(supabase: Supabase, parties: readonly LignePartie[]): Promise<PartieDeMission[]> {
  const { data: marquees, error } = await supabase
    .from("officine_etats")
    .select("partie_id, mission:etat->mission")
    .eq("semaine", 0)
    .not("etat->mission", "is", null);
  if (error) throw new Error(error.message);
  const ids = new Set((marquees ?? []).filter((m) => lireMarque(m.mission)).map((m) => m.partie_id));
  const deMission = parties.filter((p) => ids.has(p.id));
  if (deMission.length === 0) return [];
  // Quelques parties d'une dizaine de semaines : loin de la limite de 1 000 lignes par lecture.
  const { data: etats, error: erreurEtats } = await supabase
    .from("officine_etats")
    .select("partie_id, semaine, mission:etat->mission")
    .in("partie_id", deMission.map((p) => p.id));
  if (erreurEtats) throw new Error(erreurEtats.message);
  return deMission.flatMap((p) => {
    const siens = (etats ?? []).filter((e) => e.partie_id === p.id);
    const mission = lireMarque((siens.find((e) => e.semaine === p.semaine) ?? siens.find((e) => e.semaine === 0))?.mission);
    return mission ? [{ id: p.id, semaine: p.semaine, majLe: p.updated_at, mission }] : [];
  });
}

/** Lit toutes les parties et sépare celles des missions ; lève si une lecture échoue (sans la marque, une mission passerait pour une partie libre). */
async function lireToutesLesParties(supabase: Supabase): Promise<{ libres: LignePartie[]; missions: PartieDeMission[] }> {
  const { data, error } = await supabase.from("officine_parties").select(CHAMPS_PARTIE).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const missions = await lirePartiesDeMission(supabase, data ?? []);
  const ids = new Set(missions.map((m) => m.id));
  return { libres: (data ?? []).filter((p) => !ids.has(p.id)), missions };
}

/** Accueil du module : la progression dans les missions, et les parties libres (celles des missions n'y figurent pas). */
export async function chargerAccueil(): Promise<ActionResult<AccueilOfficine>> {
  return proteger("chargerAccueil", "Impossible de charger les parties. Réessaie.", async () => {
    const { libres, missions } = await lireToutesLesParties(createAdminClient());
    return ok({ missions: progression(missions), parties: libres.map(versResume) });
  });
}

/**
 * Ouvre une mission : reprend la tentative en cours s'il y en a une, sinon en crée une. `recommencer` repart toujours du
 * début. Les anciennes tentatives sont supprimées, sauf la dernière réussie : c'est elle qui garde la suite débloquée.
 */
export async function demarrerMission(missionId: string, recommencer = false): Promise<ActionResult<{ id: string }>> {
  return proteger("demarrerMission", "Impossible d'ouvrir la mission. Réessaie.", async () => {
    const mission = trouverMission(missionId);
    if (!mission) return fail(MISSIONS.some((m) => m.id === missionId) ? "Cette mission arrive bientôt." : "Mission introuvable.");
    const supabase = createAdminClient();
    const { missions: parties } = await lireToutesLesParties(supabase);
    const etats = progression(parties);
    const etat = etats.find((m) => m.id === mission.id)!;
    if (etat.etat === "verrouillee") {
      const avant = MISSIONS.filter(missionJouable).find((m) => etats.find((e) => e.id === m.id)?.etat === "a_faire")!;
      return fail(`Réussis d'abord la mission ${avant.numero}.`);
    }
    if (etat.enCours && !recommencer) return ok({ id: etat.enCours.id });

    const { officine, etat: depart } = preparerMission(mission);
    const { data, error } = await supabase.rpc("officine_creer_partie", {
      p_nom: nomDeMission(mission),
      p_typologie: officine.typologie,
      p_graine: officine.graine,
      p_date_debut: officine.dateOuverture,
      p_etat: depart as unknown as Json,
      p_ecritures: lignesPourBase([pieceOuvertureReprise(officine)]) as unknown as Json,
    });
    if (error || !data) {
      console.error("demarrerMission:", error?.message);
      return fail("Impossible d'ouvrir la mission. Réessaie.");
    }
    const anciennes = parties.filter((p) => p.mission.id === mission.id && p.id !== etat.reussie).map((p) => p.id);
    if (anciennes.length > 0) {
      // Un échec ici ne gêne pas le joueur : ces tentatives seront retirées la prochaine fois.
      const { error: erreurMenage } = await supabase.from("officine_parties").delete().in("id", anciennes);
      if (erreurMenage) console.error("demarrerMission (anciennes tentatives):", erreurMenage.message);
    }
    revalider();
    return ok({ id: data });
  });
}

/** Marque de mission d'une partie, lue sur son état de départ ; null pour une partie libre. */
async function missionDeLaPartie(supabase: Supabase, partieId: string): Promise<string | null> {
  const { data, error } = await supabase.from("officine_etats").select("mission:etat->mission").eq("partie_id", partieId).eq("semaine", 0).maybeSingle();
  if (error) throw new Error(error.message);
  return lireMarque(data?.mission)?.id ?? null;
}

export async function creerPartie(entree: { nom: string; typologie: string; graine?: number }): Promise<ActionResult<{ id: string }>> {
  return proteger("creerPartie", "Impossible de créer la partie. Réessaie.", async () => {
    const nom = nomValide(entree.nom);
    if (!nom) return fail(`Donne un nom à la partie (${LONGUEUR_MAX_NOM} caractères au plus).`);
    if (!(TYPOLOGIES_ORDRE as readonly string[]).includes(entree.typologie)) return fail("Choisis un type d'officine.");
    const typologie = entree.typologie as Typologie;
    // La graine est tirée ici, côté serveur, jamais dans le moteur.
    const graine = entree.graine ?? Math.floor(Math.random() * 2 ** 31);
    if (!Number.isInteger(graine) || graine < 0 || graine > GRAINE_MAX) return fail(MESSAGE_GRAINE);

    const officine = genererOfficine({ typologie, graine, dateOuverture: DATE_DEBUT_PAR_DEFAUT });
    const etat = creerEtatInitial(officine);
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("officine_creer_partie", {
      p_nom: nom,
      p_typologie: typologie,
      p_graine: graine,
      p_date_debut: DATE_DEBUT_PAR_DEFAUT,
      p_etat: etat as unknown as Json,
      p_ecritures: lignesPourBase([pieceOuvertureReprise(officine)]) as unknown as Json,
    });
    if (error || !data) {
      console.error("creerPartie:", error?.message);
      return fail("Impossible de créer la partie. Réessaie.");
    }
    revalider();
    return ok({ id: data });
  });
}

export async function chargerPartie(partieId: string): Promise<ActionResult<PartieDetail>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  return proteger("chargerPartie", "Impossible de charger la partie. Réessaie.", async () => {
    const supabase = createAdminClient();
    const charge = await lirePartieEtEtat(supabase, partieId);
    if (typeof charge === "string") return fail(charge);

    const [{ data: dernier }, { data: historique, error: erreurHistorique }, { data: ecrituresSemaine, error: erreurEcritures }, { data: lignesOuverture }] = await Promise.all([
      supabase.from("officine_rapports").select("rapport").eq("partie_id", partieId).eq("semaine", charge.partie.semaine).maybeSingle(),
      // Borné à la semaine lue : une série encore en cours d'écriture ne fait pas dépasser les courbes au-delà de l'en-tête.
      supabase
        .from("officine_rapports")
        .select(CHAMPS_HISTORIQUE)
        .eq("partie_id", partieId)
        .lte("semaine", charge.partie.semaine)
        .order("semaine", { ascending: false })
        .limit(52),
      // Écritures de la dernière semaine : d'où vient l'écart de trésorerie (encaissements, fournisseurs, emprunt, charges).
      charge.partie.semaine > 0
        ? (supabase
            .from("officine_ecritures")
            .select("piece, date, journal, libelle, compte, debit_cts, credit_cts")
            .eq("partie_id", partieId)
            .eq("semaine", charge.partie.semaine)
            .order("id") as unknown as PromiseLike<{ data: LigneEcritureBase[] | null; error: { message: string } | null }>)
        : Promise.resolve({ data: null, error: null }),
      // Trésorerie d'ouverture (banque dans la pièce de la semaine 0) : point de départ du résumé d'une série jouée depuis la
      // reprise, même après un rechargement. Seulement tant qu'une série peut encore partir de la semaine 0.
      charge.partie.semaine <= NOMBRE_MAX_SEMAINES
        ? (supabase
            .from("officine_ecritures")
            .select("debit_cts, credit_cts")
            .eq("partie_id", partieId)
            .eq("semaine", 0)
            .eq("compte", "512") as unknown as PromiseLike<{ data: { debit_cts: number; credit_cts: number }[] | null }>)
        : Promise.resolve({ data: null }),
    ]);
    // Sans ses écritures, la semaine ne peut pas être expliquée : on le dit (journal serveur et écran), sans « Rien à signaler ».
    if (erreurEcritures) console.error("chargerPartie (écritures de la semaine):", erreurEcritures.message);
    if (erreurHistorique) return fail("Impossible de charger l'historique de la partie.");

    const points: PointHistorique[] = (historique ?? [])
      .map((ligne) => {
        const r = ligne as unknown as Pick<RapportSemaine, Exclude<keyof PointHistorique, "semaine">>;
        return {
          semaine: ligne.semaine,
          debut: r.debut,
          chiffreAffaires: r.chiffreAffaires,
          margeBruteGlobale: r.margeBruteGlobale,
          tresorerie: r.tresorerie,
          alertes: r.alertes ?? [],
          joursOuvres: r.joursOuvres ?? undefined,
          tauxDeService: r.tauxDeService ?? undefined,
        };
      })
      .reverse();

    return ok({
      partie: versResume(charge.partie),
      etat: charge.etat,
      dernierRapport: dernier ? (dernier.rapport as unknown as RapportSemaine) : null,
      historique: points,
      fluxTresorerie: ecrituresSemaine && ecrituresSemaine.length > 0 ? fluxDeTresorerie(piecesDepuisLignes(ecrituresSemaine)) : null,
      fluxTresorerieIndisponible: Boolean(erreurEcritures),
      tresorerieOuverture:
        lignesOuverture && lignesOuverture.length > 0
          ? lignesOuverture.reduce((s, l) => s + Number(l.debit_cts) - Number(l.credit_cts), 0)
          : null,
    });
  });
}

/**
 * Joue 1 à 13 semaines d'affilée ; chaque semaine est enregistrée atomiquement (état, rapport, écritures).
 * `semaineVue` : la semaine affichée au moment du tap. Quand la réponse d'une série s'est perdue (réseau faible),
 * la partie a déjà avancé ; rejouer depuis l'écran en retard ajoutait une seconde série : elle est refusée.
 */
export async function avancerPartie(partieId: string, nombre = 1, semaineVue?: number): Promise<ActionResult<{ semaine: number }>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  if (!Number.isInteger(nombre) || nombre < 1 || nombre > NOMBRE_MAX_SEMAINES) {
    return fail(`Choisis entre 1 et ${NOMBRE_MAX_SEMAINES} semaines.`);
  }
  return proteger("avancerPartie", "Impossible de jouer la semaine. Réessaie.", async () => {
    const supabase = createAdminClient();
    const charge = await lirePartieEtEtat(supabase, partieId);
    if (typeof charge === "string") return fail(charge);
    if (semaineVue !== undefined && semaineVue !== charge.etat.semaine) {
      return fail("La partie a avancé depuis ton dernier écran : vérifie la semaine affichée, puis rejoue.");
    }

    let etat = charge.etat;
    // Mission : les semaines déjà jouées servent à juger chaque nouvelle semaine ; elle s'arrête d'elle-même à son verdict.
    const mission = trouverMission(etat.mission?.id);
    if (mission && etat.mission?.issue) return fail("Cette mission est terminée. Rejoue-la pour essayer autre chose.");
    const points: PointMission[] = [];
    if (mission && etat.semaine > 0) {
      const { data: jouees, error } = await supabase.from("officine_rapports").select("rapport").eq("partie_id", partieId).lte("semaine", etat.semaine).order("semaine");
      if (error || jouees?.length !== etat.semaine) return fail("Impossible de lire les semaines déjà jouées. Réessaie.");
      points.push(...jouees.map((l) => pointDuRapport(l.rapport as unknown as RapportSemaine)));
    }
    for (let i = 0; i < nombre && !(mission && etat.mission?.issue); i++) {
      const resultat = avancerSemaine(etat);
      if (mission) {
        points.push(pointDuRapport(resultat.rapport));
        const { statut } = evaluerMission(mission, points);
        if (statut !== "enCours") resultat.etat.mission = { id: mission.id, issue: statut };
      }
      const { error } = await supabase.rpc("officine_avancer_semaine", {
        p_partie: partieId,
        p_semaine_attendue: etat.semaine,
        p_etat: resultat.etat as unknown as Json,
        p_rapport: resultat.rapport as unknown as Json,
        p_ecritures: lignesPourBase(resultat.pieces) as unknown as Json,
      });
      if (error) {
        console.error("avancerPartie:", error.message);
        revalider(partieId);
        return fail(
          error.message.startsWith("Conflit")
            ? "La partie a avancé entre-temps. Recharge la page."
            : "Impossible de jouer la semaine. Réessaie.",
        );
      }
      etat = resultat.etat;
    }
    revalider(partieId);
    return ok({ semaine: etat.semaine });
  });
}

// La remise sur les génériques ne se règle pas à la main : elle découle des négociations (`negocier`).
// Libellés et bornes lisibles des réglages modifiables : un refus nomme le réglage tel que l'écran l'affiche, jamais le champ interne.
// Bornes écrites à partir de `LIMITES_DECISIONS` (moteur) : elles ne peuvent pas diverger des curseurs.
const ecartPourcent = (coefficient: number) => {
  const n = Math.round((coefficient - 1) * 100);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)} %`;
};
const L = LIMITES_DECISIONS;
const REGLAGES_MODIFIABLES = {
  joursStockCible: { libelle: "Stock visé", bornes: `${L.joursStockCible.min} à ${L.joursStockCible.max} jours`, entier: true },
  coefficientPrixNonRemboursable: {
    libelle: "Prix de la vente libre",
    bornes: `${ecartPourcent(L.coefficientPrixNonRemboursable.min)} à ${ecartPourcent(L.coefficientPrixNonRemboursable.max)}`,
    entier: false,
  },
  partDirectGeneriques: {
    libelle: "Génériques achetés en direct",
    bornes: `${L.partDirectGeneriques.min * 100} à ${L.partDirectGeneriques.max * 100} %`,
    entier: false,
  },
} satisfies Partial<Record<keyof Decisions, { libelle: string; bornes: string; entier: boolean }>>;
const CLES_DECISIONS = Object.keys(REGLAGES_MODIFIABLES) as (keyof typeof REGLAGES_MODIFIABLES)[];

/** Message de refus d'un réglage, ou null s'il est acceptable (les bornes viennent du moteur, `LIMITES_DECISIONS`). */
function refusReglage(modifications: Partial<Decisions>): string | null {
  for (const cle of CLES_DECISIONS) {
    const valeur = modifications[cle];
    if (valeur === undefined) continue;
    const { libelle, bornes, entier } = REGLAGES_MODIFIABLES[cle];
    const { min, max } = LIMITES_DECISIONS[cle];
    if (typeof valeur !== "number" || !Number.isFinite(valeur) || valeur < min || valeur > max) return `${libelle} : valeur hors limites (${bornes}).`;
    if (entier && !Number.isInteger(valeur)) return `${libelle} : choisis un nombre entier de jours.`;
  }
  return null;
}

/** Modifie les réglages du joueur (stock cible, prix de la vente libre, part d'achat direct). */
export async function changerDecisions(partieId: string, modifications: Partial<Decisions>): Promise<ActionResult<Decisions>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  return proteger("changerDecisions", "Impossible d'enregistrer les réglages. Réessaie.", async () => {
    const retenues: Partial<Decisions> = {};
    for (const cle of CLES_DECISIONS) if (modifications[cle] !== undefined) retenues[cle] = modifications[cle];
    const refus = refusReglage(retenues);
    if (refus) return fail(refus);

    const supabase = createAdminClient();
    const charge = await lirePartieEtEtat(supabase, partieId);
    if (typeof charge === "string") return fail(charge);

    // Mission : seuls ses réglages sont ouverts, et plus rien ne change une fois le verdict rendu.
    const mission = trouverMission(charge.etat.mission?.id);
    if (mission) {
      if (charge.etat.mission?.issue) return fail("Cette mission est terminée. Rejoue-la pour essayer autre chose.");
      const { leviers } = mission.definition;
      const fermee = CLES_DECISIONS.find((cle) => retenues[cle] !== undefined && retenues[cle] !== charge.etat.decisions[cle] && !leviers.includes(cle));
      if (fermee) return fail(`${REGLAGES_MODIFIABLES[fermee].libelle} : ce réglage n'est pas ouvert dans cette mission.`);
    }

    let decisions: Decisions;
    try {
      decisions = validerDecisions(charge.etat.decisions, retenues);
    } catch (erreur) {
      // Réglage déjà enregistré devenu invalide : le message du moteur nomme un champ interne, on ne l'expose pas.
      console.error("changerDecisions:", erreur instanceof Error ? erreur.message : erreur);
      return fail("Réglage invalide : recharge la partie puis réessaie.");
    }
    const { error } = await supabase
      .from("officine_etats")
      .update({ etat: { ...charge.etat, decisions } as unknown as Json })
      .eq("partie_id", partieId)
      .eq("semaine", charge.etat.semaine);
    if (error) {
      console.error("changerDecisions:", error.message);
      return fail("Impossible d'enregistrer les réglages. Réessaie.");
    }
    revalider(partieId);
    return ok(decisions);
  });
}

type ResultatDeNegociation = { proposition: ResultatNegociation; appliquee: boolean };

/**
 * Négocie avec un laboratoire. Sans `accepter`, calcule seulement sa proposition (aucune écriture) ;
 * avec `accepter: true`, l'enregistre : remise, engagement et relation, puis délai avant de renégocier.
 */
export async function negocier(
  partieId: string,
  laboId: string,
  engagement: number,
  accepter = false,
): Promise<ActionResult<ResultatDeNegociation>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  if (!LABORATOIRES.some((l) => l.id === laboId)) return fail("Laboratoire inconnu.");
  if (typeof engagement !== "number" || !Number.isFinite(engagement) || engagement < 0 || engagement > 1) {
    return fail("L'engagement doit être compris entre 0 % et 100 %.");
  }
  return proteger("negocier", "Impossible de négocier. Réessaie.", async () => {
    const supabase = createAdminClient();
    const charge = await lirePartieEtEtat(supabase, partieId);
    if (typeof charge === "string") return fail(charge);

    const { etat } = charge;
    const mission = trouverMission(etat.mission?.id);
    if (mission && (etat.mission?.issue || !mission.definition.leviers.includes("labos"))) return fail("On ne négocie pas dans cette mission.");
    const prochaine = prochaineNegociation(etat, laboId);
    if (accepter && prochaine !== null) {
      return fail(`Ce laboratoire ne renégociera qu'à partir de « ${periodeDeJeu(prochaine)} ».`);
    }
    const proposition = proposerAuLabo(etat, laboId, engagement, lundiDeSemaineDeJeu(etat.dateDebut, etat.semaine));
    if (!accepter) return ok<ResultatDeNegociation>({ proposition, appliquee: false });

    const nouvelEtat = accepterProposition(etat, proposition);
    const { error } = await supabase
      .from("officine_etats")
      .update({ etat: nouvelEtat as unknown as Json })
      .eq("partie_id", partieId)
      .eq("semaine", etat.semaine);
    if (error) {
      console.error("negocier:", error.message);
      return fail("Impossible d'enregistrer la négociation. Réessaie.");
    }
    revalider(partieId);
    return ok<ResultatDeNegociation>({ proposition, appliquee: true });
  });
}

/**
 * États comptables de la partie, calculés à partir du journal, pour un exercice (année civile ; par défaut le
 * plus récent). Le compte de résultat est celui de l'exercice (sans la pièce de clôture qui le solderait) ;
 * le bilan, la balance, le journal et la trésorerie sont arrêtés à la fin de cet exercice. Le journal se limite
 * aux `piecesJournal` dernières pièces, toujours entières.
 */
export async function lireComptabilite(partieId: string, annee?: number, piecesJournal = PIECES_JOURNAL): Promise<ActionResult<ComptabiliteDto>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  const nombrePieces = Number.isInteger(piecesJournal) ? Math.min(Math.max(piecesJournal, 1), PIECES_JOURNAL_MAX) : PIECES_JOURNAL;
  return proteger("lireComptabilite", "Impossible de charger la comptabilité. Réessaie.", async () => {
    const supabase = createAdminClient();
    const lignes = await fetchAllRows<LigneEcritureBase>((from, to) =>
      supabase
        .from("officine_ecritures")
        .select("piece, date, journal, libelle, compte, debit_cts, credit_cts")
        .eq("partie_id", partieId)
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: LigneEcritureBase[] | null; error: { message: string } | null }>,
    );
    const pieces = piecesDepuisLignes(lignes);
    const liste = exercices(pieces);
    const exercice = liste.find((e) => e.annee === annee) ?? liste[liste.length - 1];
    if (!exercice) return fail("Aucune écriture pour le moment.");
    const resultat = compteDeResultat(piecesDeLExercice(pieces, exercice.annee));
    const jusquaLaFin = piecesJusquaLaFin(pieces, exercice.annee);
    const journal = dernieresPieces(jusquaLaFin, nombrePieces);
    return ok({
      exercices: liste,
      exercice,
      compteDeResultat: resultat,
      ratios: ratiosSurCa(resultat),
      bilan: bilan(jusquaLaFin),
      balance: balance(jusquaLaFin),
      journal: journal.pieces,
      journalPiecesTotal: journal.total,
      tresorerie: tresorerie(jusquaLaFin),
    });
  });
}

export async function revenirSemaine(partieId: string, semaine: number): Promise<ActionResult<{ semaine: number }>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  if (!Number.isInteger(semaine) || semaine < 0) return fail("Semaine invalide.");
  return proteger("revenirSemaine", "Impossible de revenir en arrière. Réessaie.", async () => {
    const supabase = createAdminClient();
    if (await missionDeLaPartie(supabase, partieId)) return fail("Une mission ne revient pas en arrière : recommence-la.");
    const { error } = await supabase.rpc("officine_revenir_semaine", { p_partie: partieId, p_semaine: semaine });
    if (error) {
      console.error("revenirSemaine:", error.message);
      return fail(error.message.includes("hors de la partie") ? "Cette semaine n'a pas encore été jouée." : "Impossible de revenir en arrière. Réessaie.");
    }
    revalider(partieId);
    return ok({ semaine });
  });
}

/** Copie la partie jusqu'à `semaine` (par défaut la semaine courante) pour comparer deux stratégies. */
export async function forkerPartie(partieId: string, options: { nom?: string; semaine?: number } = {}): Promise<ActionResult<{ id: string }>> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  if (options.semaine !== undefined && (!Number.isInteger(options.semaine) || options.semaine < 0)) return fail("Semaine invalide.");
  return proteger("forkerPartie", "Impossible de copier la partie. Réessaie.", async () => {
    const supabase = createAdminClient();
    const { data: partie, error: erreurPartie } = await supabase.from("officine_parties").select("nom, semaine").eq("id", partieId).maybeSingle();
    if (erreurPartie || !partie) return fail("Partie introuvable.");
    if (await missionDeLaPartie(supabase, partieId)) return fail("Une mission ne se copie pas.");
    const nom = nomValide(options.nom ?? `${partie.nom} (copie)`) ?? `${partie.nom.slice(0, LONGUEUR_MAX_NOM - 9)} (copie)`;
    const { data, error } = await supabase.rpc("officine_forker_partie", {
      p_source: partieId,
      p_semaine: options.semaine ?? partie.semaine,
      p_nom: nom,
    });
    if (error || !data) {
      console.error("forkerPartie:", error?.message);
      return fail("Impossible de copier la partie. Réessaie.");
    }
    revalider();
    return ok({ id: data });
  });
}

export async function renommerPartie(partieId: string, nom: string): Promise<ActionResult> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  const net = nomValide(nom);
  if (!net) return fail(`Donne un nom à la partie (${LONGUEUR_MAX_NOM} caractères au plus).`);
  return proteger("renommerPartie", "Impossible de renommer la partie. Réessaie.", async () => {
    const supabase = createAdminClient();
    const { error } = await supabase.from("officine_parties").update({ nom: net }).eq("id", partieId);
    if (error) {
      console.error("renommerPartie:", error.message);
      return fail("Impossible de renommer la partie. Réessaie.");
    }
    revalider(partieId);
    return ok();
  });
}

export async function supprimerPartie(partieId: string): Promise<ActionResult> {
  if (!estUuid(partieId)) return fail("Partie introuvable.");
  return proteger("supprimerPartie", "Impossible de supprimer la partie. Réessaie.", async () => {
    const supabase = createAdminClient();
    // La partie réussie d'une mission garde la suivante débloquée : elle ne se supprime pas à la main.
    if (await missionDeLaPartie(supabase, partieId)) return fail("Une partie de mission ne se supprime pas : recommence la mission.");
    const { error } = await supabase.from("officine_parties").delete().eq("id", partieId);
    if (error) {
      console.error("supprimerPartie:", error.message);
      return fail("Impossible de supprimer la partie. Réessaie.");
    }
    revalider();
    return ok();
  });
}
