"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { planifierTache, restaurerPlanification, type TacheAvecRelations } from "@/app/actions/taches";
import { showActionToast } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import { construirePlanDuJour, type Proposition } from "@/lib/aujourdhui/plan";
import { queryKeys } from "@/lib/query/keys";
import type { Plage } from "@/lib/programme/disponibilites";
import { libelleDuree } from "@/lib/taches/compute";
import { card, ghostButton, primaryButton, sectionTitle } from "@/lib/ui";

/**
 * « Plan du jour » : propose de ranger les tâches en retard et celles du jour
 * (sans heure) dans les trous libres de la frise — priorité d'abord. Rien n'est
 * planifié sans un tap : « Placer » pour une tâche, « Tout placer » pour le
 * plan entier, avec un « Annuler » qui rétablit l'état d'avant.
 */
export function PlanDuJourCard({
  taches,
  libres,
  today,
}: {
  taches: TacheAvecRelations[];
  libres: Plage[];
  today: string;
}) {
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState(false);
  // Replié par défaut : les mêmes tâches sont déjà listées dans « Tâches » et
  // « En retard » ; le plan ne s'ouvre que pour les ranger dans la frise.
  const [ouvert, setOuvert] = useState(false);

  const plan = useMemo(() => construirePlanDuJour(taches, libres, today), [taches, libres, today]);

  if (plan.propositions.length === 0 && plan.nonPlacees.length === 0) return null;

  async function placer(propositions: Proposition<TacheAvecRelations>[]) {
    if (enCours || propositions.length === 0) return;
    setEnCours(true);
    const annulables: { id: string; avant: Parameters<typeof restaurerPlanification>[1] }[] = [];
    for (const { tache, creneau, dureeMinutes } of propositions) {
      const avant = {
        echeance: tache.echeance,
        heure: tache.heure,
        heure_fin: tache.heure_fin,
        toute_la_journee: tache.toute_la_journee,
        duree_minutes: tache.duree_minutes ?? null,
      };
      const resultat = await runAction(() =>
        planifierTache(tache.id, today, creneau.debut, dureeMinutes, tache.duree_minutes == null)
      );
      if (!resultat.ok) break;
      annulables.push({ id: tache.id, avant });
    }
    setEnCours(false);
    if (annulables.length === 0) return;

    await queryClient.invalidateQueries({ queryKey: queryKeys.taches });
    const texte = annulables.length === 1 ? "1 tâche planifiée" : `${annulables.length} tâches planifiées`;
    showActionToast(texte, {
      ariaLabel: `Annuler : ${texte}`,
      onAction: () => {
        void Promise.all(
          annulables.map((a) => runAction(() => restaurerPlanification(a.id, a.avant), { erreur: "Impossible d'annuler. Réessaie." }))
        ).then(() => queryClient.invalidateQueries({ queryKey: queryKeys.taches }));
      },
    });
  }

  const surcharge = plan.minutesDemandees > plan.minutesLibres;

  return (
    <section aria-labelledby="plan-du-jour" className={`${card} flex flex-col gap-3`}>
      <h2 id="plan-du-jour" className="-m-1">
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls="plan-du-jour-detail"
          onClick={() => setOuvert((v) => !v)}
          className="flex min-h-11 w-full items-start justify-between gap-3 rounded-xl p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <span className="min-w-0">
            <span className={`block ${sectionTitle}`}>Plan du jour</span>
            <span className="mt-0.5 block text-small font-normal text-ink-2">
              {libelleDuree(plan.minutesDemandees)} estimées · {libelleDuree(plan.minutesLibres)} libres
              {surcharge ? " — trop pour aujourd'hui" : ""}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 pt-0.5 text-small font-semibold text-kcal">
            {ouvert ? "Réduire" : "Voir"}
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
              className={`transition-transform duration-150 ease-[var(--ease-out)] ${ouvert ? "rotate-90" : ""}`}
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </span>
        </button>
      </h2>

      {ouvert && (
        <div id="plan-du-jour-detail" className="flex flex-col gap-3">
          {plan.propositions.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {plan.propositions.map((p) => {
                const retard = p.tache.echeance! < today;
                return (
                  <li key={p.tache.id} className="flex items-center gap-3 rounded-xl bg-surface-alt px-3 py-2">
                    {/* Titre sur toute la largeur (2 lignes max) ; l'horaire passe en méta, en gras. */}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-label text-ink">{p.tache.titre}</span>
                      <span className="block text-small tabular-nums text-ink-2">
                        <span className="font-semibold text-ink">
                          {p.creneau.debut} – {p.creneau.fin}
                        </span>
                        {` · ${libelleDuree(p.dureeMinutes)}`}
                        {p.tache.priorite === "haute" ? " · priorité haute" : ""}
                        {retard ? " · en retard" : ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={enCours}
                      onClick={() => placer([p])}
                      aria-label={`Placer « ${p.tache.titre} » de ${p.creneau.debut} à ${p.creneau.fin}`}
                      className={`${ghostButton} shrink-0`}
                    >
                      Placer
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-small text-ink-2">Aucun trou libre aujourd&apos;hui pour tes tâches. Reporte-en ou raccourcis-les.</p>
          )}

          {plan.nonPlacees.length > 0 && plan.propositions.length > 0 && (
            <p className="text-small text-ink-2">
              {plan.nonPlacees.length === 1
                ? "1 tâche ne tient pas aujourd'hui"
                : `${plan.nonPlacees.length} tâches ne tiennent pas aujourd'hui`}{" "}
              — pense à les reporter.
            </p>
          )}

          {plan.nbEnsuite > 0 && (
            <p className="text-small text-ink-2">
              {plan.nbEnsuite === 1
                ? "1 autre tâche sera proposée ensuite."
                : `${plan.nbEnsuite} autres tâches seront proposées ensuite.`}
            </p>
          )}

          {plan.propositions.length > 1 && (
            <button type="button" disabled={enCours} onClick={() => placer(plan.propositions)} className={primaryButton}>
              {enCours ? "Planification…" : "Tout placer"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
