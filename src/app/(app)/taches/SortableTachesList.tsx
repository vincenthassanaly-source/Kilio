"use client";

import { memo, type ComponentProps } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { enregistrerOrdreTaches, type TacheAvecRelations } from "@/app/actions/taches";
import { annoncesDnd } from "@/lib/dnd/annonces";
import { queryKeys } from "@/lib/query/keys";
import { renumeroterApresGlisser } from "@/lib/taches/compute";
import { showErrorToast } from "@/components/toast/toast-store";
import type { Tables } from "@/lib/supabase/types";
import { TaskCardView } from "./TaskCard";

// Carte réordonnable : seul point d'entrée de dnd-kit côté carte (TaskCard,
// utilisée par l'Agenda, n'importe pas dnd-kit).
const SortableTaskCard = memo(function SortableTaskCard(props: Omit<ComponentProps<typeof TaskCardView>, "sortable">) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.tache.id,
  });
  return (
    <TaskCardView
      {...props}
      sortable={{
        setNodeRef,
        attributes,
        listeners,
        style: { transform: CSS.Translate.toString(transform), transition },
        isDragging,
      }}
    />
  );
});

// Contrairement aux tuiles de la page d'accueil (appui long ~400ms sur
// toute la tuile, cf. NavigationEditContext), ici le drag part d'une
// poignée dédiée (GRIP_ICON) et non de la carte entière : sur une liste
// verticale, le drag (haut/bas) est sur le même axe que le scroll de la
// page, un appui long général aurait donc dû bloquer le scroll natif sur
// toute la carte (`touchAction: "none"`) pour être fiable — au prix de
// rendre le scroll impossible en touchant une tâche. La poignée isole ce
// `touchAction: "none"` à une petite zone, donc pas besoin d'un délai pour
// distinguer un tap normal d'un drag : un simple seuil de distance suffit
// (la poignée ne fait rien d'autre).
function useTaskDragSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Réordonnancement au clavier : Espace pour saisir la poignée, flèches
    // pour déplacer, Espace pour déposer.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
}

// Reproduit côté client les deux premières clés du tri serveur
// (`getTachesAvecRelations` : fait, ordre) pour que la mise à jour
// optimiste du cache après un drag reflète immédiatement le nouvel ordre
// visuel, sans attendre le refetch. `echeance`/`created_at` sont omis : ils
// ne changent jamais pendant un drag, donc ces deux clés suffisent à
// reproduire fidèlement l'ordre serveur dans ce cas précis. Pour les
// tâches faites (`fait: true`), on renvoie 0 plutôt que de comparer
// `ordre` : `Array.prototype.sort` étant stable, leur position relative
// dans le tableau en cache (déjà correcte) est préservée telle quelle.
function comparerPourAffichage(a: TacheAvecRelations, b: TacheAvecRelations) {
  if (a.fait !== b.fait) return a.fait ? 1 : -1;
  if (!a.fait) return a.ordre - b.ordre;
  return 0;
}

// Liste réordonnable au drag & drop. N'est utilisée que lorsque la vue
// affichée correspond exactement à l'ensemble complet des tâches actives de
// chaque liste concernée (voir `reordonnable` dans TachesView) : la position
// déposée a alors un sens, aucune tâche masquée par un filtre de date ne se
// trouve entre deux cartes.
export function SortableTachesList({
  actives,
  listes,
  tags,
  highlightedId,
  onEnterSelect,
  aujourdhui,
}: {
  actives: TacheAvecRelations[];
  listes: Tables<"listes_taches">[];
  tags: Tables<"tags">[];
  highlightedId?: string | null;
  onEnterSelect?: (id: string) => void;
  aujourdhui?: string;
}) {
  const queryClient = useQueryClient();
  const sensors = useTaskDragSensors();

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = actives.findIndex((t) => t.id === active.id);
    const newIndex = actives.findIndex((t) => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordonnees = arrayMove(actives, oldIndex, newIndex);

    // Ordre commun à toutes les listes, calculé sur l'ensemble des tâches
    // actives du cache (une seule liste peut être affichée).
    const enCache = queryClient.getQueryData<TacheAvecRelations[]>(queryKeys.taches) ?? actives;
    const updates = renumeroterApresGlisser(
      enCache.filter((t) => !t.fait),
      reordonnees.map((t) => t.id)
    );
    if (updates.length === 0) return;

    // Comme pour toggle/delete plus haut : annule tout refetch en vol avant
    // d'écrire l'optimiste, sinon une mutation concurrente sans rapport
    // (toggle d'une autre tâche) peut faire retomber la liste sur l'ordre
    // pré-drag une fois son propre refetch résolu (CLICK-PATH-303).
    await queryClient.cancelQueries({ queryKey: queryKeys.taches });

    const parOrdre = new Map(updates.map((u) => [u.id, u.ordre]));
    queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
      old
        ?.map((t) => (parOrdre.has(t.id) ? { ...t, ordre: parOrdre.get(t.id)! } : t))
        .sort(comparerPourAffichage)
    );

    try {
      await enregistrerOrdreTaches(updates);
    } catch {
      // Hors ligne, l'actualisation ci-dessous reste en attente : sans remettre
      // les places d'avant, l'écran montrerait un ordre jamais enregistré.
      const ordreAvant = new Map(enCache.map((t) => [t.id, t.ordre]));
      queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
        old
          ?.map((t) => (parOrdre.has(t.id) ? { ...t, ordre: ordreAvant.get(t.id) ?? t.ordre } : t))
          .sort(comparerPourAffichage)
      );
      showErrorToast("L'ordre des tâches n'a pas pu être enregistré. Réessaie.");
    } finally {
      // Réconcilie avec le serveur dans tous les cas, pas seulement l'échec :
      // rien d'autre n'invalidait après un enregistrerOrdreTaches réussi.
      queryClient.invalidateQueries({ queryKey: queryKeys.taches });
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={annoncesDnd(
        actives.map((t) => t.id),
        (id) => actives.find((t) => t.id === id)?.titre ?? ""
      )}
    >
      <SortableContext items={actives.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2.5">
          <AnimatePresence initial={false}>
            {actives.map((tache) => (
              <SortableTaskCard
                key={tache.id}
                tache={tache}
                listes={listes}
                tags={tags}
                highlighted={tache.id === highlightedId}
                onEnterSelect={onEnterSelect}
                aujourdhui={aujourdhui}
              />
            ))}
          </AnimatePresence>
        </ul>
      </SortableContext>
    </DndContext>
  );
}
