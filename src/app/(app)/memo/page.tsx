import { screenTitle } from "@/lib/ui";
import { MemoView } from "./MemoView";

// Shell serveur : le titre est statique ; les fiches sont chargées côté client.
export default function MemoPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Mémo</h1>
      <MemoView />
    </div>
  );
}
