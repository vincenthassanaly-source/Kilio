import type { Metadata } from "next";
import { screenTitle } from "@/lib/ui";
import { BasculeMedia } from "./BasculeMedia";
import { FilmsView } from "./FilmsView";

export const metadata: Metadata = { title: "Films" };

// Shell serveur : le titre est statique (coquille instantanée) ; les films, la
// liste et les plateformes sont chargés côté client via TanStack Query.
export default function FilmsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Films et séries</h1>
      <BasculeMedia media="film" />
      <FilmsView media="film" />
    </div>
  );
}
