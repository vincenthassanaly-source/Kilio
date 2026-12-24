import { estCouleurValide } from "@/lib/notes/palette";
import type { Enums } from "@/lib/supabase/types";

type NoteInput = {
  titre: string;
  contenu: string;
  type: Enums<"note_type">;
  couleur: string | null;
};

export type ParseNoteResult = { ok: true; value: NoteInput } | { ok: false; error: string };

/** Bornes de saisie (le client n'est pas fiable) : très larges pour un usage réel. */
export const LONGUEURS_NOTE = { titre: 200, contenu: 20_000, item: 500, tag: 50, tags: 30, items: 200 } as const;

const TYPES: readonly Enums<"note_type">[] = ["texte", "checklist"];

/** L'envoi d'un formulaire transforme chaque saut de ligne en deux caractères
 * (CR LF) : une note proche de la limite était refusée comme « trop longue »
 * alors que le champ l'acceptait. */
function sautsDeLigne(texte: string): string {
  return texte.replace(/\r\n?/g, "\n");
}

/** Champs d'une note qu'un formulaire ouvert peut écraser. */
export type VersionNote = { titre: string; contenu: string; couleur: string | null };

const normaliser = (texte: string) => sautsDeLigne(texte).trim();

/** Même texte, aux sauts de ligne et aux espaces d'extrémité près. */
export function memeTexte(a: string, b: string): boolean {
  return normaliser(a) === normaliser(b);
}

/**
 * Fusion à trois versions : `depart` (à l'ouverture du formulaire), `saisie`
 * (envoyée) et `serveur` (en base au moment d'écrire). Un champ que
 * l'utilisateur n'a pas touché n'est pas écrit ; un texte modifié des deux
 * côtés est un conflit. La couleur n'en est jamais un : le dernier choix gagne.
 */
export function fusionnerAvecServeur(
  depart: VersionNote,
  saisie: VersionNote,
  serveur: VersionNote
): { conflit: boolean; changements: Partial<VersionNote> } {
  const changements: Partial<VersionNote> = {};
  let conflit = false;
  for (const champ of ["titre", "contenu"] as const) {
    const [d, voulu, actuel] = [depart[champ], saisie[champ], serveur[champ]].map(normaliser);
    if (voulu === d || voulu === actuel) continue;
    if (actuel !== d) conflit = true;
    changements[champ] = saisie[champ];
  }
  if (saisie.couleur !== depart.couleur) changements.couleur = saisie.couleur;
  return { conflit, changements };
}

/**
 * Lit et valide les champs d'une note. Le titre n'est requis que pour une
 * note texte : une checklist (« courses du week-end », liste rapide) se
 * comprend par ses items, on peut la laisser sans titre (enregistré vide).
 */
export function parseNoteInput(formData: FormData): ParseNoteResult {
  const titre = String(formData.get("titre") ?? "").trim();
  const contenu = sautsDeLigne(String(formData.get("contenu") ?? "")).trim();
  const type = String(formData.get("type") ?? "texte");
  const couleur = String(formData.get("couleur") ?? "").trim();

  if (!TYPES.includes(type as Enums<"note_type">)) {
    return { ok: false, error: "Type de note invalide." };
  }
  if (titre.length > LONGUEURS_NOTE.titre) {
    return { ok: false, error: `Le titre est trop long (${LONGUEURS_NOTE.titre} caractères au plus).` };
  }
  if (contenu.length > LONGUEURS_NOTE.contenu) {
    return { ok: false, error: `Le contenu est trop long (${LONGUEURS_NOTE.contenu} caractères au plus).` };
  }
  if (type === "texte" && !titre) return { ok: false, error: "Le titre est requis." };
  if (couleur && !estCouleurValide(couleur)) {
    return { ok: false, error: "Couleur invalide." };
  }
  // Une checklist porte son contenu dans note_items, pas dans notes.contenu :
  // seul le type "texte" exige un contenu.
  if (type === "texte" && !contenu) {
    return { ok: false, error: "Le contenu est requis." };
  }

  return {
    ok: true,
    value: { titre, contenu, type: type as Enums<"note_type">, couleur: couleur || null },
  };
}

/** Libellé d'une checklist sans titre (feuille de lecture, annonces, toasts). */
export const TITRE_LISTE_SANS_TITRE = "Liste sans titre";

/** Titre à afficher ou à annoncer : celui de la note, sinon le libellé de repli. */
export function titreNote(note: { titre: string }): string {
  return note.titre.trim() || TITRE_LISTE_SANS_TITRE;
}
