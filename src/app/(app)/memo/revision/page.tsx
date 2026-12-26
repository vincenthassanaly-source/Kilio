import { BackLink } from "@/components/BackLink";
import { screenTitle } from "@/lib/ui";
import { RevisionView } from "./RevisionView";

export default function RevisionPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <BackLink href="/memo">Mémo</BackLink>
        <h1 className={screenTitle}>Révision</h1>
      </div>
      <RevisionView />
    </div>
  );
}
