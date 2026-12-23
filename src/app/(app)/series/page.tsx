import type { Metadata } from "next";
import { screenTitle } from "@/lib/ui";
import { BasculeMedia } from "../films/BasculeMedia";
import { FilmsView } from "../films/FilmsView";

export const metadata: Metadata = { title: "Séries" };

// Même coquille que /films : les séries réutilisent les écrans du module Films.
export default function SeriesPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Films et séries</h1>
      <BasculeMedia media="serie" />
      <FilmsView media="serie" />
    </div>
  );
}
