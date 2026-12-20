// Fragments de classes propres au module Opinions.

/** Anneau de focus clavier commun (DESIGN.md : `focus-visible`, détaché du fond par l'offset). */
export const anneau = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

/**
 * Carte de liste entièrement lien (une idée) : même gabarit que `cardTight`,
 * mais retour au survol et au tap en teinte (`surface-alt`) et sans échelle
 * (DESIGN.md, « carte entièrement lien »).
 */
export const carteLien = `rounded-row border border-line bg-surface p-3.5 shadow-card transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:bg-surface-alt ${anneau}`;

/** `<summary>` d'un panneau repliable : 44 px, survol du chevron, anneau de focus clavier. */
export const resumeRepliable = `flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl [&::-webkit-details-marker]:hidden ${anneau}`;

/** Bouton qui ne réagit plus au tap quand il est désactivé (pas d'échelle). */
export const desactiveFige = "disabled:cursor-default disabled:active:scale-100";

/** Bouton sans fond (ghost, danger) désactivé : estompé, sans teinte de survol ni échelle. */
export const desactiveSansFond = `${desactiveFige} disabled:opacity-60 disabled:hover:bg-transparent`;
