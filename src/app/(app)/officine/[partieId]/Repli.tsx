"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronIcon } from "@/components/icons";
import { TITRE_SECTION } from "../editorial";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

/**
 * Section repliée : le secondaire reste à un tap, sous un titre et un résumé d'une ligne. Le contenu n'est monté qu'à
 * l'ouverture (une requête qu'il porte ne part pas pour rien).
 */
export function Repli({
  titre,
  resume,
  niveau = 2,
  ouvertAuDepart = false,
  children,
}: {
  titre: string;
  /** Une ligne sous le titre : ce qu'on trouvera en ouvrant. */
  resume?: ReactNode;
  /** Niveau du titre : 2 sur un écran, 3 dans une feuille ou une section. */
  niveau?: 2 | 3;
  ouvertAuDepart?: boolean;
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(ouvertAuDepart);
  const id = useId();
  const Titre = niveau === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={`${id}-titre`} className="border-t border-line">
      <Titre className={niveau === 2 ? TITRE_SECTION : "text-label font-semibold text-ink"}>
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls={ouvert ? `${id}-corps` : undefined}
          aria-describedby={resume ? `${id}-resume` : undefined}
          onClick={() => setOuvert((o) => !o)}
          className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl py-3 text-left ${FOCUS}`}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span id={`${id}-titre`}>{titre}</span>
            {resume ? (
              <span id={`${id}-resume`} className="text-small font-normal tracking-normal text-ink-2 tabular-nums">
                {resume}
              </span>
            ) : null}
          </span>
          <ChevronIcon sens="bas" size={18} className={`shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] ${ouvert ? "rotate-180" : ""}`} />
        </button>
      </Titre>
      {ouvert ? (
        <div id={`${id}-corps`} className="flex flex-col gap-3 pb-5">
          {children}
        </div>
      ) : null}
    </section>
  );
}
