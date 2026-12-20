"use client";

import { input, label as labelClass } from "@/lib/ui";

// Rappel : choix horaires quand une heure est posée, un seul choix
// (« la veille à 18h ») pour une tâche sur toute la journée.
export function TacheRappelField({
  uid,
  touteLaJournee,
  value,
  onChange,
}: {
  uid: string;
  touteLaJournee: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${uid}-rappel_minutes`} className={labelClass}>
        Rappel
      </label>
      <select
        id={`${uid}-rappel_minutes`}
        name="rappel_minutes"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={input}
      >
        <option value="">Aucun</option>
        {touteLaJournee ? (
          <option value="1440">La veille à 18h</option>
        ) : (
          <>
            <option value="0">À l&apos;heure</option>
            <option value="5">5 min avant</option>
            <option value="15">15 min avant</option>
            <option value="30">30 min avant</option>
            <option value="60">1h avant</option>
            <option value="1440">1 jour avant (la veille)</option>
          </>
        )}
      </select>
    </div>
  );
}
