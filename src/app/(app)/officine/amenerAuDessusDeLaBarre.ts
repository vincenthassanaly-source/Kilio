// Hauteur cachée par la barre de jeu fixe ; c'est aussi la marge `scroll-mb-28` des éléments amenés ici.
const HAUTEUR_BARRE_PX = 112;

/**
 * Amène un élément (portant `scroll-mb-28`) au-dessus de la barre de jeu. `block: "nearest"` ne suffit pas : des
 * versions de Chromium ignorent la marge quand l'élément est déjà dans la fenêtre, donc caché derrière la barre.
 */
export function amenerAuDessusDeLaBarre(element: Element | null | undefined): void {
  if (element && element.getBoundingClientRect().bottom > window.innerHeight - HAUTEUR_BARRE_PX) {
    element.scrollIntoView?.({ block: "end" });
  }
}
