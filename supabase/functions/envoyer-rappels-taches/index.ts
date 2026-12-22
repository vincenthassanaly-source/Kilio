// Appelée toutes les minutes par pg_cron (cf.
// scripts/migration-cron-rappels-taches-2026-09-01.sql). Envoie une notification
// push à tous les appareils abonnés pour chaque rappel de tâche ou d'événement
// arrivé à échéance. Quand envoyer et quoi écrire : ./compose.ts (testé côté
// app) ; l'envoi lui-même : ../_shared/push.ts.
//
// Chaque rappel est réservé AVANT l'envoi par une mise à jour conditionnelle :
// si deux passages du cron se chevauchent, un seul l'envoie. Si aucun appareil
// ne l'a reçu à cause d'une panne du service push, il est rendu et repart à la
// minute suivante, pendant une heure au plus.
import { createClient } from "npm:@supabase/supabase-js@2";
import { decalerJour, instantParis, parisMaintenant } from "../_shared/paris.ts";
import {
  aRefaire,
  type BilanEnvoi,
  envoyerATous,
  ERREUR_VAPID,
  erreurServeur,
  json,
  lireAbonnements,
  vapidConfigure,
} from "../_shared/push.ts";
import {
  corpsRappel,
  corpsReporte,
  DELAI_RENVOI_MS,
  DUREE_RENVOI_MS,
  estRenvoi,
  type EvenementRappel,
  momentRappel,
  occurrenceARappeler,
  rappelDu,
} from "./compose.ts";

const ETIQUETTE = "envoyer-rappels-taches";
const PARIS = { instantParis, decalerJour };
// Réveille l'appareil tout de suite (Android en veille prolongée), et garde le
// rappel une journée si le téléphone est éteint.
const OPTIONS_ENVOI = { TTL: 86_400, urgency: "high" } as const;

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

type TacheCandidate = {
  id: string;
  titre: string;
  echeance: string; // AAAA-MM-JJ
  heure: string | null; // HH:MM:SS, null pour une tâche toute la journée
  toute_la_journee: boolean;
  rappel_minutes: number;
  updated_at: string | null;
};

type TacheReportee = {
  id: string;
  titre: string;
  echeance: string | null;
  heure: string | null;
  rappel_envoye_le: string | null;
  rappel_reporte_jusqua: string;
};

type EvenementCandidat = EvenementRappel & { id: string; titre: string };

Deno.serve(async () => {
  if (!vapidConfigure) return erreurServeur(ETIQUETTE, ERREUR_VAPID);

  const nowMs = Date.now();
  const { today } = parisMaintenant(nowMs);

  // Le rappel le plus long est « la veille » : seules les échéances d'hier
  // (rappel de fin de soirée en retard) à demain peuvent être dues.
  const [taches, reportees, evenements] = await Promise.all([
    supabase
      .from("taches")
      .select("id, titre, echeance, heure, toute_la_journee, rappel_minutes, updated_at")
      .eq("fait", false)
      .not("rappel_minutes", "is", null)
      .is("rappel_envoye_le", null)
      .gte("echeance", decalerJour(today, -1))
      .lte("echeance", decalerJour(today, 1)),
    // Reportés depuis la notification (cf. public/sw.js et
    // /api/taches/[id]/reporter-rappel), ou à renvoyer après un échec.
    supabase
      .from("taches")
      .select("id, titre, echeance, heure, rappel_envoye_le, rappel_reporte_jusqua")
      .eq("fait", false)
      .not("rappel_reporte_jusqua", "is", null)
      .lte("rappel_reporte_jusqua", new Date(nowMs).toISOString()),
    supabase
      .from("evenements")
      .select(
        "id, titre, date, heure, toute_la_journee, rappel_minutes, rappel_occurrence_envoyee, recurrence_frequence, recurrence_fin, updated_at"
      )
      .not("rappel_minutes", "is", null)
      .lte("date", decalerJour(today, 1)),
  ]);

  // Une lecture en échec n'empêche pas les autres rappels de partir ; elle est
  // signalée par le statut 500 final.
  const erreurs = [taches.error, reportees.error, evenements.error]
    .filter((e) => e !== null)
    .map((e) => e.message);

  const tachesDues = ((taches.data ?? []) as TacheCandidate[]).flatMap((t) => {
    // Sans heure précise, seul « la veille » a un sens.
    if ((t.toute_la_journee || !t.heure) && t.rappel_minutes !== 1440) return [];
    if (!t.toute_la_journee && !t.heure) return [];
    const m = { jour: t.echeance, heure: t.heure, touteLaJournee: t.toute_la_journee, rappelMinutes: t.rappel_minutes };
    const momentMs = momentRappel(m, PARIS);
    return rappelDu(momentMs, nowMs, t.updated_at) ? [{ tache: t, corps: corpsRappel(m, momentMs, nowMs) }] : [];
  });
  const evenementsDus = ((evenements.data ?? []) as EvenementCandidat[]).flatMap((e) => {
    const occurrence = occurrenceARappeler(e, today, nowMs, PARIS);
    return occurrence ? [{ evenement: e, ...occurrence }] : [];
  });
  const tachesReportees = (reportees.data ?? []) as TacheReportee[];

  const total: BilanEnvoi = { sent: 0, expired: 0, echecs: 0 };
  const comptes = { taches: tachesDues.length, reportees: tachesReportees.length, evenements: evenementsDus.length };
  const reponse = () =>
    erreurs.length > 0 ? erreurServeur(ETIQUETTE, erreurs.join(" ; "), { ...comptes, ...total }) : json({ ...comptes, ...total });
  if (comptes.taches + comptes.reportees + comptes.evenements === 0) return reponse();

  // Lus avant toute réservation : en cas d'échec, les rappels restent dus.
  const { abonnements, erreur } = await lireAbonnements(supabase);
  if (erreur !== null) return erreurServeur(ETIQUETTE, erreur, comptes);

  /** Réserve, envoie, rend la réservation si rien n'est parti. */
  async function traiter(
    message: Record<string, unknown>,
    reserver: () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
    rendre: () => PromiseLike<{ error: { message: string } | null }>
  ) {
    const { data, error } = await reserver();
    if (error) {
      erreurs.push(error.message);
      return;
    }
    if (!data || data.length === 0) return; // pris par un autre passage, ou fait entre-temps
    const bilan = await envoyerATous(supabase, abonnements!, JSON.stringify(message), ETIQUETTE, OPTIONS_ENVOI);
    total.sent += bilan.sent;
    total.expired += bilan.expired;
    total.echecs += bilan.echecs;
    if (!aRefaire(bilan)) return;
    const retour = await rendre();
    if (retour.error) erreurs.push(retour.error.message);
  }

  const messageTache = (t: { id: string; titre: string; echeance: string | null }, corps: string) => ({
    title: t.titre,
    body: corps,
    url: `/agenda?tache=${t.id}`,
    tacheId: t.id,
    // Garde de « ✓ Fait » : une récurrente n'avance qu'une fois (setTacheFait).
    echeance: t.echeance,
  });

  for (const { tache, corps } of tachesDues) {
    await traiter(
      messageTache(tache, corps),
      () =>
        supabase
          .from("taches")
          .update({ rappel_envoye_le: new Date().toISOString() })
          .eq("id", tache.id)
          .eq("fait", false)
          .is("rappel_envoye_le", null)
          .select("id"),
      // Pas de remise à null : `updated_at` vient de bouger, le rappel passerait
      // pour déjà dépassé. Le report très court est repris à la minute suivante.
      () =>
        supabase
          .from("taches")
          .update({ rappel_reporte_jusqua: new Date(Date.now() + DELAI_RENVOI_MS / 2).toISOString() })
          .eq("id", tache.id)
          .is("rappel_reporte_jusqua", null)
    );
  }

  for (const tache of tachesReportees) {
    const reporte = tache.rappel_reporte_jusqua;
    const abandon = nowMs - Date.parse(reporte) > DUREE_RENVOI_MS;
    await traiter(
      messageTache(tache, corpsReporte(tache, today, estRenvoi(reporte, tache.rappel_envoye_le))),
      () =>
        supabase
          .from("taches")
          .update({ rappel_reporte_jusqua: null })
          .eq("id", tache.id)
          .eq("fait", false)
          .eq("rappel_reporte_jusqua", reporte)
          .select("id"),
      () =>
        abandon
          ? Promise.resolve({ error: null })
          : supabase.from("taches").update({ rappel_reporte_jusqua: reporte }).eq("id", tache.id).is("rappel_reporte_jusqua", null)
    );
  }

  for (const { evenement: e, jour, momentMs } of evenementsDus) {
    const corps = corpsRappel(
      { jour, heure: e.heure, touteLaJournee: e.toute_la_journee, rappelMinutes: e.rappel_minutes },
      momentMs,
      nowMs
    );
    await traiter(
      { title: e.titre, body: corps, url: `/agenda?date=${jour}`, tag: `evenement-${e.id}` },
      () =>
        supabase
          .from("evenements")
          .update({ rappel_occurrence_envoyee: jour })
          .eq("id", e.id)
          .or(`rappel_occurrence_envoyee.is.null,rappel_occurrence_envoyee.neq.${jour}`)
          .select("id"),
      // Rendu tel quel : repris à la minute suivante, dans la tolérance.
      () =>
        supabase
          .from("evenements")
          .update({ rappel_occurrence_envoyee: e.rappel_occurrence_envoyee })
          .eq("id", e.id)
          .eq("rappel_occurrence_envoyee", jour)
    );
  }

  return reponse();
});
