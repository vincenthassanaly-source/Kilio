import { NextResponse, type NextRequest } from "next/server";
import { requeteInterSites } from "@/lib/api/requete";
import { enregistrerPhoto, signerPhoto, type RefusPhoto } from "@/lib/captures/photo";
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";

// Réception d'une photo de l'accueil, qui devient une capture. Route plutôt que
// Server Action : Next les envoie une par une, une photo lente à partir retiendrait
// les coches et les captures faites entre-temps. Rejouable (id tiré sur le téléphone).
// Route ouverte, sans session, comme /api/captures/analyser.

export const maxDuration = 60;

/** Limite des fonctions Vercel : 4,5 Mo. Le téléphone compresse la photo avant l'envoi. */
const TAILLE_MAX_CORPS_OCTETS = 4 * 1024 * 1024;

const REFUS: Record<RefusPhoto, { status: number; error: string }> = {
  lourde: { status: 413, error: "Photo trop lourde." },
  format: { status: 415, error: "Cette photo est illisible." },
};
const refuser = ({ status, error }: { status: number; error: string }) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  if (requeteInterSites(request)) return refuser({ status: 403, error: "Requête refusée." });
  if (Number(request.headers.get("content-length")) > TAILLE_MAX_CORPS_OCTETS) return refuser(REFUS.lourde);

  const corps = await request.formData().catch(() => null);
  const id = corps?.get("id");
  const photo = corps?.get("photo");
  if (!estUuid(id) || !(photo instanceof File)) return refuser({ status: 400, error: "Envoi invalide." });

  try {
    const supabase = createAdminClient();
    const recue = await enregistrerPhoto(supabase, id, photo, String(corps?.get("creeLe") ?? ""));
    if (typeof recue === "string") return refuser(REFUS[recue]);
    return NextResponse.json({ capture: await signerPhoto(supabase, recue) });
  } catch (err) {
    // Stockage ou base muets, ou migration absente : le téléphone garde la photo et réessaiera.
    console.error("[captures] photo non enregistrée :", err instanceof Error ? err.message : err);
    return refuser({ status: 503, error: "La photo n'a pas pu être enregistrée." });
  }
}
