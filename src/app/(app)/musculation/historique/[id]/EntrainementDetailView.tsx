"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { enregistrerRoutine, getEntrainement, getRoutine, supprimerEntrainement } from "@/app/actions/musculation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { demarrerDepuisEntrainement } from "@/lib/musculation/demarrer";
import { useBrouillonEnCours } from "@/lib/musculation/useBrouillonEnCours";
import { TYPE_SERIE_LABELS } from "@/lib/musculation/constantes";
import {
  formaterDateLongue,
  formaterDureeS,
  heureParisDe,
  routineDepuisEntrainement,
  volumeDeSeries,
  type EntrainementDetail,
} from "@/lib/musculation/historique";
import { invaliderSeances } from "@/lib/musculation/invalidation";
import { routineAvecCache } from "@/lib/musculation/cacheLocal";
import type { RoutineDetail } from "@/lib/musculation/routines";
import { formaterPoids, libellePrecedent } from "@/lib/musculation/seance";
import { queryKeys } from "@/lib/query/keys";
import { LIBELLES_TYPE } from "@/lib/seances/compute";
import { card, dangerButton, input, metaText, primaryButton, screenTitle, secondaryButton, sectionTitle } from "@/lib/ui";
import { ErrorInline } from "@/components/ErrorInline";
import { BackLink } from "@/components/BackLink";

// Lien affiché comme un bouton de 48 px : texte centré par flex plutôt que par un interlignage calculé.
const boutonLien = "flex h-12 items-center justify-center text-center";

function Retour() {
  return <BackLink href="/musculation/historique">Historique</BackLink>;
}

function Contenu({ detail }: { detail: EntrainementDetail }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [modalRoutine, setModalRoutine] = useState(false);
  const [nomRoutine, setNomRoutine] = useState(detail.titre);
  const [routineACibler, setRoutineACibler] = useState<RoutineDetail | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [demarrage, setDemarrage] = useState(false);
  const brouillonEnCours = useBrouillonEnCours();

  const volume = Math.round(detail.exercices.reduce((v, e) => v + volumeDeSeries(e.series), 0));
  const nbSeries = detail.exercices.reduce((n, e) => n + e.series.length, 0);

  async function creerRoutine() {
    setEnCours(true);
    const entree = routineDepuisEntrainement(detail, { nom: nomRoutine, typeSeance: detail.typeSeance, dossierId: null });
    const resultat = await runAction(() => enregistrerRoutine(entree));
    setEnCours(false);
    if (!resultat.ok) return;
    setModalRoutine(false);
    void queryClient.invalidateQueries({ queryKey: queryKeys.musculationRoutines });
    showToast("Routine créée depuis cette séance");
  }

  async function preparerMiseAJour() {
    if (!detail.routineId) return;
    setEnCours(true);
    const resultat = await runAction(() => getRoutine(detail.routineId!));
    setEnCours(false);
    if (!resultat.ok) return;
    if (!resultat.data) {
      showToast("Cette routine n'existe plus.");
      return;
    }
    setRoutineACibler(resultat.data);
  }

  async function mettreAJourRoutine() {
    if (!routineACibler) return;
    setEnCours(true);
    const entree = routineDepuisEntrainement(detail, {
      id: routineACibler.id,
      nom: routineACibler.nom,
      typeSeance: routineACibler.typeSeance,
      dossierId: routineACibler.dossierId,
    });
    const resultat = await runAction(() => enregistrerRoutine(entree));
    setEnCours(false);
    if (!resultat.ok) return;
    const { id } = routineACibler;
    setRoutineACibler(null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.musculationRoutines });
    // Copie du téléphone (démarrage hors ligne) : à jour tout de suite, pas au prochain préchargement.
    void routineAvecCache(id).catch(() => {});
    showToast("Routine mise à jour");
  }

  async function refaire() {
    setDemarrage(true);
    try {
      await demarrerDepuisEntrainement(detail);
      router.push("/musculation/seance");
    } catch {
      showErrorToast("Impossible de démarrer la séance sur ce téléphone.");
    } finally {
      // Aussi après un succès : cet écran reste en vie une fois quitté.
      setDemarrage(false);
    }
  }

  // Suppression différée : retour à l'historique (où la séance est masquée),
  // « Annuler » la ramène pendant le délai du toast ; la séance et ses séries ne
  // sont supprimées qu'à l'expiration, même si on quitte l'écran entre-temps.
  function supprimer() {
    supprimerAvecAnnulation({
      texte: `Séance « ${detail.titre} » du ${formaterDateLongue(detail.date)} supprimée`,
      ariaLabel: `Annuler la suppression de la séance « ${detail.titre} »`,
      masque: { type: "entrainement", id: detail.id },
      masquer: () => router.replace("/musculation/historique"),
      supprimer: () => supprimerEntrainement(detail.id),
      erreur: `Impossible de supprimer la séance « ${detail.titre} ». Réessaie.`,
      onSupprime: () => {
        invaliderSeances(queryClient);
        queryClient.removeQueries({ queryKey: queryKeys.musculationEntrainement(detail.id) });
      },
    });
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      <Retour />
      <div className="flex flex-col gap-1">
        <h1 className={screenTitle}>{detail.titre}</h1>
        <p className={metaText}>
          {formaterDateLongue(detail.date)} · {heureParisDe(detail.debutA)} · {formaterDureeS(detail.dureeS)}
        </p>
        <p className={metaText}>
          {detail.exercices.length} exercice{detail.exercices.length > 1 ? "s" : ""} · {nbSeries} série{nbSeries > 1 ? "s" : ""}
          {volume > 0 ? ` · ${formaterPoids(volume)} kg` : ""}
        </p>
      </div>

      {detail.exercices.map((exercice) => {
        let rang = 0;
        return (
          <section key={exercice.cle} className={`${card} flex flex-col gap-2`} aria-label={exercice.nom}>
            <h2 className={sectionTitle}>{exercice.nom}</h2>
            <ol className="flex flex-col gap-1">
              {exercice.series.map((s, i) => {
                if (s.type !== "echauffement") rang += 1;
                return (
                  <li key={i} className="flex items-baseline gap-3 text-label tabular-nums text-ink">
                    <span className="w-6 text-center font-semibold text-ink-2">{s.type === "echauffement" ? "É" : rang}</span>
                    <span>{libellePrecedent(exercice.mode, s)}</span>
                    {s.type !== "normale" && <span className="text-small text-ink-2">{TYPE_SERIE_LABELS[s.type]}</span>}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      <div className="flex flex-col gap-2">
        {brouillonEnCours === undefined ? null : brouillonEnCours ? (
          // Une seule séance peut être en cours : on la reprend plutôt que de l'écraser.
          <>
            <Link href="/musculation/seance" className={`${primaryButton} ${boutonLien}`}>
              Reprendre la séance en cours
            </Link>
            <p className={metaText}>« {brouillonEnCours.nom} » est en cours : termine-la avant d&apos;en refaire une.</p>
          </>
        ) : (
          // Désactivé pendant la préparation : un second tap ne relance pas une deuxième séance.
          <button
            type="button"
            className={`${primaryButton} h-12`}
            onClick={() => void refaire()}
            disabled={enCours || demarrage}
            aria-busy={demarrage}
          >
            {demarrage ? "Préparation…" : "Refaire cette séance"}
          </button>
        )}
        <Link href={`/musculation/historique/${detail.id}/modifier`} className={`${secondaryButton} ${boutonLien}`}>
          Modifier la séance
        </Link>
        <button type="button" className={`${secondaryButton} h-12`} onClick={() => setModalRoutine(true)} disabled={enCours}>
          Enregistrer comme routine
        </button>
        {detail.routineId && (
          <button type="button" className={`${secondaryButton} h-12`} onClick={() => void preparerMiseAJour()} disabled={enCours}>
            Mettre à jour la routine
          </button>
        )}
        <button type="button" className={dangerButton} onClick={supprimer} disabled={enCours}>
          Supprimer la séance
        </button>
      </div>

      <AnimatePresence>
        {modalRoutine && (
          <Modal key="routine" title="Enregistrer comme routine" onClose={() => setModalRoutine(false)}>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void creerRoutine();
              }}
            >
              <input
                value={nomRoutine}
                maxLength={80}
                onChange={(e) => setNomRoutine(e.target.value)}
                aria-label="Nom de la routine"
                autoComplete="off"
                className={input}
              />
              <p className={metaText}>
                Les exercices, séries et repos de cette séance deviennent les cibles de la routine
                {detail.typeSeance ? ` (type ${LIBELLES_TYPE[detail.typeSeance]})` : ""}.
              </p>
              <button type="submit" className={primaryButton} disabled={enCours || nomRoutine.trim() === ""}>
                Ajouter la routine
              </button>
            </form>
          </Modal>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={routineACibler !== null}
        titre="Mettre à jour la routine ?"
        confirmer="Mettre à jour la routine"
        destructif={false}
        enCours={enCours}
        onClose={() => setRoutineACibler(null)}
        onConfirm={() => void mettreAJourRoutine()}
      >
        <p>
          Les exercices et séries de « {routineACibler?.nom} » seront remplacés par ceux de cette séance. Son nom, son type et son
          dossier ne changent pas.
        </p>
      </ConfirmDialog>
    </div>
  );
}

export function EntrainementDetailView({ id }: { id: string }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.musculationEntrainement(id),
    queryFn: () => getEntrainement(id),
    // Hors ligne, une lecture en pause passerait pour une séance introuvable.
    networkMode: "always",
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Retour />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <Retour />
        {isError ? (
          <ErrorInline titre="Chargement impossible" message="Impossible de charger la séance. Vérifie ta connexion." retry={() => refetch()} />
        ) : (
          <ErrorInline titre="Séance introuvable" message="Cette séance n'existe plus." />
        )}
      </div>
    );
  }
  return <Contenu detail={data} />;
}
