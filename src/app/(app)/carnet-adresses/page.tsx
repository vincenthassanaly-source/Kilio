import { screenTitle } from "@/lib/ui";
import { CarnetView } from "./CarnetView";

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
