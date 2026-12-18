import { screenTitle } from "@/lib/ui";
import { TachesSkeleton } from "./TachesSkeleton";

export default function TachesLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Tâches</h1>
      <TachesSkeleton />
    </div>
  );
}
