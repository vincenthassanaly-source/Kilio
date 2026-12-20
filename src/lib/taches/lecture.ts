import { fetchAllRows } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/supabase/types";
import { nomListeDejaPris } from "@/lib/taches/compute";
import type { SupabaseClient } from "@/lib/taches/stockage";

export type TacheAvecRelations = Tables<"taches"> & {
  liste: Pick<Tables<"listes_taches">, "id" | "nom" | "couleur"> | null;
  sous_taches: Tables<"sous_taches">[];
  tags: Tables<"tags">[];
  images: Tables<"tache_images">[];
};

export type ComptesParListe = Record<string, { total: number; faites: number }>;

type TacheBrute = Tables<"taches"> & {
  liste: TacheAvecRelations["liste"];
  sous_taches: Tables<"sous_taches">[];
  taches_tags: { tag: Pick<Tables<"tags">, "id" | "nom" | "couleur"> | null }[];
  tache_images: Tables<"tache_images">[];
};

// Aplatit les relations PostgREST : `taches_tags(tag)` devient `tags` (les
// tags nuls, orphelins, sont écartés) et `tache_images` devient `images`.
export function aplatirRelationsTache({ taches_tags, tache_images, ...tache }: TacheBrute): TacheAvecRelations {
  return {
    ...tache,
    tags: taches_tags.map((tt) => tt.tag).filter((tag): tag is Tables<"tags"> => tag !== null),
    images: tache_images,
  };
}

export async function lireTachesAvecRelations(supabase: SupabaseClient): Promise<TacheAvecRelations[]> {
  // PostgREST plafonne à 1000 lignes : pagination, avec `id` en dernier critère
  // pour un ordre stable d'une page à l'autre.
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("taches")
      .select(
        "*, liste:listes_taches(id, nom, couleur), sous_taches(id, tache_id, titre, fait, termine_le, ordre, created_at), taches_tags(tag:tags(id, nom, couleur)), tache_images(id, tache_id, url, ordre, created_at)"
      )
      .order("fait", { ascending: true })
      .order("ordre", { ascending: true })
      .order("echeance", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .order("ordre", { referencedTable: "sous_taches", ascending: true })
      .order("ordre", { referencedTable: "tache_images", ascending: true })
      .range(from, to)
  );

  return data.map(aplatirRelationsTache);
}

export function compterTachesParListe(taches: { liste_id: string; fait: boolean }[]): ComptesParListe {
  const comptes: ComptesParListe = {};
  for (const { liste_id, fait } of taches) {
    const compte = (comptes[liste_id] ??= { total: 0, faites: 0 });
    compte.total++;
    if (fait) compte.faites++;
  }
  return comptes;
}

export async function lireComptesTachesParListe(supabase: SupabaseClient): Promise<ComptesParListe> {
  const data = await fetchAllRows((from, to) =>
    supabase.from("taches").select("liste_id, fait").order("id", { ascending: true }).range(from, to)
  );
  return compterTachesParListe(data);
}

// Deux listes du même nom seraient indiscernables dans les sélecteurs : refus
// en français (jamais le message Postgres brut). Renvoie le message d'erreur,
// ou `null` si le nom est libre.
export async function verifierNomListeLibre(
  supabase: SupabaseClient,
  nom: string,
  idExclu?: string
): Promise<string | null> {
  const { data, error } = await supabase.from("listes_taches").select("id, nom");
  if (error) {
    console.error(`[listes] lecture des noms impossible : ${error.message}`);
    return "Impossible de vérifier le nom de la liste. Réessaie.";
  }
  return nomListeDejaPris(data ?? [], nom, idExclu)
    ? `Une liste « ${nom} » existe déjà. Choisis un autre nom.`
    : null;
}
