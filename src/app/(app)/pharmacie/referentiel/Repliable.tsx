"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { sectionTitle } from "@/lib/ui";
import { carteNue } from "../styles";

// Mémoire « pour la session » : l'écran se démonte quand on ouvre une fiche, le
// state React seul serait perdu au retour. Un Set au niveau du module survit à
// la navigation client mais repart vide à chaque rechargement de l'app.
const ouverts = new Set<string>();

function useOuvert(id: string) {
  const [ouvert, setOuvert] = useState(() => ouverts.has(id));
  const basculer = () => {
    if (ouvert) ouverts.delete(id);
    else ouverts.add(id);
    setOuvert(!ouvert);
  };
  return [ouvert, basculer] as const;
}

function Chevron({ ouvert, survol = false }: { ouvert: boolean; survol?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={`size-4 shrink-0 text-ink-3 transition-[color,transform] duration-200 ease-[var(--ease-out)] ${survol ? "group-hover:text-ink" : ""} ${ouvert ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
}

function Panneau({ ouvert, children }: { ouvert: boolean; children: ReactNode }) {
  // Mouvement réduit : le dépliage (hauteur) est coupé, il ne reste qu'un fondu court.
  const reduire = useReducedMotion() ?? false;
  return (
    <AnimatePresence initial={false}>
      {ouvert && (
        <motion.div
          initial={{ height: reduire ? "auto" : 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: reduire ? "auto" : 0, opacity: 0 }}
          transition={{ duration: reduire ? 0.15 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const focusEntete = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal";
const retourEntete = "transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:bg-surface-alt";

// Niveau 1 : le titre de section lui-même sert de bouton, sans conteneur.
export function SectionRepliable({
  id,
  titre,
  compteur,
  children,
}: {
  id: string;
  titre: string;
  compteur?: ReactNode;
  children: ReactNode;
}) {
  const [ouvert, basculer] = useOuvert(id);
  const idPanneau = `${id}-contenu`;

  return (
    <section className="flex flex-col">
      <h2 className="m-0">
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          aria-controls={idPanneau}
          className={`group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left ${focusEntete}`}
        >
          <span className={sectionTitle}>
            {titre}
            {compteur !== undefined && <span className="ml-1.5 font-normal text-ink-3 tabular-nums">{compteur}</span>}
          </span>
          <Chevron ouvert={ouvert} survol />
        </button>
      </h2>
      <div id={idPanneau}>
        <Panneau ouvert={ouvert}>
          <div className="pt-1.5">{children}</div>
        </Panneau>
      </div>
    </section>
  );
}

// Niveau 2 : une carte par groupe (famille de classes, lettre) ; l'en-tête est
// le bouton, la liste s'ouvre dans la même carte (jamais de carte imbriquée).
export function GroupeRepliable({
  id,
  titre,
  compteur,
  style,
  titreClassName = "text-body font-semibold text-ink",
  children,
}: {
  id: string;
  titre: ReactNode;
  compteur: ReactNode;
  style?: CSSProperties;
  titreClassName?: string;
  children: ReactNode;
}) {
  const [ouvert, basculer] = useOuvert(id);
  const idPanneau = `${id}-contenu`;

  return (
    // `overflow-hidden` : le fond teinté des lignes (survol, tap) suit les coins arrondis ;
    // les anneaux de focus sont donc intérieurs (`ring-inset`) pour ne pas être rognés.
    <div className={`${carteNue} overflow-hidden`} style={style}>
      <button
        type="button"
        onClick={basculer}
        aria-expanded={ouvert}
        aria-controls={idPanneau}
        className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left ${ouvert ? "rounded-t-card" : "rounded-card"} ${retourEntete} ${focusEntete} focus-visible:ring-inset`}
      >
        <span className={`flex min-w-0 items-center gap-2 [overflow-wrap:anywhere] ${titreClassName}`}>{titre}</span>
        <span className="flex shrink-0 items-center gap-2.5">
          <span className="text-caption text-ink-2 tabular-nums">{compteur}</span>
          <Chevron ouvert={ouvert} />
        </span>
      </button>
      <div id={idPanneau}>
        <Panneau ouvert={ouvert}>
          <div className="border-t border-line">{children}</div>
        </Panneau>
      </div>
    </div>
  );
}
