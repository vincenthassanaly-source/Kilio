"use client";

import { useState, useTransition } from "react";
import { updateReglagesBriefing } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { runAction } from "@/lib/actions/runAction";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { estHeure, useHeureDifferee } from "./heure";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

function BriefingIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </svg>
  );
}

export function BriefingRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "actif" | "heure"> }) {
  const [actif, setActif] = useState(reglages.actif);
  const [heure, setHeure] = useState(reglages.heure.slice(0, 5));
  // Dernière heure enregistrée : référence pour ignorer un blur sans changement
  // et pour revenir en arrière après un échec.
  const [heureEnregistree, setHeureEnregistree] = useState(reglages.heure.slice(0, 5));
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // L'échec revient en message lisible et le réglage reprend sa position.
  function persister(nextActif: boolean, nextHeure: string, precedentActif: boolean, precedentHeure: string) {
    setError(null);
    setHeureEnregistree(nextHeure);
    startTransition(async () => {
      const resultat = await runAction(() => updateReglagesBriefing(nextActif, nextHeure), {
        silencieux: true,
        erreur: "Le réglage n'a pas pu être enregistré. Réessaie.",
        onError: (message) => {
          setError(message);
          setActif(precedentActif);
          setHeure(precedentHeure);
          setHeureEnregistree(precedentHeure);
        },
      });
      // Retour de sauvegarde : l'heure s'enregistre au blur, sans bouton,
      // rien ne confirmait sinon que le changement était pris en compte.
      if (resultat.ok && nextHeure !== precedentHeure) showToast(MESSAGE_HEURE_ENREGISTREE);
    });
  }

  function toggle() {
    const suivant = !actif;
    // L'heure affichée part avec l'interrupteur, même si le champ est encore actif.
    differee.annuler();
    const retenue = estHeure(heure) ? heure : heureEnregistree;
    setActif(suivant);
    setHeure(retenue);
    persister(suivant, retenue, actif, heureEnregistree);
  }

  function validerHeure(valeur: string) {
    if (valeur === heureEnregistree) return;
    if (!estHeure(valeur)) {
      setHeure(heureEnregistree);
      return;
    }
    persister(actif, valeur, actif, heureEnregistree);
  }
  const differee = useHeureDifferee(validerHeure);

  return (
    <DependsOnNotifications>
      <div className="flex flex-col gap-2 border-t border-line py-3.5">
        <ReglageEntete
          icone={
            <Pastille>
              <BriefingIcon />
            </Pastille>
          }
          titre="Briefing du matin"
          action={<Switch checked={actif} onToggle={toggle} label="Briefing du matin" />}
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {actif
              ? "Chaque matin, une notification résume ta journée : rendez-vous, tâches du jour et retards. Rien n'est envoyé si la journée est vide."
              : "Désactivé : aucune notification le matin."}
          </p>
          {actif && (
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="heure-briefing" className="text-small text-ink-2">
                Heure d&apos;envoi
              </label>
              <input
                id="heure-briefing"
                type="time"
                value={heure}
                onChange={(e) => {
                  setHeure(e.target.value);
                  differee.programmer(e.target.value);
                }}
                onBlur={(e) => {
                  differee.annuler();
                  validerHeure(e.target.value);
                }}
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
