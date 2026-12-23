"use client";

import { useState } from "react";
import { AddCourseForm } from "./AddCourseForm";
import { PlusIcon } from "@/components/icons";
import { useBackClose } from "@/hooks/useBackClose";
import { AnimatedAddCard } from "@/components/AnimatedAddCard";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, card, textButton } from "@/lib/ui";

export function AddCourseToggle() {
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));

  const trigger = (
    <button type="button" onClick={() => setOpen(true)} className={addCard}>
      <div className={addCardIcon}>
        <PlusIcon size={18} />
      </div>
      <div className="flex min-w-0 flex-col gap-[1px]">
        {/* Inter (`addCardTitre`), pas Sora : The Two-Voice Rule de DESIGN.md. */}
        <span className={addCardTitre}>Ajouter un article</span>
        <span className={`${addCardSousTitre} text-pretty`}>Un ou plusieurs articles, séparés par une virgule</span>
      </div>
    </button>
  );

  return (
    <AnimatedAddCard open={open} trigger={trigger} onEchap={() => setOpen(false)}>
      <div className={card}>
        <AddCourseForm />
        {/* Le formulaire reste ouvert après chaque ajout (#1) : ce bouton
            est désormais la seule façon de refermer la carte volontairement
            (avec le retour, via useBackClose ci-dessus) — "Fermer" plutôt
            que "Annuler", puisqu'il n'annule plus rien en cours. */}
        {/* `-mb-3` : la zone de tap de 44 px reste entière, mais le vide sous
            « Fermer » rejoint le retrait du haut de la carte (16 px) au lieu
            d'en faire près du double. */}
        <button type="button" onClick={() => setOpen(false)} className={`-mb-3 mt-1 ${textButton}`}>
          Fermer
        </button>
      </div>
    </AnimatedAddCard>
  );
}
