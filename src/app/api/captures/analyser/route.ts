import { NextResponse, type NextRequest } from "next/server";
import { requeteInterSites } from "@/lib/api/requete";
import { analyserCapture } from "@/lib/captures/analyser";
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";

// Suggestion de classement d'une capture. Route plutôt que Server Action : Next
// envoie les Server Actions une par une, un appel à Gemini de quelques secondes
// retarderait la capture suivante et toute coche faite entre-temps.
// Route ouverte, sans session (app mono-utilisateur), comme /api/reveil : elle ne
// fait qu'analyser une capture déjà enregistrée, avec un plafond de débit.

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (requeteInterSites(request)) return NextResponse.json({ code: "refus" }, { status: 403 });

  const corps = (await request.json().catch(() => null)) as { id?: unknown; relancer?: unknown } | null;
  if (!corps || !estUuid(corps.id)) return NextResponse.json({ code: "invalide" }, { status: 400 });

  try {
    return NextResponse.json(await analyserCapture(createAdminClient(), corps.id, corps.relancer === true));
  } catch (err) {
    console.error("[captures] analyse impossible :", err instanceof Error ? err.message : err);
    return NextResponse.json({ code: "erreur" }, { status: 500 });
  }
}
