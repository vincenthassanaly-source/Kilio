import { NextResponse, type NextRequest } from "next/server";
import { estUuid } from "@/lib/uuid";
import { setTacheFait } from "@/app/actions/taches";
import { requeteInterSites } from "@/lib/api/requete";

// Appelée depuis l'action "✓ Fait" de la notification push (public/sw.js,
// notificationclick) : une route API classique, fetch-able directement
// depuis le service worker sans le contexte d'une page ouverte (cf.
// reporter-rappel/route.ts, même contrainte).
//
// Délègue à setTacheFait (src/app/actions/taches.ts) pour appliquer la même
// logique de récurrence que la coche dans l'app (une tâche récurrente
// repart non cochée sur l'échéance suivante, elle ne reste pas "faite").

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (requeteInterSites(request)) return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  const { id } = await params;
  if (!estUuid(id)) {
    return NextResponse.json({ error: "Tâche introuvable." }, { status: 404 });
  }

  // Échéance vue dans la notification (absente des anciennes notifications) :
  // garde d'idempotence pour les récurrentes, voir setTacheFait.
  const body = await request.json().catch(() => null);
  const echeance = typeof body?.echeance === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.echeance) ? body.echeance : undefined;

  try {
    await setTacheFait(id, true, echeance);
  } catch (error) {
    console.error("marquer-fait:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
