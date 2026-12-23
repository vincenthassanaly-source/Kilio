import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";
import { getToday } from "../../today";
import { CalendrierView } from "../CalendrierView";
import { VerrouGate } from "../VerrouGate";

export const metadata: Metadata = { title: "Calendrier du Journal" };

async function CalendrierDuJour() {
  return (
    <VerrouGate>
      <CalendrierView aujourdhui={await getToday()} />
    </VerrouGate>
  );
}

export default function VidageCalendrierPage() {
  return (
    <Suspense
      fallback={
        // Même silhouette que le calendrier (mois, jours de la semaine, grille) : rien ne saute à l'arrivée.
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="h-5" aria-hidden="true" />
          <h1 className={screenTitle}>Calendrier</h1>
          <span className="sr-only" role="status">
            Chargement…
          </span>
          <Skeleton className="h-11 w-full rounded-xl" />
          <div className="h-5" aria-hidden="true" />
          <Skeleton className="aspect-[7/8] w-full rounded-card" />
        </div>
      }
    >
      <CalendrierDuJour />
    </Suspense>
  );
}
