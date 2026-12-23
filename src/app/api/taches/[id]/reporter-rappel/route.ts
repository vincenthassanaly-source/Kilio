import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { estUuid } from "@/lib/uuid";
import { createAdminClient } from "@/lib/supabase/admin";
import { TACHES_TAG } from "@/lib/taches/tags";
import { requeteInterSites } from "@/lib/api/requete";
import { shiftDate } from "@/lib/date/iso";
import { aujourdhuiParis, heureParis, instantParis } from "@/lib/date/paris";

// Appelée depuis les actions de la notification push (public/sw.js,
// notificationclick) : contrairement aux Server Actions de src/app/actions,
// une route API classique est fetch-able directement depuis le service
// worker, sans passer par le contexte d'une page ouverte.
//
// Ne touche ni echeance ni heure : reporter le rappel ne déplace pas
// l'échéance réelle de la tâche, seulement la prochaine notification (cf.
// scripts/migration-rappel-taches-report-notification-2026-09-27.sql).

// « Demain » et « semaine prochaine » : même heure murale à Paris, y compris
// quand l'heure change entre-temps (24 h plus tard donnerait une heure d'écart).
const DELAIS: Record<string, (maintenant: Date) => Date> = {
  "1h": (maintenant) => new Date(maintenant.getTime() + 60 * 60 * 1000),
  "1j": (maintenant) => dansNJours(maintenant, 1),
  "1sem": (maintenant) => dansNJours(maintenant, 7),
};

function dansNJours(maintenant: Date, jours: number): Date {
  return instantParis(shiftDate(aujourdhuiParis(maintenant), jours), heureParis(maintenant));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (requeteInterSites(request)) return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  const { id } = await params;
  if (!estUuid(id)) {
    return NextResponse.json({ error: "Tâche introuvable." }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const delai = typeof body?.delai === "string" && Object.hasOwn(DELAIS, body.delai) ? DELAIS[body.delai] : undefined;
  if (!delai) {
    return NextResponse.json({ error: "Délai invalide." }, { status: 400 });
  }

  const rappelReporteJusqua = delai(new Date()).toISOString();

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("taches")
    .update({ rappel_reporte_jusqua: rappelReporteJusqua })
    .eq("id", id);

  if (error) {
    console.error("reporter-rappel:", error.message);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }

  revalidateTag(TACHES_TAG, { expire: 0 });

  return NextResponse.json({ ok: true, rappelReporteJusqua });
}
