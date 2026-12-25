import { creerContact, supprimerContact } from "@/app/actions/carnet-adresses";
import { ajouterArticlesCourses, annulerAjoutArticlesCourses } from "@/app/actions/courses";
import { createEvenement, deleteEvenement } from "@/app/actions/evenements";
import { ajouterALaListe, retirerDeLaListe } from "@/app/actions/films";
import { createNote, deleteNote } from "@/app/actions/notes";
import { createTache, deleteTache } from "@/app/actions/taches";
import { creerEnvie, supprimerEnvie } from "@/app/actions/wishlist";
import type { ActionResult } from "@/lib/actions/result";
import { formDataEnvie, formDataNote, formDataTache, inputEvenement, saisieContact, type Destination, type ElementSaisie } from "@/lib/saisie/compute";
import { decouperLibellesMultiples } from "@/lib/courses/compute";
import { createAdminClient } from "@/lib/supabase/admin";
import { identifiantFilm, lireIdentifiantFilm, type Classement } from "./compute";

// Ce que « Valider » écrit dans chaque module, et ce que « Annuler » défait
// (serveur uniquement). Les règles de chaque module restent dans ses propres actions.

type Creation = { ok: true; classement: Classement; avertissement?: string } | { ok: false; error: string };

type Classeur = {
  /** `id` : id de l'élément à créer ; le rejouer ne crée pas de doublon. */
  creer: (id: string, e: ElementSaisie) => Promise<Creation>;
  /** Lève en cas d'échec. */
  defaire: (c: Classement) => Promise<void>;
};

const MESSAGE_ECHEC = "L'ajout a échoué. Réessaie.";

/** Annulation par une action qui renvoie son échec au lieu de le lever. */
async function retirerTous(ids: string[], retirer: (id: string) => Promise<ActionResult<unknown>>) {
  for (const id of ids) {
    const r = await retirer(id);
    if (!r.ok) throw new Error(r.error);
  }
}

function cree(destination: Destination, id: string, avertissement?: string): Creation {
  return { ok: true, classement: { destination, ids: [id], reactives: [] }, ...(avertissement ? { avertissement } : {}) };
}

/** Sous-tâches d'une tâche qui vient d'être créée ; sans effet si un premier essai les a déjà posées. */
async function ajouterSousTaches(tacheId: string, titres: string[]): Promise<string | undefined> {
  if (titres.length === 0) return undefined;
  const supabase = createAdminClient();
  const { data: existantes, error: lectureError } = await supabase.from("sous_taches").select("id").eq("tache_id", tacheId).limit(1);
  if (!lectureError && existantes && existantes.length > 0) return undefined;
  const { error } = await supabase
    .from("sous_taches")
    .insert(titres.map((titre, ordre) => ({ tache_id: tacheId, titre, ordre })));
  if (!error) return undefined;
  // La tâche existe déjà : la déclarer en échec la ferait recréer.
  console.error("ajouterSousTaches:", error.message);
  return "Les sous-tâches n'ont pas pu être ajoutées.";
}

const CLASSEURS: Record<Destination, Classeur> = {
  tache: {
    creer: async (id, e) => {
      const formulaire = formDataTache(e);
      formulaire.set("id_impose", id);
      const r = await createTache({ error: null }, formulaire);
      if (r.error || !r.id) return { ok: false, error: r.error ?? MESSAGE_ECHEC };
      const sousTaches = await ajouterSousTaches(r.id, e.sousTaches);
      return cree("tache", r.id, [r.avertissement, sousTaches].filter(Boolean).join(" "));
    },
    defaire: async ({ ids }) => {
      for (const id of ids) await deleteTache(id);
    },
  },
  evenement: {
    creer: async (id, e) => {
      const r = await createEvenement(inputEvenement(e), id);
      return r.ok ? cree("evenement", r.data.id) : r;
    },
    defaire: ({ ids }) => retirerTous(ids, deleteEvenement),
  },
  note: {
    creer: async (id, e) => {
      const formulaire = formDataNote(e);
      formulaire.set("id_impose", id);
      const r = await createNote({ error: null }, formulaire);
      return r.error ? { ok: false, error: r.error } : cree("note", id);
    },
    defaire: async ({ ids }) => {
      for (const id of ids) await deleteNote(id);
    },
  },
  courses: {
    // Pas d'id imposé : Courses dédoublonne par libellé (un rejeu trouve « déjà présent »).
    creer: async (_id, e) => {
      const decoupe = decouperLibellesMultiples(e.articles.join("\n"));
      if (!decoupe.ok) return { ok: false, error: decoupe.erreur };
      const r = await ajouterArticlesCourses(decoupe.libelles);
      return { ok: true, classement: { destination: "courses", ids: r.idsCrees, reactives: r.idsReactives } };
    },
    defaire: ({ ids, reactives }) => annulerAjoutArticlesCourses(ids, reactives),
  },
  wishlist: {
    creer: async (id, e) => {
      const formulaire = formDataEnvie(e);
      formulaire.set("id_impose", id);
      const r = await creerEnvie(formulaire);
      return r.ok ? cree("wishlist", r.data.id) : r;
    },
    defaire: ({ ids }) => retirerTous(ids, supprimerEnvie),
  },
  film: {
    // Pas d'id imposé : un titre n'est qu'une fois dans la liste. Déjà là, il n'est
    // pas noté comme créé : « Annuler » ne doit pas l'en retirer.
    creer: async (_id, { film }) => {
      if (!film) return { ok: false, error: MESSAGE_ECHEC };
      const r = await ajouterALaListe(film);
      if (!r.ok) return r;
      return { ok: true, classement: { destination: "film", ids: r.data.ajoute ? [identifiantFilm(film.media, film.id)] : [], reactives: [] } };
    },
    defaire: ({ ids }) =>
      retirerTous(ids, async (ref) => {
        const film = lireIdentifiantFilm(ref);
        return film ? retirerDeLaListe(film.media, film.id) : { ok: false, error: `film illisible : ${ref}` };
      }),
  },
  contact: {
    creer: async (id, e) => {
      const r = await creerContact(saisieContact(e), id);
      return r.ok ? cree("contact", r.data.id) : r;
    },
    defaire: ({ ids }) => retirerTous(ids, supprimerContact),
  },
};

export async function creerElement(id: string, e: ElementSaisie): Promise<Creation> {
  try {
    return await CLASSEURS[e.type].creer(id, e);
  } catch (err) {
    console.error(`creerElement (${e.type}):`, err instanceof Error ? err.message : err);
    return { ok: false, error: MESSAGE_ECHEC };
  }
}

/** Vrai si tout ce que le classement avait créé est retiré. */
export async function defaireClassement(c: Classement): Promise<boolean> {
  try {
    await CLASSEURS[c.destination].defaire(c);
    return true;
  } catch (err) {
    console.error(`defaireClassement (${c.destination}):`, err instanceof Error ? err.message : err);
    return false;
  }
}
