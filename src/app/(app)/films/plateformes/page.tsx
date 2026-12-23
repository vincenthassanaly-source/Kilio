import { screenTitle } from "@/lib/ui";
import { PlateformesView } from "./PlateformesView";
import { RetourPlateformes } from "./RetourPlateformes";

// Shell serveur : titre et retour statiques ; la liste des plateformes se charge côté client.
export default function PlateformesPage() {
  return (
    <div className="flex flex-col gap-4">
      <RetourPlateformes />
      <h1 className={screenTitle}>Mes plateformes</h1>
      <PlateformesView />
    </div>
  );
}
