import { normalizeSearch } from "@/lib/normalize";
import type { Tables } from "@/lib/supabase/types";

// Carnet d'adresses : fonctions pures (nettoyage de la saisie, liens d'action,
// rôles proposés, filtre). Aucune lecture en base ici : voir
// src/app/actions/carnet-adresses.ts.

export type Contact = Tables<"contacts">;

/** Ce que saisit Vincent : tout en texte, vide si non renseigné. */
export type ContactSaisie = {
  nom: string;
  role: string;
  telephone: string;
  email: string;
  adresse: string;
  ville: string;
  note: string;
};

export const CONTACT_VIDE: ContactSaisie = { nom: "", role: "", telephone: "", email: "", adresse: "", ville: "", note: "" };

export const LONGUEURS_MAX = {
  nom: 120,
  role: 60,
  telephone: 30,
  email: 200,
  adresse: 300,
  ville: 100,
  note: 1000,
} as const satisfies Record<keyof ContactSaisie, number>;

/** Phrase libre ajoutée en un geste (« kiné Marie Durand 06 12 34 56 78 »). */
export const LONGUEUR_MAX_PHRASE = 400;

/** Ce qui est écrit en base : `null` pour tout champ vide. */
type ContactEnregistre = {
  nom: string;
  role: string | null;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  ville: string | null;
  note: string | null;
};

type Nettoyage = { ok: true; valeur: ContactEnregistre } | { ok: false; erreur: string };

// Chiffres, espaces, +, ., -, parenthèses ; au moins 4 chiffres.
const TELEPHONE = /^[+()\d\s.-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const espaces = (texte: string) => texte.replace(/\s+/g, " ").trim();

export function nettoyerContact(saisie: ContactSaisie): Nettoyage {
  const nom = espaces(saisie.nom);
  if (!nom) return { ok: false, erreur: "Le nom est requis." };
  if (nom.length > LONGUEURS_MAX.nom) return { ok: false, erreur: `Le nom est trop long (${LONGUEURS_MAX.nom} caractères au plus).` };

  const role = espaces(saisie.role);
  const telephone = espaces(saisie.telephone);
  const email = saisie.email.trim();
  const adresse = espaces(saisie.adresse);
  const ville = espaces(saisie.ville);
  const note = saisie.note.trim();

  if (role.length > LONGUEURS_MAX.role) return { ok: false, erreur: `Le rôle est trop long (${LONGUEURS_MAX.role} caractères au plus).` };
  if (telephone) {
    if (telephone.length > LONGUEURS_MAX.telephone || !TELEPHONE.test(telephone) || telephone.replace(/\D/g, "").length < 4) {
      return { ok: false, erreur: "Le numéro de téléphone n'est pas valide." };
    }
  }
  if (email && (email.length > LONGUEURS_MAX.email || !EMAIL.test(email))) {
    return { ok: false, erreur: "L'adresse e-mail n'est pas valide." };
  }
  if (adresse.length > LONGUEURS_MAX.adresse) return { ok: false, erreur: `L'adresse est trop longue (${LONGUEURS_MAX.adresse} caractères au plus).` };
  if (ville.length > LONGUEURS_MAX.ville) return { ok: false, erreur: `La ville est trop longue (${LONGUEURS_MAX.ville} caractères au plus).` };
  if (note.length > LONGUEURS_MAX.note) return { ok: false, erreur: `La note est trop longue (${LONGUEURS_MAX.note} caractères au plus).` };

  return {
    ok: true,
    valeur: {
      nom,
      role: role || null,
      telephone: telephone || null,
      email: email || null,
      adresse: adresse || null,
      ville: ville || null,
      note: note || null,
    },
  };
}

export function versSaisie(contact: Contact): ContactSaisie {
  return {
    nom: contact.nom,
    role: contact.role ?? "",
    telephone: contact.telephone ?? "",
    email: contact.email ?? "",
    adresse: contact.adresse ?? "",
    ville: contact.ville ?? "",
    note: contact.note ?? "",
  };
}

// --- Liens d'action -------------------------------------------------------------

/** `tel:` sans espaces ni ponctuation, le « + » international conservé. */
export function lienTel(telephone: string): string {
  return `tel:${telephone.replace(/[^\d+]/g, "")}`;
}

export function lienMail(email: string): string {
  return `mailto:${email.trim()}`;
}

/** Recherche Google Maps (ouvre l'app Plans/Maps sur mobile) ; `null` sans adresse ni ville. */
export function lienItineraire(contact: Pick<Contact, "adresse" | "ville">): string | null {
  const requete = [contact.adresse, contact.ville].filter(Boolean).join(", ");
  if (!requete) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(requete)}`;
}

// --- Rôles et filtre ------------------------------------------------------------

const cleRole = (role: string) => normalizeSearch(role);

/** Rôles déjà utilisés (casse et accents ignorés), du plus fréquent au moins fréquent, puis A→Z. */
export function rolesConnus(contacts: readonly Pick<Contact, "role">[]): string[] {
  const parCle = new Map<string, { libelle: string; nb: number }>();
  for (const { role } of contacts) {
    if (!role) continue;
    const cle = cleRole(role);
    const existant = parCle.get(cle);
    if (existant) existant.nb += 1;
    else parCle.set(cle, { libelle: role, nb: 1 });
  }
  return [...parCle.values()]
    .sort((a, b) => b.nb - a.nb || a.libelle.localeCompare(b.libelle, "fr"))
    .map((r) => r.libelle);
}

/**
 * Contacts dont le nom, le rôle, la ville ou la note contient la recherche, et
 * qui portent le rôle choisi (`role` vide = tous). Triés par nom.
 */
export function filtrerContacts(contacts: readonly Contact[], recherche: string, role: string): Contact[] {
  const q = normalizeSearch(recherche);
  const roleCle = role ? cleRole(role) : "";
  return contacts
    .filter((c) => {
      if (roleCle && cleRole(c.role ?? "") !== roleCle) return false;
      if (!q) return true;
      return normalizeSearch([c.nom, c.role, c.ville, c.note].filter(Boolean).join(" ")).includes(q);
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export type GroupeContacts = { role: string; contacts: Contact[] };

/** Regroupe par rôle (ordre alphabétique), « Sans rôle » en dernier. */
export function grouperParRole(contacts: readonly Contact[]): GroupeContacts[] {
  const parCle = new Map<string, GroupeContacts>();
  for (const c of contacts) {
    const libelle = c.role ?? "";
    const cle = cleRole(libelle);
    const groupe = parCle.get(cle);
    if (groupe) groupe.contacts.push(c);
    else parCle.set(cle, { role: libelle, contacts: [c] });
  }
  return [...parCle.values()].sort((a, b) => {
    if (!a.role) return 1;
    if (!b.role) return -1;
    return a.role.localeCompare(b.role, "fr");
  });
}
