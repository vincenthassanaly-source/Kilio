// Captures : fonctions pures. Une capture est une phrase tapée sur l'accueil ;
// son analyse donne une ou plusieurs propositions, classées une par une.

import { elementManuel, estDestination, lireElement, type Destination, type ElementSaisie } from "@/lib/saisie/compute";
import { estMedia, type Media } from "@/lib/films/types";
import type { Json, Tables, TablesUpdate } from "@/lib/supabase/types";
import { estUuid } from "@/lib/uuid";

/** Limite de la base ; la barre de saisie, elle, s'arrête à LONGUEUR_MAX_SAISIE. */
export const LONGUEUR_MAX_CAPTURE = 5000;

const ETATS = ["a_analyser", "analysee", "quota", "echec"] as const;
/** `quota` et `echec` : Gemini n'a pas répondu, pas de nouvel essai sans demande. */
type EtatAnalyse = (typeof ETATS)[number];

/** Trace de ce qui a été créé : de quoi l'annuler. */
export type Classement = {
  destination: Destination;
  /** Éléments créés : uuid, ou `identifiantFilm` pour les Films et séries. */
  ids: string[];
  /** Courses : articles déjà pris, remis « à prendre ». */
  reactives: string[];
};

export type Proposition = {
  /** Aussi l'id de l'élément créé (tâche, événement, note, article, fiche) : un rejeu ne crée pas de doublon. */
  id: string;
  element: ElementSaisie;
  /** `null` : encore à classer. */
  classement: Classement | null;
};

export type Capture = {
  id: string;
  texte: string;
  creeLe: string;
  etat: EtatAnalyse;
  propositions: Proposition[];
  /** Plus rien à classer. */
  classee: boolean;
};

/** Capture envoyée par le téléphone. */
export type NouvelleCapture = { id: string; texte: string; creeLe: string };

/** Un film n'a pas d'uuid : son type et son id TMDB. */
export function identifiantFilm(media: Media, id: number): string {
  return `${media}:${id}`;
}

export function lireIdentifiantFilm(v: string): { media: Media; id: number } | null {
  const [media, id, reste] = v.split(":");
  return estMedia(media) && /^[1-9]\d{0,8}$/.test(id ?? "") && reste === undefined ? { media, id: Number(id) } : null;
}

function lireClassement(v: unknown): Classement | null {
  const c = v as { destination?: unknown; ids?: unknown; reactives?: unknown } | null;
  if (!c || !estDestination(c.destination)) return null;
  const estId = (x: unknown): x is string => estUuid(x) || (typeof x === "string" && lireIdentifiantFilm(x) !== null);
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter(estId) : []);
  return { destination: c.destination, ids: ids(c.ids), reactives: ids(c.reactives) };
}

function lirePropositions(v: Json, texte: string): Proposition[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((brut) => {
    const p = brut as { id?: unknown; element?: unknown; classement?: unknown } | null;
    if (!p || !estUuid(p.id)) return [];
    // Élément illisible (destination d'une autre version de l'app) : on repart du
    // texte plutôt que de perdre la capture.
    return [{ id: p.id, element: lireElement(p.element) ?? elementManuel(texte), classement: lireClassement(p.classement) }];
  });
}

export function versCapture(ligne: Tables<"captures">): Capture {
  return {
    id: ligne.id,
    texte: ligne.texte,
    creeLe: ligne.created_at,
    etat: ETATS.find((e) => e === ligne.etat_analyse) ?? "echec",
    propositions: lirePropositions(ligne.propositions, ligne.texte),
    classee: ligne.classee_le !== null,
  };
}

/** Colonnes à écrire quand la liste des propositions change. */
export function colonnesPropositions(propositions: Proposition[], maintenant: string): TablesUpdate<"captures"> {
  return {
    propositions: propositions as unknown as Json,
    etat_analyse: "analysee",
    classee_le: propositions.every((p) => p.classement) ? maintenant : null,
  };
}

const LIEN_RE = /https?:\/\/\S+/g;

/** Un lien partagé que Gemini aurait oublié de recopier est ajouté aux notes. */
function garderLiens(e: ElementSaisie, source: string): ElementSaisie {
  if (e.type !== "tache" && e.type !== "evenement" && e.type !== "contact") return e;
  const perdus = [...new Set(source.match(LIEN_RE))].filter((lien) => !e.notes.includes(lien));
  return perdus.length === 0 ? e : { ...e, notes: [e.notes, ...perdus].filter(Boolean).join("\n") };
}

/** Propositions d'une phrase interprétée. Rien de reconnu : une note, pour ne rien perdre. */
export function creerPropositions(texte: string, elements: ElementSaisie[], nouvelId: () => string): Proposition[] {
  const retenus = elements.length > 0 ? elements : [elementManuel(texte)];
  return retenus.map((element) => ({
    id: nouvelId(),
    // Une note garde les mots tapés, pas une reformulation.
    element:
      element.type !== "note"
        ? retenus.length === 1
          ? garderLiens(element, texte)
          : element
        : { ...element, notes: retenus.length === 1 ? texte : element.notes || element.titre },
    classement: null,
  }));
}

export function aClasser(capture: Capture): Proposition[] {
  return capture.propositions.filter((p) => !p.classement);
}

/** Texte que représente une proposition : la phrase entière quand elle est seule. */
export function texteSource(capture: Pick<Capture, "texte" | "propositions">, element: ElementSaisie): string {
  if (capture.propositions.length <= 1) return capture.texte;
  return element.type === "note" && element.notes ? element.notes : element.titre;
}

/**
 * Pose le classement d'une proposition. Une capture sans suggestion se classe à la
 * main : la proposition (id de la capture) remplace alors celles arrivées entre-temps.
 * `null` : impossible, une partie de la phrase est déjà classée.
 */
export function poserClassement(capture: Capture, classee: Proposition): Proposition[] | null {
  if (capture.propositions.some((p) => p.id === classee.id)) {
    return capture.propositions.map((p) => (p.id === classee.id ? classee : p));
  }
  if (classee.id !== capture.id || capture.propositions.some((p) => p.classement)) return null;
  return [classee];
}
