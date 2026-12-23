"use client";

import type { Tables } from "@/lib/supabase/types";
import { formatHeureHHMM, getBlocInterval, type PositionColonne } from "@/lib/agenda/compute";
import { getTacheBlockStyle } from "./TimeGrid";

// Bloc de tâche partagé entre DayView (plein format, cliquable) et WeekView
// (`compact`, non cliquable : le tap y ouvre déjà le jour via le bouton
// parent — un <button> imbriqué serait invalide en HTML).
//
// Le texte est toujours en couleur d'encre (`text-ink`, contraste ≥11:1 dans
// les deux thèmes sur ces fonds teintés à 15% — voir le script de ratios du
// rapport) : la priorité n'est plus portée par une couleur de texte à
// 3,8:1. Elle passe par un contour fin teinté (`border`, 1px : pas de barre
// latérale épaisse) en plus du fond teinté et, pour
// moyenne/haute, un marqueur non chromatique (glyphe) qui reste lisible en
// cas de daltonisme ou de rendu en niveaux de gris.
const PRIORITE_STYLE: Record<
  Tables<"taches">["priorite"],
  { bg: string; border: string; marker: string | null; label: string }
> = {
  aucune: { bg: "bg-surface-alt", border: "border-line", marker: null, label: "priorité aucune" },
  basse: { bg: "bg-agenda/15", border: "border-agenda/50", marker: null, label: "priorité basse" },
  moyenne: { bg: "bg-carbs/15", border: "border-carbs/50", marker: "●", label: "priorité moyenne" },
  haute: { bg: "bg-alert/15", border: "border-alert/50", marker: "▲", label: "priorité haute" },
};

// Écart visuel entre deux blocs voisins lorsqu'ils se partagent la largeur
// de la grille (chevauchement, cf. layoutChevauchements) : appliqué de
// façon identique de chaque côté de chaque colonne (y compris en bord de
// grille) pour une formule simple et un espacement régulier.
const COLUMN_GAP_PX = 2;

export type TacheBlocInfo = {
  id: string;
  titre: string;
  heure: string | null;
  heure_fin: string | null;
  priorite: Tables<"taches">["priorite"];
};

export function horizontalStyle(position?: PositionColonne): React.CSSProperties | undefined {
  if (!position || position.nbColonnes <= 1) return undefined;
  const { colonne, nbColonnes } = position;
  return {
    left: `calc(${(colonne / nbColonnes) * 100}% + ${COLUMN_GAP_PX / 2}px)`,
    width: `calc(${(1 / nbColonnes) * 100}% - ${COLUMN_GAP_PX}px)`,
  };
}

export function TacheBlock({
  tache,
  zoom,
  position,
  compact = false,
  sansTexte = false,
  onSelect,
}: {
  tache: TacheBlocInfo;
  zoom: number;
  // Colonne assignée par layoutChevauchements en cas de chevauchement avec
  // d'autres blocs du même jour ; absent (ou nbColonnes 1) = pleine largeur,
  // rendu strictement identique à avant l'introduction du chevauchement.
  position?: PositionColonne;
  // Vue Semaine : bloc compact (texte plus petit, pas d'heure de fin dans le
  // libellé affiché). Vue Jour (défaut) : bloc pleine taille avec la plage
  // horaire complète.
  compact?: boolean;
  // Colonne trop étroite pour un texte lisible : le bloc ne garde que sa couleur
  // (le nom accessible et l'infobulle portent le titre).
  sansTexte?: boolean;
  // Tap = surbrillance + scroll vers la TaskCard en Jour ; en Semaine, ouvre
  // d'abord le jour de la tâche (cf. AgendaView.onSelectTache).
  onSelect?: (id: string) => void;
}) {
  const style = getTacheBlockStyle(tache, zoom);
  if (!style) return null;

  const prioriteStyle = PRIORITE_STYLE[tache.priorite];
  const insetClass = position && position.nbColonnes > 1 ? "" : compact ? "inset-x-0.5" : "inset-x-1";
  const sizingClass = compact
    ? "rounded-md py-0.5 pl-1.5 pr-1 text-micro"
    : "rounded-lg py-1 pl-2.5 pr-2 text-caption shadow-card";
  const className = `absolute overflow-hidden border ${insetClass} ${sizingClass} leading-tight font-semibold text-ink ${prioriteStyle.bg} ${prioriteStyle.border}`;
  const blockStyle: React.CSSProperties = {
    top: style.top,
    height: style.height,
    ...horizontalStyle(position),
  };

  const heureDebut = tache.heure?.slice(0, 5);
  const label = compact
    ? `${heureDebut ?? ""} ${tache.titre}`
    : tache.heure_fin
      ? `${heureDebut} – ${tache.heure_fin.slice(0, 5)} ${tache.titre}`
      : `${heureDebut} ${tache.titre}`;
  // Marqueur non chromatique (moyenne/haute uniquement) : reste perceptible
  // pour un utilisateur daltonien ou en cas de rendu en niveaux de gris, où
  // le fond et le contour teintés seuls ne suffiraient pas à distinguer les
  // priorités entre elles.
  const displayLabel = prioriteStyle.marker ? `${prioriteStyle.marker} ${label}` : label;

  if (!onSelect) {
    return (
      <div className={className} style={blockStyle}>
        <span className="block truncate">{displayLabel}</span>
      </div>
    );
  }

  // La plage annoncée reprend toujours les bornes effectives du bloc (même
  // durée par défaut de 30 min que le rendu, cf. getBlocInterval), pour
  // qu'un lecteur d'écran annonce une fin même sans `heure_fin` saisie. La
  // priorité est annoncée en toutes lettres (le marqueur visuel est
  // `aria-hidden`, cf. ci-dessous).
  const interval = getBlocInterval(tache);
  const plageVisible = !compact && Boolean(tache.heure_fin);
  // Le nom accessible commence par le texte visible (WCAG 2.5.3), comme EvenementBlock.
  const ariaLabel = [
    label,
    `tâche${interval && !plageVisible ? ` de ${formatHeureHHMM(interval.start)} à ${formatHeureHHMM(interval.end)}` : ""}`,
    ...(tache.priorite === "aucune" ? [] : [prioriteStyle.label]),
  ].join(", ");

  // Pas d'`overflow-hidden` sur le bouton (la troncature est portée par le
  // <span>) : le pseudo-élément `after:` étend la zone de tap verticalement,
  // un bloc de 30 min ne faisant sinon que 18 à 28 px de haut.
  const classeBouton = className.replace("overflow-hidden ", "");
  const zoneTap = "after:absolute after:inset-x-0 after:-inset-y-2";

  return (
    <button
      type="button"
      onClick={() => onSelect(tache.id)}
      className={`${classeBouton} ${zoneTap} text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`}
      style={blockStyle}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      {!sansTexte && (
        <span className="block truncate" aria-hidden>
          {displayLabel}
        </span>
      )}
    </button>
  );
}
