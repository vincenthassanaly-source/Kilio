"use client";

import { AnimatePresence } from "framer-motion";
import type { TacheAvecRelations } from "@/app/actions/taches";
import type { Tables } from "@/lib/supabase/types";
import { useTachesMasquees } from "@/lib/taches/masquees";
import { SortableTachesList } from "./SortableTachesList";
import { formatEcheance, TaskCard } from "./TaskCard";

export function TasksList({
  taches,
  listes,
  tags,
  messageVide,
  reordonnable = false,
  highlightedId = null,
  selectionMode = false,
  selectionIds,
  onToggleSelect,
  onEnterSelect,
  grouperParJour = false,
  aujourdhui,
}: {
  taches: TacheAvecRelations[];
  listes: Tables<"listes_taches">[];
  tags: Tables<"tags">[];
  // Insère un séparateur de date entre les jours (vue « 7 jours », triée par échéance).
  grouperParJour?: boolean;
  // Jour courant, tenu par l'écran : les cartes sont mémoïsées, sans lui elles
  // garderaient « Aujourd'hui » et l'absence de retard de la veille après minuit.
  aujourdhui?: string;
  // Texte de l'état vide propre à la vue active (filtre, jour, liste) ; repli
  // générique si absent.
  messageVide?: React.ReactNode;
  reordonnable?: boolean;
  // Mode sélection multiple (cf. TachesView) : cartes cochables, sans drag.
  selectionMode?: boolean;
  selectionIds?: ReadonlySet<string>;
  onToggleSelect?: (id: string) => void;
  onEnterSelect?: (id: string) => void;
  // Tâche à faire défiler en vue et surligner (création réussie, cf.
  // TachesView) ; uniquement pour les tâches actives.
  highlightedId?: string | null;
}) {
  const masquees = useTachesMasquees();
  const visibles = taches.filter((tache) => !masquees.has(tache.id));

  if (visibles.length === 0) {
    return <div className="py-6 text-center text-label text-ink-2">{messageVide ?? "Aucune tâche pour l’instant."}</div>;
  }

  const actives = visibles.filter((tache) => !tache.fait);
  // Trié par updated_at décroissant : proxy imparfait de la date de cochage
  // (updated_at change aussi si la tâche est éditée après coup), faute de
  // colonne dédiée type `fait_le`.
  const archivees = visibles
    .filter((tache) => tache.fait)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0));

  const aDesTachesDuJour = actives.some((t) => t.programme_jour);

  return (
    <>
      {aDesTachesDuJour && (
        <p className="text-small text-ink-2">
          Les tâches éphémères non cochées sont supprimées à la fin de la journée.
        </p>
      )}
      {actives.length === 0 && !selectionMode && (
        <p className="py-4 text-center text-label text-ink-2">Il ne reste rien à cocher ici.</p>
      )}
      {actives.length > 0 &&
        (reordonnable && !selectionMode ? (
          <SortableTachesList actives={actives} listes={listes} tags={tags} highlightedId={highlightedId} onEnterSelect={onEnterSelect} aujourdhui={aujourdhui} />
        ) : (
          <ul className="flex flex-col gap-2.5">
            <AnimatePresence initial={false}>
              {actives.flatMap((tache, i) => {
                const carte = (
                  <TaskCard
                    key={tache.id}
                    tache={tache}
                    listes={listes}
                    tags={tags}
                    aujourdhui={aujourdhui}
                    highlighted={tache.id === highlightedId}
                    selectionMode={selectionMode}
                    selected={selectionIds?.has(tache.id) ?? false}
                    onToggleSelect={onToggleSelect}
                    onEnterSelect={onEnterSelect}
                  />
                );
                if (!grouperParJour || (i > 0 && actives[i - 1].echeance === tache.echeance)) return [carte];
                return [
                  <li key={`jour-${tache.echeance ?? "sans"}`} className="px-1 pt-1.5 text-small font-semibold text-ink-2 first:pt-0">
                    <h3>{tache.echeance ? formatEcheance(tache.echeance, aujourdhui) : "Sans échéance"}</h3>
                  </li>,
                  carte,
                ];
              })}
            </AnimatePresence>
          </ul>
        ))}
      {archivees.length > 0 && (
        <details className="group mt-2.5 border-t border-line pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-1 text-body font-semibold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
            <span>Tâches terminées ({archivees.length})</span>
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 transition-transform duration-150 ease-[var(--ease-out)] group-open:rotate-180"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <ul className="mt-2.5 flex flex-col gap-2.5">
            <AnimatePresence initial={false}>
              {archivees.map((tache) => (
                <TaskCard
                  key={tache.id}
                  tache={tache}
                  listes={listes}
                  tags={tags}
                  aujourdhui={aujourdhui}
                  selectionMode={selectionMode}
                  selected={selectionIds?.has(tache.id) ?? false}
                  onToggleSelect={onToggleSelect}
                />
              ))}
            </AnimatePresence>
          </ul>
        </details>
      )}
    </>
  );
}