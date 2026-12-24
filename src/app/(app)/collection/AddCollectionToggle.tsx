"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createCollection } from "@/app/actions/collections";
import { runAction } from "@/lib/actions/runAction";
import { showErrorToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { AnimatedAddCard } from "@/components/AnimatedAddCard";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, card, errorText, input, primaryButton, textButton } from "@/lib/ui";
import { PlusIcon } from "@/components/icons";

export function AddCollectionToggle({ onSaved }: { onSaved?: () => void }) {
  const [open, setOpen] = useState(false);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const idErreur = useId();
  // Gardé d'un essai à l'autre : une réponse perdue ne crée pas deux collections.
  const idCollection = useRef<string | null>(null);
  // Le formulaire refermé emporte le focus : la carte « Ajouter » le reprend en réapparaissant.
  const champ = useRef<HTMLInputElement>(null);
  const rendreFocus = useRef(false);
  function fermer() {
    rendreFocus.current = true;
    setOpen(false);
  }
  useBackClose(open, fermer);

  // Formulaire refermé (Retour) ou écran quitté pendant l'envoi : l'échec s'affiche en bas de l'écran.
  const visible = useRef(false);
  useEffect(() => {
    visible.current = open;
    return () => {
      visible.current = false;
    };
  }, [open]);

  // Le nom reste à l'écran après un échec, coupure réseau comprise (sans
  // `runAction`, elle remplaçait tout l'écran par la page d'erreur).
  async function creer(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!nom.trim()) {
      setErreur("Le nom est requis.");
      champ.current?.focus();
      return;
    }
    setErreur(null);
    setPending(true);
    idCollection.current ??= crypto.randomUUID();
    const formData = new FormData();
    formData.set("nom", nom);
    formData.set("id", idCollection.current);
    const resultat = await runAction(() => createCollection({ error: null }, formData), {
      silencieux: true,
      erreur: "La collection n'a pas pu être créée. Réessaie.",
    });
    setPending(false);
    const echec = resultat.ok ? resultat.data.error : resultat.error;
    if (echec) {
      setErreur(echec);
      if (!visible.current) showErrorToast(echec);
      return;
    }
    idCollection.current = null;
    setNom("");
    if (visible.current) fermer();
    onSaved?.();
  }

  function annuler() {
    fermer();
    setNom("");
    setErreur(null);
    idCollection.current = null;
  }

  const trigger = (
    <button
      type="button"
      ref={(bouton) => {
        if (!bouton || !rendreFocus.current) return;
        rendreFocus.current = false;
        bouton.focus({ preventScroll: true });
      }}
      onClick={() => setOpen(true)}
      className={addCard}
    >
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
    <AnimatedAddCard open={open} trigger={trigger}>
      <form onSubmit={creer} noValidate className={`${card} flex flex-col gap-3`}>
        <input
          ref={champ}
          name="nom"
          aria-label="Nom de la collection"
          autoFocus
          required
          value={nom}
          onChange={(e) => {
            setNom(e.target.value);
            // Un autre nom est une autre collection, pas un nouvel essai de la première.
            idCollection.current = null;
          }}
          readOnly={pending}
          aria-invalid={erreur !== null}
          aria-describedby={erreur ? idErreur : undefined}
          placeholder="Nom de la collection"
          className={input}
        />

        {erreur && (
          <p id={idErreur} className={errorText} role="alert">
            {erreur}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? "Ajout…" : "Ajouter"}
          </button>
          <button type="button" onClick={annuler} disabled={pending} className={textButton}>
            Annuler
          </button>
        </div>
      </form>
    </AnimatedAddCard>
  );
}
