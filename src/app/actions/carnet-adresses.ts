"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import {
  LONGUEUR_MAX_PHRASE,
  nettoyerContact,
  rolesConnus,
  type Contact,
  type ContactSaisie,
} from "@/lib/carnet-adresses/contacts";
import { construirePromptContact, lireReponseContact, SCHEMA_CONTACT } from "@/lib/carnet-adresses/saisie";
import { appelerGemini, MESSAGE_QUOTA_GEMINI } from "@/lib/gemini/appel";
import { createAdminClient } from "@/lib/supabase/admin";
import { CODE_DOUBLON } from "@/lib/supabase/codes";
import { estUuid } from "@/lib/uuid";

// Carnet d'adresses (table contacts, créée par
// scripts/migration-carnet-adresses-2026-11-29.sql). Une seule liste, filtrée
// et cherchée côté client : un carnet personnel reste de l'ordre de la centaine
// de fiches.

const TIMEOUT_GEMINI_MS = 20_000;
const MAX_ESSAIS_GEMINI = 2;

// Plafond de débit par instance (best effort), pour protéger le quota gratuit
// de Gemini partagé avec les autres fonctions (même principe que la saisie
// naturelle de l'accueil).
const FENETRE_MS = 60_000;
const MAX_APPELS_PAR_FENETRE = 8;
let appelsRecents: number[] = [];

function limiteAtteinte(maintenant: number): boolean {
  appelsRecents = appelsRecents.filter((t) => maintenant - t < FENETRE_MS);
  if (appelsRecents.length >= MAX_APPELS_PAR_FENETRE) return true;
  appelsRecents.push(maintenant);
  return false;
}

function revalidateCarnet() {
  revalidatePath("/carnet-adresses");
}

export async function getContacts(): Promise<ActionResult<Contact[]>> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("contacts").select("*").order("nom", { ascending: true });
  if (error) {
    console.error("getContacts:", error.message);
    return fail("Impossible de charger le carnet d'adresses. Réessaie.");
  }
  return ok(data ?? []);
}

/** `idImpose` : id choisi par l'appelant (capture classée), pour qu'un rejeu ne crée pas de doublon. */
export async function creerContact(saisie: ContactSaisie, idImpose?: string): Promise<ActionResult<Contact>> {
  const propre = nettoyerContact(saisie);
  if (!propre.ok) return fail(propre.erreur);
  const id = estUuid(idImpose) ? { id: idImpose } : {};

  const supabase = createAdminClient();
  const { data, error } = await supabase.from("contacts").insert({ ...id, ...propre.valeur }).select("*").single();
  if (error?.code === CODE_DOUBLON && id.id) {
    const { data: existant } = await supabase.from("contacts").select("*").eq("id", id.id).maybeSingle();
    if (existant) {
      revalidateCarnet();
      return ok(existant);
    }
  }
  if (error || !data) {
    console.error("creerContact:", error?.message);
    return fail("Le contact n'a pas pu être ajouté. Réessaie.");
  }
  revalidateCarnet();
  return ok(data);
}

export async function modifierContact(id: string, saisie: ContactSaisie): Promise<ActionResult<Contact>> {
  if (!estUuid(id)) return fail("Contact introuvable.");
  const propre = nettoyerContact(saisie);
  if (!propre.ok) return fail(propre.erreur);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("contacts")
    .update({ ...propre.valeur, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) {
    console.error("modifierContact:", error.message);
    return fail("Le contact n'a pas pu être enregistré. Réessaie.");
  }
  if (!data) return fail("Contact introuvable.");
  revalidateCarnet();
  return ok(data);
}

export async function supprimerContact(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Contact introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id);
  if (error) {
    console.error("supprimerContact:", error.message);
    return fail("Le contact n'a pas pu être supprimé. Réessaie.");
  }
  revalidateCarnet();
  return ok();
}

/**
 * Une phrase libre devient une fiche PROPOSÉE : rien n'est écrit ici, le
 * formulaire la reçoit pré-remplie et Vincent la valide avec « Ajouter ».
 */
export async function interpreterContact(texte: string): Promise<ActionResult<ContactSaisie>> {
  const phrase = typeof texte === "string" ? texte.trim() : "";
  if (!phrase) return fail("Écris le contact à ajouter.");
  if (phrase.length > LONGUEUR_MAX_PHRASE) return fail(`Phrase trop longue (${LONGUEUR_MAX_PHRASE} caractères au plus).`);
  if (limiteAtteinte(Date.now())) return fail("Trop de demandes, réessaie dans une minute.");

  // Les rôles existants ne sont qu'un confort pour garder la même orthographe :
  // une erreur de lecture n'empêche pas la saisie.
  const supabase = createAdminClient();
  const { data: roles } = await supabase.from("contacts").select("role").not("role", "is", null);
  const prompt = construirePromptContact(phrase, rolesConnus(roles ?? []));

  let detail = "";
  for (let essai = 1; essai <= MAX_ESSAIS_GEMINI; essai++) {
    const resultat = await appelerGemini({
      prompt,
      schema: SCHEMA_CONTACT,
      timeoutMs: TIMEOUT_GEMINI_MS,
      temperature: 0,
      etiquette: "carnet-adresses",
    });
    if (!resultat.ok) {
      if (resultat.code === "quota") return fail(MESSAGE_QUOTA_GEMINI);
      detail = resultat.detail;
      continue;
    }
    const fiche = lireReponseContact(resultat.brut);
    if (!fiche) return fail("Je n'ai pas trouvé de nom de contact dans cette phrase.");
    return ok(fiche);
  }
  // Le détail technique (fournisseur, clé absente…) reste dans les logs serveur.
  console.error(`[carnet-adresses] interprétation impossible : ${detail}`);
  return fail("Je n'ai pas pu lire cette phrase pour le moment. Réessaie plus tard, ou remplis la fiche à la main.");
}
