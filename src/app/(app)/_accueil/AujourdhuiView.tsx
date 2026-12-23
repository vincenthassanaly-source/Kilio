"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteEvenement,
  getEvenements,
  type Evenement,
} from "@/app/actions/evenements";
import {
  getPlanningTravail,
  getPlanningTravailExceptions,
} from "@/app/actions/planning-travail";
import {
  getListes,
  getTachesAvecRelations,
  getTags,
  type TacheAvecRelations,
} from "@/app/actions/taches";
import { ErrorInline } from "@/components/ErrorInline";
import { Modal } from "@/components/Modal";
import { showToast } from "@/components/toast/toast-store";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useMasques } from "@/lib/actions/elementsMasques";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { getCreneauxDuJour } from "@/lib/agenda/planning-travail";
import {
  plagesLibresDuJour,
  tachesDuJour,
  tachesEnRetard,
} from "@/lib/aujourdhui/compute";
import { parseISODate } from "@/lib/date/iso";
import { queryKeys } from "@/lib/query/keys";
import { useBackClose } from "@/hooks/useBackClose";
import { card, cardTight } from "@/lib/ui";
import { DashboardHabitudesSection } from "../DashboardHabitudesSection";
import { QuickAddFab } from "../QuickAddFab";
import { DayTimeline } from "./DayTimeline";
import { EnRetardSection } from "./EnRetardSection";
import { EvenementForm } from "./EvenementForm";
import {
  evenementsHoraires,
  evenementsJourneeEntiere,
} from "@/lib/evenements/compute";
import { FerieBadge } from "@/components/FerieBadge";
import { getJoursFeries } from "@/app/actions/jours-feries";
import { JourLibreCard } from "./JourLibreCard";
import { PeseeCard } from "./PeseeCard";
import { PlanDuJourCard } from "./PlanDuJourCard";
import { TransitionLink } from "@/components/TransitionLink";
import { RepasRestantsCard } from "./RepasRestantsCard";
import { ScoreDuJourCard } from "./ScoreDuJourCard";
import { SeancesCard } from "./SeancesCard";
import { TachesDuJour } from "./TachesDuJour";
import { useHeureCourante } from "./useHeureCourante";

// L'heure change chaque minute et re-rend cette vue : les cartes dont les props
// restent identiques (valeurs mémoïsées ci-dessous) ne sont pas re-rendues.
const DayTimelineMemo = memo(DayTimeline);
const ScoreDuJourCardMemo = memo(ScoreDuJourCard);
const TachesDuJourMemo = memo(TachesDuJour);
const EnRetardSectionMemo = memo(EnRetardSection);
const DashboardHabitudesSectionMemo = memo(DashboardHabitudesSection);
const RepasRestantsCardMemo = memo(RepasRestantsCard);
const SeancesCardMemo = memo(SeancesCard);
const PeseeCardMemo = memo(PeseeCard);
const PlanDuJourCardMemo = memo(PlanDuJourCard);
const JourLibreCardMemo = memo(JourLibreCard);

const AUCUNE_TACHE: TacheAvecRelations[] = [];

const DUREE_SURBRILLANCE_MS = 2600;
const STALE_PLANNING_MS = 30_000;

// Formulaire de tâche (modification depuis Aujourd'hui) : chargé à la demande.
const AddTaskForm = dynamic(
  () => import("../taches/AddTaskForm").then((m) => m.AddTaskForm),
  {
    ssr: false,
  },
);

type Formulaire = { evenement?: Evenement } | null;

// `jourRevue` : jour réglé pour la revue hebdomadaire (0 = dimanche), le même
// que celui de sa notification ; dimanche si le réglage n'est pas fourni.
export function AujourdhuiView({
  today,
  jourRevue = 0,
}: {
  today: string;
  jourRevue?: number;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [formulaire, setFormulaire] = useState<Formulaire>(null);
  // Événements masqués le temps du toast « Annuler » d'une suppression.
  const [masques, setMasques] = useState<ReadonlySet<string>>(() => new Set());
  // Suppressions lancées ailleurs (l'agenda) et encore annulables : même masque partagé.
  const masquesPartages = useMasques("evenement");
  const [tacheSurlignee, setTacheSurlignee] = useState<string | null>(null);
  // Tâche ouverte par un tap sur son titre (modification dans une feuille).
  const [tacheOuverteId, setTacheOuverteId] = useState<string | null>(null);

  useBackClose(formulaire !== null, () => setFormulaire(null));
  useBackClose(tacheOuverteId !== null, () => setTacheOuverteId(null));
  // Listes et tags : seulement une fois une tâche ouverte (le formulaire en a besoin).
  const { data: listes = [] } = useQuery({
    queryKey: queryKeys.listes,
    queryFn: getListes,
    enabled: tacheOuverteId !== null,
  });
  const { data: tags = [] } = useQuery({
    queryKey: queryKeys.tags,
    queryFn: getTags,
    enabled: tacheOuverteId !== null,
  });

  const {
    data: taches,
    isLoading: tachesChargent,
    isError: tachesKo,
    refetch: relancerTaches,
  } = useQuery({
    queryKey: queryKeys.taches,
    queryFn: getTachesAvecRelations,
  });
  const {
    data: evenements = [],
    isError: evenementsKo,
    refetch: relancerEvenements,
  } = useQuery({
    queryKey: queryKeys.evenementsDuJour(today),
    queryFn: () => getEvenements(today, today),
  });
  // Planning de travail : sans mutation côté app ; préchargé par le serveur,
  // donc relu seulement s'il a plus de 30 s (même choix que l'Agenda).
  const { data: creneaux = [] } = useQuery({
    queryKey: queryKeys.planningTravail,
    queryFn: getPlanningTravail,
    staleTime: STALE_PLANNING_MS,
  });
  const { data: exceptions = [] } = useQuery({
    queryKey: queryKeys.planningTravailExceptions,
    queryFn: getPlanningTravailExceptions,
    staleTime: STALE_PLANNING_MS,
  });

  // Jour férié FR du jour : informatif, absent si l'API n'a rien renvoyé.
  const { data: joursFeries = [] } = useQuery({
    queryKey: queryKeys.joursFeries(today, today),
    queryFn: () => getJoursFeries(today, today),
    staleTime: 24 * 60 * 60 * 1000,
  });
  const ferieDuJour = joursFeries[0]?.nom;

  const creneauxDuJour = useMemo(
    () => getCreneauxDuJour(creneaux, parseISODate(today), exceptions),
    [creneaux, exceptions, today],
  );
  const enRetard = useMemo(
    () => tachesEnRetard(taches ?? [], today),
    [taches, today],
  );
  const duJour = useMemo(
    () => tachesDuJour(taches ?? [], today),
    [taches, today],
  );
  const horodatees = useMemo(
    () => duJour.filter((t) => !t.fait && t.heure),
    [duJour],
  );
  // Lue dans le cache à chaque rendu : la feuille montre toujours l'état à jour.
  const tacheOuverte = tacheOuverteId
    ? taches?.find((t) => t.id === tacheOuverteId)
    : undefined;
  const ouvrirTache = useCallback(
    (tache: TacheAvecRelations) => setTacheOuverteId(tache.id),
    [],
  );
  const evenementsVisibles = useMemo(
    () =>
      evenements.filter(
        (e) => !masques.has(e.id) && !masquesPartages.has(e.id),
      ),
    [evenements, masques, masquesPartages],
  );
  const evenementsHorairesVisibles = useMemo(
    () => evenementsHoraires(evenementsVisibles),
    [evenementsVisibles],
  );
  const evenementsJournee = useMemo(
    () => evenementsJourneeEntiere(evenementsVisibles),
    [evenementsVisibles],
  );
  const maintenant = useHeureCourante();
  // Trous libres du jour : partagés par la frise (affichage) et par « Planifier »
  // (créneaux proposés), pour que les deux ne se contredisent jamais.
  const libresCalculees = useMemo(
    () =>
      plagesLibresDuJour({
        maintenant,
        creneauxTravail: creneauxDuJour,
        blocs: [
          ...horodatees.map((t) => ({
            heure: t.heure,
            heure_fin: t.heure_fin,
          })),
          ...evenementsHorairesVisibles.map((e) => ({
            heure: e.heure,
            heure_fin: e.heure_fin,
          })),
        ],
      }),
    [maintenant, creneauxDuJour, horodatees, evenementsHorairesVisibles],
  );
  // Les trous ne changent que rarement d'une minute à l'autre : on garde la
  // même référence tant que leur contenu est identique, pour ne pas re-rendre
  // les cartes qui les reçoivent.
  const [libres, setLibres] = useState(libresCalculees);
  if (JSON.stringify(libres) !== JSON.stringify(libresCalculees))
    setLibres(libresCalculees);

  // Retire la surbrillance une fois jouée : le scroll de la ligne ne doit pas
  // se rejouer aux rendus suivants.
  useEffect(() => {
    if (tacheSurlignee === null) return;
    const timer = window.setTimeout(
      () => setTacheSurlignee(null),
      DUREE_SURBRILLANCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [tacheSurlignee]);

  function fermerFormulaire() {
    setFormulaire(null);
  }

  function handleSaved() {
    const modification = formulaire?.evenement !== undefined;
    fermerFormulaire();
    showToast(modification ? "Événement modifié" : "Événement ajouté");
    void queryClient.invalidateQueries({ queryKey: queryKeys.evenements });
    // L'événement peut avoir été déplacé à un autre jour : les écrans serveur
    // (Agenda) relisent leurs données.
    router.refresh();
  }

  function handleSupprimer(evenement: Evenement) {
    fermerFormulaire();
    supprimerAvecAnnulation({
      texte: `« ${evenement.titre} » supprimé`,
      ariaLabel: `Annuler la suppression de « ${evenement.titre} »`,
      masque: { type: "evenement", id: evenement.id },
      masquer: () => setMasques((m) => new Set(m).add(evenement.id)),
      restaurer: () =>
        setMasques((m) => {
          const suivant = new Set(m);
          suivant.delete(evenement.id);
          return suivant;
        }),
      supprimer: () => deleteEvenement(evenement.id),
      erreur: `Impossible de supprimer « ${evenement.titre} ». Réessaie.`,
      onSupprime: () => {
        void queryClient
          .invalidateQueries({ queryKey: queryKeys.evenements })
          .then(() =>
            setMasques((m) => {
              const suivant = new Set(m);
              suivant.delete(evenement.id);
              return suivant;
            }),
          );
      },
    });
  }

  // Le jour réglé (dimanche par défaut), la revue sort du pli : c'est le jour où on la consulte.
  const jourDeRevue = parseISODate(today).getDay() === jourRevue;
  const revueCarte = (
    // `cardTight` porte déjà l'anneau de focus et le retour au tap.
    <TransitionLink
      href="/revue"
      className={`${cardTight} flex min-h-11 items-center justify-between gap-3 ${jourDeRevue ? "border-kcal/60" : ""}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-semibold text-ink">
          Revue de la semaine
        </span>
        <span className="text-small text-ink-2">
          Tâches terminées, retards, 7 prochains jours
        </span>
      </span>
      <svg
        aria-hidden
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 text-ink-3"
      >
        <path d="M9 5l7 7-7 7" />
      </svg>
    </TransitionLink>
  );

  return (
    <div className="flex flex-col gap-4 pb-10">
      {ferieDuJour && <FerieBadge nom={ferieDuJour} className="self-start" />}

      <ScoreDuJourCardMemo
        today={today}
        tachesDuJour={duJour}
        tachesChargent={tachesChargent}
      />

      <DayTimelineMemo
        taches={horodatees}
        evenements={evenementsHorairesVisibles}
        evenementsJournee={evenementsJournee}
        creneaux={creneauxDuJour}
        libres={libres}
        maintenant={maintenant}
        onSelectEvenement={(evenement) => setFormulaire({ evenement })}
        onSelectTache={setTacheSurlignee}
      />

      {evenementsKo && evenements.length === 0 && (
        <div className={card}>
          <ErrorInline
            message="Agenda indisponible pour le moment."
            retry={() => void relancerEvenements()}
          />
        </div>
      )}

      {tachesChargent ? (
        <Skeleton className="h-32 w-full rounded-card" />
      ) : tachesKo && !taches ? (
        <div className={card}>
          <ErrorInline
            message="Tâches indisponibles pour le moment."
            retry={() => void relancerTaches()}
          />
        </div>
      ) : (
        <TachesDuJourMemo
          taches={duJour}
          today={today}
          libres={libres}
          tacheSurlignee={tacheSurlignee}
          onOuvrir={ouvrirTache}
        />
      )}

      {/* À rattraper : sous la journée et les tâches du jour, qui sont ce qu'on
          consulte d'abord ; le plan propose des créneaux dans la frise ci-dessus. */}
      {tachesChargent ? (
        <Skeleton className="h-24 w-full rounded-card" />
      ) : tachesKo && !taches ? null : (
        <EnRetardSectionMemo
          taches={enRetard}
          today={today}
          compact
          onOuvrir={ouvrirTache}
        />
      )}

      <DashboardHabitudesSectionMemo today={today} className={card} />

      <RepasRestantsCardMemo today={today} />

      <SeancesCardMemo today={today} />

      {/* La pesée n'apparaît que lorsqu'elle est due (7 jours sans relevé). */}
      <PeseeCardMemo today={today} />

      {jourDeRevue && revueCarte}

      {/* Le reste n'est pas ce qu'on consulte en premier : replié par défaut
          pour que l'écran se lise en trois secondes. */}
      <details className="group flex flex-col gap-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-1 text-label font-semibold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
          Plan, jour libre et revue
          <svg
            aria-hidden
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] group-open:rotate-90"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </summary>

        <div className="flex flex-col gap-4">
          {!tachesChargent && (
            <PlanDuJourCardMemo
              taches={taches ?? AUCUNE_TACHE}
              libres={libres}
              today={today}
            />
          )}

          <JourLibreCardMemo today={today} />

          {!jourDeRevue && revueCarte}
        </div>
      </details>

      <QuickAddFab />

      <AnimatePresence>
        {tacheOuverte && (
          <Modal
            key="tache"
            title="Modifier la tâche"
            onClose={() => setTacheOuverteId(null)}
          >
            <AddTaskForm
              tache={tacheOuverte}
              listes={listes}
              tags={tags}
              onDone={() => {
                setTacheOuverteId(null);
                showToast("Tâche modifiée");
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.taches,
                });
              }}
            />
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {formulaire && (
          <Modal
            key="evenement"
            title="Modifier l'événement"
            onClose={fermerFormulaire}
          >
            <EvenementForm
              evenement={formulaire.evenement}
              dateParDefaut={today}
              onSaved={handleSaved}
              onSupprimer={
                formulaire.evenement
                  ? () => handleSupprimer(formulaire.evenement!)
                  : undefined
              }
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
