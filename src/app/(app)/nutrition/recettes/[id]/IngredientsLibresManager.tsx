"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  addIngredientLibre,
  removeIngredientLibre,
  updateIngredientLibre,
  type IngredientLibreFormState,
} from "@/app/actions/recette-ingredients-libres";
import { useFormulaireAction } from "@/hooks/useFormulaireAction";
import type { Tables } from "@/lib/supabase/types";
import {
  actionsLigne,
  errorText,
  ghostButton,
  input,
  nameTextComplet,
  primaryButton,
} from "@/lib/ui";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { ligneAvecControles } from "../../styles";
import { boutonSupprimerLigne } from "../../suppressionLigne";

type IngredientLibreRow = Tables<"recette_ingredients_libres">;

function IngredientLibreLine({
  ingredient,
  recetteId,
}: {
  ingredient: IngredientLibreRow;
  recetteId: string;
}) {
  const [editing, setEditing] = useState(false);
  const [nom, setNom] = useState(ingredient.nom);
  const [quantite, setQuantite] = useState(ingredient.quantite ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className={`${ligneAvecControles} flex flex-col gap-2`}>
      <div className="min-w-0">
        {editing ? (
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              aria-label={`Nom de l'ingrédient « ${ingredient.nom} »`}
              className={input}
            />
            <input
              type="text"
              value={quantite}
              onChange={(e) => setQuantite(e.target.value)}
              placeholder="Quantité (ex. 1 sachet)"
              aria-label={`Quantité de « ${ingredient.nom} »`}
              className={input}
            />
          </div>
        ) : (
          <>
            <p className={nameTextComplet}>{ingredient.nom}</p>
            {ingredient.quantite && <p className="text-caption text-ink-2">{ingredient.quantite}</p>}
          </>
        )}
        {error && (
          <p className={errorText} role="alert">
            {error}
          </p>
        )}
      </div>
      <div className={actionsLigne}>
        {editing ? (
          <>
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  // `runAction` : l'échec (retourné ou réseau) devient un message,
                  // jamais une exception qui remonterait à l'écran d'erreur.
                  const resultat = await runAction(() => updateIngredientLibre(ingredient.id, recetteId, nom, quantite), {
                    silencieux: true,
                  });
                  if (resultat.ok) setEditing(false);
                  else setError(resultat.error);
                });
              }}
              className={ghostButton}
            >
              {isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNom(ingredient.nom);
                setQuantite(ingredient.quantite ?? "");
                setEditing(false);
              }}
              className={ghostButton}
            >
              Annuler
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setEditing(true)} className={ghostButton}>
              Modifier
            </button>
            <button
              type="button"
              onClick={() =>
                // Suppression différée : la ligne disparaît tout de suite,
                // « Annuler » la ramène pendant le délai du toast.
                supprimerAvecAnnulation({
                  texte: `« ${ingredient.nom} » retiré de la recette`,
                  ariaLabel: `Annuler le retrait de « ${ingredient.nom} »`,
                  masque: { type: "recette-ingredient-libre", id: ingredient.id },
                  supprimer: () => removeIngredientLibre(ingredient.id, recetteId),
                  erreur: `Impossible de retirer « ${ingredient.nom} ». Réessaie.`,
                })
              }
              aria-label={`Retirer « ${ingredient.nom} »`}
              className={boutonSupprimerLigne}
            >
              Retirer
            </button>
          </>
        )}
      </div>
    </li>
  );
}

const initialState: IngredientLibreFormState = { error: null };

function AddIngredientLibreForm({ recetteId }: { recetteId: string }) {
  const { state, onSubmit, pending } = useFormulaireAction(addIngredientLibre, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const prevPending = useRef(pending);

  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      formRef.current?.reset();
    }
    prevPending.current = pending;
  }, [pending, state.error]);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="recette_id" value={recetteId} />

      <div className="flex gap-2">
        <input name="nom" placeholder="Ingrédient" aria-label="Nom de l'ingrédient" required className={`min-w-0 flex-1 ${input}`} />
        <input name="quantite" placeholder="Quantité" aria-label="Quantité (optionnel)" className={`w-28 ${input}`} />
      </div>

      {state.error && (
        <p className={errorText} role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Ajout…" : "Ajouter l'ingrédient"}
      </button>
    </form>
  );
}

export function IngredientsLibresManager({
  recetteId,
  ingredients,
}: {
  recetteId: string;
  ingredients: IngredientLibreRow[];
}) {
  // Ingrédients en cours de suppression (toast « Annuler » encore affiché) : cachés.
  const masques = useMasques("recette-ingredient-libre");
  const visibles = ingredients.filter((i) => !masques.has(i.id));
  return (
    <div className="flex flex-col gap-3">
      {visibles.length === 0 ? (
        <p className="text-small text-ink-2">Aucun ingrédient pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visibles.map((ing) => (
            <IngredientLibreLine key={ing.id} ingredient={ing} recetteId={recetteId} />
          ))}
        </ul>
      )}

      <AddIngredientLibreForm recetteId={recetteId} />
    </div>
  );
}
