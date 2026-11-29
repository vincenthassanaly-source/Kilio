import { pillTag } from "@/lib/ui";

// Pastilles de la Wishlist (filtres de la liste et étiquettes du formulaire) :
// même gabarit et mêmes états que les filtres du Carnet d'adresses.
export const CHIP_BASE = pillTag.replace("bg-surface-alt", "").replace("text-ink-2", "").replace("font-semibold", "");
export const CHIP_ACTIF = "bg-kcal-soft text-kcal font-bold";
export const CHIP_INACTIF = "bg-surface-alt text-ink-2 font-semibold";
