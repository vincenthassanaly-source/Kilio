import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { RecetteHeader } from "./RecetteHeader";
import { RecetteMacros } from "./RecetteMacros";
import { IngredientManager } from "./IngredientManager";
import { IngredientsLibresManager } from "./IngredientsLibresManager";
import { EtapesSection } from "./EtapesSection";
import { SynchroCatalogue } from "./SynchroCatalogue";
import { estUuid } from "@/lib/uuid";
import { hasNutritionOverride, nutritionFromOverride, nutritionRecette } from "@/lib/nutrition/compute";
import { pillTag, sectionTitle } from "@/lib/ui";

export default async function RecetteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Adresse abîmée : Postgres refuserait l'identifiant, ce n'est pas une panne.
  if (!estUuid(id)) notFound();
  await connection();
  const supabase = createAdminClient();

  const lectures = await Promise.all([
      supabase.from("recettes").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("recette_ingredients")
        .select("*, aliment:aliments(*)")
        .eq("recette_id", id)
        .order("id"),
      supabase.from("aliments").select("*").order("nom", { ascending: true }),
      supabase
        .from("recette_ingredients_libres")
        .select("*")
        .eq("recette_id", id)
        .order("ordre"),
      supabase.from("recette_etapes").select("*").eq("recette_id", id).order("ordre"),
      supabase.from("journal_repas").select("id").eq("recette_id", id),
      supabase.from("menus_repas").select("id").eq("recette_id", id),
    ]);
  const [
    { data: recette },
    { data: ingredients },
    { data: aliments },
    { data: ingredientsLibres },
    { data: etapes },
    { data: repasCarnet },
    { data: repasMenus },
  ] = lectures;

  // Une panne ne doit pas se lire comme « recette introuvable » ni « aucun
  // ingrédient » : l'écran d'erreur propose « Réessayer ».
  const erreur = lectures.find((l) => l.error)?.error;
  if (erreur) {
    console.error("Recette : lecture impossible", erreur);
    throw new Error("Recette illisible");
  }

  if (!recette) {
    notFound();
  }

  const isHelloFresh = recette.source === "hellofresh";
  const hasIngredientsLibres = (ingredientsLibres ?? []).length > 0;
  const overridden = hasNutritionOverride(recette);
  const perPortion = overridden
    ? nutritionFromOverride(recette, 1)
    : nutritionRecette(ingredients ?? [], recette.portions, 1);
  const showMacros = overridden || (ingredients ?? []).length > 0;

  return (
    <div className="flex flex-col gap-6">
      <RecetteHeader recette={recette} nbCarnet={repasCarnet?.length ?? 0} nbMenus={repasMenus?.length ?? 0} />
      <SynchroCatalogue id={recette.id} nom={recette.nom} parPortion={perPortion} />
      {showMacros && <RecetteMacros recetteId={recette.id} nom={recette.nom} perPortion={perPortion} detail={overridden ? recette : undefined} />}

      {recette.ustensiles && recette.ustensiles.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className={sectionTitle}>Ustensiles</h2>
          <div className="flex flex-wrap gap-1.5">
            {recette.ustensiles.map((u) => (
              <span key={u} className={pillTag}>
                {u}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h2 className={sectionTitle}>Ingrédients</h2>
        {isHelloFresh ? (
          <IngredientsLibresManager recetteId={id} ingredients={ingredientsLibres ?? []} />
        ) : (
          <>
            <IngredientManager
              recetteId={id}
              ingredients={ingredients ?? []}
              aliments={aliments ?? []}
              hideEmptyMessage={hasIngredientsLibres}
            />
            {hasIngredientsLibres && (
              <IngredientsLibresManager recetteId={id} ingredients={ingredientsLibres ?? []} />
            )}
          </>
        )}
      </div>

      <EtapesSection recetteId={id} etapes={etapes ?? []} toujours={isHelloFresh} />
    </div>
  );
}
