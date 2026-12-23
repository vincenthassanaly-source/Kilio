import type { Metadata } from "next";
import { screenTitle } from "@/lib/ui";
import { OfficineAccueil } from "./OfficineAccueil";

export const metadata: Metadata = { title: "Officine" };

// Shell serveur : titre statique ; les parties sont chargées côté client.
export default function OfficinePage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Officine</h1>
      <OfficineAccueil />
    </div>
  );
}
