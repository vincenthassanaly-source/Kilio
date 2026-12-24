"use client";

import { updateReglagesRevue } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";
import { heureValide, useReglage } from "./useReglage";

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

export function RevueHebdoRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "revue_actif" | "revue_jour" | "revue_heure"> }) {
  const {
    valeur: etat,
    erreur,
    saisir,
    demander,
  } = useReglage({
    serveur: { actif: reglages.revue_actif, jour: reglages.revue_jour, heure: reglages.revue_heure.slice(0, 5) },
    enregistrer: ({ actif, jour, heure }) => updateReglagesRevue(actif, jour, heure),
    valide: ({ heure }) => heureValide(heure),
    onEnregistre: (suivant, precedent) => {
      if (suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    },
  });

  return (
    <DependsOnNotifications>
      <div role="group" aria-label="Rappel de la revue hebdomadaire" className="flex flex-col gap-2 border-t border-line py-3.5">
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
              onToggle={() => demander({ actif: !etat.actif })}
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
              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="jour-revue"
                  value={etat.jour}
                  onChange={(e) => demander({ jour: Number(e.target.value) })}
                  className={`${input} min-h-11 min-w-[min(100%,8rem)] flex-1`}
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
                  onChange={(e) => saisir({ heure: e.target.value })}
                  onBlur={() => demander()}
                  className={`${input} min-h-11 w-28 max-w-full shrink-0 text-center tabular-nums`}
                />
              </div>
            </div>
          )}
          {erreur && (
            <p role="alert" className={errorText}>
              {erreur}
            </p>
          )}
        </ReglageDetail>
      </div>
    </DependsOnNotifications>
  );
}
