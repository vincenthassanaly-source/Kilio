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
import { rangeePills } from "@/lib/ui";
import { AvecMemo } from "./EtatMemo";
import { FicheForm } from "./FicheForm";

export const TYPE_MASQUE = "memo-fiche";

const ANNEAU = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--m-focus)";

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
      <div className="relative">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-(--m-fond)">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          placeholder="Doliprane, amoxicilline…"
          aria-label="Chercher un mémo"
          autoComplete="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-[18px] bg-(--m-encre) pr-4 pl-12 text-[17px] text-(--m-fond) outline-none [color-scheme:light] [--ink-3:var(--m-bouton)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--m-focus)"
        />
      </div>

      {categories.length > 0 && (
        <div role="group" aria-label="Filtrer par catégorie" className={`-mx-4 ${rangeePills} flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
          {["", ...categories].map((c) => (
            <button
              key={c || "toutes"}
              type="button"
              onClick={() => setCategorie(c)}
              aria-pressed={c === categorieActive}
              className={`min-h-11 rounded-full px-4 text-label font-semibold whitespace-nowrap aria-pressed:bg-(--m-encre) aria-pressed:font-bold aria-pressed:text-(--m-fond) ${ANNEAU}`}
            >
              {c || "Tout"}
            </button>
          ))}
        </div>
      )}

      {aRevoir > 0 && !requete && (
        <section className="flex items-center justify-between gap-3 rounded-[20px] border-2 border-(--m-trait) py-1.5 pr-1.5 pl-4" aria-label="Révision">
          <p className="text-body font-semibold">{pluriel(aRevoir, "carte")} à réviser</p>
          <TransitionLink href="/memo/revision" className={`inline-flex min-h-12 shrink-0 items-center rounded-[14px] bg-(--m-encre) px-5 text-body font-bold text-(--m-fond) ${ANNEAU}`}>
            Réviser
          </TransitionLink>
        </section>
      )}

      {visibles.length === 0 && (
        <p className="py-2 text-body" role="status">
          {fiches.length === 0
            ? "Aucun mémo pour l'instant. Ajoute la première chose dont tu ne te souviens jamais."
            : "Aucun mémo ne correspond à cette recherche."}
        </p>
      )}

      <ul className="grid grid-cols-2 gap-3">
        {visibles.map((f) => (
          <li key={f.id} className="flex">
            <Touche fiche={f} />
          </li>
        ))}
        <li className="flex">
          <button
            type="button"
            onClick={() => setAjout(true)}
            className={`flex min-h-28 w-full items-center gap-2.5 rounded-[18px] border-2 border-(--m-trait) px-3.5 text-left text-[17px] leading-tight font-semibold transition-transform active:scale-[0.97] ${ANNEAU}`}
          >
            <PlusIcon />
            Ajouter un mémo
          </button>
        </li>
      </ul>

      <AnimatePresence>
        {ajout && (
          <Modal key="nouveau" title="Nouveau mémo" onClose={() => setAjout(false)}>
            {/* Le formulaire garde les couleurs de l'app. */}
            <FicheForm fiche={null} categories={categories} onFerme={() => setAjout(false)} onEnregistre={apresEnregistrement} />
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}

/** Gros bouton d'une fiche : le nom, ce qui suit un « + » en plus petit, la marque dessous.
 * Une parenthèse (noms des molécules) ne tient pas sur la touche : elle reste lue à voix haute. */
function Touche({ fiche }: { fiche: Fiche }) {
  const [, court = fiche.titre, entreParentheses = ""] = fiche.titre.match(/^(.+?)\s*(\(.+\))$/) ?? [];
  const [nom, ...suite] = court.split(" + ");
  return (
    <TransitionLink
      href={`/memo/${fiche.id}`}
      className={`flex min-h-28 w-full min-w-0 flex-col justify-center rounded-[18px] bg-(--m-bouton) px-3.5 py-3 break-words hyphens-auto transition-transform active:scale-[0.97] ${ANNEAU}`}
    >
      <span className="text-[clamp(15px,4.4vw,19px)] leading-tight font-bold">{nom}</span>
      {suite.length > 0 && <span className="text-label leading-snug font-bold"> + {suite.join(" + ")}</span>}
      {entreParentheses && <span className="sr-only"> {entreParentheses}</span>}
      {fiche.marque && <span className="mt-1 text-small leading-snug text-(--m-clair)"> {fiche.marque}</span>}
    </TransitionLink>
  );
}
