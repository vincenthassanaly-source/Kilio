"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { guillemetsPostgrest } from "@/lib/supabase/like";
import { contient, extraitAutour, motifSansAccents, sansAccents } from "@/lib/recherche/texte";
import { sousTitreEvenement } from "@/lib/recherche/evenement";
import { aujourdhuiParis } from "@/lib/date/paris";

export type ModuleRecherche = "notes" | "taches" | "evenements" | "recettes" | "courses";

export type ResultatRecherche = {
  id: string;
  module: ModuleRecherche;
  titre: string;
  sousTitre?: string;
  href: string;
};

const LIMITE_PAR_MODULE = 5;
// Le motif `ilike` est volontairement large (une voyelle vaut n'importe quel
// caractère, pour ignorer les accents) : on relit large, le tri fin se fait ici.
// 1000 = plafond de lignes de PostgREST.
const LIGNES_LUES = 1000;

export async function rechercheGlobale(query: string): Promise<ResultatRecherche[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const supabase = createAdminClient();
  const like = motifSansAccents(q);
  const likeOr = guillemetsPostgrest(like);

  const sources = await Promise.allSettled([
    supabase
      .from("notes")
      .select("id, titre, contenu")
      .or(`titre.ilike.${likeOr},contenu.ilike.${likeOr}`)
      .order("updated_at", { ascending: false })
      .limit(LIGNES_LUES),
    supabase
      .from("taches")
      .select("id, titre, echeance, fait, liste:listes_taches(nom)")
      .ilike("titre", like)
      .order("fait", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(LIGNES_LUES),
    supabase.from("recettes").select("id, nom").ilike("nom", like).order("nom").limit(LIGNES_LUES),
    supabase
      .from("courses_items")
      .select("id, libelle")
      .ilike("libelle", like)
      .order("coche", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(LIGNES_LUES),
    supabase
      .from("evenements")
      .select("id, titre, notes, date, heure, toute_la_journee, recurrence_frequence, recurrence_fin")
      .or(`titre.ilike.${likeOr},notes.ilike.${likeOr}`)
      .order("date", { ascending: false })
      .limit(LIGNES_LUES),
    supabase
      .from("note_items")
      .select("note_id, libelle, note:notes(titre)")
      .ilike("libelle", like)
      .limit(LIGNES_LUES),
  ]);
  const [notesResult, tachesResult, recettesResult, coursesResult, evenementsResult, noteItemsResult] = sources;

  // Une source en échec (table absente, requête invalide) se traduisait par
  // « aucun résultat » sans aucune trace : on la journalise.
  const sourcesEnEchec = sources.flatMap((r) =>
    r.status === "rejected" ? [r.reason] : r.value.error ? [r.value.error] : []
  );
  if (sourcesEnEchec.length > 0) console.error("rechercheGlobale : sources en échec", sourcesEnEchec);
  // Tout a échoué (base injoignable) : l'écran doit dire que la recherche a
  // échoué, pas qu'il n'y a « aucun résultat ».
  if (sourcesEnEchec.length === sources.length) throw new Error("Recherche indisponible.");

  const resultats: ResultatRecherche[] = [];

  if (notesResult.status === "fulfilled" && notesResult.value.data) {
    for (const note of notesResult.value.data) {
      if (!contient(note.titre, q) && !contient(note.contenu, q)) continue;
      resultats.push({
        id: note.id,
        module: "notes",
        titre: note.titre,
        sousTitre: extraitAutour(note.contenu, q) || undefined,
        href: "/notes",
      });
    }
  }

  if (tachesResult.status === "fulfilled" && tachesResult.value.data) {
    for (const tache of tachesResult.value.data) {
      if (!contient(tache.titre, q)) continue;
      resultats.push({
        id: tache.id,
        module: "taches",
        titre: tache.titre,
        sousTitre: [tache.liste?.nom, tache.fait ? "Terminée" : null].filter(Boolean).join(" · ") || undefined,
        // Une tâche datée s'ouvre dans l'agenda (deep-link ?tache=).
        href: tache.echeance ? `/agenda?tache=${tache.id}` : "/taches",
      });
    }
  }

  if (evenementsResult.status === "fulfilled" && evenementsResult.value.data) {
    const today = aujourdhuiParis();
    for (const evenement of evenementsResult.value.data) {
      if (!contient(evenement.titre, q) && !contient(evenement.notes, q)) continue;
      const { date, texte } = sousTitreEvenement(evenement, today);
      resultats.push({
        id: evenement.id,
        module: "evenements",
        titre: evenement.titre,
        sousTitre: texte,
        href: `/agenda?date=${date}`,
      });
    }
  }

  // Éléments de checklist : un résultat par note déjà trouvée par titre/contenu
  // est inutile, on l'ajoute seulement si la note n'est pas déjà dans la liste.
  if (noteItemsResult.status === "fulfilled" && noteItemsResult.value.data) {
    const dejaVues = new Set(resultats.filter((r) => r.module === "notes").map((r) => r.id));
    for (const item of noteItemsResult.value.data) {
      if (dejaVues.has(item.note_id) || !contient(item.libelle, q)) continue;
      dejaVues.add(item.note_id);
      resultats.push({
        id: item.note_id,
        module: "notes",
        titre: item.note?.titre || "Note",
        sousTitre: item.libelle,
        href: "/notes",
      });
    }
  }

  if (recettesResult.status === "fulfilled" && recettesResult.value.data) {
    for (const recette of recettesResult.value.data) {
      if (!contient(recette.nom, q)) continue;
      resultats.push({
        id: recette.id,
        module: "recettes",
        titre: recette.nom,
        href: `/nutrition/recettes/${recette.id}`,
      });
    }
  }

  if (coursesResult.status === "fulfilled" && coursesResult.value.data) {
    for (const item of coursesResult.value.data) {
      if (!contient(item.libelle, q)) continue;
      resultats.push({
        id: item.id,
        module: "courses",
        titre: item.libelle,
        href: "/courses",
      });
    }
  }

  // Titres qui commencent par la recherche d'abord (tri stable), puis les
  // premiers de chaque module.
  const debut = sansAccents(q);
  const parModule = new Map<ModuleRecherche, number>();
  return resultats
    .sort((a, b) => Number(sansAccents(b.titre).startsWith(debut)) - Number(sansAccents(a.titre).startsWith(debut)))
    .filter((r) => {
      const n = (parModule.get(r.module) ?? 0) + 1;
      parModule.set(r.module, n);
      return n <= LIMITE_PAR_MODULE;
    });
}
