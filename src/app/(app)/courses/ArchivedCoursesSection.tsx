"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Tables } from "@/lib/supabase/types";
import { deleteCourseItems, type CourseItemARestaurer } from "@/app/actions/courses";
import { queryKeys } from "@/lib/query/keys";
import { dismissToast, showActionToast, showToast } from "@/components/toast/toast-store";
import { trierCommeServeur } from "@/lib/courses/compute";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { restaurerArticlesCourses } from "./undo";
import { CourseItemRow } from "./CourseItemRow";
import { card, ghostButton, sectionTitle } from "@/lib/ui";
import { ChevronIcon } from "@/components/icons";
import { EASE_OUT } from "./motion";

function versSnapshot(item: Tables<"courses_items">): CourseItemARestaurer {
  return {
    id: item.id,
    libelle: item.libelle,
    coche: item.coche,
    created_at: item.created_at,
    termine_le: item.termine_le,
  };
}

export function ArchivedCoursesSection({ items }: { items: Tables<"courses_items">[] }) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const queryClient = useQueryClient();

  // Bouton « Supprimer les articles pris » : les ids exacts des articles archivés
  // affichés (jamais un `where coche = true` côté serveur), pour que
  // « Annuler » restaure précisément le même ensemble, même si un autre
  // article a été coché entre-temps. `networkMode: "always"` : même motif
  // que CourseItemRow (voir son commentaire), pour que la mutation
  // s'exécute réellement hors ligne et rejoigne la file plutôt que de rester
  // en pause.
  const viderMutation = useMutation({
    networkMode: "always",
    mutationFn: async (snapshot: CourseItemARestaurer[]) => {
      const ids = snapshot.map((item) => item.id);
      try {
        await deleteCourseItems(ids);
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("courses", "deleteCourseItems", [ids]);
      }
    },
    onMutate: async (snapshot) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.courses });
      const ids = new Set(snapshot.map((item) => item.id));
      const retires = (queryClient.getQueryData<Tables<"courses_items">[]>(queryKeys.courses) ?? []).filter((i) =>
        ids.has(i.id)
      );
      queryClient.setQueryData<Tables<"courses_items">[]>(queryKeys.courses, (old) =>
        old?.filter((i) => !ids.has(i.id))
      );
      // Toast dès le geste (même règle que la suppression d'une ligne) : la
      // section disparaît tout de suite, le filet « Annuler » aussi.
      const n = snapshot.length;
      const toastId = showActionToast(`${n} article${n > 1 ? "s" : ""} supprimé${n > 1 ? "s" : ""}`, {
        ariaLabel: `Annuler la suppression de ${n} article${n > 1 ? "s" : ""}`,
        onAction: () => restaurerArticlesCourses(queryClient, snapshot),
      });
      return { retires, toastId };
    },
    // Rollback ciblé : ne remet que les articles retirés par CETTE mutation,
    // sans écraser une coche ou un ajout fait pendant l'appel.
    onError: (_err, _vars, context) => {
      if (context) {
        dismissToast(context.toastId);
        queryClient.setQueryData<Tables<"courses_items">[]>(queryKeys.courses, (old) => {
          const presents = new Set((old ?? []).map((i) => i.id));
          const aRemettre = context.retires.filter((i) => !presents.has(i.id));
          return [...(old ?? []), ...aRemettre].sort(trierCommeServeur);
        });
      }
      showToast("Impossible de supprimer les articles pris.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.courses }),
  });

  if (items.length === 0) return null;

  function handleVider() {
    if (items.length === 0) return;
    viderMutation.mutate(items.map(versSnapshot));
  }

  return (
    <div className={card}>
      {/* Deux contrôles distincts côte à côte (pas de <button> imbriqué dans
          un autre) : le dépliage à gauche, « Supprimer les articles pris » à droite —
          visible même section repliée, pour vider en sortant du magasin
          sans avoir à déplier. */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
          aria-expanded={open}
        >
          <span className={sectionTitle}>Articles pris (<span className="tabular-nums">{items.length}</span>)</span>
          <ChevronIcon
            sens="bas"
            size={18}
            className={`shrink-0 text-ink-2 transition-transform duration-200 ease-[var(--ease-out)] ${open ? "rotate-180" : ""}`}
          />
        </button>
        <button
          type="button"
          onClick={handleVider}
          disabled={viderMutation.isPending}
          className={`${ghostButton} flex min-h-11 w-full items-center justify-center disabled:opacity-60`}
        >
          Supprimer les articles pris
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <ul className="mt-2.5 flex flex-col gap-2.5">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <CourseItemRow key={item.id} item={item} plat />
                ))}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
