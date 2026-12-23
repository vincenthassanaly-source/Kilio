// Appelée toutes les minutes par pg_cron (cf. scripts/migration-alertes-nutrition-2026-10-11.sql).
// Deux notifications, chacune au plus une fois par jour (heure de Paris) :
//  • alerte à l'approche de la limite kcal (85 %), ou dépassement si les repas
//    ont été saisis d'un coup ; jamais un jour libre ;
//  • rappel de saisie quand le journal est vide à l'heure réglée (20:00).
// Les repas étant souvent ajoutés directement en base (via Claude), sans Server
// Action, seule cette lecture périodique les voit tous.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parisMaintenant } from "../_shared/paris.ts";
import {
  aRefaire,
  envoyerATous,
  ERREUR_VAPID,
  erreurServeur,
  json,
  libererJour,
  lireAbonnements,
  reserverJour,
  vapidConfigure,
} from "../_shared/push.ts";
import {
  alerteKcalDue,
  composerAlerteKcal,
  composerRappelSaisie,
  rappelSaisieDu,
  resumeKcal,
  type EntreeKcal,
} from "./compose.ts";

const ETIQUETTE = "envoyer-alertes-nutrition";
// Passé la soirée, ni l'alerte ni le rappel du jour n'ont d'intérêt.
const OPTIONS_ENVOI = { TTL: 4 * 3600 };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

type Colonne = "alerte_kcal_dernier_envoi" | "rappel_saisie_dernier_envoi";

/**
 * Une notification, au plus une fois par jour : lit les abonnés, réserve le jour,
 * envoie, et rend le jour si aucun appareil ne l'a reçue. `null` : jour déjà pris
 * par un autre passage.
 */
async function envoyerUneFois(
  colonne: Colonne,
  today: string,
  precedent: string | null,
  message: { title: string; body: string },
  tag: string
): Promise<Record<string, unknown> | null> {
  const { abonnements, erreur } = await lireAbonnements(supabase);
  if (erreur !== null) throw new Error(erreur);
  const reservation = await reserverJour(supabase, colonne, today);
  if (reservation.erreur) throw new Error(reservation.erreur);
  if (!reservation.reserve) return null;
  const payload = JSON.stringify({ title: message.title, body: message.body, url: "/nutrition/journal", tag });
  const bilan = await envoyerATous(supabase, abonnements, payload, ETIQUETTE, OPTIONS_ENVOI);
  if (aRefaire(bilan)) await libererJour(supabase, colonne, today, precedent, ETIQUETTE);
  return bilan;
}

Deno.serve(async () => {
  const { data: reglages, error: reglagesError } = await supabase
    .from("reglages_briefing")
    .select(
      "alerte_kcal_actif, alerte_kcal_dernier_envoi, rappel_saisie_actif, rappel_saisie_heure, rappel_saisie_dernier_envoi"
    )
    .eq("id", 1)
    .single();
  if (reglagesError) return erreurServeur(ETIQUETTE, reglagesError.message);

  const { today, minutes } = parisMaintenant(Date.now());
  const alerteAttendue = reglages.alerte_kcal_actif && reglages.alerte_kcal_dernier_envoi !== today;
  const saisieAttendue = reglages.rappel_saisie_actif && reglages.rappel_saisie_dernier_envoi !== today;
  if (!alerteAttendue && !saisieAttendue) return json({ sent: 0, raison: "rien-a-faire" });
  if (!vapidConfigure) return erreurServeur(ETIQUETTE, ERREUR_VAPID);

  const [repas, libre, entrainement] = await Promise.all([
    supabase
      .from("journal_repas")
      .select(
        "quantite, aliment:aliments(kcal_100g), recette:recettes(portions, kcal_portion, recette_ingredients(quantite, aliment:aliments(kcal_100g)))"
      )
      .eq("date", today),
    supabase.from("jours_libres").select("date").eq("date", today).maybeSingle(),
    supabase.from("jours_entrainement").select("entraine").eq("date", today).maybeSingle(),
  ]);
  const erreur = repas.error ?? libre.error ?? entrainement.error;
  if (erreur) return erreurServeur(ETIQUETTE, erreur.message);

  const { kcal, nbRepas } = resumeKcal((repas.data ?? []) as unknown as EntreeKcal[]);
  const resultat: Record<string, unknown> = {};

  const erreurs: string[] = [];

  if (alerteAttendue && nbRepas > 0) {
    const jourType = entrainement.data?.entraine ? "entrainement" : "repos";
    const { data: objectif, error } = await supabase
      .from("objectifs_nutritionnels")
      .select("kcal_cible")
      .eq("jour_type", jourType)
      .maybeSingle();
    // Une alerte en échec n'empêche pas le rappel de saisie, plus bas.
    if (error) erreurs.push(error.message);

    const cible = objectif?.kcal_cible ?? null;
    const niveau = alerteKcalDue({ kcal, cible, jourLibre: libre.data !== null, dejaEnvoyee: false });
    if (niveau && cible) {
      try {
        const envoi = await envoyerUneFois(
          "alerte_kcal_dernier_envoi",
          today,
          reglages.alerte_kcal_dernier_envoi,
          composerAlerteKcal({ niveau, kcal, cible }),
          "alerte-kcal"
        );
        if (envoi) resultat.alerte = { niveau, ...envoi };
      } catch (err) {
        erreurs.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  if (
    saisieAttendue &&
    rappelSaisieDu({
      today,
      maintenantMinutes: minutes,
      heure: reglages.rappel_saisie_heure,
      nbRepas,
      dernierEnvoi: reglages.rappel_saisie_dernier_envoi,
    })
  ) {
    try {
      const envoi = await envoyerUneFois(
        "rappel_saisie_dernier_envoi",
        today,
        reglages.rappel_saisie_dernier_envoi,
        composerRappelSaisie(),
        "rappel-saisie"
      );
      if (envoi) resultat.saisie = envoi;
    } catch (err) {
      erreurs.push(err instanceof Error ? err.message : String(err));
    }
  }

  const corps = { kcal: Math.round(kcal), nbRepas, ...resultat };
  return erreurs.length > 0 ? erreurServeur(ETIQUETTE, erreurs.join(" ; "), corps) : json(corps);
});
