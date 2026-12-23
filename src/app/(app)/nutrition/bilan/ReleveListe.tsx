"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { queryKeys } from "@/lib/query/keys";
import { nombreFr, type Mesure } from "@/lib/sante/compute";
import { boutonSupprimerLigne } from "../suppressionLigne";
import { noterSuppressionReleve, oublierSuppressionReleve, supprimerReleve } from "./suppressionsReleves";

const libelleDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function resume(mesure: Mesure): string {
  const morceaux: string[] = [];
  if (mesure.poids_kg !== null) morceaux.push(`${nombreFr(mesure.poids_kg, 1)} kg`);
  if (mesure.tour_taille_cm !== null) morceaux.push(`${nombreFr(mesure.tour_taille_cm, 1)} cm`);
  return morceaux.join(" · ");
}

/**
 * Derniers relevés (récents d'abord) du Bilan : date, poids, tour de taille, et
 * suppression d'un relevé erroné. Lecture seule hors suppression : la saisie
 * vit dans `PeseeForm` (carte d'Aujourd'hui et Bilan).
 */
export function ReleveListe({ mesures }: { mesures: Mesure[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Relevés en cours de suppression (toast « Annuler » encore affiché) : cachés.
  const masques = useMasques("mesure");

  async function rafraichir() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.synthesesSemaine }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mesuresRecentes }),
    ]);
    router.refresh();
  }

  // Suppression différée : le relevé disparaît tout de suite, « Annuler » le
  // ramène pendant le délai du toast ; le serveur n'est appelé qu'ensuite.
  function supprimer(mesure: Mesure) {
    const date = libelleDate(mesure.date);
    const { annuler } = supprimerAvecAnnulation({
      texte: `Relevé du ${date} supprimé`,
      ariaLabel: `Annuler la suppression du relevé du ${date}`,
      masque: { type: "mesure", id: mesure.date },
      restaurer: () => oublierSuppressionReleve(mesure.date),
      supprimer: () => supprimerReleve(mesure.date),
      erreur: `Impossible de supprimer le relevé du ${date}. Réessaie.`,
      onSupprime: () => void rafraichir(),
    });
    noterSuppressionReleve(mesure.date, annuler);
  }

  const visibles = mesures.filter((m) => !masques.has(m.date));
  if (visibles.length === 0) return null;

  return (
    <ul className="flex flex-col divide-y divide-line" aria-label="Derniers relevés">
      {visibles.map((mesure) => (
        <li key={mesure.date} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="text-label font-medium text-ink first-letter:uppercase">{libelleDate(mesure.date)}</p>
            <p className="text-small tabular-nums text-ink-2">{resume(mesure)}</p>
          </div>
          <button
            type="button"
            onClick={() => supprimer(mesure)}
            aria-label={`Supprimer le relevé du ${libelleDate(mesure.date)}`}
            className={boutonSupprimerLigne}
          >
            Supprimer
          </button>
        </li>
      ))}
    </ul>
  );
}
