// Appelée une fois par jour par pg_cron (cf.
// scripts/migration-nettoyage-auto-2026-09-11.sql), avant les rappels de
// tâches/documents. Supprime définitivement, dans tous les modules
// concernés, les items marqués « fait »/« coché » depuis plus de
// delai_jours (réglage lu dans reglages_nettoyage, ligne unique).
//
// termine_le (colonne dédiée sur chaque table, maintenue par le trigger
// set_termine_le()) sert de référence : contrairement à updated_at, elle ne
// change que lors du passage à « fait »/« coché », pas à chaque édition.
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// La suppression se fait uniquement sur termine_le. Pas d'ordre particulier requis
// pour les clés étrangères : supprimer une tâche emporte ses sous-tâches et les
// lignes de ses images par cascade ; ses photos, elles, vivent dans le Storage et
// sont retirées AVANT (la cascade ne les atteint pas, elles y restaient à vie).
const TABLES = ["taches", "sous_taches", "courses_items", "note_items"] as const;
const BUCKET_IMAGES = "tache-images";
const TAILLE_LOT = 100;

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

/** Retire du Storage les photos des tâches sur le point d'être supprimées. Rend un message en cas d'échec. */
async function supprimerPhotosDesTaches(seuilISO: string): Promise<string | null> {
  const { data: taches, error } = await supabase.from("taches").select("id, tache_images(url)").lt("termine_le", seuilISO);
  if (error) return error.message;
  const chemins = (taches ?? [])
    .flatMap((t) => t.tache_images as { url: string }[])
    .map((image) => image.url.split(`/${BUCKET_IMAGES}/`)[1])
    .filter((chemin) => Boolean(chemin));
  for (let i = 0; i < chemins.length; i += TAILLE_LOT) {
    const { error: erreurStorage } = await supabase.storage.from(BUCKET_IMAGES).remove(chemins.slice(i, i + TAILLE_LOT));
    if (erreurStorage) return erreurStorage.message;
  }
  return null;
}

Deno.serve(async () => {
  const { data: reglages, error: reglagesError } = await supabase
    .from("reglages_nettoyage")
    .select("actif, delai_jours")
    .eq("id", 1)
    .single();
  if (reglagesError) {
    console.error(`[nettoyage-auto] ${reglagesError.message}`);
    return json({ error: reglagesError.message }, 500);
  }
  if (!reglages.actif) return json({ message: "Nettoyage désactivé." });

  const seuil = new Date();
  seuil.setDate(seuil.getDate() - reglages.delai_jours);
  const seuilISO = seuil.toISOString();

  const supprimes: Record<string, number> = {};
  const erreurs: Record<string, string> = {};

  for (const table of TABLES) {
    if (table === "taches") {
      // Photos non supprimées : les tâches attendent le passage de demain.
      const erreurPhotos = await supprimerPhotosDesTaches(seuilISO);
      if (erreurPhotos) {
        erreurs.taches = erreurPhotos;
        continue;
      }
    }
    const { data, error } = await supabase.from(table).delete().lt("termine_le", seuilISO).select("id");
    if (error) erreurs[table] = error.message;
    else supprimes[table] = data?.length ?? 0;
  }

  if (Object.keys(erreurs).length === 0) {
    const { error } = await supabase
      .from("reglages_nettoyage")
      .update({ derniere_execution: new Date().toISOString() })
      .eq("id", 1);
    if (error) erreurs.reglages_nettoyage = error.message;
  }

  const corps = { delaiJours: reglages.delai_jours, supprimes };
  if (Object.keys(erreurs).length === 0) return json(corps);
  console.error(`[nettoyage-auto] ${JSON.stringify(erreurs)}`);
  return json({ ...corps, erreurs }, 500);
});
