"use client";

import { updateReglagesVidage } from "@/app/actions/vidage";
import { Switch } from "@/components/Switch";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";
import { heureValide, useReglage } from "./useReglage";

function VidageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-vidage)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" />
      <path d="M14.5 6.5l3 3" />
    </svg>
  );
}

/** Push du soir « Ton Journal du soir ? », envoyé seulement si la feuille du jour est encore vide. */
export function VidageRow({ reglages }: { reglages: Pick<Tables<"reglages_briefing">, "vidage_actif" | "vidage_heure"> }) {
  // `??` : tant que la migration du rappel n'est pas appliquée, les colonnes vidage_*
  // sont absentes de la ligne ; la page Réglages ne doit pas planter pour autant.
  const {
    valeur: etat,
    erreur,
    saisir,
    demander,
  } = useReglage({
    serveur: { actif: reglages.vidage_actif ?? false, heure: (reglages.vidage_heure ?? "21:00:00").slice(0, 5) },
    enregistrer: ({ actif, heure }) => updateReglagesVidage(actif, heure),
    valide: ({ heure }) => heureValide(heure),
    onEnregistre: (suivant, precedent) => {
      if (suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    },
  });

  return (
    <DependsOnNotifications>
      <div role="group" aria-label="Rappel du soir pour le Journal" className="flex flex-col gap-2 border-t border-line py-3.5">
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
              onToggle={() => demander({ actif: !etat.actif })}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="heure-vidage" className="flex-[1_1_min-content] text-small text-ink-2">
                Heure du rappel
              </label>
              <input
                id="heure-vidage"
                type="time"
                value={etat.heure}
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
