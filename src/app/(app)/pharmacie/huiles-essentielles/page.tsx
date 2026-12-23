import type { Metadata } from "next";
import { Suspense } from "react";
import { screenTitle } from "@/lib/ui";
import { OngletsPharmacie } from "../OngletsPharmacie";
import { PharmacieSkeleton } from "../EtatSnapshot";
import { HuilesAccueil } from "./HuilesAccueil";

export const metadata: Metadata = { title: "Huiles essentielles" };

export default function HuilesEssentiellesPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className={screenTitle}>Pharmacie</h1>
      <OngletsPharmacie actif="huiles" />
      <Suspense fallback={<PharmacieSkeleton />}>
        <HuilesAccueil />
      </Suspense>
    </div>
  );
}
