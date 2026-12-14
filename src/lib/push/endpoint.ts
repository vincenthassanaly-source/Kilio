// Garde-fous sur un abonnement push reçu d'un client (non fiable) : les Edge
// Functions envoient un POST chiffré à chaque `endpoint` enregistré, il ne doit
// donc jamais pointer vers une adresse interne (SSRF aveugle). Module pur.

const MAX_ENDPOINT = 2048;
const MAX_CLE = 256;
const BASE64_URL = /^[A-Za-z0-9_-]+={0,2}$/;

function hoteInterne(hote: string): boolean {
  const h = hote.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  // Adresse IPv6 (les services push n'en utilisent pas) ou IPv4 littérale.
  if (h.includes(":")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  // Un vrai service push a un nom de domaine à au moins deux libellés.
  return !h.includes(".");
}

/** Vrai si `endpoint` est une URL https vers un nom de domaine public. */
export function endpointPushValide(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT) return false;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    return !hoteInterne(url.hostname);
  } catch {
    return false;
  }
}

/** Vrai si `cle` est une clé base64url de longueur raisonnable (p256dh, auth). */
export function clePushValide(cle: unknown): cle is string {
  return typeof cle === "string" && cle.length > 0 && cle.length <= MAX_CLE && BASE64_URL.test(cle);
}
