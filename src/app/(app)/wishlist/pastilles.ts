import { pillTag } from "@/lib/ui";

// Pastilles de la Wishlist (filtres de la liste et étiquettes du formulaire) :
// même gabarit et mêmes états que les filtres du Carnet d'adresses, plus
// l'anneau de focus clavier du système (vert Kcal, détaché par l'offset).
export const CHIP_BASE = `${pillTag.replace("bg-surface-alt", "").replace("text-ink-2", "").replace("font-semibold", "")} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`;
export const CHIP_ACTIF = "bg-kcal-soft text-kcal font-bold";
export const CHIP_INACTIF = "bg-surface-alt text-ink-2 font-semibold";
