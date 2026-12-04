import { useId, type ReactNode } from "react";
import { card } from "@/lib/ui";

/**
 * Langage « tableau de bord éditorial » de l'officine : un seul panneau posé (les chiffres-clés), puis des sections à plat
 * séparées par un filet. Pas de carte dans la carte, pas de rangée de cartes identiques : la hiérarchie vient de la taille
 * des chiffres (Sora), des filets et de l'espace, comme dans un carnet de gestion.
 */

/** Titre de section : un cran au-dessus du `sectionTitle` du système (17 px), car il n'est plus porté par une carte. */
export const TITRE_SECTION = "text-heading-sm font-semibold tracking-[-0.015em] text-ink text-balance";

/** Rythme vertical entre les sections d'un onglet (le filet de chaque section porte déjà un `pt-5`). */
export const RYTHME_ONGLET = "flex flex-col gap-5";

/** Section à plat : filet fin au-dessus, titre, corps. Le titre porte le nom accessible de la région. */
export function Section({
  titre,
  children,
  className = "",
  filet = true,
}: {
  titre: string;
  children: ReactNode;
  className?: string;
  /** Faux pour la première section d'un onglet : rien à séparer au-dessus. */
  filet?: boolean;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-3 ${filet ? "border-t border-line pt-5" : ""} ${className}`}>
      <h2 id={id} className={TITRE_SECTION}>
        {titre}
      </h2>
      {children}
    </section>
  );
}

/** Panneau posé : l'unique élément détaché du fond dans un onglet (ses lignes se séparent par des filets, jamais par des boîtes). */
export function Panneau({ titre, children, className = "" }: { titre: string; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`${card} flex flex-col gap-1 ${className}`}>
      <h2 id={id} className={TITRE_SECTION}>
        {titre}
      </h2>
      {children}
    </section>
  );
}

/** Liste de lignes séparées par un filet (chiffres-clés, postes) : le premier et le dernier restent collés au panneau. */
export function Lignes({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <ul className={`flex flex-col divide-y divide-line ${className}`}>{children}</ul>;
}

/** Espacement vertical commun à toutes les lignes de chiffres. */
export const LIGNE = "flex flex-col gap-1 py-3 first:pt-2 last:pb-0";
