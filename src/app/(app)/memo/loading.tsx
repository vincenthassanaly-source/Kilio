import { screenTitle } from "@/lib/ui";
import { MemoSkeleton } from "./EtatMemo";

export default function MemoLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Mémo</h1>
      <MemoSkeleton />
    </div>
  );
}
