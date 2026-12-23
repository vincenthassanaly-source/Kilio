"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { TacheAvecRelations } from "@/app/actions/taches";
import type { Tables } from "@/lib/supabase/types";
import { TaskCard } from "../taches/TaskCard";
import { card, secondaryButton } from "@/lib/ui";
import { SectionRepliable } from "@/components/SectionRepliable";

const PAGE = 20;

export function ArchivedTasksSection({
  taches,
  listes,
  tags,
  tacheEnSurbrillanceId = null,
}: {
  taches: TacheAvecRelations[];
  listes: Tables<"listes_taches">[];
  tags: Tables<"tags">[];
  // Cf. DayView : si la tâche ciblée par le deep-link de notification est
  // archivée, la section (repliée par défaut) s'ouvre déjà dépliée pour
  // qu'elle soit visible et scrollable en vue.
  tacheEnSurbrillanceId?: string | null;
}) {
  // Fenêtrage : les 20 premières, puis « Voir plus ». La tâche ciblée par un
  // deep-link reste toujours dans la fenêtre initiale.
  const fenetrePour = (id: string | null) => Math.max(PAGE, taches.findIndex((t) => t.id === id) + 1);
  const [affichees, setAffichees] = useState(() => fenetrePour(tacheEnSurbrillanceId));
  // La cible peut arriver après l'affichage (lien suivi alors que ce jour est déjà à
  // l'écran) : la section se rouvre sur elle. Elle reste ouverte une fois la
  // surbrillance éteinte (retour à null).
  const [cible, setCible] = useState(tacheEnSurbrillanceId);
  if (tacheEnSurbrillanceId !== null && tacheEnSurbrillanceId !== cible) {
    setCible(tacheEnSurbrillanceId);
    if (taches.some((t) => t.id === tacheEnSurbrillanceId)) {
      setAffichees((n) => Math.max(n, fenetrePour(tacheEnSurbrillanceId)));
    }
  }
  const cibleIci = taches.some((t) => t.id === cible);

  if (taches.length === 0) return null;

  const restantes = taches.length - affichees;

  return (
    <div className={card}>
      <SectionRepliable
        key={cibleIci ? cible : "sans-cible"}
        titre="Tâches terminées"
        compteur={taches.length}
        defautOuvert={cibleIci}
      >
        <ul className="mt-2.5 flex flex-col gap-2.5">
          <AnimatePresence initial={false}>
            {taches.slice(0, affichees).map((tache) => (
              <TaskCard
                key={tache.id}
                tache={tache}
                listes={listes}
                tags={tags}
                colorByListe
                highlighted={tache.id === tacheEnSurbrillanceId}
              />
            ))}
          </AnimatePresence>
        </ul>
        {restantes > 0 && (
          <button
            type="button"
            className={`${secondaryButton} mt-2.5 w-full`}
            onClick={() => setAffichees((n) => n + PAGE)}
          >
            Voir plus ({restantes} restantes)
          </button>
        )}
      </SectionRepliable>
    </div>
  );
}
