// Saisie en langage naturel : fonctions pures. Le prompt, le schéma de réponse
// de Gemini et surtout la normalisation de sa réponse : Gemini ne décide de
// rien qui ne soit revérifié ici (liste existante, rappel autorisé, date et
// heure valides). Voir src/lib/saisie/interpreter.ts pour l'appel.

import { calculerHeureFin, DUREE_EVENEMENT_PAR_DEFAUT, HEURE_REGEX } from "@/lib/evenements/compute";
import { RAPPEL_MINUTES_VALEURS } from "@/lib/taches/compute";
import { normalizeSearch } from "@/lib/normalize";
import { shiftDate } from "@/lib/date/iso";
import { cleDoublon, decouperLibellesMultiples, LONGUEUR_MAX_LIBELLE_COURSE, PLAFOND_ARTICLES_COURSES } from "@/lib/courses/compute";
import { LONGUEURS_NOTE } from "@/lib/notes/saisie";

/**
 * Endroits où une capture peut être classée. En ajouter un : ici, dans
 * `DESTINATIONS` (lib/captures/destinations.ts) et dans `CLASSEURS`
 * (lib/captures/classer.ts) ; TypeScript signale ce qui manque.
 */
export const TYPES_DESTINATION = ["tache", "evenement", "note", "courses"] as const;
export type Destination = (typeof TYPES_DESTINATION)[number];
export type FrequenceSaisie = "quotidien" | "hebdomadaire" | "mensuel" | "annuel";
type OrigineRappel = "demande" | "defaut" | "arrondi";

export type ElementSaisie = {
  /** Clé React stable côté aperçu. */
  cle: string;
  type: Destination;
  titre: string;
  /** AAAA-MM-JJ, « » si non précisée. */
  date: string;
  /** HH:MM, « » si aucune. */
  heure: string;
  heureProposee: boolean;
  touteLaJournee: boolean;
  dureeMinutes: number | null;
  /** Tâches uniquement (les tags servent aussi aux notes). */
  listeId: string;
  listeDeduite: boolean;
  tagIds: string[];
  nouveauxTags: string[];
  sousTaches: string[];
  rappelMinutes: number | null;
  rappelOrigine: OrigineRappel | null;
  frequence: FrequenceSaisie | "";
  finRecurrence: string;
  /** Détails d'une tâche ou d'un événement ; contenu d'une note. */
  notes: string;
  /** Courses uniquement. */
  articles: string[];
};

type ListeRef = { id: string; nom: string };
type TagRef = { id: string; nom: string };

export type ContexteSaisie = {
  aujourdhui: string;
  heure: string;
  listes: ListeRef[];
  tags: TagRef[];
};

export const LONGUEUR_MAX_SAISIE = 600;
// Larges : ce qui dépasse serait perdu, alors que la phrase est limitée à 600 caractères.
const MAX_ELEMENTS = 30;
const MAX_SOUS_TACHES = 30;
const MAX_TAGS_NOUVEAUX = 3;
export const HEURE_PROPOSEE_PAR_DEFAUT = "09:00";
const FREQUENCES: readonly FrequenceSaisie[] = ["quotidien", "hebdomadaire", "mensuel", "annuel"];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const REGEX_DATE = /^\d{4}-\d{2}-\d{2}$/;

// --- Dates --------------------------------------------------------------------

function dateUtc(iso: string): Date {
  const [a, m, j] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j));
}

function dateValide(valeur: unknown): valeur is string {
  if (typeof valeur !== "string" || !REGEX_DATE.test(valeur)) return false;
  return dateUtc(valeur).toISOString().slice(0, 10) === valeur;
}

export function jourSemaine(iso: string): string {
  return JOURS[dateUtc(iso).getUTCDay()];
}

// --- Rappels ------------------------------------------------------------------

/** Valeur autorisée la plus proche ; à égalité, le délai le plus long. */
export function arrondirRappel(minutes: number): number {
  let meilleure: number = RAPPEL_MINUTES_VALEURS[0];
  for (const v of RAPPEL_MINUTES_VALEURS) {
    const ecart = Math.abs(v - minutes);
    const ecartMeilleure = Math.abs(meilleure - minutes);
    if (ecart < ecartMeilleure || (ecart === ecartMeilleure && v > meilleure)) meilleure = v;
  }
  return meilleure;
}

export function libelleRappel(minutes: number, touteLaJournee = false): string {
  if (minutes === 0) return "À l'heure";
  if (minutes === 1440) return touteLaJournee ? "La veille à 18 h" : "La veille";
  if (minutes === 60) return "1 h avant";
  return `${minutes} min avant`;
}

// --- Prompt et schéma ---------------------------------------------------------

export const SCHEMA_SAISIE = {
  type: "OBJECT",
  properties: {
    elements: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: [...TYPES_DESTINATION] },
          titre: { type: "STRING" },
          date: { type: "STRING" },
          heure: { type: "STRING" },
          heure_proposee: { type: "BOOLEAN" },
          toute_la_journee: { type: "BOOLEAN" },
          duree_minutes: { type: "INTEGER" },
          liste_id: { type: "STRING" },
          tags: { type: "ARRAY", items: { type: "STRING" } },
          nouveaux_tags: { type: "ARRAY", items: { type: "STRING" } },
          sous_taches: { type: "ARRAY", items: { type: "STRING" } },
          rappel_demande: { type: "BOOLEAN" },
          rappel_delai_minutes: { type: "INTEGER" },
          recurrence: { type: "STRING", enum: ["aucune", ...FREQUENCES] },
          recurrence_fin: { type: "STRING" },
          notes: { type: "STRING" },
          articles: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: [
          "type",
          "titre",
          "date",
          "heure",
          "heure_proposee",
          "toute_la_journee",
          "duree_minutes",
          "liste_id",
          "tags",
          "nouveaux_tags",
          "sous_taches",
          "rappel_demande",
          "rappel_delai_minutes",
          "recurrence",
          "recurrence_fin",
          "notes",
          "articles",
        ],
      },
    },
  },
  required: ["elements"],
};

export function construirePrompt(texte: string, ctx: ContexteSaisie): string {
  // Calendrier déjà calculé : un modèle « lite » se trompe sur « jeudi
  // prochain » ou « dans 10 jours » s'il doit faire l'arithmétique lui-même.
  const calendrier = Array.from({ length: 15 }, (_, i) => {
    const iso = shiftDate(ctx.aujourdhui, i);
    const repere = i === 0 ? " (aujourd'hui)" : i === 1 ? " (demain)" : i === 2 ? " (après-demain)" : "";
    return `- ${jourSemaine(iso)} ${iso}${repere}`;
  });
  const listes = ctx.listes.length ? ctx.listes.map((l) => `- ${l.id} | ${l.nom}`) : ["- (aucune)"];
  const tags = ctx.tags.length ? ctx.tags.map((t) => t.nom).join(", ") : "(aucun)";
  return [
    "Tu ranges une phrase en français, tapée vite, dans une application personnelle : tâches, événements, notes et liste de courses.",
    `Nous sommes le ${jourSemaine(ctx.aujourdhui)} ${ctx.aujourdhui}, il est ${ctx.heure} (heure de Paris).`,
    "Calendrier des prochains jours :",
    ...calendrier,
    "Listes de tâches existantes (id | nom) :",
    ...listes,
    `Tags existants : ${tags}`,
    "",
    "Règles :",
    "- Un élément par chose distincte. Toute la phrase doit se retrouver dans les éléments : n'oublie rien.",
    '- "evenement" : un rendez-vous, une réunion ou une activité à heure fixe.',
    '- "tache" : une action à faire (appeler, envoyer, réparer, acheter un objet précis comme un cadeau ou un meuble).',
    '- "courses" : des produits du quotidien à acheter (alimentation, hygiène, entretien). UN SEUL élément "courses" pour tous les produits de la phrase ; "articles" : un nom court par produit, avec sa quantité si elle est donnée, sans « acheter ». "articles" vaut [] pour les autres types.',
    '- "note" : une idée, une réflexion ou une information à garder, sans action claire. Dans le doute, choisis "note". "titre" : court résumé ; "notes" : le contenu, avec les mots de la phrase.',
    '- "date" : AAAA-MM-JJ d\'après le calendrier ci-dessus, ou "" si la phrase ne donne aucune date. Ne devine jamais une date.',
    '- "heure" : HH:MM (24 h). Si la phrase donne une heure, recopie-la et mets heure_proposee à false. Si elle n\'en donne pas mais qu\'il y a une date, choisis une heure plausible d\'après le sujet (appel ou démarche en milieu de matinée, sport en fin de journée, courses en fin d\'après-midi…) et mets heure_proposee à true. Sans date, mets "" et false.',
    '- toute_la_journee à true seulement pour une journée entière (anniversaire, jour férié, voyage) ; alors heure vaut "".',
    '- "duree_minutes" : durée annoncée en minutes, sinon 0.',
    '- "liste_id" : l\'id d\'UNE des listes ci-dessus qui correspond au sujet d\'une tâche, ou "" si aucune ne convient. N\'invente jamais d\'id. "" pour un événement.',
    '- "tags" : noms de tags existants qui correspondent. "nouveaux_tags" : uniquement les tags que la phrase écrit explicitement (#nom ou « tag nom »).',
    '- "sous_taches" : seulement si la phrase énumère des étapes d\'une même tâche ; sinon [].',
    '- rappel_demande à true seulement si la phrase demande un rappel (« rappelle-moi », « préviens-moi »…). rappel_delai_minutes : le délai demandé avant l\'heure, converti en minutes (2 h = 120, la veille = 1440), 0 si « à l\'heure » ou non précisé.',
    '- "recurrence" : aucune, quotidien, hebdomadaire, mensuel ou annuel (« tous les lundis » = hebdomadaire). "recurrence_fin" : AAAA-MM-JJ si une fin est donnée, sinon "".',
    '- "notes" (hors "note") : détail utile qui ne tient pas dans le titre, sinon "". Le titre est court, sans la date ni l\'heure.',
    "",
    `Phrase : """${texte}"""`,
  ].join("\n");
}

// --- Normalisation ------------------------------------------------------------

type Brut = Record<string, unknown>;

function texte(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function liste(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function entier(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0;
}

export function estDestination(v: unknown): v is Destination {
  return (TYPES_DESTINATION as readonly unknown[]).includes(v);
}

// « Acheter du lait » → « lait » : l'article seul, comme dans Courses.
const VERBE_ACHAT_RE = /^(?:acheter|racheter|prendre)\s+(?:(?:du|des|les?|la|de la)\s+|(?:de l|l|d)['’]\s*)?/i;

/** Articles sans doublon ni vide ; à défaut, ceux qu'on lit dans `repli`. */
function nettoyerArticles(bruts: string[], repli: string): string[] {
  const vus = new Set<string>();
  const garder = (libelles: string[]) =>
    libelles
      .map((l) => l.trim().replace(VERBE_ACHAT_RE, "").trim().slice(0, LONGUEUR_MAX_LIBELLE_COURSE))
      .filter((l) => {
        const cle = cleDoublon(l);
        if (!cle || vus.has(cle)) return false;
        vus.add(cle);
        return true;
      });
  const articles = garder(bruts);
  if (articles.length > 0) return articles.slice(0, PLAFOND_ARTICLES_COURSES);
  const decoupe = decouperLibellesMultiples(repli.replace(VERBE_ACHAT_RE, ""));
  return garder(decoupe.ok ? decoupe.libelles : [repli]);
}

/** « Général » si elle existe, sinon la première liste. */
export function listeParDefaut(listes: ListeRef[]): string {
  return (listes.find((l) => normalizeSearch(l.nom) === "general") ?? listes[0])?.id ?? "";
}

function normaliserElement(brut: Brut, index: number, ctx: ContexteSaisie): ElementSaisie | null {
  const type: Destination = estDestination(brut.type) ? brut.type : "tache";
  const articles = type === "courses" ? nettoyerArticles(liste(brut.articles), texte(brut.titre, 200)) : [];
  const titre = type === "courses" ? articles.join(", ").slice(0, 200) : texte(brut.titre, 200) || texte(brut.notes, 200);
  if (!titre) return null;
  const touteLaJournee = brut.toute_la_journee === true;

  const date = dateValide(brut.date) ? brut.date : "";
  let heure = typeof brut.heure === "string" && HEURE_REGEX.test(brut.heure.trim()) ? brut.heure.trim() : "";
  let heureProposee = brut.heure_proposee === true && heure !== "";

  if (touteLaJournee) {
    heure = "";
    heureProposee = false;
  } else if (type !== "evenement" && !date) {
    // Une heure sans date n'a pas de sens pour une tâche : pas de devinette.
    heure = "";
    heureProposee = false;
  } else if (date && !heure) {
    heure = HEURE_PROPOSEE_PAR_DEFAUT;
    heureProposee = true;
  }

  let dureeMinutes: number | null = null;
  const dureeBrute = entier(brut.duree_minutes);
  if (type === "evenement") {
    dureeMinutes = dureeBrute >= 1 && dureeBrute < 1440 ? dureeBrute : DUREE_EVENEMENT_PAR_DEFAUT;
    if (!touteLaJournee && heure) {
      const candidates = [dureeMinutes, 60, 30, 15];
      const ok = candidates.find((d) => calculerHeureFin(heure, d) !== null);
      if (ok === undefined) {
        heure = "23:00";
        dureeMinutes = 30;
      } else {
        dureeMinutes = ok;
      }
    }
  } else if (dureeBrute >= 1 && dureeBrute <= 1440) {
    dureeMinutes = dureeBrute;
  }

  let listeId = "";
  let listeDeduite = false;
  let tagIds: string[] = [];
  let nouveauxTags: string[] = [];
  let sousTaches: string[] = [];
  if (type !== "evenement") {
    const idListe = texte(brut.liste_id, 80);
    if (ctx.listes.some((l) => l.id === idListe)) {
      listeId = idListe;
      listeDeduite = true;
    } else {
      listeId = listeParDefaut(ctx.listes);
    }

    const parNom = new Map(ctx.tags.map((t) => [normalizeSearch(t.nom), t.id]));
    const ids = new Set<string>();
    const nouveaux = new Set<string>();
    for (const nom of liste(brut.tags)) {
      const id = parNom.get(normalizeSearch(nom));
      if (id) ids.add(id);
    }
    for (const nomBrut of liste(brut.nouveaux_tags)) {
      const nom = nomBrut.replace(/[,#]/g, "").trim().slice(0, 40);
      if (!nom) continue;
      const id = parNom.get(normalizeSearch(nom));
      if (id) ids.add(id);
      else if (nouveaux.size < MAX_TAGS_NOUVEAUX) nouveaux.add(nom);
    }
    tagIds = [...ids];
    nouveauxTags = [...nouveaux];
    sousTaches = liste(brut.sous_taches)
      .map((s) => s.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, MAX_SOUS_TACHES);
  }

  let rappelMinutes: number | null = null;
  let rappelOrigine: OrigineRappel | null = null;
  const demande = brut.rappel_demande === true;
  const delai = Math.max(0, entier(brut.rappel_delai_minutes));
  if (touteLaJournee) {
    // Journée entière : seule « la veille » existe, et jamais par défaut.
    if (demande) {
      rappelMinutes = 1440;
      rappelOrigine = delai === 1440 ? "demande" : "arrondi";
    }
  } else if (heure) {
    if (demande) {
      rappelMinutes = arrondirRappel(delai);
      rappelOrigine = rappelMinutes === delai ? "demande" : "arrondi";
    } else {
      rappelMinutes = 0;
      rappelOrigine = "defaut";
    }
  }

  const frequence = FREQUENCES.find((f) => f === brut.recurrence) ?? "";
  const fin = dateValide(brut.recurrence_fin) ? brut.recurrence_fin : "";
  const finRecurrence = frequence && fin && (!date || fin >= date) ? fin : "";

  return {
    cle: `saisie-${index}`,
    type,
    titre,
    date,
    heure,
    heureProposee,
    touteLaJournee,
    dureeMinutes,
    listeId,
    listeDeduite,
    tagIds,
    nouveauxTags,
    sousTaches,
    rappelMinutes,
    rappelOrigine,
    frequence,
    finRecurrence,
    notes: texte(brut.notes, 1000),
    articles,
  };
}

/** `null` si la réponse n'a pas la forme attendue ; sinon les éléments exploitables (peut être vide). */
export function normaliserReponse(brut: unknown, ctx: ContexteSaisie): ElementSaisie[] | null {
  const elements = (brut as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) return null;
  return elements
    .slice(0, MAX_ELEMENTS)
    .map((e, i) => (e && typeof e === "object" ? normaliserElement(e as Brut, i, ctx) : null))
    .filter((e): e is ElementSaisie => e !== null);
}

// --- Validation et conversion avant création ---------------------------------

/** Titre court tiré d'un texte libre : première ligne, coupée sur un mot. */
function titreDepuis(source: string): string {
  const ligne = source.trim().split("\n")[0].trim();
  if (ligne.length <= 60) return ligne;
  const coupe = ligne.slice(0, 60);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 20 ? coupe.slice(0, espace) : coupe).trim()}…`;
}

/** Élément sans l'aide de Gemini : une note qui reprend le texte tel quel. */
export function elementManuel(source: string): ElementSaisie {
  return {
    cle: "manuel",
    type: "note",
    titre: titreDepuis(source),
    date: "",
    heure: "",
    heureProposee: false,
    touteLaJournee: false,
    dureeMinutes: null,
    listeId: "",
    listeDeduite: false,
    tagIds: [],
    nouveauxTags: [],
    sousTaches: [],
    rappelMinutes: null,
    rappelOrigine: null,
    frequence: "",
    finRecurrence: "",
    notes: source.trim(),
    articles: [],
  };
}

/**
 * Change la destination d'un élément en gardant ce qui a déjà été saisi.
 * `source` : le texte que l'élément représente (contenu proposé d'une note).
 */
export function changerDestination(e: ElementSaisie, type: Destination, source: string): ElementSaisie {
  if (type === e.type) return e;
  const suivant = { ...e, type };
  // On quitte Courses : les articles, peut-être corrigés, deviennent le titre.
  if (e.type === "courses" && e.articles.length > 0) suivant.titre = e.articles.join(", ").slice(0, 200);
  // Le contenu d'une note ne fait que répéter le titre d'une tâche : on l'enlève
  // s'il n'a pas été complété, et il revient si on repasse en note.
  if (e.type === "note" && e.notes.trim() === source.trim()) {
    suivant.notes = "";
    // Titre abrégé (« … ») : le texte entier reste dans les détails.
    if (e.titre.trim().endsWith("…")) suivant.notes = e.notes;
  }
  if (type === "note" && !suivant.notes.trim()) suivant.notes = source.trim() || suivant.titre;
  if (type === "courses") suivant.articles = nettoyerArticles([], suivant.titre);
  if (type === "evenement") suivant.dureeMinutes = e.dureeMinutes ?? DUREE_EVENEMENT_PAR_DEFAUT;
  return suivant;
}

const NOTES_MAX = LONGUEURS_NOTE.contenu;

/**
 * Relit un élément venu du navigateur ou du jsonb de la base : types vérifiés,
 * champs absents (élément enregistré par une version plus ancienne) remplis.
 * `null` si la destination est inconnue.
 */
export function lireElement(v: unknown): ElementSaisie | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Brut;
  if (!estDestination(b.type)) return null;
  const chaine = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  const duree = entier(b.dureeMinutes);
  const origines: readonly OrigineRappel[] = ["demande", "defaut", "arrondi"];
  return {
    cle: chaine(b.cle, 80),
    type: b.type,
    titre: chaine(b.titre, 200),
    date: dateValide(b.date) ? b.date : "",
    heure: typeof b.heure === "string" && HEURE_REGEX.test(b.heure) ? b.heure : "",
    heureProposee: b.heureProposee === true,
    touteLaJournee: b.touteLaJournee === true,
    dureeMinutes: duree >= 1 && duree <= 1440 ? duree : null,
    listeId: chaine(b.listeId, 80),
    listeDeduite: b.listeDeduite === true,
    tagIds: liste(b.tagIds).slice(0, 50),
    nouveauxTags: liste(b.nouveauxTags).map((t) => t.slice(0, 40)).slice(0, MAX_TAGS_NOUVEAUX),
    sousTaches: liste(b.sousTaches).map((t) => t.trim().slice(0, 200)).filter(Boolean).slice(0, MAX_SOUS_TACHES),
    rappelMinutes: (RAPPEL_MINUTES_VALEURS as readonly unknown[]).includes(b.rappelMinutes) ? (b.rappelMinutes as number) : null,
    rappelOrigine: origines.find((o) => o === b.rappelOrigine) ?? null,
    frequence: FREQUENCES.find((f) => f === b.frequence) ?? "",
    finRecurrence: dateValide(b.finRecurrence) ? b.finRecurrence : "",
    notes: chaine(b.notes, NOTES_MAX),
    articles: liste(b.articles).map((a) => a.trim()).filter(Boolean),
  };
}

/** Message d'erreur du premier champ requis manquant, ou `null`. */
export function erreurElement(e: ElementSaisie): string | null {
  if (e.type === "courses") {
    if (e.articles.length === 0) return "Écris au moins un article.";
    const decoupe = decouperLibellesMultiples(e.articles.join("\n"));
    return decoupe.ok ? null : decoupe.erreur;
  }
  if (!e.titre.trim()) return "Le titre est requis.";
  if (e.type === "note") return e.notes.trim() ? null : "Le contenu est requis.";
  if (e.type === "evenement") {
    if (!e.date) return "La date est requise pour un événement.";
    if (!e.touteLaJournee && !e.heure) return "L'heure est requise pour un événement.";
  } else if (!e.listeId) {
    return "Aucune liste de tâches disponible.";
  }
  if (e.frequence && e.finRecurrence && e.date && e.finRecurrence < e.date) {
    return "La répétition doit se terminer après la date.";
  }
  return null;
}

/** Champs du formulaire attendus par `createTache`. */
export function formDataTache(e: ElementSaisie): FormData {
  const f = new FormData();
  f.set("titre", e.titre.trim());
  f.set("liste_id", e.listeId);
  if (e.date) f.set("echeance", e.date);
  if (e.touteLaJournee) f.set("toute_la_journee", "on");
  // Une heure sans date n'a pas de sens pour une tâche (date effacée dans l'aperçu).
  else if (e.heure && e.date) f.set("heure", e.heure);
  if (e.dureeMinutes) f.set("duree_minutes", String(e.dureeMinutes));
  if (e.rappelMinutes !== null) f.set("rappel_minutes", String(e.rappelMinutes));
  if (e.frequence) {
    f.set("recurrence_frequence", e.frequence);
    if (e.finRecurrence) f.set("recurrence_fin", e.finRecurrence);
  }
  if (e.notes) f.set("notes", e.notes);
  for (const id of e.tagIds) f.append("tag_ids", id);
  if (e.nouveauxTags.length) f.set("nouveaux_tags", e.nouveauxTags.join(","));
  return f;
}

/** Champs du formulaire attendus par `createNote`. */
export function formDataNote(e: ElementSaisie): FormData {
  const f = new FormData();
  f.set("type", "texte");
  f.set("titre", e.titre.trim());
  f.set("contenu", e.notes);
  for (const id of e.tagIds) f.append("tag_ids", id);
  if (e.nouveauxTags.length) f.set("nouveaux_tags", e.nouveauxTags.join(","));
  return f;
}

/** Entrée de `createEvenement`. */
export function inputEvenement(e: ElementSaisie) {
  return {
    titre: e.titre.trim(),
    date: e.date,
    heure: e.heure,
    dureeMinutes: e.dureeMinutes ?? DUREE_EVENEMENT_PAR_DEFAUT,
    notes: e.notes || null,
    toute_la_journee: e.touteLaJournee,
    rappelMinutes: e.rappelMinutes,
    recurrenceFrequence: e.frequence || null,
    recurrenceFin: e.frequence ? e.finRecurrence || null : null,
  };
}
