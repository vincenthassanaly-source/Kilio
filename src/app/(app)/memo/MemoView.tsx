"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { PullToRefresh } from "@/components/PullToRefresh";
import { TransitionLink } from "@/components/TransitionLink";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { useMasques } from "@/lib/actions/elementsMasques";
import { cartesARevoir, cartesDe } from "@/lib/memo/cartes";
import { pluriel } from "@/lib/memo/format";
import { categoriesDe, filtrerFiches } from "@/lib/memo/recherche";
import type { Fiche, MemoSnapshot } from "@/lib/memo/types";
import { modifierMemo } from "@/lib/memo/useMemoSnapshot";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, card, cardTight, emptyState, input, pillTag, primaryButton, rangeePills, zoneTapPillRangee } from "@/lib/ui";
import { AvecMemo } from "./EtatMemo";
import { FicheForm } from "./FicheForm";

export const TYPE_MASQUE = "memo-fiche";

export function MemoView() {
  const queryClient = useQueryClient();
  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: queryKeys.memo })}>
      <div className="flex flex-col gap-4">
        <AvecMemo>{(snapshot) => <Accueil snapshot={snapshot} />}</AvecMemo>
      </div>
    </PullToRefresh>
  );
}

function Accueil({ snapshot }: { snapshot: MemoSnapshot }) {
  const queryClient = useQueryClient();
  const [requete, setRequete] = useState("");
  const [categorie, setCategorie] = useState("");
  const [ajout, setAjout] = useState(false);
  const masques = useMasques(TYPE_MASQUE);
  useBackClose(ajout, () => setAjout(false));

  const fiches = useMemo(() => snapshot.fiches.filter((f) => !masques.has(f.id)), [snapshot.fiches, masques]);
  const categories = useMemo(() => categoriesDe(fiches), [fiches]);
  const categorieActive = categories.includes(categorie) ? categorie : "";
  const visibles = filtrerFiches(fiches, requete, categorieActive);
  const aRevoir = cartesARevoir(cartesDe({ ...snapshot, fiches }), new Date()).length;

  function apresEnregistrement(fiche: Fiche) {
    void queryClient.cancelQueries({ queryKey: queryKeys.memo });
    modifierMemo(queryClient, (s) => ({
      ...s,
      fiches: [...s.fiches.filter((f) => f.id !== fiche.id), fiche].sort((a, b) => a.titre.localeCompare(b.titre, "fr")),
    }));
    setRequete("");
    setCategorie("");
    showToast("Fiche ajoutée");
  }

  return (
    <>
      <input
        type="search"
        value={requete}
        onChange={(e) => setRequete(e.target.value)}
        placeholder="Doliprane, amoxicilline…"
        aria-label="Chercher un mémo"
        autoComplete="off"
        enterKeyHint="search"
        className={`${input} w-full`}
      />

      {categories.length > 0 && (
        <div role="group" aria-label="Filtrer par catégorie" className={`-mx-4 ${rangeePills} flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
          {["", ...categories].map((c) => (
            <button
              key={c || "toutes"}
              type="button"
              onClick={() => setCategorie(c)}
              aria-pressed={c === categorieActive}
              className={`${zoneTapPillRangee} whitespace-nowrap rounded-full px-3 py-1.5 text-small ${
                c === categorieActive ? "bg-kcal-soft font-bold text-kcal" : "bg-surface-alt font-semibold text-ink-2"
              }`}
            >
              {c || "Tout"}
            </button>
          ))}
        </div>
      )}

      {aRevoir > 0 && !requete && (
        <section className={`${card} flex items-center justify-between gap-3`} aria-label="Révision">
          <p className="text-body font-semibold text-ink">{pluriel(aRevoir, "carte")} à réviser</p>
          <TransitionLink href="/memo/revision" className={`${primaryButton} inline-flex min-h-11 shrink-0 items-center text-label`}>
            Réviser
          </TransitionLink>
        </section>
      )}

      {visibles.length === 0 ? (
        <p className={emptyState} role="status">
          {fiches.length === 0
            ? "Aucun mémo pour l'instant. Ajoute la première chose dont tu ne te souviens jamais."
            : "Aucun mémo ne correspond à cette recherche."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibles.map((f) => (
            <li key={f.id}>
              <TransitionLink href={`/memo/${f.id}`} className={`${cardTight} flex items-center justify-between gap-3`}>
                <span className="min-w-0">
                  <span className="block break-words text-body font-semibold text-ink">{f.titre}</span>
                  {f.categorie && <span className="block text-small text-ink-3">{f.categorie}</span>}
                </span>
                {f.a_verifier && <span className={`${pillTag} text-alert`}>À vérifier</span>}
              </TransitionLink>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => setAjout(true)} className={addCard}>
        <span className={addCardIcon}>
          <PlusIcon />
        </span>
        <span className="flex flex-col">
          <span className={addCardTitre}>Ajouter un mémo</span>
          <span className={addCardSousTitre}>Note libre ou posologie selon le poids</span>
        </span>
      </button>

      <AnimatePresence>
        {ajout && (
          <Modal key="nouveau" title="Nouveau mémo" onClose={() => setAjout(false)}>
            <FicheForm fiche={null} categories={categories} onFerme={() => setAjout(false)} onEnregistre={apresEnregistrement} />
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
