import type { Metadata } from "next";
import { screenTitle } from "@/lib/ui";
import { CarnetView } from "./CarnetView";

export const metadata: Metadata = { title: "Carnet d'adresses" };

// Shell serveur : le titre est statique (coquille instantanée) ; les contacts
// sont chargés côté client via TanStack Query.
export default function CarnetAdressesPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Carnet d&apos;adresses</h1>
      <CarnetView />
    </div>
  );
}
