"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createCollection, type CollectionFormState } from "@/app/actions/collections";
import { NOM_COLLECTION_MAX } from "@/lib/collection/nom";
import { useBackClose } from "@/hooks/useBackClose";
import { AnimatedAddCard } from "@/components/AnimatedAddCard";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, card, errorText, input, primaryButton, textButton } from "@/lib/ui";
import { PlusIcon } from "@/components/icons";

const initialState: CollectionFormState = { error: null };

export function AddCollectionToggle({ onSaved }: { onSaved?: () => void }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(createCollection, initialState);
  const prevPending = useRef(pending);
  // Champ contrôlé : React vide les champs libres après l'envoi, même refusé, et le nom tapé était perdu.
  const [nom, setNom] = useState("");
  // Une erreur d'un essai précédent ne réapparaît pas à la réouverture ni après correction.
  const [erreurVue, setErreurVue] = useState<CollectionFormState | null>(null);
  const erreur = erreurVue === state ? null : state.error;
  useBackClose(open, () => setOpen(false));

  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      setOpen(false);
      setNom("");
      onSaved?.();
    }
    prevPending.current = pending;
  }, [pending, state.error, onSaved]);

  const trigger = (
    <button type="button" onClick={() => {
        setErreurVue(state);
        setOpen(true);
      }} className={addCard}>
      <div className={addCardIcon}>
        <PlusIcon size={18} />
      </div>
      <div className="flex flex-col gap-[1px]">
        <span className={addCardTitre}>Ajouter une collection</span>
        <span className={addCardSousTitre}>Un ensemble de photos ou de liens vidéo</span>
      </div>
    </button>
  );

  return (
    <AnimatedAddCard open={open} trigger={trigger} onEchap={() => setOpen(false)}>
      <form action={formAction} className={`${card} flex flex-col gap-3`}>
        <input name="nom" aria-label="Nom de la collection" autoFocus required maxLength={NOM_COLLECTION_MAX} value={nom} onChange={(e) => {
            setNom(e.target.value);
            setErreurVue(state);
          }} placeholder="Nom de la collection" className={input} />

        {erreur && (
          <p className={errorText} role="alert">
            {erreur}
          </p>
        )}

        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? "Ajout…" : "Ajouter"}
          </button>
          <button type="button" onClick={() => setOpen(false)} className={textButton}>
            Annuler
          </button>
        </div>
      </form>
    </AnimatedAddCard>
  );
}
