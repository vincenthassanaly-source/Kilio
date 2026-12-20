import { BackLink } from "@/components/BackLink";
import { screenTitle } from "@/lib/ui";
import { RevueSquelette } from "./RevueSquelette";

// Même ossature que la page (lien de retour, titre, puis les trois premières
// étapes de RevueView) : le titre ne saute pas quand le contenu arrive.
export default function RevueLoading() {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/">Aujourd&apos;hui</BackLink>
      <h1 className={screenTitle}>Revue de la semaine</h1>
      <RevueSquelette />
    </div>
  );
}
