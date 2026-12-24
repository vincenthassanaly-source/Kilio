import type { NoteCouleur } from "@/lib/notes/palette";
import type { VersionNote } from "@/lib/notes/saisie";
import type { Enums } from "@/lib/supabase/types";

// Brouillon d'une note, gardé sur le téléphone (localStorage) tant qu'il n'est pas
// enregistré : fond de la feuille touché, Retour, ou app fermée par le système en
// arrière-plan effaçaient sinon tout le texte tapé. Un brouillon par note, plus un
// pour la note en cours de création.

export type SaisieNote = {
  titre: string;
  type: Enums<"note_type">;
  contenu: string;
  couleur: NoteCouleur | null;
  tagIds: string[];
  nouveauxTags: string;
  /** Items d'une checklist pas encore créée. */
  items: string[];
  /** Item tapé sans avoir appuyé sur « Ajouter ». */
  nouvelItem: string;
};

/** Note telle qu'elle était à l'ouverture du formulaire. */
export type DepartNote = VersionNote & { tagIds: string[] };

type BrouillonNote = { saisie: SaisieNote; depart: DepartNote | null };

const PREFIXE = "kilio:brouillon-note:";
const DUREE_MS = 30 * 24 * 3_600_000;

const cle = (noteId: string | undefined) => PREFIXE + (noteId ?? "nouvelle");

/** Y a-t-il quelque chose à perdre ? Une note vide dont seul le type ou la couleur a changé ne compte pas. */
export function aGarder(saisie: SaisieNote, vierge: SaisieNote, enEdition: boolean): boolean {
  if (!enEdition) {
    return [saisie.titre, saisie.contenu, saisie.nouveauxTags, saisie.nouvelItem, ...saisie.items].some(
      (texte) => texte.trim() !== ""
    );
  }
  const empreinte = (s: SaisieNote) =>
    JSON.stringify([s.titre, s.contenu, s.couleur, s.nouveauxTags, s.nouvelItem, [...s.tagIds].sort()]);
  return empreinte(saisie) !== empreinte(vierge);
}

export function lireBrouillon(noteId: string | undefined, maintenant = Date.now()): BrouillonNote | null {
  try {
    purger(maintenant);
    const brut = localStorage.getItem(cle(noteId));
    if (!brut) return null;
    const { saisie, depart } = JSON.parse(brut) as BrouillonNote;
    // Forme d'une autre version de l'app : mieux vaut un champ vide qu'un écran cassé.
    if (typeof saisie?.titre !== "string" || typeof saisie.contenu !== "string") return null;
    if (!Array.isArray(saisie.items) || !Array.isArray(saisie.tagIds)) return null;
    return { saisie, depart: depart ?? null };
  } catch {
    return null;
  }
}

export function ecrireBrouillon(noteId: string | undefined, brouillon: BrouillonNote, maintenant = Date.now()): void {
  try {
    localStorage.setItem(cle(noteId), JSON.stringify({ ...brouillon, le: maintenant }));
  } catch {
    // Stockage plein ou indisponible : la saisie reste à l'écran, sans filet.
  }
}

export function oublierBrouillon(noteId: string | undefined): void {
  try {
    localStorage.removeItem(cle(noteId));
  } catch {
    // Rien à oublier.
  }
}

/** Retire les brouillons abandonnés (note supprimée depuis, par exemple) après un mois. */
function purger(maintenant: number) {
  for (const nom of Object.keys(localStorage)) {
    if (!nom.startsWith(PREFIXE)) continue;
    let le: unknown;
    try {
      le = JSON.parse(localStorage.getItem(nom) ?? "null")?.le;
    } catch {
      le = undefined;
    }
    if (typeof le !== "number" || maintenant - le > DUREE_MS) localStorage.removeItem(nom);
  }
}
