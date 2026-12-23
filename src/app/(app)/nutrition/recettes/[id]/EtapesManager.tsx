"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addEtape, removeEtape, updateEtape, type EtapeFormState } from "@/app/actions/recette-etapes";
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

type EtapeRow = Tables<"recette_etapes">;

function EtapeLine({ etape, index, recetteId }: { etape: EtapeRow; index: number; recetteId: string }) {
  const [editing, setEditing] = useState(false);
  const [titre, setTitre] = useState(etape.titre ?? "");
  const [consigne, setConsigne] = useState(etape.consigne);
  const [astuce, setAstuce] = useState(etape.astuce ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <li className={`${ligneAvecControles} flex flex-col gap-2`}>
      <div className="flex flex-col gap-2">
        <div className="min-w-0">
          {editing ? (
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                placeholder="Titre (optionnel)"
                aria-label="Titre de l'étape (optionnel)"
                className={input}
              />
              <textarea
                value={consigne}
                onChange={(e) => setConsigne(e.target.value)}
                rows={3}
                placeholder="Consigne"
                aria-label="Consigne de l'étape"
                className={input}
              />
              <textarea
                value={astuce}
                onChange={(e) => setAstuce(e.target.value)}
                rows={2}
                placeholder="Astuce du chef (optionnel)"
                aria-label="Astuce du chef (optionnel)"
                className={input}
              />
            </div>
          ) : (
            <>
              <p className={nameTextComplet}>
                Étape {index + 1}
                {etape.titre ? ` — ${etape.titre}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-small text-ink">{etape.consigne}</p>
              {etape.astuce && (
                <p className="mt-1 text-caption italic text-ink-2">Astuce : {etape.astuce}</p>
              )}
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
                    const resultat = await runAction(() => updateEtape(etape.id, recetteId, titre, consigne, astuce), {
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
                  setTitre(etape.titre ?? "");
                  setConsigne(etape.consigne);
                  setAstuce(etape.astuce ?? "");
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
                  // Suppression différée : l'étape disparaît tout de suite (les
                  // suivantes se renumérotent), « Annuler » la ramène pendant le
                  // délai du toast.
                  supprimerAvecAnnulation({
                    texte: `Étape ${index + 1} supprimée`,
                    ariaLabel: `Annuler la suppression de l'étape ${index + 1}`,
                    masque: { type: "recette-etape", id: etape.id },
                    supprimer: () => removeEtape(etape.id, recetteId),
                    erreur: `Impossible de supprimer l'étape ${index + 1}. Réessaie.`,
                  })
                }
                aria-label={`Supprimer l'étape ${index + 1}`}
                className={boutonSupprimerLigne}
              >
                Supprimer
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

const initialState: EtapeFormState = { error: null };

function AddEtapeForm({ recetteId }: { recetteId: string }) {
  const { state, onSubmit, pending } = useFormulaireAction(addEtape, initialState);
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

      <input
        name="titre"
        placeholder="Titre (optionnel, ex. Aux fourneaux !)"
        aria-label="Titre de l'étape (optionnel)"
        className={input}
      />
      <textarea name="consigne" placeholder="Consigne" aria-label="Consigne de l'étape" rows={3} required className={input} />
      <textarea
        name="astuce"
        placeholder="Astuce du chef (optionnel)"
        aria-label="Astuce du chef (optionnel)"
        rows={2}
        className={input}
      />

      {state.error && (
        <p className={errorText} role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Ajout…" : "Ajouter l'étape"}
      </button>
    </form>
  );
}

export function EtapesManager({ recetteId, etapes }: { recetteId: string; etapes: EtapeRow[] }) {
  // Étapes en cours de suppression (toast « Annuler » encore affiché) : cachées.
  const masquees = useMasques("recette-etape");
  const visibles = etapes.filter((e) => !masquees.has(e.id));
  return (
    <div className="flex flex-col gap-3">
      {visibles.length === 0 ? (
        <p className="text-small text-ink-2">Aucune étape pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visibles.map((etape, index) => (
            <EtapeLine key={etape.id} etape={etape} index={index} recetteId={recetteId} />
          ))}
        </ul>
      )}

      <AddEtapeForm recetteId={recetteId} />
    </div>
  );
}
