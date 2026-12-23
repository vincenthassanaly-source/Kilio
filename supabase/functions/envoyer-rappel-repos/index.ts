// Appelée par pg_cron (cf. scripts/migration-rappel-repos-2026-10-19.sql) quand un
// rappel de fin de repos arrive à échéance dans les 6 prochaines secondes. Elle
// attend l'échéance exacte, vérifie que le repos n'a été ni annulé ni modifié
// entre-temps (passé, ajusté, séance terminée), puis envoie le push à tous les
// appareils abonnés (../_shared/push.ts).
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  envoyerATous,
  ERREUR_VAPID,
  erreurServeur,
  json,
  lireAbonnements,
  vapidConfigure,
} from "../_shared/push.ts";

const ETIQUETTE = "envoyer-rappel-repos";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const HORIZON_MS = 6_000;
// Un rappel resté en retard de plus de 2 min (cron manqué, panne) n'a plus de sens : on l'écarte.
const RETARD_MAX_MS = 120_000;

// TTL court : un repos terminé depuis plus d'une minute n'intéresse plus personne.
// Urgence haute : sinon Android en économie d'énergie peut retarder la livraison.
const OPTIONS_ENVOI = { TTL: 60, urgency: "high" } as const;

Deno.serve(async () => {
  if (!vapidConfigure) return erreurServeur(ETIQUETTE, ERREUR_VAPID);

  // Lus avant de réserver : en cas d'échec, le passage suivant (5 s) reprend.
  const { abonnements, erreur } = await lireAbonnements(supabase);
  if (erreur !== null) return erreurServeur(ETIQUETTE, erreur);

  // Réserve les rappels proches : `envoye = true` empêche le cron suivant (5 s plus
  // tard) de les reprendre pendant qu'on attend l'échéance.
  const { data: reserves, error } = await supabase
    .from("rappels_repos")
    .update({ envoye: true })
    .eq("envoye", false)
    .lte("fin_a", new Date(Date.now() + HORIZON_MS).toISOString())
    .select("id, fin_a, titre, corps, url");

  if (error) return erreurServeur(ETIQUETTE, error.message);
  if (!reserves || reserves.length === 0) return json({ sent: 0 });

  let sent = 0;
  for (const rappel of reserves) {
    const finMs = new Date(rappel.fin_a).getTime();
    if (Date.now() - finMs > RETARD_MAX_MS) continue;

    const attente = finMs - Date.now();
    if (attente > 0) await new Promise((resolve) => setTimeout(resolve, attente));

    // Repos annulé (ligne supprimée) ou modifié (nouvelle échéance, reprise par le
    // prochain passage du cron) pendant l'attente : rien à envoyer.
    // Relecture en échec : dans le doute on sonne, un repos manqué est plus gênant
    // qu'une sonnerie en trop.
    const { data: actuel, error: relecture } = await supabase
      .from("rappels_repos")
      .select("fin_a")
      .eq("id", rappel.id)
      .maybeSingle();
    if (relecture) console.error(`[${ETIQUETTE}] relecture impossible : ${relecture.message}`);
    else if (!actuel || new Date(actuel.fin_a).getTime() !== finMs) continue;

    const payload = JSON.stringify({ type: "repos", title: rappel.titre, body: rappel.corps, url: rappel.url });
    sent += (await envoyerATous(supabase, abonnements, payload, ETIQUETTE, OPTIONS_ENVOI)).sent;
  }

  return json({ rappels: reserves.length, sent });
});
