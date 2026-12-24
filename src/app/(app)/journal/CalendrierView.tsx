"use client";

import { useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { listerJoursEcrits, type JourEcrit } from "@/app/actions/vidage";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { TransitionLink } from "@/components/TransitionLink";
import { queryKeys } from "@/lib/query/keys";
import { errorText, eyebrow, linkButton, navArrowButton, screenTitle } from "@/lib/ui";
import { libelleJourDuMois, premierEtDernierJour } from "@/lib/vidage/jours";
import { BackLink } from "@/components/BackLink";
import { ChevronIcon } from "@/components/icons";

const JOURS_SEMAINE = ["L", "M", "M", "J", "V", "S", "D"] as const;

function decaler(mois: string, delta: number): string {
  const [annee, m] = mois.split("-").map(Number);
  const d = new Date(Date.UTC(annee, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Bilan du mois, toujours en « soirs » (le Journal se remplit le soir). */
export function bilanMois(nombre: number): string {
  if (nombre === 0) return "Aucun soir écrit ce mois-ci.";
  return nombre === 1 ? "1 soir écrit ce mois-ci." : `${nombre} soirs écrits ce mois-ci.`;
}

function libelleMois(mois: string): string {
  const texte = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mois}-01T12:00:00Z`));
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Calendrier de relecture : les soirs écrits ressortent avec la vignette de leur feuille. */
export function CalendrierView({ aujourdhui }: { aujourdhui: string }) {
  const moisCourant = aujourdhui.slice(0, 7);
  const [mois, setMois] = useState(moisCourant);

  const precedent = useRef<HTMLButtonElement>(null);
  const { data, isPending, isError, isFetching, isPaused, isPlaceholderData, refetch } = useQuery({
    queryKey: queryKeys.vidageMois(mois),
    queryFn: async (): Promise<JourEcrit[]> => {
      const resultat = await listerJoursEcrits(mois);
      if (!resultat.ok) throw new Error(resultat.error);
      return resultat.data;
    },
    // Toujours recharger à l'ouverture : un mois lu juste avant l'arrivée d'une feuille sur
    // le serveur restait « vide » en cache. L'appel est court, et les URL signées (1 h) sont
    // ainsi toujours neuves.
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: "always",
  });

  // Hors ligne, la requête est suspendue (ni erreur ni chargement) : sans ce message, tout le mois
  // s'affichait comme s'il n'avait jamais été écrit.
  const suspendu = isPaused && (isPending || isPlaceholderData);

  const ecrits = new Map((data ?? []).map((j) => [j.jour, j]));
  const [premier, dernier] = premierEtDernierJour(mois);
  const nombreDeJours = Number(dernier.slice(8));
  // Lundi en premier : getUTCDay() vaut 0 le dimanche.
  const decalage = (new Date(`${premier}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cases = [...Array<null>(decalage).fill(null), ...Array.from({ length: nombreDeJours }, (_, i) => i + 1)];

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/journal">Journal</BackLink>
      <h1 className={screenTitle}>Calendrier</h1>

      <div className="flex items-center justify-between gap-3">
        <button ref={precedent} type="button" aria-label="Mois précédent" className={navArrowButton} onClick={() => setMois((m) => decaler(m, -1))}>
          <ChevronIcon sens="gauche" size={20} />
        </button>
        <p className="text-heading-sm font-semibold tabular-nums text-ink" aria-live="polite">
          {libelleMois(mois)}
        </p>
        <button
          type="button"
          aria-label="Mois suivant"
          disabled={mois >= moisCourant}
          className={`${navArrowButton} disabled:opacity-35 disabled:hover:bg-transparent disabled:active:scale-100`}
          onClick={() => {
            const suivant = decaler(mois, 1);
            setMois(suivant);
            // Arrivé au mois courant, « Mois suivant » se désactive : le focus clavier passe à
            // « Mois précédent » au lieu de tomber sur la page.
            if (suivant >= moisCourant) precedent.current?.focus();
          }}
        >
          <ChevronIcon sens="droite" size={20} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center" aria-hidden="true">
        {JOURS_SEMAINE.map((j, i) => (
          <span key={i} className={eyebrow}>
            {j}
          </span>
        ))}
      </div>

      {suspendu ? (
        <p className={errorText} role="status">
          Pas de connexion : ce mois s&apos;affichera au retour du réseau.
        </p>
      ) : isPending ? (
        <div aria-busy="true">
          <span className="sr-only" role="status">
            Chargement du calendrier…
          </span>
          <Skeleton className="aspect-[7/8] w-full rounded-card" />
        </div>
      ) : isError && !data ? (
        <div className="flex flex-col items-start gap-2">
          <p className={errorText} role="alert">Le calendrier n&apos;a pas pu être chargé.</p>
          {/* Jamais désactivé (le focus resterait en place) : le libellé dit que l'essai est parti. */}
          <button
            type="button"
            aria-busy={isFetching}
            className={`${linkButton} min-h-11`}
            onClick={() => {
              if (!isFetching) void refetch();
            }}
          >
            {isFetching ? "Nouvel essai…" : "Réessayer"}
          </button>
        </div>
      ) : (
        <ul
          className={`grid grid-cols-7 gap-1.5 transition-opacity duration-150 ease-[var(--ease-out)] ${isPlaceholderData ? "opacity-50" : ""}`}
          aria-busy={isPlaceholderData}
        >
          {cases.map((numero, i) => {
            if (numero === null) return <li key={`vide-${i}`} aria-hidden="true" />;
            const jour = `${mois}-${String(numero).padStart(2, "0")}`;
            const feuille = ecrits.get(jour);
            const futur = jour > aujourdhui;
            const base = "relative flex aspect-[3/4] items-start justify-start overflow-hidden rounded-xl border p-1 text-caption tabular-nums";
            const estAujourdhui = jour === aujourdhui;
            if (futur) {
              return (
                <li key={jour} className={`${base} border-transparent font-medium text-ink-3`}>
                  {numero}
                </li>
              );
            }
            return (
              <li key={jour}>
                <TransitionLink
                  href={estAujourdhui ? "/journal" : `/journal/${jour}`}
                  aria-current={estAujourdhui ? "date" : undefined}
                  aria-label={feuille ? `Voir le soir du ${libelleJourDuMois(jour)}` : `Écrire le soir du ${libelleJourDuMois(jour)}`}
                  // Classes exclusives (bordure, graisse) : deux bordures concurrentes dépendaient
                  // de l'ordre du CSS généré. Survol et tap en retour de teinte et d'échelle.
                  className={`${base} h-full w-full transition-[background-color,border-color] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                    feuille ? "bg-surface text-ink hover:bg-surface-alt" : "text-ink-2 hover:bg-surface-alt hover:text-ink"
                  } ${
                    estAujourdhui
                      ? "border-kcal font-semibold ring-1 ring-kcal"
                      : `font-medium ${feuille ? "border-line hover:border-control-border" : "border-line/60 hover:border-line"}`
                  }`}
                >
                  {feuille?.apercuUrl && (
                    // Vignette d'un bucket privé (URL signée) : <img> plutôt que next/image, dont
                    // l'optimiseur mettrait en cache une image intime côté serveur.
                    // eslint-disable-next-line @next/next/no-img-element -- source CDN/blob hors remotePatterns
                    <img src={feuille.apercuUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-top" loading="lazy" />
                  )}
                  <span className={feuille?.apercuUrl ? "relative min-w-5 rounded-lg bg-surface/90 px-1 text-center" : "relative"}>{numero}</span>
                  {feuille && !feuille.apercuUrl && (
                    <span className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full bg-vidage" aria-hidden="true" />
                  )}
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      )}

      {/* Ligne réservée : le bas de l'écran ne saute pas pendant le changement de mois. */}
      {isError && data && (
        <p className={`${errorText} text-center`} role="status">
          Pas à jour : le calendrier n&apos;a pas pu être rechargé.
        </p>
      )}
      {!suspendu && (data || !isError) && (
        <p className={`${eyebrow} min-h-5 text-center tabular-nums`}>{data && !isPlaceholderData ? bilanMois(data.length) : ""}</p>
      )}
    </div>
  );
}
