"use client";

import { useRef } from "react";
import { addDays, format, nextMonday, nextSaturday } from "date-fns";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { input, label as labelClass, secondaryButton } from "@/lib/ui";

// Raccourcis calculés depuis la date de Paris (aujourdhuiISO), comme le reste
// de l'écran : « Ce week-end » = le prochain samedi, « Lundi » = le prochain lundi.
function raccourcisEcheance(): { label: string; aria: string; iso: string }[] {
  const base = new Date(`${aujourdhuiISO()}T00:00:00`);
  const iso = (d: Date) => format(d, "yyyy-MM-dd");
  return [
    { label: "Aujourd'hui", aria: "Définir l'échéance à aujourd'hui", iso: iso(base) },
    { label: "Demain", aria: "Définir l'échéance à demain", iso: iso(addDays(base, 1)) },
    { label: "Ce week-end", aria: "Définir l'échéance à samedi", iso: iso(nextSaturday(base)) },
    { label: "Lundi", aria: "Définir l'échéance à lundi", iso: iso(nextMonday(base)) },
  ];
}

export function TacheEcheanceField({ uid, defaultValue }: { uid: string; defaultValue: string }) {
  const echeanceRef = useRef<HTMLInputElement>(null);
  // Le champ date reste non contrôlé (defaultValue) : on écrit directement
  // dans le DOM, la valeur est lue par FormData à l'envoi comme avant.
  function definirEcheance(iso: string) {
    if (echeanceRef.current) echeanceRef.current.value = iso;
  }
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
          ref={echeanceRef}
          defaultValue={defaultValue}
          className={`${input} min-w-0 flex-1`}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {raccourcisEcheance().map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => definirEcheance(r.iso)}
            aria-label={r.aria}
            className={`${secondaryButton} min-h-11 shrink-0 text-label`}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
