"use client";

import { useState } from "react";
import { addDays, isWeekend, nextMonday, nextSaturday } from "date-fns";
import { toISODate } from "@/lib/date/iso";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { input, label as labelClass } from "@/lib/ui";

// Raccourcis calculés depuis la date de Paris (aujourdhuiISO), comme le reste
// de l'écran : « Ce week-end » = le prochain samedi, « Lundi » = le prochain lundi.
// Le samedi et le dimanche, le prochain samedi est celui d'après : le libellé le dit.
function raccourcisEcheance(): { label: string; aria: string; iso: string }[] {
  const base = new Date(`${aujourdhuiISO()}T00:00:00`);
  const iso = toISODate;
  const weekEnd = isWeekend(base) ? "Week-end prochain" : "Ce week-end";
  return [
    { label: "Aujourd'hui", aria: "Définir l'échéance à aujourd'hui", iso: iso(base) },
    { label: "Demain", aria: "Définir l'échéance à demain", iso: iso(addDays(base, 1)) },
    { label: weekEnd, aria: `${weekEnd} : définir l'échéance à samedi`, iso: iso(nextSaturday(base)) },
    { label: "Lundi", aria: "Définir l'échéance à lundi", iso: iso(nextMonday(base)) },
  ];
}

export function TacheEcheanceField({ uid, defaultValue }: { uid: string; defaultValue: string }) {
  const [echeance, setEcheance] = useState(defaultValue);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${uid}-echeance`} className={labelClass}>
        Échéance (optionnel)
      </label>
      <div className="flex items-center gap-2">
        <input
          id={`${uid}-echeance`}
          name="echeance"
          type="date"
          value={echeance}
          onChange={(e) => setEcheance(e.target.value)}
          className={`${input} min-w-0 flex-1`}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {raccourcisEcheance().map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => setEcheance(r.iso)}
            aria-label={r.aria}
            aria-pressed={echeance === r.iso}
            // Même grammaire que les listes au-dessus : le choix en cours se voit.
            className={`min-h-11 rounded-2xl border px-3 text-label font-semibold text-ink transition-[color,background-color,border-color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
              echeance === r.iso ? "border-kcal bg-kcal-soft" : "border-control-border bg-surface"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
