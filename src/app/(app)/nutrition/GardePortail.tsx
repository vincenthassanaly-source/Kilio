"use client";

import type { ReactNode, TouchEvent } from "react";

/**
 * Les feuilles (Modal) sont rendues dans un portail, mais React fait remonter
 * leurs évènements dans l'arbre des composants : glisser sur le voile d'une
 * feuille changeait le jour affiché derrière. On arrête ici les touchers venus
 * d'un élément qui n'est pas réellement dans la page.
 */
export function GardePortail({ children }: { children: ReactNode }) {
  const arreter = (e: TouchEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.target as Node)) e.stopPropagation();
  };
  return <div onTouchStart={arreter}>{children}</div>;
}
