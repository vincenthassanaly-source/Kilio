"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfToday,
  startOfWeek,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import type { Tables } from "@/lib/supabase/types";
import { Skeleton } from "@/components/skeletons/Skeleton";
import type { Evenement } from "@/app/actions/evenements";
import { getCreneauxDuJour } from "@/lib/agenda/planning-travail";
import { PeriodHeader } from "./PeriodHeader";
import { titrePeriode } from "./date-utils";
import { toISODate } from "@/lib/date/iso";

type Tache = Tables<"taches">;

const WEEKDAY_LABELS = ["L", "M", "M", "J", "V", "S", "D"];

// Le nombre exact est dans le nom accessible de la case ; à l'écran, un seul chiffre tient.
const compteur = (n: number) => (n > 9 ? "9+" : n);

// "jour travaillé" n'est annoncé que si des créneaux de planning-travail
// existent effectivement ce jour-là (cf. `jourTravaille` ci-dessous) : ne
// pas l'annoncer par défaut évite de donner une fausse information à un
// utilisateur de lecteur d'écran un jour sans créneau.
function monthCellAriaLabel(
  day: Date,
  count: number,
  nbEvenements: number,
  jourTravaille: boolean,
  ferie?: string
): string {
  const dateLabel = format(day, "EEEE d MMMM", { locale: fr });
  const tachesLabel = count === 0 ? "aucune tâche" : count === 1 ? "1 tâche" : `${count} tâches`;
  const evenementsLabel =
    nbEvenements === 0 ? "" : nbEvenements === 1 ? ", 1 événement" : `, ${nbEvenements} événements`;
  return `${dateLabel}${ferie ? `, jour férié : ${ferie}` : ""}, ${tachesLabel}${evenementsLabel}${jourTravaille ? ", jour travaillé" : ""}`;
}

export function MonthView({
  taches,
  evenements = [],
  feries,
  creneaux,
  exceptions,
  selectedDate,
  onChangeDate,
  onSelectDay,
  evenementsFiables = true,
  evenementsEnChargement = false,
}: {
  // false tant que les événements sont en chargement ou en échec : on
  // n'affirme alors pas « rien de prévu ce mois-ci ».
  evenementsFiables?: boolean;
  evenementsEnChargement?: boolean;
  taches: Tache[];
  evenements?: Evenement[];
  feries?: ReadonlyMap<string, string>;
  creneaux: Tables<"horaires_travail_creneaux">[];
  exceptions: Tables<"horaires_travail_exceptions">[];
  selectedDate: Date;
  onChangeDate: (date: Date) => void;
  onSelectDay: (date: Date) => void;
}) {
  const monthStart = startOfMonth(selectedDate);
  const monthEnd = endOfMonth(selectedDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const countByDay = new Map<string, number>();
  for (const t of taches) {
    if (!t.echeance || t.fait) continue;
    countByDay.set(t.echeance, (countByDay.get(t.echeance) ?? 0) + 1);
  }

  const evenementsByDay = new Map<string, number>();
  for (const e of evenements) {
    evenementsByDay.set(e.date, (evenementsByDay.get(e.date) ?? 0) + 1);
  }

  // Légende : uniquement les repères présents dans la grille affichée.
  const isosGrille = days.map((d) => toISODate(d));
  const legende: ("travail" | "ferie" | "tache" | "evenement")[] = [];
  if (days.some((d) => getCreneauxDuJour(creneaux, d, exceptions).length > 0)) legende.push("travail");
  if (isosGrille.some((iso) => feries?.has(iso))) legende.push("ferie");
  if (isosGrille.some((iso) => countByDay.has(iso))) legende.push("tache");
  if (isosGrille.some((iso) => evenementsByDay.has(iso))) legende.push("evenement");
  const moisVide = !isosGrille.some((iso) => countByDay.has(iso) || evenementsByDay.has(iso));

  return (
    <div className="flex flex-col gap-3">
      <PeriodHeader
        title={titrePeriode("mois", selectedDate)}
        prevLabel="Mois précédent"
        nextLabel="Mois suivant"
        onPrev={() => onChangeDate(subMonths(selectedDate, 1))}
        onNext={() => onChangeDate(addMonths(selectedDate, 1))}
        showToday={!isSameMonth(selectedDate, new Date())}
        onToday={() => onChangeDate(startOfToday())}
      />

      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-micro font-semibold text-ink-2">
        {WEEKDAY_LABELS.map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const iso = toISODate(day);
          const count = countByDay.get(iso) ?? 0;
          const nbEvenements = evenementsByDay.get(iso) ?? 0;
          const inMonth = isSameMonth(day, selectedDate);
          const jourTravaille = getCreneauxDuJour(creneaux, day, exceptions).length > 0;
          const ferie = feries?.get(iso);

          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDay(day)}
              aria-label={monthCellAriaLabel(day, count, nbEvenements, jourTravaille, ferie)}
              aria-current={isToday(day) ? "date" : undefined}
              className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl border text-small tabular-nums transition-[background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                isToday(day) ? "border-2 border-agenda font-bold" : "border-line"
              } ${inMonth ? "text-ink" : "text-ink-3"} ${jourTravaille ? "" : "bg-surface"}`}
              style={jourTravaille ? { backgroundColor: "var(--accent-planning-travail-soft)" } : undefined}
            >
              <span className={ferie ? "underline decoration-2 underline-offset-4" : undefined}>{format(day, "d")}</span>
              {/* Deux compteurs côte à côte tiennent dans une case de 37 px (écran de 320 px). */}
              {(count > 0 || nbEvenements > 0) && (
                <span className="flex max-w-full items-center gap-0.5">
                  {count > 0 && (
                    <span className="flex items-center gap-px">
                      <span className="h-1.5 w-1.5 rounded-full bg-agenda" />
                      {count > 1 && <span className="text-micro tabular-nums text-ink-2">{compteur(count)}</span>}
                    </span>
                  )}
                  {nbEvenements > 0 && (
                    <span className="flex items-center gap-px">
                      <span className={`h-1.5 rounded-full bg-agenda ${count > 1 && nbEvenements > 1 ? "w-2" : "w-3.5"}`} />
                      {nbEvenements > 1 && <span className="text-micro tabular-nums text-ink-2">{compteur(nbEvenements)}</span>}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {evenementsEnChargement && (
        <div role="status" aria-label="Chargement des événements" className="flex justify-center">
          <Skeleton className="h-5 w-40" />
        </div>
      )}
      {moisVide && evenementsFiables && (
        <p className="text-center text-small text-ink-2">Rien de prévu ce mois-ci.</p>
      )}

      {/* Légende décorative : le statut "jour travaillé"/nombre de tâches
          est déjà annoncé par case via monthCellAriaLabel ci-dessus, donc
          masquée aux lecteurs d'écran pour ne pas doubler l'annonce. Elle ne
          décrit que ce qui apparaît réellement dans la grille affichée. */}
      {legende.length > 0 && (
        <div aria-hidden className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-micro font-medium text-ink-2">
          {legende.map((entree) => (
            <span key={entree} className="flex items-center gap-1">
              {entree === "travail" && (
                <>
                  <span
                    className="h-2.5 w-2.5 rounded-[3px]"
                    style={{ backgroundColor: "var(--accent-planning-travail-soft)" }}
                  />
                  jour travaillé
                </>
              )}
              {entree === "ferie" && (
                <>
                  <span className="underline decoration-2 underline-offset-4">14</span>
                  jour férié
                </>
              )}
              {entree === "tache" && (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-agenda" />
                  tâche
                </>
              )}
              {entree === "evenement" && (
                <>
                  <span className="h-1.5 w-3.5 rounded-full bg-agenda" />
                  événement
                </>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
