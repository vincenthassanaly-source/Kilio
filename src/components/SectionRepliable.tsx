"use client";

import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { sectionTitle } from "@/lib/ui";
import { ChevronIcon } from "@/components/icons";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Section repliable : en-tête « titre (compteur) + chevron » (cible de 44 px,
 * `aria-expanded`/`aria-controls`) et contenu qui s'ouvre en hauteur auto.
 * Repliée par défaut ; `defautOuvert` ne sert qu'à l'état initial. `sousEntete`
 * reste visible section repliée (ex. une action en vrac). Le cadre (carte) est
 * laissé à l'appelant. */
export function SectionRepliable({
  titre,
  compteur,
  children,
  defautOuvert = false,
  sousEntete,
}: {
  titre: string;
  compteur?: number;
  children: ReactNode;
  defautOuvert?: boolean;
  sousEntete?: ReactNode;
}) {
  const [open, setOpen] = useState(defautOuvert);
  const reduceMotion = useReducedMotion() ?? false;
  const contenuId = useId();

  return (
    <>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={contenuId}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <span className={sectionTitle}>
            {titre}
            {compteur !== undefined && (
              <>
                {" "}
                (<span className="tabular-nums">{compteur}</span>)
              </>
            )}
          </span>
          <ChevronIcon
            sens="bas"
            size={18}
            className={`shrink-0 text-ink-2 transition-transform duration-200 ease-[var(--ease-out)] ${open ? "rotate-180" : ""}`}
          />
        </button>
        {sousEntete}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={contenuId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
