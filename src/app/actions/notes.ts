"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { NOTES_TAG } from "@/lib/notes/tags";
import { creerTacheRapide } from "@/lib/taches/creation-rapide";
import { cleNomTag, nettoyerNomTag } from "@/lib/taches/formulaire";
import { TACHES_TAG } from "@/lib/taches/tags";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { CODE_DOUBLON } from "@/lib/supabase/codes";
import { estUuid } from "@/lib/uuid";
import { LONGUEURS_NOTE, fusionnerAvecServeur, parseNoteInput, titreNote, type VersionNote } from "@/lib/notes/saisie";
import type { Tables } from "@/lib/supabase/types";

/** `conflit` : la note a changé ailleurs depuis l'ouverture du formulaire ; version actuelle en base, rien n'a été écrit. */
export type NoteFormState = { error: string | null; conflit?: VersionNote };

type SupabaseClient = ReturnType<typeof createAdminClient>;

const ERREUR_TAGS = "Les tags n'ont pas pu être enregistrés. Réessaie.";

// Même logique que resolveTagIds dans src/app/actions/taches.ts (upsert sur nom
// pour la création à la volée) :
// réutilise la table `tags` existante sans dupliquer createTag/deleteTag,
// mais la jonction notes_tags a sa propre table donc son propre sync.
async function resolveTagIds(
  supabase: SupabaseClient,
  tagIds: string[],
  nouveauxNoms: string[]
): Promise<string[]> {
  if (tagIds.length === 0 && nouveauxNoms.length === 0) return [];

  const { data: existants, error: lectureError } = await supabase.from("tags").select("id, nom");
  if (lectureError) throw new Error(ERREUR_TAGS);
  // Un tag supprimé pendant que le formulaire était ouvert (ou gardé dans un
  // brouillon) ferait échouer tout l'enregistrement, à chaque essai.
  const connus = existants && new Set(existants.map((t) => t.id));
  const ids = new Set(connus ? tagIds.filter((id) => connus.has(id)) : tagIds);

  // Déjà là à la casse près : on le réutilise plutôt que d'en créer un jumeau.
  const parCle = new Map((existants ?? []).map((t) => [cleNomTag(t.nom), t.id]));
  const aCreer = new Map<string, string>();
  for (const nom of nouveauxNoms) {
    const cle = cleNomTag(nom);
    const id = parCle.get(cle);
    if (id) ids.add(id);
    else if (!aCreer.has(cle)) aCreer.set(cle, nom);
  }

  if (aCreer.size > 0) {
    const { data, error } = await supabase
      .from("tags")
      .upsert(
        [...aCreer.values()].map((nom) => ({ nom })),
        { onConflict: "nom" }
      )
      .select("id");

    if (error) throw new Error(ERREUR_TAGS);
    for (const tag of data ?? []) ids.add(tag.id);
  }

  return [...ids];
}

function parseTagFields(formData: FormData): { tagIds: string[]; nouveauxNoms: string[] } {
  const tagIds = formData.getAll("tag_ids").map(String).filter(estUuid);
  const nouveauxNoms = [
    ...new Set(
      String(formData.get("nouveaux_tags") ?? "")
        .split(",")
        .map(nettoyerNomTag)
        .filter((n) => n && n.length <= LONGUEURS_NOTE.tag)
    ),
  ].slice(0, LONGUEURS_NOTE.tags);
  return { tagIds: tagIds.slice(0, LONGUEURS_NOTE.tags), nouveauxNoms };
}

async function ajouterTags(supabase: SupabaseClient, noteId: string, tagIds: string[]) {
  if (tagIds.length === 0) return;
  const { error } = await supabase.from("notes_tags").insert(tagIds.map((tag_id) => ({ note_id: noteId, tag_id })));
  if (error) throw new Error(ERREUR_TAGS);
}

// Écart seulement, ajouts d'abord : tout effacer puis tout réinsérer laissait la
// note sans aucun tag quand la seconde écriture échouait. `tagIdsDepart` = tags à
// l'ouverture du formulaire : un tag posé ailleurs entre-temps n'est pas retiré.
async function syncNotesTags(supabase: SupabaseClient, noteId: string, tagIds: string[], tagIdsDepart: string[] | null) {
  const { data, error } = await supabase.from("notes_tags").select("tag_id").eq("note_id", noteId);
  if (error) throw new Error(ERREUR_TAGS);
  const actuels = (data ?? []).map((nt) => nt.tag_id);

  await ajouterTags(supabase, noteId, tagIds.filter((id) => !actuels.includes(id)));

  const aRetirer = actuels.filter((id) => !tagIds.includes(id) && (!tagIdsDepart || tagIdsDepart.includes(id)));
  if (aRetirer.length > 0) {
    const { error: retraitError } = await supabase
      .from("notes_tags")
      .delete()
      .eq("note_id", noteId)
      .in("tag_id", aRetirer);
    if (retraitError) throw new Error(ERREUR_TAGS);
  }
}

function parseItemLibelles(formData: FormData): string[] {
  return formData
    .getAll("item_libelle")
    .map((v) => String(v).trim().slice(0, LONGUEURS_NOTE.item))
    .filter(Boolean)
    .slice(0, LONGUEURS_NOTE.items);
}

export async function createNote(
  _prevState: NoteFormState,
  formData: FormData
): Promise<NoteFormState> {
  const parsed = parseNoteInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  // Id choisi par l'appelant (capture classée depuis l'accueil) : rejouer la même
  // création ne donne pas une deuxième note.
  const idImpose = String(formData.get("id_impose") ?? "");
  const id = estUuid(idImpose) ? { id: idImpose } : {};

  const supabase = createAdminClient();
  const { data: note, error } = await supabase
    .from("notes")
    .insert({ ...id, ...parsed.value })
    .select("id")
    .single();

  if (error?.code === CODE_DOUBLON && id.id) {
    revalidatePath("/notes");
    updateTag(NOTES_TAG);
    return { error: null };
  }
  if (error) {
    console.error("createNote:", error.message);
    return { error: "La note n'a pas pu être enregistrée. Réessaie." };
  }

  // Le formulaire reste ouvert avec la saisie : la note déjà écrite est retirée,
  // sinon « Réessaie » en créerait une deuxième.
  const defaire = async () => {
    const { error: erreurRetrait } = await supabase.from("notes").delete().eq("id", note.id);
    if (erreurRetrait) console.error("createNote, retrait:", erreurRetrait.message);
    revalidatePath("/notes");
    updateTag(NOTES_TAG);
  };

  try {
    const { tagIds, nouveauxNoms } = parseTagFields(formData);
    const resolvedTagIds = await resolveTagIds(supabase, tagIds, nouveauxNoms);
    await ajouterTags(supabase, note.id, resolvedTagIds);
  } catch (tagError) {
    await defaire();
    return { error: tagError instanceof Error ? tagError.message : ERREUR_TAGS };
  }

  // Les items d'une checklist créée à la volée sont soumis avec le
  // formulaire (pas encore d'id de note pour appeler addNoteItem) : insertion
  // groupée, position = ordre d'apparition dans le formulaire.
  if (parsed.value.type === "checklist") {
    const libelles = parseItemLibelles(formData);
    if (libelles.length > 0) {
      const { error: itemsError } = await supabase
        .from("note_items")
        .insert(libelles.map((libelle, position) => ({ note_id: note.id, libelle, position })));
      if (itemsError) {
        console.error("createNote items:", itemsError.message);
        await defaire();
        return { error: "La note n'a pas pu être enregistrée. Réessaie." };
      }
    }
  }

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
  return { error: null };
}

function lireDepart(formData: FormData): VersionNote | null {
  const titre = formData.get("depart_titre");
  const contenu = formData.get("depart_contenu");
  if (typeof titre !== "string" || typeof contenu !== "string") return null;
  return { titre, contenu, couleur: String(formData.get("depart_couleur") ?? "") || null };
}

/** Ajoute un item à la fin de la checklist. Renvoie le message d'erreur, ou `null`. */
async function insererItem(supabase: SupabaseClient, noteId: string, libelle: string): Promise<string | null> {
  const { data: dernier, error: lectureError } = await supabase
    .from("note_items")
    .select("position")
    .eq("note_id", noteId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  // Sans la dernière position, l'item se placerait en tête, à égalité avec le premier.
  if (lectureError) return lectureError.message;

  const { error } = await supabase
    .from("note_items")
    .insert({ note_id: noteId, libelle, position: (dernier?.position ?? -1) + 1 });
  return error?.message ?? null;
}

export async function updateNote(
  _prevState: NoteFormState,
  formData: FormData
): Promise<NoteFormState> {
  const id = String(formData.get("id") ?? "");
  if (!estUuid(id)) return { error: "Note introuvable." };

  const parsed = parseNoteInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();

  // Version affichée à l'ouverture du formulaire : seuls les champs changés par
  // l'utilisateur sont écrits, et un champ changé des deux côtés n'est jamais
  // écrasé en silence (autre appareil, assistant IA, écriture par le chat).
  const depart = lireDepart(formData);
  let changements: Partial<typeof parsed.value> = parsed.value;
  if (depart) {
    const { data: actuelle, error: lectureError } = await supabase
      .from("notes")
      .select("titre, contenu, couleur")
      .eq("id", id)
      .maybeSingle();
    if (lectureError) {
      console.error("updateNote, lecture:", lectureError.message);
      return { error: "La note n'a pas pu être enregistrée. Réessaie." };
    }
    if (!actuelle) return { error: "Note introuvable." };
    const fusion = fusionnerAvecServeur(depart, parsed.value, actuelle);
    if (fusion.conflit) {
      return {
        error: "Cette note a été modifiée ailleurs depuis que tu l'as ouverte. Rien n'est encore enregistré.",
        conflit: actuelle,
      };
    }
    changements = { type: parsed.value.type, ...fusion.changements };
  }

  const { data: maj, error } = await supabase.from("notes").update(changements).eq("id", id).select("id");

  if (error) {
    console.error("updateNote:", error.message);
    return { error: "La note n'a pas pu être enregistrée. Réessaie." };
  }
  if (!maj || maj.length === 0) return { error: "Note introuvable." };

  try {
    const { tagIds, nouveauxNoms } = parseTagFields(formData);
    const resolvedTagIds = await resolveTagIds(supabase, tagIds, nouveauxNoms);
    const tagIdsDepart = depart ? formData.getAll("depart_tag_ids").map(String) : null;
    await syncNotesTags(supabase, id, resolvedTagIds, tagIdsDepart);
  } catch (tagError) {
    revalidatePath("/notes");
    updateTag(NOTES_TAG);
    return { error: tagError instanceof Error ? tagError.message : ERREUR_TAGS };
  }

  // Les items d'une checklist existante sont gérés en direct depuis la
  // carte/le formulaire d'édition via addNoteItem/toggleNoteItem/
  // updateNoteItemLibelle/deleteNoteItem/reorderNoteItems, pas ici. Seule
  // exception : l'item tapé sans appuyer sur « Ajouter », qui disparaissait en
  // silence à l'enregistrement.
  const nouvelItem = String(formData.get("nouvel_item") ?? "").trim().slice(0, LONGUEURS_NOTE.item);
  if (parsed.value.type === "checklist" && nouvelItem) {
    const erreurItem = await insererItem(supabase, id, nouvelItem);
    if (erreurItem) {
      console.error("updateNote, item:", erreurItem);
      revalidatePath("/notes");
      updateTag(NOTES_TAG);
      return { error: "Le dernier item n'a pas pu être ajouté. Réessaie." };
    }
  }

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
  return { error: null };
}

export async function deleteNote(id: string) {
  if (!estUuid(id)) throw new Error("Note introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("notes").delete().eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

export async function toggleEpingle(id: string, epingle: boolean) {
  if (!estUuid(id)) throw new Error("Note introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("notes").update({ epingle }).eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

// --- Items de checklist ---

export async function addNoteItem(noteId: string, libelle: string) {
  if (!estUuid(noteId)) throw new Error("Note introuvable.");
  const trimmed = libelle.trim();
  if (!trimmed) throw new Error("Le libellé de l'item est requis.");
  if (trimmed.length > LONGUEURS_NOTE.item) throw new Error("Le libellé de l'item est trop long.");

  const supabase = createAdminClient();
  const erreur = await insererItem(supabase, noteId, trimmed);
  if (erreur) throw new Error(erreur);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

export async function toggleNoteItem(id: string, coche: boolean) {
  if (!estUuid(id)) throw new Error("Élément introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("note_items").update({ coche }).eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

export async function updateNoteItemLibelle(id: string, libelle: string) {
  if (!estUuid(id)) throw new Error("Élément introuvable.");
  const trimmed = libelle.trim();
  if (!trimmed) throw new Error("Le libellé de l'item est requis.");
  if (trimmed.length > LONGUEURS_NOTE.item) throw new Error("Le libellé de l'item est trop long.");

  const supabase = createAdminClient();
  const { error } = await supabase.from("note_items").update({ libelle: trimmed }).eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

export async function deleteNoteItem(id: string) {
  if (!estUuid(id)) throw new Error("Élément introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("note_items").delete().eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

// Réordonnance simple d'un cran vers le haut ou le bas, au sein de la même
// note (même pattern que reordonnerSousTaches/reordonnerTaches dans
// src/app/actions/taches.ts — pas de drag & drop dans le codebase).
export async function reorderNoteItems(noteId: string, id: string, direction: "haut" | "bas") {
  if (!estUuid(noteId)) throw new Error("Note introuvable.");
  const supabase = createAdminClient();

  const { data: items, error } = await supabase
    .from("note_items")
    .select("id, position")
    .eq("note_id", noteId)
    .order("position", { ascending: true });

  if (error) throw new Error(error.message);
  if (!items) return;

  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return;

  const voisinIndex = direction === "haut" ? index - 1 : index + 1;
  if (voisinIndex < 0 || voisinIndex >= items.length) return;

  const ordre = [...items];
  [ordre[index], ordre[voisinIndex]] = [ordre[voisinIndex], ordre[index]];

  // Positions distinctes : simple échange. Positions égales (deux ajouts simultanés,
  // échange coupé au milieu) : l'échange ne déplacerait rien, la liste entière
  // reprend position = rang.
  const distinctes = new Set(items.map((item) => item.position)).size === items.length;
  const resultats = await Promise.all(
    ordre
      .map((item, rang) => ({ item, position: distinctes ? items[rang].position : rang }))
      .filter(({ item, position }) => item.position !== position)
      .map(({ item, position }) => supabase.from("note_items").update({ position }).eq("id", item.id))
  );
  const echec = resultats.find((resultat) => resultat.error);
  if (echec?.error) throw new Error(echec.error.message);

  revalidatePath("/notes");
  updateTag(NOTES_TAG);
}

// --- Tags sur une note ---
// Compléments granulaires à la sync tag_ids/nouveaux_tags faite dans
// createNote/updateNote : utiles pour ajouter/retirer un tag sur une note
// existante sans repasser par tout le formulaire.

// --- Lecture avec relations ---

export type NoteAvecRelations = Tables<"notes"> & {
  items: Tables<"note_items">[];
  tags: Tables<"tags">[];
};

export async function getNotesAvecRelations(): Promise<NoteAvecRelations[]> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("notes")
    .select(
      "*, note_items(id, note_id, libelle, coche, termine_le, position, created_at, updated_at), notes_tags(tag:tags(id, nom, couleur, created_at))"
    )
    .order("epingle", { ascending: false })
    .order("created_at", { ascending: false })
    .order("position", { referencedTable: "note_items", ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map(({ note_items, notes_tags, ...note }) => ({
    ...note,
    items: note_items,
    tags: notes_tags.map((nt) => nt.tag).filter((tag): tag is Tables<"tags"> => tag !== null),
  }));
}

// --- Note → tâche -------------------------------------------------------------
// La note n'est pas modifiée : la tâche garde un lien (`taches.note_id`) et la
// mention de son origine dans ses notes.

function revalidateApresCreationTache() {
  revalidateTag(TACHES_TAG, { expire: 0 });
  revalidatePath("/taches");
  revalidatePath("/agenda");
}

/** Crée une tâche à partir d'une note (titre = titre de la note, contenu en notes). */
export async function noteVersTache(noteId: string): Promise<ActionResult<{ id: string }>> {
  if (!estUuid(noteId)) return fail("Note introuvable.");
  const supabase = createAdminClient();
  const { data: note, error } = await supabase
    .from("notes")
    .select("titre, contenu, type, note_items(libelle, coche, position)")
    .eq("id", noteId)
    .maybeSingle();
  if (error) {
    console.error("noteVersTache:", error.message);
    return fail("La tâche n'a pas pu être créée. Réessaie.");
  }
  if (!note) return fail("Note introuvable.");

  // Checklist : les éléments restant à faire deviennent les notes de la tâche.
  const details =
    note.type === "checklist"
      ? [...note.note_items]
          .filter((i) => !i.coche)
          .sort((a, b) => a.position - b.position)
          .map((i) => `- ${i.libelle}`)
          .join("\n")
      : note.contenu;

  const creation = await creerTacheRapide(supabase, { titre: titreNote(note), notes: details, note_id: noteId });
  if (!creation.ok) return fail(creation.error);

  revalidateApresCreationTache();
  return ok({ id: creation.id });
}

/** Crée une tâche à partir d'un élément de checklist (l'élément reste dans la note). */
export async function noteItemVersTache(itemId: string): Promise<ActionResult<{ id: string }>> {
  if (!estUuid(itemId)) return fail("Élément introuvable.");
  const supabase = createAdminClient();
  const { data: item, error } = await supabase
    .from("note_items")
    .select("libelle, note_id, note:notes(titre)")
    .eq("id", itemId)
    .maybeSingle();
  if (error) {
    console.error("noteItemVersTache:", error.message);
    return fail("La tâche n'a pas pu être créée. Réessaie.");
  }
  if (!item) return fail("Élément introuvable.");

  const creation = await creerTacheRapide(supabase, {
    titre: item.libelle,
    notes: item.note ? `Depuis la note « ${titreNote(item.note)} »` : null,
    note_id: item.note_id,
  });
  if (!creation.ok) return fail(creation.error);

  revalidateApresCreationTache();
  return ok({ id: creation.id });
}
