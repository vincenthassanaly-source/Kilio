"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AddCourseToggle } from "./AddCourseToggle";
import { CoursesList } from "./CoursesList";
import { queryKeys } from "@/lib/query/keys";
import { reappliquerActionsEnAttente } from "@/lib/courses/attente";
import { PullToRefresh } from "@/components/PullToRefresh";

/** `luLe` : horodatage de la lecture faite par le rendu serveur. */
export function CoursesView({ luLe }: { luLe: number }) {
  const queryClient = useQueryClient();

  // Le serveur ignore la file d'écriture du téléphone : chaque liste qu'il
  // envoie est complétée par les gestes pas encore synchronisés.
  useEffect(() => {
    void reappliquerActionsEnAttente(queryClient);
  }, [queryClient, luLe]);

  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: queryKeys.courses })}>
      <div className="flex flex-col gap-4">
        <AddCourseToggle />
        <CoursesList />
      </div>
    </PullToRefresh>
  );
}
