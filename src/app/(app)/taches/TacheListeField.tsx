"use client";

import type { Tables } from "@/lib/supabase/types";
import { label as labelClass } from "@/lib/ui";

export function TacheListeField({
  uid,
  listes,
  listeChoisie,
  onChoisir,
}: {
  uid: string;
  listes: Tables<"listes_taches">[];
  listeChoisie: string | null;
  onChoisir: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span id={`${uid}-liste_id`} className={labelClass}>
        Liste
      </span>
      <input type="hidden" name="liste_id" value={listeChoisie ?? listes[0]?.id ?? ""} />
      <div role="group" aria-labelledby={`${uid}-liste_id`} className="flex flex-wrap gap-2">
        {listes.length === 0 && (
          <p className="text-small text-ink-2">Listes pas encore chargées. Vérifie ta connexion si elles n&apos;arrivent pas.</p>
        )}
        {listes.map((liste) => {
          const actif = (listeChoisie ?? listes[0]?.id) === liste.id;
          return (
            <button
              key={liste.id}
              type="button"
              aria-pressed={actif}
              onClick={() => onChoisir(liste.id)}
              className={`relative flex min-h-11 max-w-full items-center gap-[7px] rounded-2xl text-left border px-3.5 text-label font-semibold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                actif ? "border-kcal bg-kcal-soft" : "border-control-border bg-surface"
              }`}
            >
              <span
                className="h-[9px] w-[9px] shrink-0 rounded-full"
                style={{ background: liste.couleur ?? "var(--ink-3)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words py-1.5">{liste.nom}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
