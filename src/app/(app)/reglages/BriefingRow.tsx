"use client";

import { updateReglagesBriefing } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";
import { heureValide, useReglage } from "./useReglage";

function BriefingIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </svg>
  );
}

export function BriefingRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "actif" | "heure"> }) {
  const { valeur, erreur, saisir, demander } = useReglage({
    serveur: { actif: reglages.actif, heure: reglages.heure.slice(0, 5) },
    enregistrer: ({ actif, heure }) => updateReglagesBriefing(actif, heure),
    valide: ({ heure }) => heureValide(heure),
    // L'heure s'enregistre au blur, sans bouton : rien ne confirmait sinon la prise en compte.
    onEnregistre: (suivant, precedent) => {
      if (suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    },
  });
  const { actif, heure } = valeur;

  return (
    <DependsOnNotifications>
      <div role="group" aria-label="Briefing du matin" className="flex flex-col gap-2 border-t border-line py-3.5">
        <ReglageEntete
          icone={
            <Pastille>
              <BriefingIcon />
            </Pastille>
          }
          titre="Briefing du matin"
          action={<Switch checked={actif} onToggle={() => demander({ actif: !actif })} label="Briefing du matin" />}
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {actif
              ? "Chaque matin, une notification résume ta journée : rendez-vous, tâches du jour et retards. Rien n'est envoyé si la journée est vide."
              : "Désactivé : aucune notification le matin."}
          </p>
          {actif && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="heure-briefing" className="flex-[1_1_min-content] text-small text-ink-2">
                Heure d&apos;envoi
              </label>
              <input
                id="heure-briefing"
                type="time"
                value={heure}
                onChange={(e) => saisir({ heure: e.target.value })}
                onBlur={() => demander()}
                className={`${input} min-h-11 w-28 max-w-full shrink-0 text-center tabular-nums`}
              />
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
