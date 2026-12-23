"use client";

import { navArrowButton } from "@/lib/ui";
import { ChevronIcon } from "@/components/icons";

// La date affichée est le vrai contenu de l'écran : elle passe devant le
// titre « Agenda » (28 px) plutôt que d'être reléguée à 15 px.
const TITRE_PERIODE = "font-display text-heading leading-tight font-semibold tracking-[-0.02em] text-ink text-balance text-center";

// En-tête de période partagé par les vues Jour/Semaine/Mois : navigation
// ←/→ (cibles tactiles ≥44×44px, cf. navArrowButton) et titre de la période
// affichée. Le lien "Aujourd'hui" n'apparaît que lorsque la période
// affichée ne contient pas la date du jour, mais réserve toujours sa place
// (rendu invisible plutôt qu'absent du DOM) pour que la hauteur de
// l'en-tête ne saute jamais entre les deux états.
export function PeriodHeader({
  title,
  prevLabel,
  nextLabel,
  onPrev,
  onNext,
  showToday,
  onToday,
}: {
  title: string;
  prevLabel: string;
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
  showToday: boolean;
  onToday: () => void;
}) {
  return (
    // Flèches calées sur la première ligne du titre, pas sur le bloc titre + « Aujourd'hui ».
    <div className="flex items-start justify-between gap-2">
      <button type="button" onClick={onPrev} data-nav-periode="precedent" className={`${navArrowButton} shrink-0`} aria-label={prevLabel}>
        <ChevronIcon sens="gauche" size={18} />
      </button>
      <div className="flex min-w-0 flex-col items-center gap-0.5 pt-2">
        {/* Titre de la période : vrai titre de section (navigation par titres au lecteur d'écran). */}
        {/* Focalisable par le code seulement : AgendaView y rend le focus quand le bouton utilisé a disparu. */}
        <h2 tabIndex={-1} data-nav-periode="titre" className={`${TITRE_PERIODE} outline-none`}>
          {title}
        </h2>
        {showToday ? (
          <button
            type="button"
            onClick={onToday}
            className="relative rounded-md text-caption font-semibold text-kcal underline decoration-kcal/40 underline-offset-2 after:absolute after:-inset-x-3 after:-inset-y-3.5 hover:decoration-kcal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
          >
            Aujourd&apos;hui
          </button>
        ) : (
          <span aria-hidden className="invisible text-caption font-semibold">
            Aujourd&apos;hui
          </span>
        )}
      </div>
      <button type="button" onClick={onNext} data-nav-periode="suivant" className={`${navArrowButton} shrink-0`} aria-label={nextLabel}>
        <ChevronIcon sens="droite" size={18} />
      </button>
    </div>
  );
}
