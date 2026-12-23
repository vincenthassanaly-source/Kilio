"use client";

import { useState, useTransition } from "react";
import { updateReglagesRevue } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { runAction } from "@/lib/actions/runAction";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { estHeure, useHeureDifferee } from "./heure";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

// 0 = dimanche, comme Date#getDay et la colonne revue_jour.
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"] as const;

function RevueIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4.5" width="16" height="16" rx="3" />
      <path d="M8 3v3M16 3v3M4 10h16" />
      <path d="m9 15 2 2 4-4" />
    </svg>
  );
}

type Etat = { actif: boolean; jour: number; heure: string };

export function RevueHebdoRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "revue_actif" | "revue_jour" | "revue_heure"> }) {
  const initial: Etat = { actif: reglages.revue_actif, jour: reglages.revue_jour, heure: reglages.revue_heure.slice(0, 5) };
  const [etat, setEtat] = useState<Etat>(initial);
  // Dernier état enregistré : référence pour le retour arrière après un échec.
  const [enregistre, setEnregistre] = useState<Etat>(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function persister(demande: Etat) {
    // Heure vide ou incomplète : la dernière enregistrée, sans bloquer le reste du changement.
    const suivant = estHeure(demande.heure) ? demande : { ...demande, heure: enregistre.heure };
    setEtat(suivant);
    if (suivant.actif === enregistre.actif && suivant.jour === enregistre.jour && suivant.heure === enregistre.heure) return;
    const precedent = enregistre;
    setError(null);
    setEnregistre(suivant);
    startTransition(async () => {
      const resultat = await runAction(() => updateReglagesRevue(suivant.actif, suivant.jour, suivant.heure), {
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
            <Pastille>
              <RevueIcon />
            </Pastille>
          }
          titre="Rappel de la revue hebdomadaire"
          action={
            <Switch
              checked={etat.actif}
              onToggle={() => valider({ ...etat, actif: !etat.actif })}
              label="Rappel de la revue hebdomadaire"
            />
          }
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {etat.actif
              ? "Une fois par semaine, une notification t'invite à faire le point : tâches terminées, retards à replanifier, 7 prochains jours et ta santé de la semaine (kcal moyens, séances, poids, tour de taille)."
              : "Désactivé : aucun rappel de revue (la revue reste accessible depuis Plus)."}
          </p>
          {etat.actif && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="jour-revue" className="text-small text-ink-2">
                Jour et heure
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="jour-revue"
                  value={etat.jour}
                  onChange={(e) => valider({ ...etat, jour: Number(e.target.value) })}
                  className={`${input} min-h-11 min-w-0 flex-1`}
                >
                  {JOURS.map((nom, i) => (
                    <option key={nom} value={i}>
                      {nom}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  aria-label="Heure du rappel de revue"
                  value={etat.heure}
                  onChange={(e) => {
                    setEtat({ ...etat, heure: e.target.value });
                    differee.programmer(e.target.value);
                  }}
                  onBlur={(e) => valider({ ...etat, heure: e.target.value })}
                  className={`${input} min-h-11 w-28 shrink-0 text-center tabular-nums`}
                />
              </div>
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
