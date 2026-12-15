// Courbe `--ease-out` de globals.css (cubic-bezier(0.22, 1, 0.36, 1)) pour les
// transitions framer-motion du module : sans elle, framer applique sa courbe
// par défaut et les entrées/sorties de lignes ne suivent pas le reste de l'app.
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
