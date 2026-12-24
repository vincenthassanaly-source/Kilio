"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { getEvenements } from "@/app/actions/evenements";
import { getSyntheseSemaine } from "@/app/actions/sante";
import { getTachesAvecRelations } from "@/app/actions/taches";
import { ErrorInline } from "@/components/ErrorInline";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { TransitionLink } from "@/components/TransitionLink";
import { tachesEnRetard } from "@/lib/aujourdhui/compute";
import { parseISODate, shiftDate } from "@/lib/date/iso";
import { queryKeys } from "@/lib/query/keys";
import { bilanSemaine, nbSansDate, semaineProchaine } from "@/lib/revue/compute";
import { libelleDuree } from "@/lib/taches/compute";
import { card, emptyState, errorText, linkButton, sectionTitle, textButton } from "@/lib/ui";
import { EnRetardSection } from "../_accueil/EnRetardSection";
import { MenuAssistantRevue } from "./MenuAssistantRevue";
import { RevueSquelette } from "./RevueSquelette";
import { SyntheseSemaine } from "../nutrition/bilan/SyntheseSemaine";

const NB_TERMINEES_VISIBLES = 5;

function Chiffre({ valeur, libelle, alerte = false }: { valeur: number; libelle: string; alerte?: boolean }) {
  return (
    // Même tuile que la synthèse santé (section 4) : alignée à gauche, chiffre puis libellé.
    <div className="flex min-w-0 flex-1 basis-[4.75rem] flex-col gap-0.5 rounded-xl bg-surface-alt px-3 py-3">
      <span
        className={`font-display text-heading font-semibold leading-tight tabular-nums ${alerte && valeur > 0 ? "text-alert" : "text-ink"}`}
      >
        {valeur}
      </span>
      <span className="text-caption leading-snug text-ink-2 text-pretty">{libelle}</span>
    </div>
  );
}

/**
 * Revue guidée : 1) bilan des 7 derniers jours, 2) retards à replanifier,
 * 3) les 7 jours à venir (charge estimée), 4) santé de la semaine, 5) tâches sans date. Les actions
 * (reporter) réutilisent celles de l'écran Aujourd'hui.
 */
export function RevueView({ today }: { today: string }) {
  const passeDebut = shiftDate(today, -6);
  const avenirDebut = shiftDate(today, 1);
  const avenirFin = shiftDate(today, 7);

  const tachesQuery = useQuery({
    queryKey: queryKeys.taches,
    queryFn: getTachesAvecRelations,
  });
  const passesQuery = useQuery({
    queryKey: queryKeys.evenementsPlage(passeDebut, today),
    queryFn: () => getEvenements(passeDebut, today),
  });
  const avenirQuery = useQuery({
    queryKey: queryKeys.evenementsPlage(avenirDebut, avenirFin),
    queryFn: () => getEvenements(avenirDebut, avenirFin),
  });
  const taches = tachesQuery.data;
  const evenementsPasses = passesQuery.data;
  const evenementsAvenir = avenirQuery.data;

  const {
    data: sante,
    isError: santeEnErreur,
    isPaused: santeEnPause,
    refetch: rechargerSante,
  } = useQuery({
    queryKey: queryKeys.syntheseSemaine(today),
    queryFn: () => getSyntheseSemaine(today),
  });

  const liste = useMemo(() => taches ?? [], [taches]);
  const bilan = useMemo(() => bilanSemaine(liste, today), [liste, today]);
  const enRetard = useMemo(() => tachesEnRetard(liste, today), [liste, today]);
  const jours = useMemo(
    () => semaineProchaine(liste, evenementsAvenir ?? [], today),
    [liste, evenementsAvenir, today]
  );
  const sansDate = nbSansDate(liste);

  const requetes = [tachesQuery, passesQuery, avenirQuery];
  const recharger = () => {
    for (const requete of requetes) if (requete.isError) void requete.refetch();
    if (santeEnErreur) void rechargerSante();
  };

  // Tant qu'une des trois lectures manque, les étapes afficheraient des zéros,
  // « Rien en retard » ou « Libre » : un état faux. On dit plutôt ce qui se
  // passe : échec, attente du réseau (la lecture reprendra seule) ou chargement.
  if (!taches || !evenementsPasses || !evenementsAvenir) {
    if (requetes.some((r) => r.isError && !r.data)) {
      return <ErrorInline niveau={2} message="Impossible de charger la revue." retry={recharger} />;
    }
    if (requetes.some((r) => r.isPaused && !r.data)) {
      return (
        <p role="status" className={emptyState}>
          Pas de connexion. La revue se chargera dès ton retour en ligne.
        </p>
      );
    }
    return <RevueSquelette />;
  }

  // Une relecture qui échoue garde la revue déjà chargée (même bandeau que Tâches et Courses).
  const actualisationKo = requetes.some((r) => r.isError) || (santeEnErreur && Boolean(sante));

  return (
    <div className="flex flex-col gap-5 pb-10">
      {actualisationKo && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p role="status" className={errorText}>
            Actualisation impossible : dernières données affichées.
          </p>
          <button type="button" onClick={recharger} className={textButton}>
            Réessayer
          </button>
        </div>
      )}
      {/* Gabarit unique des étapes : titre au-dessus, contenu en carte dessous. */}
      <section aria-labelledby="revue-bilan" className="flex flex-col gap-2">
        <h2 id="revue-bilan" className={sectionTitle}>
          1. Les 7 derniers jours
        </h2>
        <div className={`${card} flex flex-col gap-3`}>
          {/* Retour à la ligne quand le texte est très agrandi : les libellés sortaient des tuiles. */}
          <div className="flex flex-wrap gap-2">
            <Chiffre valeur={bilan.terminees.length} libelle="tâches terminées" />
            <Chiffre valeur={evenementsPasses.length} libelle="rendez-vous" />
            <Chiffre valeur={bilan.nbEnRetard} libelle="en retard" alerte />
          </div>
          {bilan.terminees.length > 0 && (
            <ul className="flex flex-col gap-1 text-label text-ink-2">
              {bilan.terminees.slice(0, NB_TERMINEES_VISIBLES).map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="m5 13 4 4L19 7" />
                  </svg>
                  <span className="truncate">{t.titre}</span>
                </li>
              ))}
              {bilan.terminees.length > NB_TERMINEES_VISIBLES && (
                // Aligné sur les titres, après la colonne des coches (14 px + gap 8 px).
                <li className="pl-[22px] text-ink-3">
                  {bilan.terminees.length - NB_TERMINEES_VISIBLES === 1
                    ? "et 1 autre"
                    : `et ${bilan.terminees.length - NB_TERMINEES_VISIBLES} autres`}
                </li>
              )}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="revue-retards" className="flex flex-col gap-2">
        <h2 id="revue-retards" className={sectionTitle}>
          2. Retards à replanifier
        </h2>
        {enRetard.length > 0 ? (
          <EnRetardSection taches={enRetard} today={today} masquerTitre />
        ) : (
          <p className={`${card} text-label text-ink-2`}>Rien en retard. Tout est à jour.</p>
        )}
      </section>

      <section aria-labelledby="revue-semaine" className="flex flex-col gap-2">
        <h2 id="revue-semaine" className={sectionTitle}>
          3. Les 7 prochains jours
        </h2>
        <ul className={`${card} flex flex-col gap-2`}>
          {jours.map((jour) => {
            const vide = jour.taches.length === 0 && jour.evenements.length === 0;
            const total = jour.minutesTaches + jour.minutesEvenements;
            return (
              <li key={jour.date}>
                <TransitionLink
                  href={`/agenda?date=${jour.date}&from=revue`}
                  aria-label={`Ouvrir ${format(parseISODate(jour.date), "EEEE d MMMM", { locale: fr })} dans l'agenda`}
                  // Le nom du lien remplace son contenu : sans description, un lecteur
                  // d'écran n'entendait ni la charge ni les rendez-vous du jour.
                  aria-describedby={`revue-etat-${jour.date}${vide ? "" : ` revue-detail-${jour.date}`}`}
                  className={`flex min-h-11 flex-col gap-1 rounded-2xl px-3 py-2.5 transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                    vide ? "border border-line" : "bg-surface-alt"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 text-label font-semibold text-ink first-letter:uppercase">
                      {format(parseISODate(jour.date), "EEEE d MMM", { locale: fr })}
                    </span>
                    <span id={`revue-etat-${jour.date}`} className="flex shrink-0 items-center">
                      {jour.charge && (
                        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-micro font-semibold text-ink-2">
                          Journée chargée
                        </span>
                      )}
                      {!jour.charge && total > 0 && (
                        <span className="text-caption tabular-nums text-ink-3">{libelleDuree(total)}</span>
                      )}
                      {vide && <span className="text-caption text-ink-3">Libre</span>}
                    </span>
                    {/* Chevron : chaque jour s'ouvre dans l'Agenda. */}
                    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="-mr-1 shrink-0 text-ink-3">
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                  {!vide && (
                    <ul id={`revue-detail-${jour.date}`} className="flex flex-col gap-0.5 text-small text-ink-2">
                      {jour.evenements.map((e, i) => (
                        <li key={`${e.id}-${i}`} className="flex gap-2">
                          <span className="w-[3.25rem] shrink-0 font-medium tabular-nums text-ink">
                            {e.toute_la_journee ? "Journée" : e.heure.slice(0, 5)}
                          </span>
                          <span className="truncate">{e.titre}</span>
                        </li>
                      ))}
                      {jour.taches.map((t) => (
                        <li key={t.id} className="flex items-center gap-2">
                          <span className="flex w-[3.25rem] shrink-0 items-center">
                            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ink-3" />
                          </span>
                          <span className="truncate">{t.titre}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="revue-sante" className="flex flex-col gap-2">
        <h2 id="revue-sante" className={sectionTitle}>
          4. Santé de la semaine
        </h2>
        {sante ? (
          <SyntheseSemaine synthese={sante} lienBilan />
        ) : santeEnErreur ? (
          <ErrorInline message="Impossible de charger la santé de la semaine." retry={() => void rechargerSante()} />
        ) : santeEnPause ? (
          <p role="status" className={`${card} text-label text-ink-2`}>
            Pas de connexion. La santé de la semaine se chargera dès ton retour en ligne.
          </p>
        ) : (
          <Skeleton className="h-40 w-full rounded-card" />
        )}
      </section>

      {sansDate > 0 && (
        <section aria-labelledby="revue-sans-date" className="flex flex-col gap-2">
          <h2 id="revue-sans-date" className={sectionTitle}>
            5. Sans date
          </h2>
          <div className={`${card} flex items-center justify-between gap-3`}>
            <p className="text-small text-ink-2">
              {sansDate === 1 ? "1 tâche n'a pas d'échéance" : `${sansDate} tâches n'ont pas d'échéance`} : à dater ou à
              abandonner.
            </p>
            <TransitionLink href="/taches" aria-label="Voir les tâches" className={`shrink-0 ${linkButton}`}>
              Voir
            </TransitionLink>
          </div>
        </section>
      )}

      {/* Assistant IA après les étapes, en bouton secondaire. */}
      <MenuAssistantRevue peutReplanifier={enRetard.length > 0} />
    </div>
  );
}
