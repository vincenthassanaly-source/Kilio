"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  addIngredient,
  removeIngredient,
  updateIngredient,
  type IngredientFormState,
} from "@/app/actions/recette-ingredients";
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
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { nutritionAliment, rechercherCatalogue, type CatalogueAliment } from "@/lib/nutrition/compute";
import { anneauFocus as focusRing, ligneAvecControles } from "../../styles";
import { boutonSupprimerLigne } from "../../suppressionLigne";
import { useEditionLigne } from "./useEditionLigne";

const UNITE_LABEL: Record<string, string> = { g: "g", ml: "ml", piece: "pièce" };

function uniteAccordee(unite: string, quantite: number): string {
  return unite === "piece" && quantite >= 2 ? "pièces" : UNITE_LABEL[unite];
}

type IngredientRow = Tables<"recette_ingredients"> & {
  aliment: Tables<"aliments">;
};

function IngredientLine({
  ingredient,
  recetteId,
}: {
  ingredient: IngredientRow;
  recetteId: string;
}) {
  const [quantite, setQuantite] = useState(String(ingredient.quantite));
  const { edition, erreur, enCours, formulaire, boutonModifier, ouvrir, fermer, enregistrer } = useEditionLigne(() => {
    setQuantite(String(ingredient.quantite));
  });

  return (
    <li className={ligneAvecControles}>
      <form
        ref={formulaire}
        noValidate
        onSubmit={enregistrer(() => updateIngredient(ingredient.id, recetteId, Number(quantite)))}
        className="flex flex-col gap-2"
      >
        <div className="min-w-0">
          <p className={nameTextComplet}>{ingredient.aliment.nom}</p>
          {edition ? (
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={quantite}
                onChange={(e) => setQuantite(e.target.value)}
                aria-label={`Quantité de ${ingredient.aliment.nom}`}
                className={`w-24 ${input}`}
              />
              <span className="text-small text-ink-2">{UNITE_LABEL[ingredient.unite]}</span>
            </div>
          ) : (
            <p className="text-caption tabular-nums text-ink-2">
              {Number(ingredient.quantite).toLocaleString("fr-FR")} {uniteAccordee(ingredient.unite, Number(ingredient.quantite))}
            </p>
          )}
          {erreur && (
            <p className={errorText} role="alert">
              {erreur}
            </p>
          )}
        </div>
        <div className={actionsLigne}>
          {/* Clés : sans elles, React réutilise le bouton « Modifier » en
              « Enregistrer » pendant le clic, qui soumettrait le formulaire. */}
          {edition ? (
            <>
              <button key="enregistrer" type="submit" disabled={enCours} className={ghostButton}>
                {enCours ? "Enregistrement…" : "Enregistrer"}
              </button>
              <button key="annuler" type="button" disabled={enCours} onClick={fermer} className={ghostButton}>
                Annuler
              </button>
            </>
          ) : (
            <>
              <button
                key="modifier"
                ref={boutonModifier}
                type="button"
                onClick={ouvrir}
                aria-label={`Modifier la quantité de « ${ingredient.aliment.nom} »`}
                className={ghostButton}
              >
                Modifier
              </button>
              <button
                type="button"
                onClick={() =>
                  // Suppression différée : la ligne disparaît tout de suite,
                  // « Annuler » la ramène pendant le délai du toast. Les macros de
                  // la recette (calculées côté serveur) suivent à l'expiration.
                  supprimerAvecAnnulation({
                    texte: `« ${ingredient.aliment.nom} » retiré de la recette`,
                    ariaLabel: `Annuler le retrait de « ${ingredient.aliment.nom} »`,
                    masque: { type: "recette-ingredient", id: ingredient.id },
                    supprimer: () => removeIngredient(ingredient.id, recetteId),
                    erreur: `Impossible de retirer « ${ingredient.aliment.nom} ». Réessaie.`,
                  })
                }
                aria-label={`Retirer « ${ingredient.aliment.nom} »`}
                className={boutonSupprimerLigne}
              >
                Retirer
              </button>
            </>
          )}
        </div>
      </form>
    </li>
  );
}

const initialState: IngredientFormState = { error: null };


/** Aliments de la base au format du catalogue du Carnet, pour réutiliser sa recherche. */
function versCatalogue(aliments: Tables<"aliments">[]): CatalogueAliment[] {
  return aliments.map((a) => ({
    type: "aliment",
    id: a.id,
    nom: a.nom,
    categorie: a.categorie,
    unite: a.unite,
    poidsUniteG: a.poids_unite_g,
    par100: nutritionAliment(a, 100),
  }));
}

/**
 * Ajout d'un ingrédient : recherche dans les aliments (même recherche
 * tolérante aux accents que le Carnet, `rechercherCatalogue`) au lieu d'un
 * menu déroulant de toute la base, puis quantité.
 */
function AddIngredientForm({
  recetteId,
  aliments,
}: {
  recetteId: string;
  aliments: Tables<"aliments">[];
}) {
  const uid = useId();
  const { state, onSubmit, pending } = useFormulaireAction(addIngredient, initialState);
  const [alimentId, setAlimentId] = useState("");
  const [requete, setRequete] = useState("");
  const requeteDifferee = useDeferredValue(requete);
  const formRef = useRef<HTMLFormElement>(null);
  const prevPending = useRef(pending);
  const catalogue = useMemo(() => versCatalogue(aliments), [aliments]);
  const resultats = useMemo(
    () => rechercherCatalogue(catalogue, requeteDifferee, 8) as CatalogueAliment[],
    [catalogue, requeteDifferee]
  );

  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      formRef.current?.reset();
      setAlimentId("");
      setRequete("");
    }
    prevPending.current = pending;
  }, [pending, state.error]);

  if (aliments.length === 0) {
    return (
      <p className="text-small text-ink-2">
        Aucun aliment en base pour l&apos;instant : impossible de composer cette recette. Demande à Claude d&apos;en ajouter dans le chat, puis reviens ici.
      </p>
    );
  }

  const selected = aliments.find((a) => a.id === alimentId);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="recette_id" value={recetteId} />
      <input type="hidden" name="aliment_id" value={alimentId} />
      <input type="hidden" name="unite" value={selected?.unite ?? ""} />

      {selected ? (
        <div className="flex items-center gap-2">
          <p className={`${nameTextComplet} min-w-0 flex-1 font-semibold`}>{selected.nom}</p>
          <button type="button" onClick={() => setAlimentId("")} className={ghostButton}>
            Changer
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-recherche`} className="sr-only">
            Rechercher un ingrédient
          </label>
          <input
            id={`${uid}-recherche`}
            type="search"
            value={requete}
            onChange={(e) => setRequete(e.target.value)}
            placeholder="Rechercher un ingrédient…"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            className={input}
          />
          {requete.trim() !== "" &&
            (resultats.length === 0 ? (
              <p className="px-1 py-2 text-small text-ink-2">
                Aucun aliment pour « {requete.trim()} ». Pour l&apos;ajouter, demande-le à Claude dans le chat.
              </p>
            ) : (
              <ul className="-mx-1 flex flex-col" aria-label="Aliments trouvés">
                {resultats.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setAlimentId(a.id)}
                      className={`flex min-h-11 w-full items-center rounded-xl px-2 text-left transition-colors hover:bg-surface-alt ${focusRing}`}
                    >
                      <span className={nameTextComplet}>{a.nom}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}

      {selected && (
        <div className="flex items-center gap-2">
          <label htmlFor={`${uid}-quantite`} className="text-label font-medium text-ink">
            Quantité
          </label>
          <input
            id={`${uid}-quantite`}
            name="quantite"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            required
            className={`w-24 ${input}`}
          />
          <span className="text-small text-ink-2">{UNITE_LABEL[selected.unite]}</span>
        </div>
      )}

      {state.error && (
        <p className={errorText} role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending || !selected} className={primaryButton}>
        {pending ? "Ajout…" : "Ajouter l'ingrédient"}
      </button>
    </form>
  );
}

export function IngredientManager({
  recetteId,
  ingredients,
  aliments,
  hideEmptyMessage = false,
}: {
  recetteId: string;
  ingredients: IngredientRow[];
  aliments: Tables<"aliments">[];
  hideEmptyMessage?: boolean;
}) {
  // Ingrédients en cours de suppression (toast « Annuler » encore affiché) : cachés.
  const masques = useMasques("recette-ingredient");
  const visibles = ingredients.filter((i) => !masques.has(i.id));
  return (
    <div className="flex flex-col gap-3">
      {visibles.length === 0 ? (
        hideEmptyMessage ? null : <p className="text-small text-ink-2">Aucun ingrédient pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visibles.map((ing) => (
            <IngredientLine key={ing.id} ingredient={ing} recetteId={recetteId} />
          ))}
        </ul>
      )}

      <AddIngredientForm recetteId={recetteId} aliments={aliments} />
    </div>
  );
}
