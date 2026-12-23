"use client";

import { useMemo, useState } from "react";
import { compareAsc, format, isSameYear, startOfToday } from "date-fns";
import { fr } from "date-fns/locale";
import type { TacheAvecRelations } from "@/app/actions/taches";
import type { Tables } from "@/lib/supabase/types";
import type { Evenement } from "@/app/actions/evenements";
import { libellePlage } from "@/lib/evenements/compute";
import { TaskCard } from "../taches/TaskCard";
import { FerieBadge } from "@/components/FerieBadge";
import { sectionTitle } from "@/lib/ui";
import { ChevronIcon } from "@/components/icons";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { ArchivedTasksSection } from "./ArchivedTasksSection";
import { parseISODate, toISODate } from "@/lib/date/iso";
import { majusculePremiere, sortByHeure } from "./date-utils";

// Même écriture que l'en-tête de la vue Jour : l'année n'apparaît que hors de l'année en cours.
function titreJour(iso: string): string {
  const date = parseISODate(iso);
  return majusculePremiere(
    format(date, isSameYear(date, new Date()) ? "EEEE d MMMM" : "EEEE d MMMM yyyy", { locale: fr })
  );
}

export function ListView({
  taches,
  evenements = [],
  feries,
  listes,
  tags,
  onSelectEvenement,
  fenetreEvenements,
  evenementsEnChargement = false,
  evenementsFiables = true,
}: {
  taches: TacheAvecRelations[];
  evenements?: Evenement[];
  feries?: ReadonlyMap<string, string>;
  onSelectEvenement?: (evenement: Evenement) => void;
  listes: Tables<"listes_taches">[];
  tags: Tables<"tags">[];
  // Période couverte par `evenements` (dates ISO) : annoncée en bas de liste.
  fenetreEvenements?: { debut: string; fin: string };
  // Événements pas encore chargés : on ne prétend pas que « rien n'est prévu ».
  evenementsEnChargement?: boolean;
  // false aussi en cas d'échec ou hors ligne : on ne parle alors que des tâches.
  evenementsFiables?: boolean;
}) {
  const [passesOuverts, setPassesOuverts] = useState(false);
  const aujourdhuiIso = toISODate(startOfToday());
  const actives = useMemo(() => taches.filter((t) => !t.fait), [taches]);
  const archivees = useMemo(
    () =>
      taches
        .filter((t) => t.fait)
        .sort((a, b) => {
          const dateCompare = (b.echeance ?? "").localeCompare(a.echeance ?? "");
          if (dateCompare !== 0) return dateCompare;
          return (b.heure ?? "").localeCompare(a.heure ?? "");
        }),
    [taches]
  );

  const withDate = actives.filter((t) => t.echeance);
  const withoutDate = actives.filter((t) => !t.echeance);

  const groups = new Map<string, TacheAvecRelations[]>();
  for (const t of withDate) {
    const list = groups.get(t.echeance!) ?? [];
    list.push(t);
    groups.set(t.echeance!, list);
  }

  const evenementsParJour = new Map<string, Evenement[]>();
  for (const e of evenements) {
    const list = evenementsParJour.get(e.date) ?? [];
    list.push(e);
    evenementsParJour.set(e.date, list);
  }

  const sortedDates = Array.from(new Set([...groups.keys(), ...evenementsParJour.keys()])).sort((a, b) =>
    compareAsc(parseISODate(a), parseISODate(b))
  );

  const passes = sortedDates.filter((iso) => iso < aujourdhuiIso);
  // Repliées avec les jours passés, elles seraient sinon invisibles.
  const nbEnRetard = passes.reduce((n, iso) => n + (groups.get(iso)?.length ?? 0), 0);
  const avenir = sortedDates.filter((iso) => iso >= aujourdhuiIso);

  function rendreJour(iso: string) {
    const dayTaches = (groups.get(iso) ?? []).sort(sortByHeure);
    const dayEvenements = evenementsParJour.get(iso) ?? [];
    return (
      <div key={iso} className="flex flex-col gap-2">
        <h2 className={sectionTitle}>
          {iso === aujourdhuiIso ? "Aujourd'hui · " : ""}
          {titreJour(iso)}
        </h2>
        {feries?.has(iso) && <FerieBadge nom={feries.get(iso)!} className="self-start" />}
        <ul className="flex flex-col gap-2.5">
          {dayEvenements.map((evenement) => {
            // Une journée entière est stockée en 00:00 – 23:59 : on l'écrit en toutes lettres.
            const plage = evenement.toute_la_journee
              ? "Journée entière"
              : libellePlage(evenement.heure, evenement.heure_fin);
            return (
              <li key={evenement.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvenement?.(evenement)}
                  disabled={!onSelectEvenement}
                  // Le nom accessible commence par le texte visible (plage puis titre) : WCAG 2.5.3.
                  aria-label={`${plage} ${evenement.titre}, événement. Modifier`}
                  className="flex min-h-11 w-full items-baseline gap-x-3 rounded-xl bg-agenda px-3 py-2 text-left text-label font-semibold text-on-agenda transition-transform duration-150 ease-[var(--ease-out)] enabled:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
                >
                  <span className="shrink-0 whitespace-nowrap tabular-nums">{plage}</span>
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{evenement.titre}</span>
                </button>
              </li>
            );
          })}
          {dayTaches.map((tache) => (
            <TaskCard key={tache.id} tache={tache} listes={listes} tags={tags} colorByListe />
          ))}
        </ul>
      </div>
    );
  }

  if (evenementsFiables && !evenementsEnChargement && sortedDates.length === 0 && withoutDate.length === 0 && archivees.length === 0) {
    return (
      <p className="py-8 text-center text-ink-2 text-balance">
        Rien de prévu pour l&apos;instant. Ajoute une tâche ou un événement avec le bouton +.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {passes.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setPassesOuverts((v) => !v)}
            aria-expanded={passesOuverts}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
          >
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className={sectionTitle}>Jours passés ({passes.length})</span>
              {nbEnRetard > 0 && (
                <span className="text-small text-ink-2">
                  {nbEnRetard} tâche{nbEnRetard > 1 ? "s" : ""} en retard
                </span>
              )}
            </span>
            <span
              aria-hidden
              className={`text-ink-2 transition-transform duration-200 ease-[var(--ease-out)] ${passesOuverts ? "rotate-180" : ""}`}
            >
              <ChevronIcon sens="bas" size={16} />
            </span>
          </button>
          {passesOuverts && passes.map((iso) => rendreJour(iso))}
        </div>
      )}
      {/* Ancrage : « Aujourd'hui » reste le point de départ de la liste même quand
          rien n'y est prévu, au lieu de commencer directement par un autre jour. */}
      {!avenir.includes(aujourdhuiIso) && (
        <div className="flex flex-col gap-2">
          <h2 className={sectionTitle}>
            Aujourd&apos;hui · {titreJour(aujourdhuiIso)}
          </h2>
          {feries?.has(aujourdhuiIso) && <FerieBadge nom={feries.get(aujourdhuiIso)!} className="self-start" />}
          {evenementsEnChargement ? (
            <div role="status" aria-label="Chargement des événements">
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          ) : (
            <p className="text-label text-ink-2">
              {evenementsFiables ? "Rien de prévu." : "Aucune tâche aujourd'hui."}
            </p>
          )}
        </div>
      )}
      {avenir.map((iso) => rendreJour(iso))}

      {withoutDate.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className={sectionTitle}>Sans date</h2>
          <ul className="flex flex-col gap-2.5">
            {withoutDate.map((tache) => (
              <TaskCard key={tache.id} tache={tache} listes={listes} tags={tags} colorByListe />
            ))}
          </ul>
        </div>
      )}

      <ArchivedTasksSection taches={archivees} listes={listes} tags={tags} />

      {fenetreEvenements && (
        <p className="text-center text-caption text-ink-2">
          Événements affichés du {format(parseISODate(fenetreEvenements.debut), "d MMM", { locale: fr })} au{" "}
          {format(parseISODate(fenetreEvenements.fin), "d MMM yyyy", { locale: fr })}.
        </p>
      )}
    </div>
  );
}
