"use client";

import type { Ref } from "react";
import { varCouleurTheme } from "@/lib/opinions/couleurs";
import type { FiltreSuivi } from "@/lib/opinions/partis";
import { LIBELLE_THEME, type Theme } from "@/lib/opinions/types";
import { ghostButton } from "@/lib/ui";
import { StarIcon } from "@/components/icons";
import { desactiveSansFond } from "./styles";

export type StatTheme = { theme: Theme; lues: number; total: number };

/**
 * Marge de défilement : la cible s'arrête là où commence le contenu de page,
 * sous la zone haute de `<main>` (encoche + 64 px, `HAUTEUR_ZONE_HAUT_PX` de
 * TabSwipeWrapper). L'ancienne valeur (+ 5rem) visait un bouton de thème fixe
 * qui n'existe plus et laissait la cible 16 px trop bas.
 */
export const MARGE_DEFILEMENT = "scroll-mt-[calc(env(safe-area-inset-top)+4rem)]";

const chip =
  "inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 text-small font-semibold tabular-nums transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

/**
 * En-tête d'un programme : progression « lues / total », saut vers la
 * prochaine proposition non lue, filtres cumulables (non lues, favoris) et
 * saut par thème. Volontairement pas collant : pendant la lecture rien ne
 * recouvre le texte (un bouton flottant, côté PartiCard, ramène ici).
 * Une seule rangée défile à l'horizontale (pas de scroll de page).
 */
export function BarreSuiviLecture({
  ref,
  lues,
  total,
  filtre,
  onFiltre,
  themes,
  onTheme,
  onProchaine,
}: {
  ref?: Ref<HTMLDivElement>;
  lues: number;
  total: number;
  filtre: FiltreSuivi;
  onFiltre: (filtre: FiltreSuivi) => void;
  themes: readonly StatTheme[];
  onTheme: (theme: Theme) => void;
  onProchaine: () => void;
}) {
  const ratio = total === 0 ? 0 : lues / total;
  const toutLu = total > 0 && lues === total;

  return (
    <div ref={ref} className={`flex flex-col gap-1 border-b border-line pb-2 ${MARGE_DEFILEMENT}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex min-w-[min(5rem,100%)] flex-1 flex-col gap-1.5">
          <p className="text-small font-semibold text-ink tabular-nums" aria-live="polite">
            {lues}/{total} lues
          </p>
          <div
            role="progressbar"
            aria-label="Progression de lecture"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={lues}
            className="h-1.5 overflow-hidden rounded-full bg-surface-alt"
          >
            <div
              className="h-full origin-left rounded-full bg-kcal transition-transform duration-300 motion-reduce:transition-none"
              style={{ transform: `scaleX(${ratio})` }}
            />
          </div>
        </div>
        <button type="button" className={`${ghostButton} min-h-11 shrink-0 ${desactiveSansFond}`} disabled={toutLu} onClick={onProchaine}>
          {toutLu ? "Tout est lu" : "Prochaine non lue"}
        </button>
      </div>

      <div
        className="-mx-4 flex snap-x scroll-px-4 items-center gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Filtres et thèmes"
      >
        <button
          type="button"
          aria-pressed={filtre.nonLues}
          onClick={() => onFiltre({ ...filtre, nonLues: !filtre.nonLues })}
          className={`${chip} ${filtre.nonLues ? "border-kcal bg-kcal text-on-kcal" : "border-line bg-surface text-ink hover:bg-surface-alt"}`}
        >
          Non lues
        </button>
        <button
          type="button"
          aria-pressed={filtre.favoris}
          onClick={() => onFiltre({ ...filtre, favoris: !filtre.favoris })}
          className={`${chip} ${filtre.favoris ? "border-kcal bg-kcal text-on-kcal" : "border-line bg-surface text-ink hover:bg-surface-alt"}`}
        >
          <StarIcon filled={filtre.favoris} size={14} /> Favoris
        </button>
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
        {themes.map(({ theme, lues: l, total: t }) => (
          <button
            key={theme}
            type="button"
            onClick={() => onTheme(theme)}
            aria-label={`${LIBELLE_THEME[theme]}, ${l} lues sur ${t}. Aller à ce thème`}
            className={`${chip} border-line bg-surface text-ink hover:bg-surface-alt`}
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: varCouleurTheme(theme) }} />
            {LIBELLE_THEME[theme]}
            <span className="text-ink-2">
              {l}/{t}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
