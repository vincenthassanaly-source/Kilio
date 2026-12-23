"use client";

import { useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameMonth,
  startOfMonth,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import { ErrorInline } from "@/components/ErrorInline";
import { getHistoriqueHabitude } from "@/app/actions/habitudes";
import { queryKeys } from "@/lib/query/keys";
import type { Tables } from "@/lib/supabase/types";
import { input, metaText, navArrowButton } from "@/lib/ui";
import { AttenteReseau } from "./AttenteReseau";
import { HabitudesVides } from "./HabitudesVides";
import { HistoriqueSkeleton } from "./HabitudesSkeleton";
import { useSwipeHorizontal, type SensSwipe } from "@/hooks/useSwipeHorizontal";
import { parseISODate, toISODate } from "@/lib/date/iso";
import { aujourdhuiParis } from "@/lib/date/paris";
import { formaterValeur } from "@/lib/habitudes/compute";
import { ChevronIcon } from "@/components/icons";

const WEEKDAY_LABELS = ["L", "M", "M", "J", "V", "S", "D"];

function intensite(habitude: Tables<"habitudes">, valeur: number | undefined): number {
  if (!valeur || valeur <= 0) return 0;
  if (habitude.type === "quantifiee" && habitude.valeur_cible) {
    return Math.min(1, valeur / habitude.valeur_cible);
  }
  return 1;
}

export function HistoriqueView({
  habitudes,
  isError = false,
  isLoading = false,
  onRetry,
}: {
  habitudes: Tables<"habitudes">[];
  isError?: boolean;
  /** Liste encore en chargement : silhouette plutôt qu'un faux état vide. */
  isLoading?: boolean;
  onRetry?: () => void;
}) {
  const [choixId, setHabitudeId] = useState("");
  // Id effectif : retombe sur la première habitude tant que le choix est vide
  // ou périmé (données arrivées après coup, habitude archivée ailleurs).
  const habitudeId = habitudes.some((h) => h.id === choixId) ? choixId : (habitudes[0]?.id ?? "");
  const [mois, setMois] = useState(() => startOfMonth(parseISODate(aujourdhuiParis())));
  // Sens du dernier changement de mois (swipe ou boutons ←/→), pilote le
  // sens de l'animation `agenda-glisse-*` rejouée ci-dessous.
  const [sens, setSens] = useState<SensSwipe>("suivant");

  const swipeHandlers = useSwipeHorizontal((sensSwipe) => {
    if (sensSwipe === "suivant" && !peutAvancer) return;
    setSens(sensSwipe);
    setMois(sensSwipe === "suivant" ? addMonths(mois, 1) : subMonths(mois, 1));
  });

  const habitude = habitudes.find((h) => h.id === habitudeId);

  const moisISO = toISODate(startOfMonth(mois));
  const {
    data: entries,
    isFetching,
    isPaused,
    isError: historiqueEnErreur,
    refetch,
  } = useQuery({
    queryKey: queryKeys.historiqueHabitude(habitudeId, moisISO),
    queryFn: () => getHistoriqueHabitude(habitudeId, moisISO, toISODate(endOfMonth(mois))),
    enabled: !!habitudeId,
    // Toujours relu : une coche faite juste avant dans « Aujourd'hui » (ou sur
    // l'accueil) manquait au calendrier pendant 30 s (staleTime par défaut).
    staleTime: 0,
  });
  // Rien à voir au-delà du mois en cours.
  const aujourdhui = aujourdhuiParis();
  const moisCourant = startOfMonth(parseISODate(aujourdhui));
  const peutAvancer = mois < moisCourant;

  if (isLoading && habitudes.length === 0) {
    return <HistoriqueSkeleton />;
  }
  if (isError && habitudes.length === 0) {
    return <ErrorInline message="Impossible de charger les habitudes." retry={onRetry} />;
  }
  if (habitudes.length === 0) {
    return <HabitudesVides depuisHistorique />;
  }

  const valeurParDate = new Map((entries ?? []).map((e) => [e.date, e.valeur]));
  const monthStart = startOfMonth(mois);
  const days = eachDayOfInterval({ start: monthStart, end: endOfMonth(mois) });
  const decalage = (monthStart.getDay() + 6) % 7; // lundi = 0

  return (
    <div className="flex flex-col gap-4">
      <select
        aria-label="Habitude affichée"
        value={habitudeId}
        onChange={(e) => setHabitudeId(e.target.value)}
        className={input}
      >
        {habitudes.map((h) => (
          <option key={h.id} value={h.id}>
            {h.icone ? `${h.icone} ` : ""}
            {h.nom}
          </option>
        ))}
      </select>

      {habitude && (
        <div
          data-swipe-zone
          onTouchStart={swipeHandlers.onTouchStart}
          onTouchMove={swipeHandlers.onTouchMove}
          onTouchEnd={swipeHandlers.onTouchEnd}
        >
          {/* L'en-tête (flèches et mois) reste hors du bloc animé : rejoué à
              chaque mois via `key`, il démonterait le bouton pressé et le
              focus clavier retomberait sur la page. */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSens("precedent");
                  setMois(subMonths(mois, 1));
                }}
                className={navArrowButton}
                aria-label="Mois précédent"
              >
                <ChevronIcon sens="gauche" size={18} />
              </button>
              <span aria-live="polite" className="font-display text-heading-sm font-semibold capitalize text-ink">
                {format(mois, "MMMM yyyy", { locale: fr })}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (!peutAvancer) return;
                  setSens("suivant");
                  setMois(addMonths(mois, 1));
                }}
                className={`${navArrowButton} aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100`}
                aria-label="Mois suivant"
                // aria-disabled (pas disabled) : en arrivant sur le mois en
                // cours, la flèche garde le focus clavier.
                aria-disabled={!peutAvancer}
              >
                <ChevronIcon sens="droite" size={18} />
              </button>
            </div>

            <div
              key={format(mois, "yyyy-MM")}
              className={`flex flex-col gap-3 ${
                sens === "suivant" ? "agenda-glisse-suivant" : "agenda-glisse-precedent"
              }`}
            >
              <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-micro font-semibold text-ink-2">
                {WEEKDAY_LABELS.map((label, i) => (
                  <span key={i}>{label}</span>
                ))}
              </div>
  
              {historiqueEnErreur && (
                <ErrorInline message="Impossible de charger l'historique." retry={() => refetch()} />
              )}
              {isPaused && !entries && <AttenteReseau />}

              <div
                aria-busy={isFetching && !entries}
                className={`grid grid-cols-7 gap-1 transition-opacity duration-150 ease-[var(--ease-out)] ${isFetching && !historiqueEnErreur ? "opacity-60" : ""}`}
              >
                {Array.from({ length: decalage }).map((_, i) => (
                  <span key={`vide-${i}`} />
                ))}
                {days.map((day) => {
                  const iso = toISODate(day);
                  const ratio = intensite(habitude, valeurParDate.get(iso));
                  const inMonth = isSameMonth(day, mois);
                  const aVenir = iso > aujourdhui;
                  const lue = formaterValeur(valeurParDate.get(iso) ?? 0);
                  // Mois pas (encore) lu : ne rien affirmer, surtout pas « non fait ».
                  const etat = aVenir
                    ? "à venir"
                    : !entries
                      ? "pas encore chargé"
                      : ratio === 0
                        ? "non fait"
                        : habitude.type === "quantifiee" && habitude.valeur_cible
                          ? ratio >= 1
                            ? `fait, ${lue} sur ${formaterValeur(habitude.valeur_cible)}`
                            : `${lue} sur ${formaterValeur(habitude.valeur_cible)}`
                          : habitude.type === "quantifiee"
                            ? `fait, ${lue}${habitude.unite ? ` ${habitude.unite}` : ""}`
                            : "fait";

                  return (
                    <div
                      key={iso}
                      aria-current={iso === aujourdhui ? "date" : undefined}
                      className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-small tabular-nums ${
                        // Aujourd'hui : bordure de module doublée d'une graisse,
                        // lisible même sur une case déjà teintée.
                        iso === aujourdhui ? "border-habitudes font-bold" : "border-line"
                      } ${inMonth && !aVenir ? "text-ink" : "text-ink-3"} ${
                        ratio > 0
                          ? "bg-[color-mix(in_oklch,var(--accent-habitudes)_var(--mix),transparent)] dark:bg-[color-mix(in_oklch,var(--accent-habitudes)_var(--mix-sombre),transparent)]"
                          : ""
                      }`}
                      style={
                        ratio > 0
                          ? ({
                              // Plafonné à 75 % : à 85 %, le chiffre tombait à 4,3:1 sur les jours faits.
                              "--mix": `${15 + ratio * 60}%`,
                              // Thème sombre : opacité plafonnée à 40 % pour garder
                              // le texte `ink` clair à plus de 4,5:1.
                              "--mix-sombre": `${15 + ratio * 25}%`,
                            } as CSSProperties)
                          : undefined
                      }
                    >
                      <span aria-hidden="true">{format(day, "d")}</span>
                      <span className="sr-only">
                        {format(day, "EEEE d MMMM", { locale: fr })} : {etat}
                      </span>
                    </div>
                  );
                })}
              </div>
              {habitude.type === "quantifiee" && habitude.valeur_cible != null && (
                <p className={metaText}>
                  Plus la case est colorée, plus le jour est proche de l&apos;objectif (
                  {formaterValeur(habitude.valeur_cible)}
                  {habitude.unite ? ` ${habitude.unite}` : ""}).
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
