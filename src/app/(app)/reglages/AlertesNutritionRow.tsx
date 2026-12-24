"use client";

import { updateReglageAlerteKcal, updateReglagesRappelSaisie } from "@/app/actions/briefing";
import { Switch } from "@/components/Switch";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { showToast } from "@/components/toast/toast-store";
import { DependsOnNotifications } from "./NotificationsContext";
import { MESSAGE_HEURE_ENREGISTREE, Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";
import { heureValide, useReglage } from "./useReglage";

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
  // Deux réglages indépendants : l'échec de l'un s'affiche sous lui et ne touche pas l'autre.
  const kcal = useReglage({
    serveur: { actif: reglages.alerte_kcal_actif },
    enregistrer: ({ actif }) => updateReglageAlerteKcal(actif),
  });
  const alerteKcal = kcal.valeur.actif;
  const {
    valeur: saisie,
    erreur: erreurSaisie,
    saisir,
    demander,
  } = useReglage({
    serveur: { actif: reglages.rappel_saisie_actif, heure: (reglages.rappel_saisie_heure ?? "20:00").slice(0, 5) },
    enregistrer: ({ actif, heure }) => updateReglagesRappelSaisie(actif, heure),
    valide: ({ heure }) => heureValide(heure),
    onEnregistre: (suivant, precedent) => {
      if (suivant.heure !== precedent.heure) showToast(MESSAGE_HEURE_ENREGISTREE);
    },
  });

  return (
    <DependsOnNotifications>
      <div role="group" aria-label="Alerte limite kcal" className="flex flex-col gap-2 border-t border-line py-3.5">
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
          action={<Switch checked={alerteKcal} onToggle={() => kcal.demander({ actif: !alerteKcal })} label="Alerte limite kcal" />}
        />
        <ReglageDetail>
          <p className="text-small leading-snug text-ink-2">
            {alerteKcal
              ? "Une notification (une par jour) quand tu atteins 85 % de ta limite kcal. Pas d'alerte un jour libre."
              : "Désactivée : aucune alerte quand tu approches de ta limite kcal."}
          </p>
          {kcal.erreur && (
            <p role="alert" className={errorText}>
              {kcal.erreur}
            </p>
          )}
        </ReglageDetail>
      </div>

      <div role="group" aria-label="Rappel de saisie des repas" className="flex flex-col gap-2 border-t border-line py-3.5">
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
              onToggle={() => demander({ actif: !saisie.actif })}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="heure-rappel-saisie" className="flex-[1_1_min-content] text-small text-ink-2">
                Heure du rappel
              </label>
              <input
                id="heure-rappel-saisie"
                type="time"
                value={saisie.heure}
                onChange={(e) => saisir({ heure: e.target.value })}
                onBlur={() => demander()}
                className={`${input} min-h-11 w-28 max-w-full shrink-0 text-center tabular-nums`}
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
