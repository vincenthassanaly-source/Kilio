"use client";

import { useState, useTransition } from "react";
import { updateReglagesVidage } from "@/app/actions/vidage";
import { Switch } from "@/components/Switch";
import { runAction } from "@/lib/actions/runAction";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { estHeure, useHeureDifferee } from "./heure";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

function VidageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-vidage)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" />
      <path d="M14.5 6.5l3 3" />
    </svg>
  );
}

type Etat = { actif: boolean; heure: string };

/** Push du soir « Ton Journal du soir ? », envoyé seulement si la feuille du jour est encore vide. */
export function VidageRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "vidage_actif" | "vidage_heure"> }) {
  // `??` : tant que la migration du rappel n'est pas appliquée, les colonnes vidage_*
  // sont absentes de la ligne ; la page Réglages ne doit pas planter pour autant.
  const initial: Etat = { actif: reglages.vidage_actif ?? false, heure: (reglages.vidage_heure ?? "21:00:00").slice(0, 5) };
  const [etat, setEtat] = useState<Etat>(initial);
  // Dernier état enregistré : référence pour le retour arrière après un échec.
  const [enregistre, setEnregistre] = useState<Etat>(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function persister(demande: Etat) {
    // Heure vide ou incomplète : la dernière enregistrée, sans bloquer le reste du changement.
    const suivant = estHeure(demande.heure) ? demande : { ...demande, heure: enregistre.heure };
    setEtat(suivant);
    if (suivant.actif === enregistre.actif && suivant.heure === enregistre.heure) return;
    const precedent = enregistre;
    setError(null);
    setEnregistre(suivant);
    startTransition(async () => {
      const resultat = await runAction(() => updateReglagesVidage(suivant.actif, suivant.heure), {
        silencieux: true,
        erreur: "Le réglage n'a pas pu être enregistré. Réessaie.",
        onError: (message) => {
          setError(message);
          setEtat(precedent);
          setEnregistre(precedent);
        },
      });
      if (resultat.ok && suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    });
  }

  const differee = useHeureDifferee((heure) => persister({ ...etat, heure }));
  /** Changement venu d'un geste : l'enregistrement différé de l'heure n'a plus lieu d'être. */
  function valider(demande: Etat) {
    differee.annuler();
    persister(demande);
  }

  return (
    <DependsOnNotifications>
      <div className="flex flex-col gap-2 border-t border-line py-3.5">
        <ReglageEntete
          icone={
            <Pastille teinte="var(--accent-vidage)">
              <VidageIcon />
            </Pastille>
          }
          titre="Rappel du soir pour le Journal"
          action={
            <Switch
              checked={etat.actif}
              onToggle={() => valider({ ...etat, actif: !etat.actif })}
              label="Rappel du soir pour le Journal"
            />
          }
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {etat.actif
              ? "Chaque soir à l'heure choisie, une notification te propose d'écrire dans le Journal, sauf si la page du jour est déjà écrite."
              : "Désactivé : aucun rappel (le Journal reste accessible dans Plus › Journal)."}
          </p>
          {etat.actif && (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="heure-vidage" className="text-small text-ink-2">
                Heure du rappel
              </label>
              <input
                id="heure-vidage"
                type="time"
                value={etat.heure}
                onChange={(e) => {
                    setEtat({ ...etat, heure: e.target.value });
                    differee.programmer(e.target.value);
                  }}
                onBlur={(e) => valider({ ...etat, heure: e.target.value })}
                className={`${input} min-h-11 w-28 shrink-0 text-center tabular-nums`}
              />
            </div>
          )}
          {error && (
            <p role="alert" className={errorText}>
              {error}
            </p>
          )}
        </ReglageDetail>
      </div>
    </DependsOnNotifications>
  );
}
