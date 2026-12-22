import { FREQUENCE_LABELS } from "@/lib/date/recurrence";
import { shiftDate } from "@/lib/date/iso";
import { etendreOccurrences } from "@/lib/evenements/compute";
import type { Tables } from "@/lib/supabase/types";

type Evenement = Pick<
  Tables<"evenements">,
  "date" | "heure" | "toute_la_journee" | "recurrence_frequence" | "recurrence_fin"
>;

const formatDate = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Date à ouvrir et texte d'un événement trouvé. Une série mène à sa prochaine
 * occurrence (un anniversaire créé en 2020 n'intéresse pas en 2020).
 */
export function sousTitreEvenement(e: Evenement, aujourdhui: string): { date: string; texte: string } {
  const prochaine = e.recurrence_frequence
    ? etendreOccurrences([e], aujourdhui, shiftDate(aujourdhui, 366))[0]?.date
    : undefined;
  const date = prochaine ?? e.date;
  const texte = [
    formatDate.format(new Date(`${date}T00:00:00Z`)),
    e.toute_la_journee ? "journée entière" : e.heure.slice(0, 5),
    e.recurrence_frequence ? FREQUENCE_LABELS[e.recurrence_frequence].toLowerCase() : null,
  ];
  return { date, texte: texte.filter(Boolean).join(" · ") };
}
