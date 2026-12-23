// Appelée toutes les minutes par pg_cron (cf. scripts/migration-cron-rappel-vidage-2026-10-19.sql).
// Une fois par jour, à l'heure réglée dans `reglages_briefing` (21:00 par défaut,
// heure de Paris), rappelle d'écrire dans « Journal » — sauf si la feuille
// du jour porte déjà un trait (une feuille ouverte puis effacée reste vide).
// Un tap ouvre /journal. Le jour réservé est rendu si rien n'a pu partir.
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
import { composerRappelVidage, rappelVidageDu } from "./compose.ts";

const ETIQUETTE = "envoyer-rappel-vidage";
const COLONNE = "vidage_dernier_envoi";
// Reçu le lendemain matin, « ce soir » serait faux.
const OPTIONS_ENVOI = { TTL: 4 * 3600 };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async () => {
  const { data: reglages, error: reglagesError } = await supabase
    .from("reglages_briefing")
    .select("vidage_actif, vidage_heure, vidage_dernier_envoi")
    .eq("id", 1)
    .single();
  if (reglagesError) return erreurServeur(ETIQUETTE, reglagesError.message);
  if (!reglages.vidage_actif) return json({ sent: 0, raison: "desactive" });

  const { today, minutes } = parisMaintenant(Date.now());
  const { data: feuille, error: feuilleError } = await supabase
    .from("feuilles_vidage")
    .select("jour")
    .eq("jour", today)
    .neq("traits", "[]")
    .maybeSingle();
  if (feuilleError) return erreurServeur(ETIQUETTE, feuilleError.message);

  if (
    !rappelVidageDu({
      today,
      maintenantMinutes: minutes,
      heure: reglages.vidage_heure,
      feuilleEcrite: feuille !== null,
      dernierEnvoi: reglages.vidage_dernier_envoi,
    })
  ) {
    return json({ sent: 0, raison: "pas-l-heure" });
  }
  if (!vapidConfigure) return erreurServeur(ETIQUETTE, ERREUR_VAPID);

  // Lus avant de réserver : en cas d'échec, la minute suivante retente.
  const { abonnements, erreur } = await lireAbonnements(supabase);
  if (erreur !== null) return erreurServeur(ETIQUETTE, erreur);

  const reservation = await reserverJour(supabase, COLONNE, today);
  if (reservation.erreur) return erreurServeur(ETIQUETTE, reservation.erreur);
  if (!reservation.reserve) return json({ sent: 0, raison: "deja-envoye" });

  const message = composerRappelVidage();
  const payload = JSON.stringify({ title: message.title, body: message.body, url: "/journal", tag: "journal" });
  const bilan = await envoyerATous(supabase, abonnements, payload, ETIQUETTE, OPTIONS_ENVOI);
  if (aRefaire(bilan)) await libererJour(supabase, COLONNE, today, reglages.vidage_dernier_envoi, ETIQUETTE);

  return json(bilan);
});
