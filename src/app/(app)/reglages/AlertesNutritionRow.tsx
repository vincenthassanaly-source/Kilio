"use client";

import { useState, useTransition } from "react";
import { updateReglageAlerteKcal, updateReglagesRappelSaisie } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { runAction } from "@/lib/actions/runAction";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { estHeure, useHeureDifferee } from "./heure";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

const ICONE = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "var(--accent-kcal)",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Alerte à l'approche de la limite kcal (85 %) et rappel de saisie du soir. */
export function AlertesNutritionRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "alerte_kcal_actif" | "rappel_saisie_actif" | "rappel_saisie_heure"> }) {
  const [alerteKcal, setAlerteKcal] = useState(reglages.alerte_kcal_actif);
  const initialSaisie = { actif: reglages.rappel_saisie_actif, heure: (reglages.rappel_saisie_heure ?? "20:00").slice(0, 5) };
  const [saisie, setSaisie] = useState(initialSaisie);
  // Dernier état enregistré : référence pour le retour arrière après un échec.
  const [saisieEnregistree, setSaisieEnregistree] = useState(initialSaisie);
  // Une erreur par ligne : l'échec de l'alerte kcal s'affiche sous l'alerte,
  // pas sous le rappel de saisie.
  const [erreurKcal, setErreurKcal] = useState<string | null>(null);
  const [erreurSaisie, setErreurSaisie] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function basculerAlerteKcal() {
    const suivant = !alerteKcal;
    setErreurKcal(null);
    setAlerteKcal(suivant);
    startTransition(async () => {
      await runAction(() => updateReglageAlerteKcal(suivant), {
        silencieux: true,
        erreur: "Le réglage n'a pas pu être enregistré. Réessaie.",
        onError: (message) => {
          setErreurKcal(message);
          setAlerteKcal(!suivant);
        },
      });
    });
  }

  function persisterSaisie(demande: typeof saisie) {
    // Heure vide ou incomplète : la dernière enregistrée, sans bloquer le reste du changement.
    const suivant = estHeure(demande.heure) ? demande : { ...demande, heure: saisieEnregistree.heure };
    setSaisie(suivant);
    if (suivant.actif === saisieEnregistree.actif && suivant.heure === saisieEnregistree.heure) return;
    const precedent = saisieEnregistree;
    setErreurSaisie(null);
    setSaisieEnregistree(suivant);
    startTransition(async () => {
      const resultat = await runAction(() => updateReglagesRappelSaisie(suivant.actif, suivant.heure), {
        silencieux: true,
        erreur: "Le réglage n'a pas pu être enregistré. Réessaie.",
        onError: (message) => {
          setErreurSaisie(message);
          setSaisie(precedent);
          setSaisieEnregistree(precedent);
        },
      });
      if (resultat.ok && suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    });
  }

  const differee = useHeureDifferee((heure) => persisterSaisie({ ...saisie, heure }));
  /** Changement venu d'un geste : l'enregistrement différé de l'heure n'a plus lieu d'être. */
  function valider(demande: typeof saisie) {
    differee.annuler();
    persisterSaisie(demande);
  }

  return (
    <DependsOnNotifications>
      <div className="flex flex-col gap-2 border-t border-line py-3.5">
        <ReglageEntete
          icone={
            <Pastille>
              <svg {...ICONE}>
                <path d="M12 3.5 22 20.5H2L12 3.5Z" />
                <path d="M12 10v4.5" />
                <circle cx="12" cy="17.5" r="0.6" fill="var(--accent-kcal)" />
              </svg>
            </Pastille>
          }
          titre="Alerte limite kcal"
          action={<Switch checked={alerteKcal} onToggle={basculerAlerteKcal} label="Alerte à l'approche de la limite kcal" />}
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {alerteKcal
              ? "Une notification (une par jour) quand tu atteins 85 % de ta limite kcal. Pas d'alerte un jour libre."
              : "Désactivée : aucune alerte quand tu approches de ta limite kcal."}
          </p>
          {erreurKcal && (
            <p role="alert" className={errorText}>
              {erreurKcal}
            </p>
          )}
        </ReglageDetail>
      </div>

      <div className="flex flex-col gap-2 border-t border-line py-3.5">
        <ReglageEntete
          icone={
            <Pastille>
              <svg {...ICONE}>
                <path d="M5 6.5h14M5 12h14M5 17.5h8" />
              </svg>
            </Pastille>
          }
          titre="Rappel de saisie des repas"
          action={
            <Switch
              checked={saisie.actif}
              onToggle={() => valider({ ...saisie, actif: !saisie.actif })}
              label="Rappel de saisie des repas"
            />
          }
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {saisie.actif
              ? "Si ton Carnet alimentaire est vide à l'heure choisie, une notification te rappelle de saisir tes repas."
              : "Désactivé : aucun rappel quand le Carnet alimentaire reste vide."}
          </p>
          {saisie.actif && (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="heure-rappel-saisie" className="text-small text-ink-2">
                Heure du rappel
              </label>
              <input
                id="heure-rappel-saisie"
                type="time"
                value={saisie.heure}
                onChange={(e) => {
                  setSaisie({ ...saisie, heure: e.target.value });
                  differee.programmer(e.target.value);
                }}
                onBlur={(e) => valider({ ...saisie, heure: e.target.value })}
                className={`${input} min-h-11 w-28 shrink-0 text-center tabular-nums`}
              />
            </div>
          )}
          {erreurSaisie && (
            <p role="alert" className={errorText}>
              {erreurSaisie}
            </p>
          )}
        </ReglageDetail>
      </div>
    </DependsOnNotifications>
  );
}
