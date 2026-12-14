"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { clePushValide, endpointPushValide } from "@/lib/push/endpoint";

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

// Mono-utilisateur, pas de user_id : une ligne par device/navigateur
// abonné. Upsert sur endpoint pour que se réabonner (permission déjà
// accordée, endpoint inchangé) mette juste à jour les clés au lieu de
// dupliquer la ligne.
export async function saveSubscription(subscription: PushSubscriptionInput) {
  // Les Edge Functions envoient un POST à chaque endpoint : jamais vers une
  // adresse interne (https + nom de domaine public exigés).
  if (
    !endpointPushValide(subscription?.endpoint) ||
    !clePushValide(subscription.keys?.p256dh) ||
    !clePushValide(subscription.keys?.auth)
  ) {
    throw new Error("Abonnement push invalide.");
  }
  const supabase = createAdminClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    console.error("saveSubscription:", error.message);
    throw new Error("L'abonnement aux notifications a échoué.");
  }
}

export async function deleteSubscription(endpoint: string) {
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > 2048) return;
  const supabase = createAdminClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);

  if (error) {
    console.error("deleteSubscription:", error.message);
    throw new Error("Le désabonnement a échoué.");
  }
}
