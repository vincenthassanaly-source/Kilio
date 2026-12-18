import { screenTitle } from "@/lib/ui";
import { AgendaSkeleton } from "./AgendaSkeleton";

export default function AgendaLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Agenda</h1>
      <AgendaSkeleton />
    </div>
  );
}
