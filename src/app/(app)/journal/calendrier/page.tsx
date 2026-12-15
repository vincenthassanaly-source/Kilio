import { Suspense } from "react";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";
import { getToday } from "../../today";
import { CalendrierView } from "../CalendrierView";
import { VerrouGate } from "../VerrouGate";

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
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="h-5" aria-hidden="true" />
          <h1 className={screenTitle}>Calendrier</h1>
          <span className="sr-only" role="status">
            Chargement…
          </span>
          <Skeleton className="h-[60vh] w-full rounded-card" />
        </div>
      }
    >
      <CalendrierDuJour />
    </Suspense>
  );
}
