// Captures : fonctions pures. Une capture est une phrase tapée ou une photo prise
// sur l'accueil ; son analyse donne une ou plusieurs propositions, classées une par une.

import { elementManuel, estDestination, lireElement, type Destination, type ElementSaisie } from "@/lib/saisie/compute";
import { estMedia, type Media } from "@/lib/films/types";
import type { Json, Tables, TablesUpdate } from "@/lib/supabase/types";
import { estUuid } from "@/lib/uuid";

/** Limite de la base ; la barre de saisie, elle, s'arrête à LONGUEUR_MAX_SAISIE. */
export const LONGUEUR_MAX_CAPTURE = 5000;

/** Texte d'une photo tant que Gemini ne lui a pas trouvé de légende. */
export const TEXTE_PHOTO = "Photo";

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

/** Copie de la photo dans un module : de quoi l'annuler. `id` : document, ou élément de collection. */
export type PhotoGardee = { module: "documents"; id: string } | { module: "collection"; id: string; collectionId: string; nom: string };

type PhotoCapture = {
  /** URL signée de courte durée ; `null` : pas encore demandée, ou stockage muet. */
  url: string | null;
  gardee: PhotoGardee | null;
};

export type Capture = {
  id: string;
  /** Phrase tapée ; pour une photo, sa légende. */
  texte: string;
  creeLe: string;
  etat: EtatAnalyse;
  propositions: Proposition[];
  /** Plus rien à classer. */
  classee: boolean;
  /** Absente pour un texte, et une fois la photo effacée. */
  photo?: PhotoCapture | null;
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

function lirePhotoGardee(v: Json | undefined): PhotoGardee | null {
  const g = v as { module?: unknown; id?: unknown; collectionId?: unknown; nom?: unknown } | null | undefined;
  if (!g || typeof g !== "object" || !estUuid(g.id)) return null;
  if (g.module === "documents") return { module: "documents", id: g.id };
  if (g.module !== "collection" || !estUuid(g.collectionId)) return null;
  return { module: "collection", id: g.id, collectionId: g.collectionId, nom: typeof g.nom === "string" ? g.nom : "" };
}

/** Colonnes absentes (migration des photos pas encore appliquée) : une capture texte. */
export function versCapture(ligne: Tables<"captures">): Capture {
  return {
    id: ligne.id,
    texte: ligne.texte,
    creeLe: ligne.created_at,
    etat: ETATS.find((e) => e === ligne.etat_analyse) ?? "echec",
    propositions: lirePropositions(ligne.propositions, ligne.texte),
    classee: ligne.classee_le !== null,
    photo: ligne.photo_path ? { url: null, gardee: lirePhotoGardee(ligne.photo_gardee) } : null,
  };
}

/**
 * Plus rien à classer. Une photo sans aucune proposition (illisible, ou toutes
 * écartées) attend encore d'être classée à la main, gardée ou supprimée.
 */
function toutClasse(propositions: Proposition[], photo: Capture["photo"]): boolean {
  if (photo && propositions.length === 0) return photo.gardee !== null;
  return propositions.every((p) => p.classement);
}

/** Colonnes à écrire quand la liste des propositions change. `photo` : celle de la capture. */
export function colonnesPropositions(
  propositions: Proposition[],
  maintenant: string,
  photo: Capture["photo"] = null
): TablesUpdate<"captures"> {
  return {
    propositions: propositions as unknown as Json,
    etat_analyse: "analysee",
    classee_le: toutClasse(propositions, photo) ? maintenant : null,
  };
}

/** Colonnes à écrire quand la photo est gardée dans un module, ou ne l'est plus. */
export function colonnesPhotoGardee(c: Capture, gardee: PhotoGardee | null, maintenant: string): TablesUpdate<"captures"> {
  // Lecture encore en cours : ce qu'elle trouvera reste à classer.
  const close = c.etat !== "a_analyser" && toutClasse(c.propositions, { url: null, gardee });
  return { photo_gardee: gardee as Json, classee_le: close ? maintenant : null };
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

/** Propositions lues sur une photo. Rien de lisible : aucune, la photo reste à classer à la main. */
export function creerPropositionsPhoto(elements: ElementSaisie[], nouvelId: () => string): Proposition[] {
  return elements.map((e) => ({
    id: nouvelId(),
    element: e.type === "note" ? { ...e, notes: e.notes || e.titre } : e,
    classement: null,
  }));
}

/** Élément de départ pour classer à la main : une photo sans légende n'a pas de texte à reprendre. */
export function elementDeDepart(capture: Pick<Capture, "texte" | "photo">): ElementSaisie {
  return elementManuel(capture.photo && capture.texte === TEXTE_PHOTO ? "" : capture.texte);
}

export function aClasser(capture: Capture): Proposition[] {
  return capture.propositions.filter((p) => !p.classement);
}

/** Texte que représente une proposition : la phrase entière quand elle est seule. */
export function texteSource(capture: Pick<Capture, "texte" | "propositions" | "photo">, element: ElementSaisie): string {
  if (capture.photo) return element.notes || element.titre;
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
