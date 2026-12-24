import { TEXTE_LONG_MAX, erreurLongueur, premiereErreur } from "@/lib/validation";
import type { Enums } from "@/lib/supabase/types";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { estUuid } from "@/lib/uuid";
import { RAPPEL_MINUTES_VALEURS, parseDureeMinutes } from "@/lib/taches/compute";

// `id` : renseigné par createTache en cas de succès (id de la tâche créée,
// pour que l'UI puisse la mettre en évidence) ; absent pour updateTache et
// pour tout état d'erreur.
// `avertissement` : la tâche a bien été créée (`error` est null) mais une
// étape secondaire (tags, images) a échoué ; à afficher à l'utilisateur sans
// le laisser recréer la tâche.
export type TacheFormState = { error: string | null; id?: string; avertissement?: string };

const PRIORITES: readonly Enums<"priorite_tache">[] = ["aucune", "basse", "moyenne", "haute"];
const FREQUENCES: readonly Enums<"frequence_recurrence">[] = [
  "quotidien",
  "hebdomadaire",
  "mensuel",
  "annuel",
];

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

type TacheInput = {
  titre: string;
  echeance: string | null;
  heure: string | null;
  heure_fin: string | null;
  liste_id: string;
  notes: string | null;
  priorite: Enums<"priorite_tache">;
  programme_jour: boolean;
  recurrence_frequence: Enums<"frequence_recurrence"> | null;
  recurrence_fin: string | null;
  toute_la_journee: boolean;
  rappel_minutes: number | null;
};

// `duree` est séparée de `value` : la colonne `duree_minutes` n'est envoyée
// que si elle change réellement (voir `champDuree`), pour qu'une base sans la
// migration continue d'accepter toutes les autres écritures.
export type DureeSaisie = { valeur: number | null; initiale: boolean };

export type ParseResult =
  | { ok: true; value: TacheInput; duree: DureeSaisie }
  | { ok: false; error: string };

export function champDuree({ valeur, initiale }: DureeSaisie): { duree_minutes?: number | null } {
  return valeur !== null || initiale ? { duree_minutes: valeur } : {};
}

export function parseTacheInput(formData: FormData): ParseResult {
  const titre = String(formData.get("titre") ?? "").trim();
  const echeance = String(formData.get("echeance") ?? "").trim();
  const heure = String(formData.get("heure") ?? "").trim();
  const heure_fin = String(formData.get("heure_fin") ?? "").trim();
  const liste_id = String(formData.get("liste_id") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const priorite = String(formData.get("priorite") ?? "aucune");
  const programme_jour = formData.get("programme_jour") === "on";
  const recurrence_frequence = String(formData.get("recurrence_frequence") ?? "").trim();
  const recurrence_fin = String(formData.get("recurrence_fin") ?? "").trim();
  const toute_la_journee = formData.get("toute_la_journee") === "on";
  const rappel_minutes_brut = String(formData.get("rappel_minutes") ?? "").trim();
  const dureeBrute = String(formData.get("duree_minutes") ?? "").trim();
  const duree_minutes = parseDureeMinutes(dureeBrute);

  if (!titre) return { ok: false, error: "Le titre est requis." };
  const tropLong = premiereErreur(erreurLongueur(titre, "Le titre"), erreurLongueur(notes, "Les notes", TEXTE_LONG_MAX));
  if (tropLong) return { ok: false, error: tropLong };
  if (!liste_id) return { ok: false, error: "La liste est requise." };
  if (!estUuid(liste_id)) return { ok: false, error: "Liste introuvable." };
  if (echeance && !DATE_REGEX.test(echeance)) return { ok: false, error: "Date d'échéance invalide." };
  if (recurrence_fin && !DATE_REGEX.test(recurrence_fin)) {
    return { ok: false, error: "Date de fin de récurrence invalide." };
  }
  if (heure && !HEURE_REGEX.test(heure)) {
    return { ok: false, error: "Heure invalide (format HH:MM)." };
  }
  if (heure_fin && !HEURE_REGEX.test(heure_fin)) {
    return { ok: false, error: "Heure de fin invalide (format HH:MM)." };
  }
  if (heure && heure_fin && heure_fin <= heure) {
    return { ok: false, error: "L'heure de fin doit être après l'heure de début." };
  }
  if (dureeBrute && duree_minutes === null) {
    return { ok: false, error: "Durée invalide (entre 1 minute et 24 h)." };
  }
  if (!PRIORITES.includes(priorite as Enums<"priorite_tache">)) {
    return { ok: false, error: "Priorité invalide." };
  }
  if (recurrence_frequence && !FREQUENCES.includes(recurrence_frequence as Enums<"frequence_recurrence">)) {
    return { ok: false, error: "Fréquence de récurrence invalide." };
  }

  if (recurrence_frequence && recurrence_fin && echeance && recurrence_fin < echeance) {
    return { ok: false, error: "La fin de la récurrence doit être après l'échéance." };
  }

  const frequence = recurrence_frequence
    ? (recurrence_frequence as Enums<"frequence_recurrence">)
    : null;

  // Un rappel n'a de sens qu'avec une heure précise (ou, pour une tâche
  // toute la journée, avec la valeur 1440 ancrée sur 18h la veille) : toute
  // autre valeur (y compris vide) est silencieusement ramenée à null,
  // plutôt que rejetée comme une erreur de formulaire.
  const rappel_minutes_parse = Number(rappel_minutes_brut);
  const rappel_minutes_valide =
    rappel_minutes_brut &&
    RAPPEL_MINUTES_VALEURS.includes(rappel_minutes_parse as (typeof RAPPEL_MINUTES_VALEURS)[number])
      ? rappel_minutes_parse
      : null;
  // Toute la journée : seule 1440 (la veille) a un sens sans heure précise —
  // jamais de défaut automatique, Vincent la sélectionne manuellement.
  // Avec heure précise : rappel n'a de sens que si heure est renseignée,
  // même si le client envoyait une valeur (défensif, la même règle que
  // toute_la_journee ci-dessous pour heure/heure_fin).
  const rappel_minutes = toute_la_journee
    ? rappel_minutes_valide === 1440
      ? 1440
      : null
    : heure
      ? rappel_minutes_valide
      : null;

  return {
    ok: true,
    duree: {
      valeur: duree_minutes,
      initiale: String(formData.get("duree_initiale") ?? "").trim() !== "",
    },
    value: {
      titre,
      // "Toute la journée" et une heure précise sont mutuellement
      // exclusives : le serveur force heure/rappel_minutes à null plutôt que
      // de faire confiance au client, qui masque déjà ces champs.
      // Une tâche "du jour" sans échéance n'aurait jamais de date à laquelle
      // le cron de suppression pourrait s'appliquer : le serveur force donc
      // l'échéance à aujourd'hui plutôt que de faire confiance au client.
      // De même, une heure sans date ne s'afficherait nulle part et son rappel
      // ne partirait jamais.
      echeance: echeance || (programme_jour || (heure && !toute_la_journee) ? aujourdhuiISO() : null),
      heure: toute_la_journee ? null : heure || null,
      heure_fin: toute_la_journee ? null : heure_fin || null,
      liste_id,
      notes: notes || null,
      priorite: priorite as Enums<"priorite_tache">,
      programme_jour,
      recurrence_frequence: frequence,
      // La date de fin de récurrence n'a de sens qu'accompagnée d'une
      // fréquence : silencieusement ignorée sinon.
      recurrence_fin: frequence && recurrence_fin ? recurrence_fin : null,
      toute_la_journee,
      rappel_minutes,
    },
  };
}

/** Nom de tag saisi : sans espaces autour ni « # » (ajouté à l'affichage). */
export function nettoyerNomTag(brut: string): string {
  return brut.trim().replace(/^#+\s*/, "");
}

/** Clé de comparaison de deux noms de tags : « Urgent » et « urgent » sont le même. */
export function cleNomTag(nom: string): string {
  return nettoyerNomTag(nom).normalize("NFC").toLocaleLowerCase("fr-FR");
}

export function parseTagFields(formData: FormData): { tagIds: string[]; nouveauxNoms: string[] } {
  const tagIds = formData.getAll("tag_ids").map(String).filter(Boolean);
  const nouveauxNoms = [
    ...new Set(
      String(formData.get("nouveaux_tags") ?? "")
        .split(",")
        .map(nettoyerNomTag)
        .filter(Boolean)
    ),
  ];
  return { tagIds, nouveauxNoms };
}
