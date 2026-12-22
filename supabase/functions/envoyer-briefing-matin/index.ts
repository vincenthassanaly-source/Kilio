// Appelée toutes les minutes par pg_cron (cf.
// scripts/migration-briefing-et-revue-2026-10-09.sql). Une fois par jour, à
// l'heure réglée dans `reglages_briefing` (07:30 par défaut, heure de Paris),
// envoie à tous les appareils abonnés un résumé de la journée : événements,
// tâches du jour, retards. Rien n'est envoyé si la journée est vide.
//
// Le jour est réservé avant l'envoi, puis rendu si une lecture échoue ou si
// aucun appareil n'a reçu le briefing : sans cela, une panne passagère à 7 h 30
// faisait perdre celui de la journée.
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
import { briefingDu, composerBriefing, type EvenementBriefing, type TacheBriefing } from "./compose.ts";

const ETIQUETTE = "envoyer-briefing-matin";
const COLONNE = "dernier_envoi";
// Un briefing lu le soir n'a plus d'intérêt.
const OPTIONS_ENVOI = { TTL: 12 * 3600 };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async () => {
  const { data: reglages, error: reglagesError } = await supabase
    .from("reglages_briefing")
    .select("actif, heure, dernier_envoi")
    .eq("id", 1)
    .single();
  if (reglagesError) return erreurServeur(ETIQUETTE, reglagesError.message);
  if (!reglages.actif) return json({ sent: 0, raison: "desactive" });

  const { today, minutes } = parisMaintenant(Date.now());
  if (!briefingDu({ maintenantMinutes: minutes, heure: reglages.heure, dernierEnvoi: reglages.dernier_envoi, today })) {
    return json({ sent: 0, raison: "pas-l-heure" });
  }
  if (!vapidConfigure) return erreurServeur(ETIQUETTE, ERREUR_VAPID);

  const reservation = await reserverJour(supabase, COLONNE, today);
  if (reservation.erreur) return erreurServeur(ETIQUETTE, reservation.erreur);
  if (!reservation.reserve) return json({ sent: 0, raison: "deja-envoye" });

  const echec = async (message: string) => {
    await libererJour(supabase, COLONNE, today, reglages.dernier_envoi, ETIQUETTE);
    return erreurServeur(ETIQUETTE, message);
  };

  const [taches, evenements] = await Promise.all([
    supabase
      .from("taches")
      .select("titre, echeance, priorite, heure, toute_la_journee")
      .eq("fait", false)
      .not("echeance", "is", null)
      .lte("echeance", today),
    supabase
      .from("evenements")
      .select("titre, date, heure, toute_la_journee, recurrence_frequence, recurrence_fin")
      .lte("date", today),
  ]);
  const erreurLecture = taches.error ?? evenements.error;
  if (erreurLecture) return echec(erreurLecture.message);

  const briefing = composerBriefing({
    today,
    taches: (taches.data ?? []) as TacheBriefing[],
    evenements: (evenements.data ?? []) as EvenementBriefing[],
  });
  if (!briefing) return json({ sent: 0, raison: "journee-vide" });

  const { abonnements, erreur } = await lireAbonnements(supabase);
  if (erreur !== null) return echec(erreur);

  const payload = JSON.stringify({ title: briefing.title, body: briefing.body, url: "/aujourdhui", tag: "briefing" });
  const bilan = await envoyerATous(supabase, abonnements, payload, ETIQUETTE, OPTIONS_ENVOI);
  if (aRefaire(bilan)) await libererJour(supabase, COLONNE, today, reglages.dernier_envoi, ETIQUETTE);

  return json(bilan);
});
