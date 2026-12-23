// Faux Supabase (PostgREST) pour le rig instant() local — voir instant-nav.rig.md.
//
// Le sandbox cloud bloque l'accès sortant à Supabase : ce serveur répond à la
// place de https://vsmtkopkqasrdnjceegp.supabase.co pendant `next build` et
// `next start` (variable E2E_SUPABASE_URL lue par next.config.ts). Il ne sert
// qu'à rendre les pages avec des données plausibles et une latence réseau
// réaliste, pour que le streaming derrière les <Suspense> soit observable.
// Il applique les filtres PostgREST usuels (eq, gte, lt, in, or, order…) et
// les écritures (insert, upsert, update, delete), pour que le préchargement
// d'un jour ou d'un mois porte sur de vraies données et que les tests de
// mutation relisent l'état modifié.
//
// Usage : node e2e/mock-supabase.mjs  (port MOCK_SUPABASE_PORT, défaut 54321)

import http from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { CASCADES_SPORT, fixturesSport } from "./sport-fixtures.mjs";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54321);
const LATENCY_MS = Number(process.env.MOCK_SUPABASE_LATENCY_MS ?? 400);
const MAX_LIGNES = 1000;

const fixtures = {
  // Même contenu que la ligne réelle (vérifié via Supabase MCP le 2026-09-24) :
  // barre du bas personnalisée, différente de DEFAULT_MODULES_BARRE_BASSE.
  preferences_navigation: [
    {
      id: 1,
      ordre_grille_plus: ["/", "/agenda", "/taches", "/courses", "/collection", "/objectifs", "/notes", "/nutrition", "/habitudes", "/reglages"],
      modules_barre_basse: ["/", "/agenda", "/taches", "/notes"],
      updated_at: "2026-09-05T06:53:58.575119+00:00",
    },
  ],
  reglages_nettoyage: [
    {
      id: 1,
      actif: true,
      delai_jours: 30,
      derniere_execution: null,
      updated_at: "2026-09-11T00:00:00+00:00",
    },
  ],
  // Page Réglages : sans cette ligne, `getReglagesBriefing` échoue et la page
  // affiche l'écran d'erreur (donc ni titre ni contenu à auditer).
  reglages_briefing: [
    {
      id: 1,
      actif: false,
      heure: "08:00",
      dernier_envoi: null,
      revue_actif: false,
      revue_jour: 0,
      revue_heure: "18:00",
      revue_dernier_envoi: null,
      // Colonnes NOT NULL ajoutées depuis (rappel de saisie, vidage, alerte kcal ;
      // voir src/lib/supabase/types.ts) : sans elles, les lignes de réglages
      // plantaient côté client, invisible tant que la page n'était rendue qu'en JS.
      rappel_saisie_actif: false,
      rappel_saisie_heure: "20:00:00",
      rappel_saisie_dernier_envoi: null,
      alerte_kcal_actif: false,
      alerte_kcal_dernier_envoi: null,
      vidage_actif: false,
      vidage_heure: "21:00:00",
      vidage_dernier_envoi: null,
      updated_at: "2026-10-02T00:00:00+00:00",
    },
  ],
  reglages_saisie_ia: [
    {
      id: 1,
      liste_taches_id: null,
      updated_at: "2026-10-02T00:00:00+00:00",
    },
  ],
};

// Module Pharmacie : un cours minimal (2 matières, 3 chapitres, 4 notions) et
// des cartes dont deux sont échues, pour rendre l'accueil, un chapitre et la
// révision avec des données plausibles.
fixtures.pharma_matieres = [
  { id: "00000000-0000-4000-8000-0000000000a1", nom: "Pharmacologie", ordre: 0, created_at: "2026-09-20T08:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000a2", nom: "Conseil officinal", ordre: 1, created_at: "2026-09-21T08:00:00+00:00" },
];
fixtures.pharma_chapitres = [
  { id: "00000000-0000-4000-8000-0000000000b1", matiere_id: "00000000-0000-4000-8000-0000000000a1", nom: "Antihypertenseurs", ordre: 0, created_at: "2026-09-20T08:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000b2", matiere_id: "00000000-0000-4000-8000-0000000000a1", nom: "Antibiotiques", ordre: 1, created_at: "2026-09-22T08:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000b3", matiere_id: "00000000-0000-4000-8000-0000000000a2", nom: "Douleur et fièvre", ordre: 0, created_at: "2026-09-21T08:00:00+00:00" },
];
fixtures.pharma_notions = [
  { id: "00000000-0000-4000-8000-0000000000c1", chapitre_id: "00000000-0000-4000-8000-0000000000b1", titre: "IEC : mécanisme", contenu: "Glycémie à jeun (adulte) :\n[bleu] Hypoglycémie : < 0,70 g/L\n[vert] Normale : 0,70 à 1,10 g/L\n[orange] Prédiabète : 1,10 à 1,25 g/L\n[rouge] Diabète : ≥ 1,26 g/L confirmée sur deux prélèvements", tags: ["iec", "hypertension"], ordre: 0, created_at: "2026-09-20T08:00:00+00:00", updated_at: "2026-09-20T08:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000c2", chapitre_id: "00000000-0000-4000-8000-0000000000b1", titre: "IEC : toux sèche", contenu: "Effet indésirable fréquent des IEC : une toux sèche, liée à l'accumulation de bradykinine.", tags: ["iec", "effet indésirable"], ordre: 1, created_at: "2026-09-20T09:00:00+00:00", updated_at: "2026-09-20T09:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000c3", chapitre_id: "00000000-0000-4000-8000-0000000000b2", titre: "Amoxicilline", contenu: "Antibiotique de la famille des pénicillines, actif sur de nombreuses bactéries à Gram positif.", tags: ["antibiotique", "pénicilline"], ordre: 0, created_at: "2026-09-22T08:00:00+00:00", updated_at: "2026-09-22T08:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000c4", chapitre_id: "00000000-0000-4000-8000-0000000000b3", titre: "Paracétamol : dose max", contenu: "Ne pas dépasser 3 g par jour chez l'adulte sans avis médical.", tags: ["paracétamol", "posologie"], ordre: 0, created_at: "2026-09-21T08:00:00+00:00", updated_at: "2026-09-21T08:00:00+00:00" },
];
fixtures.pharma_cartes = [
  { id: "00000000-0000-4000-8000-0000000000d1", notion_id: "00000000-0000-4000-8000-0000000000c1", question: "Quel est le mécanisme d'action des IEC ?", reponse: "[vert] Normale : 0,70 à 1,10 g/L\n[rouge] Diabète : ≥ 1,26 g/L", echeance: "2026-09-25T00:00:00+00:00", intervalle_jours: 3, facilite: 2.5, repetitions: 2, dernier_passage: "2026-09-22T00:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000d2", notion_id: "00000000-0000-4000-8000-0000000000c2", question: "Quel effet indésirable fréquent pour les IEC ?", reponse: "Une toux sèche (bradykinine).", echeance: "2026-09-26T00:00:00+00:00", intervalle_jours: 1, facilite: 2.5, repetitions: 1, dernier_passage: "2026-09-25T00:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000d3", notion_id: "00000000-0000-4000-8000-0000000000c3", question: "Amoxicilline : à quelle famille appartient-elle ?", reponse: "Les pénicillines.", echeance: "2030-01-01T00:00:00+00:00", intervalle_jours: 20, facilite: 2.6, repetitions: 4, dernier_passage: "2026-09-25T00:00:00+00:00" },
  { id: "00000000-0000-4000-8000-0000000000d4", notion_id: "00000000-0000-4000-8000-0000000000c4", question: "Dose maximale de paracétamol par jour chez l'adulte ?", reponse: "3 g sans avis médical.", echeance: "2030-01-01T00:00:00+00:00", intervalle_jours: 9, facilite: 2.5, repetitions: 3, dernier_passage: "2026-09-25T00:00:00+00:00" },
];

// Module Officine : parties jouées par le vrai moteur (voir gen-officine-fixtures.ts).
// Le fichier JSON est facultatif : sans lui, le module officine reste vide.
const officineJson = new URL("./officine-fixtures.json", import.meta.url);
if (existsSync(officineJson)) Object.assign(fixtures, JSON.parse(readFileSync(officineJson, "utf8")));

// Une tâche due aujourd'hui (date de Paris, comme aujourdhuiISO côté serveur) pour
// vérifier que la cocher depuis le Dashboard met à jour /taches (parité des
// mutations optimistes TanStack Query, e2e/parite.spec.ts).
const LISTE_ID = "00000000-0000-4000-8000-000000000001";
fixtures.listes_taches = [
  { id: LISTE_ID, nom: "Perso", couleur: null, ordre: 0, created_at: "2026-09-01T00:00:00+00:00", updated_at: "2026-09-01T00:00:00+00:00" },
];
fixtures.taches = [
  {
    id: "00000000-0000-4000-8000-000000000002",
    titre: "Tâche e2e du jour",
    echeance: "__TODAY__",
    fait: false,
    heure: null,
    heure_fin: null,
    liste_id: LISTE_ID,
    notes: null,
    ordre: 0,
    priorite: "aucune",
    programme_jour: false,
    rappel_envoye_le: null,
    rappel_minutes: null,
    recurrence_fin: null,
    recurrence_frequence: null,
    termine_le: null,
    toute_la_journee: false,
    created_at: "2026-09-01T00:00:00+00:00",
    updated_at: "2026-09-01T00:00:00+00:00",
    liste: { id: LISTE_ID, nom: "Perso", couleur: null },
    sous_taches: [],
    taches_tags: [],
    tache_images: [],
  },
];

// Un événement léger aujourd'hui (écran « Aujourd'hui », e2e/aujourdhui.spec.ts).
fixtures.evenements = [
  {
    id: "00000000-0000-4000-8000-0000000000e1",
    titre: "Rendez-vous e2e",
    date: "__TODAY__",
    heure: "09:00:00",
    heure_fin: "10:00:00",
    notes: null,
    created_at: "2026-09-01T00:00:00+00:00",
    updated_at: "2026-09-01T00:00:00+00:00",
  },
];

// ---------------------------------------------------------------------------
// Données réalistes pour le Journal et les Recettes (préchargement
// de données : un préchargement de listes vides ne prouverait rien).
// Dates relatives au jour du test (Paris, comme todayISO()/aujourdhuiISO() côté
// serveur) : "__DAY(-1)__" = veille, "__MONTH(-2)__" = "YYYY-MM" il y a deux
// mois. Remplacées à chaque lecture par withToday().
// ---------------------------------------------------------------------------
const ts = "2026-09-01T00:00:00+00:00";
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ALIMENTS = {
  pain: { id: uuid(101), nom: "Pain de mie", unite: "piece", poids_unite_g: 25, kcal_100g: 265, proteines_100g: 8.5, glucides_100g: 49, lipides_100g: 3.5 },
  poulet: { id: uuid(102), nom: "Blanc de poulet", unite: "g", poids_unite_g: null, kcal_100g: 110, proteines_100g: 23, glucides_100g: 0, lipides_100g: 1.8 },
  riz: { id: uuid(103), nom: "Riz basmati cuit", unite: "g", poids_unite_g: null, kcal_100g: 130, proteines_100g: 2.7, glucides_100g: 28, lipides_100g: 0.3 },
  skyr: { id: uuid(104), nom: "Skyr nature", unite: "g", poids_unite_g: null, kcal_100g: 63, proteines_100g: 11, glucides_100g: 4, lipides_100g: 0.2 },
  lait: { id: uuid(105), nom: "Lait demi-écrémé", unite: "ml", poids_unite_g: null, kcal_100g: 46, proteines_100g: 3.2, glucides_100g: 4.8, lipides_100g: 1.6 },
};
fixtures.aliments = Object.values(ALIMENTS).map((a) => ({
  categorie: null, fibres_100g: null, sel_100g: null, sucres_100g: null, acides_gras_satures_100g: null, created_at: ts, updated_at: ts, ...a,
}));

const RECETTE_BOLO = uuid(201);
const RECETTE_HF = uuid(202);
const recetteBase = {
  description: null, temps_prepa_min: 30, ustensiles: null, source: "manuel", created_at: ts, updated_at: ts,
  kcal_100g: null, proteines_100g: null, glucides_100g: null, lipides_100g: null, fibres_100g: null, sucres_100g: null, satures_100g: null, sel_100g: null,
  kcal_portion: null, proteines_portion: null, glucides_portion: null, lipides_portion: null, fibres_portion: null, sucres_portion: null, satures_portion: null, sel_portion: null,
};
fixtures.recettes = [
  { ...recetteBase, id: RECETTE_BOLO, nom: "Poulet riz meal prep", portions: 4 },
  {
    ...recetteBase, id: RECETTE_HF, nom: "Curry de légumes HelloFresh", portions: 2, source: "hellofresh", temps_prepa_min: 25,
    ustensiles: ["Poêle", "Casserole"], kcal_portion: 640, proteines_portion: 18, glucides_portion: 82, lipides_portion: 24,
  },
];
fixtures.recette_ingredients = [
  { id: uuid(301), recette_id: RECETTE_BOLO, aliment_id: ALIMENTS.poulet.id, quantite: 600, unite: "g" },
  { id: uuid(302), recette_id: RECETTE_BOLO, aliment_id: ALIMENTS.riz.id, quantite: 800, unite: "g" },
];
fixtures.recette_ingredients_libres = [
  { id: uuid(311), recette_id: RECETTE_HF, nom: "Lait de coco", quantite: "200 ml", ordre: 0, created_at: ts },
  { id: uuid(312), recette_id: RECETTE_HF, nom: "Pâte de curry", quantite: "1 sachet", ordre: 1, created_at: ts },
];
fixtures.recette_etapes = [
  { id: uuid(321), recette_id: RECETTE_HF, ordre: 0, titre: "Préparer", consigne: "Émincer les légumes.", astuce: null, created_at: ts, updated_at: ts },
  { id: uuid(322), recette_id: RECETTE_HF, ordre: 1, titre: "Cuire", consigne: "Faire revenir puis ajouter le lait de coco.", astuce: null, created_at: ts, updated_at: ts },
];

fixtures.objectifs_nutritionnels = [
  { id: uuid(401), jour_type: "repos", kcal_cible: 2100, proteines_cible_g: 130, glucides_cible_g: 220, lipides_cible_g: 70, created_at: ts, updated_at: ts },
  { id: uuid(402), jour_type: "entrainement", kcal_cible: 2500, proteines_cible_g: 150, glucides_cible_g: 290, lipides_cible_g: 75, created_at: ts, updated_at: ts },
];

const repas = (n, date, moment, alimentOuRecette, quantite) => ({
  id: uuid(500 + n), date, moment, quantite, created_at: ts,
  aliment_id: alimentOuRecette.startsWith("R") ? null : ALIMENTS[alimentOuRecette].id,
  recette_id: alimentOuRecette === "R-bolo" ? RECETTE_BOLO : alimentOuRecette === "R-hf" ? RECETTE_HF : null,
});
fixtures.journal_repas = [
  repas(1, "__TODAY__", "petit_dej", "pain", 50),
  repas(2, "__TODAY__", "petit_dej", "skyr", 150),
  repas(3, "__TODAY__", "dejeuner", "R-bolo", 1),
  repas(4, "__DAY(-1)__", "petit_dej", "lait", 250),
  repas(5, "__DAY(-1)__", "dejeuner", "poulet", 180),
  repas(6, "__DAY(-1)__", "diner", "R-hf", 1),
  repas(7, "__DAY(-2)__", "dejeuner", "riz", 200),
  repas(8, "__DAY(1)__", "collation", "skyr", 125),
];

// Pages détail [id] (collection) : une entrée, pour
// vérifier que la donnée est préchargée côté serveur (e2e/detail-pages.spec.ts).
fixtures.collections = [
  { id: uuid(1001), nom: "Voyage Lisbonne", ordre: 0, created_at: ts, updated_at: ts },
];
fixtures.collection_items = [];

// Module Musculation : catalogue, routines et neuf semaines de séances (voir sport-fixtures.mjs).
Object.assign(fixtures, fixturesSport);

// Module Opinions : deux partis (dont un avec programme et propositions) et trois
// idées, pour rendre les onglets Idées, Partis et Profil. Une huile essentielle
// pour la fiche et le filtre.
const sansScores = { score_economique: null, score_societal: null, score_autorite: null, score_ecologie: null, score_identite: null };
fixtures.opinions_partis = [
  { id: uuid(1101), nom: "Parti e2e", sigle: "PE", couleur: "bleu", created_at: ts, updated_at: ts },
  { id: uuid(1102), nom: "Mouvement sans programme", sigle: "", couleur: "rose", created_at: ts, updated_at: ts },
];
fixtures.opinions_programmes = [
  { id: uuid(1111), parti_id: uuid(1101), echeance: "Présidentielle 2027", date_programme: "2026-11-02", created_at: ts },
];
const proposition = (n, theme, position, scores) => ({
  id: uuid(1120 + n), programme_id: uuid(1111), position, theme, termes: [], explication_concret: null, explication_pour: null,
  explication_contre: null, lu: false, favori: false, ...sansScores, ...scores, created_at: ts, updated_at: ts,
});
fixtures.opinions_propositions = [
  proposition(1, "economie", "Baisser l'impôt sur les sociétés.", { score_economique: 2 }),
  proposition(2, "economie", "Plafonner les loyers dans les grandes villes.", { score_economique: -1 }),
];
const idee = (n, statut, theme, position, scores) => ({
  id: uuid(1140 + n), statut, theme, position, conviction: "plutot", arguments_pour: "", arguments_contre: "", source: "",
  proposition_id: null, ...sansScores, ...scores, created_at: ts, updated_at: ts,
});
fixtures.opinions_idees = [
  idee(1, "validee", "economie", "Taxer moins le travail.", { score_economique: 1 }),
  idee(2, "brouillon", null, "Une idée à compléter.", {}),
];
fixtures.pharma_he_huiles = [
  {
    id: uuid(1161), nom_fr: "Lavande vraie", nom_latin: "Lavandula angustifolia", famille: "Lamiacées", partie_distillee: null, chemotype: null,
    indications: ["stress"], proprietes: ["relaxante"], voies: ["cutanee"], dermocaustique: false, photosensibilisante: false, precautions: [],
    precautions_details: null, dosage: null, mode_emploi: null, notes: null, sources: null, created_at: ts, updated_at: ts,
  },
];

// Modules Wishlist et Films : quelques lignes pour trier, filtrer, cocher et retirer.
const article = (n, nom, champs) => ({ id: uuid(1200 + n), nom, prix_estime: null, etiquettes: [], pour: null, image_url: null, created_at: `2026-11-0${n}T08:00:00+00:00`, updated_at: ts, ...champs });
fixtures.wishlist_items = [
  article(1, "Lampe de bureau", { prix_estime: 49.9, etiquettes: ["Maison"] }),
  article(2, "Livre de cuisine", { prix_estime: 25, etiquettes: ["Cadeaux"], pour: "Anouk" }),
  article(3, "Casque audio", {}),
];
const titreListe = (n, media, titre, statut, champs) => ({ tmdb_id: n, media, titre, annee: 2020, affiche: null, statut, genres: [18], note: 7.5, vu_le: null, created_at: `2026-10-0${n % 10}T08:00:00+00:00`, ...champs });
fixtures.films_watchlist = [
  titreListe(101, "film", "Film à voir", "a_voir"),
  titreListe(102, "film", "Film déjà vu", "vu", { vu_le: "2026-10-20T08:00:00+00:00", genres: [35] }),
  titreListe(103, "film", "Autre film à voir", "a_voir", { note: 6, genres: [18, 35] }),
  titreListe(101, "serie", "Série à voir", "a_voir"),
];
fixtures.films_plateformes = [{ fournisseur_id: 8, nom: "Netflix", logo: null }];

// Embeds PostgREST (`alias:table(...)`) : reconstitués à la lecture à partir
// des clés étrangères, uniquement si la requête les demande dans `select`.
const pick = (table, id) => (id ? fixtures[table]?.find((r) => r.id === id) ?? null : null);
const RELATIONS = {
  menus_repas: {
    aliment: (r) => pick("aliments", r.aliment_id),
    recette: (r) => {
      const recette = pick("recettes", r.recette_id);
      return (
        recette && {
          ...recette,
          recette_ingredients: ingredientsDe(recette.id),
          recette_ingredients_libres: (fixtures.recette_ingredients_libres ?? []).filter((i) => i.recette_id === recette.id),
        }
      );
    },
  },
  journal_repas: {
    aliment: (r) => pick("aliments", r.aliment_id),
    recette: (r) => {
      const recette = pick("recettes", r.recette_id);
      return recette && { ...recette, recette_ingredients: ingredientsDe(recette.id) };
    },
  },
  recettes: {
    recette_ingredients: (r) => ingredientsDe(r.id),
    recette_ingredients_libres: (r) => (fixtures.recette_ingredients_libres ?? []).filter((i) => i.recette_id === r.id),
  },
  recette_ingredients: { aliment: (r) => pick("aliments", r.aliment_id) },
  menus_repas: {
    aliment: (r) => pick("aliments", r.aliment_id),
    recette: (r) => {
      const recette = pick("recettes", r.recette_id);
      return recette && {
        ...recette,
        recette_ingredients: ingredientsDe(recette.id),
        recette_ingredients_libres: (fixtures.recette_ingredients_libres ?? []).filter((i) => i.recette_id === recette.id),
      };
    },
  },
  // Statistiques de musculation : jointures internes (`!inner`) filtrées sur la table jointe.
  entrainement_exercices: { entrainements: (r) => pick("entrainements", r.entrainement_id) },
  entrainement_series: {
    entrainement_exercices: (r) => {
      const ligne = pick("entrainement_exercices", r.entrainement_exercice_id);
      return ligne && { ...ligne, entrainements: pick("entrainements", ligne.entrainement_id) };
    },
  },
  // Tâches et notes créées pendant un test n'ont pas les embeds des fixtures
  // (écrites en dur) : on les reconstitue depuis les tables liées, sinon la page
  // plante à la relecture (`taches_tags.map` sur undefined).
  taches: {
    liste: (r) => {
      const liste = pick("listes_taches", r.liste_id);
      return liste && { id: liste.id, nom: liste.nom, couleur: liste.couleur };
    },
    sous_taches: (r) => (fixtures.sous_taches ?? []).filter((s) => s.tache_id === r.id).sort((a, b) => a.ordre - b.ordre),
    taches_tags: (r) =>
      (fixtures.taches_tags ?? []).filter((tt) => tt.tache_id === r.id).map((tt) => ({ tag: pick("tags", tt.tag_id) })),
    tache_images: (r) => (fixtures.tache_images ?? []).filter((i) => i.tache_id === r.id).sort((a, b) => a.ordre - b.ordre),
  },
  notes: {
    note_items: (r) => (fixtures.note_items ?? []).filter((i) => i.note_id === r.id).sort((a, b) => a.position - b.position),
    notes_tags: (r) =>
      (fixtures.notes_tags ?? []).filter((nt) => nt.note_id === r.id).map((nt) => ({ tag: pick("tags", nt.tag_id) })),
  },
  documents: {
    document_fichiers: (r) => (fixtures.document_fichiers ?? []).filter((f) => f.document_id === r.id).sort((a, b) => a.ordre - b.ordre),
  },
  opinions_partis: {
    opinions_programmes: (r) =>
      (fixtures.opinions_programmes ?? [])
        .filter((p) => p.parti_id === r.id)
        .map((p) => ({ ...p, opinions_propositions: (fixtures.opinions_propositions ?? []).filter((x) => x.programme_id === p.id) })),
  },
  collections: {
    collection_items: (r) => (fixtures.collection_items ?? []).filter((i) => i.collection_id === r.id),
  },
};
function ingredientsDe(recetteId) {
  return (fixtures.recette_ingredients ?? [])
    .filter((i) => i.recette_id === recetteId)
    .map((i) => ({ ...i, aliment: pick("aliments", i.aliment_id) }));
}
function withRelations(table, rows, select) {
  const relations = RELATIONS[table];
  if (!relations || !select) return rows;
  const wanted = Object.keys(relations).filter((key) => new RegExp(`(^|[,(])${key}[:(!]`).test(select));
  if (wanted.length === 0) return rows;
  return rows.map((row) => {
    const out = { ...row };
    for (const key of wanted) out[key] = relations[key](row);
    return out;
  });
}

// Module Carnet d'adresses et module Documents (identifiants UUID : les Server Actions les vérifient).
const idDoc = (n) => `d0c00000-0000-4000-8000-${String(n).padStart(12, "0")}`;
fixtures.contacts = [
  { nom: "Marie Durand", role: "Kiné", telephone: "06 12 34 56 78", email: "marie@exemple.fr", adresse: "12 rue du Port", ville: "Martigues", note: "Sur rendez-vous" },
  { nom: "Paul Martin", role: "Plombier", telephone: "04 42 00 00 00", email: null, adresse: null, ville: "Istres", note: null },
  { nom: "Zoé Bernard", role: null, telephone: null, email: null, adresse: null, ville: null, note: null },
].map((c, i) => ({ id: `c0a00000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, created_at: ts, updated_at: ts, ...c }));
fixtures.documents_categories = ["Administratif", "Assurance", "Santé"].map((nom, i) => ({ id: idDoc(100 + i), nom, created_at: ts }));
fixtures.documents = [
  { id: idDoc(1), nom: "Carte d'identité", categorie: "Administratif", notes: null, en_vrac: false },
  { id: idDoc(2), nom: "Attestation habitation", categorie: "Assurance", notes: "Contrat 1234", en_vrac: false },
  { id: idDoc(3), nom: "scan_0001", categorie: null, notes: null, en_vrac: true },
].map((d) => ({ created_at: ts, updated_at: ts, ...d }));
fixtures.document_fichiers = [
  { id: idDoc(11), document_id: idDoc(1), role: "recto", ordre: 0 },
  { id: idDoc(12), document_id: idDoc(1), role: "verso", ordre: 1 },
  { id: idDoc(13), document_id: idDoc(2), role: null, ordre: 0 },
  { id: idDoc(14), document_id: idDoc(3), role: null, ordre: 0 },
].map((f) => ({ created_at: ts, apercu_url: null, empreinte: null, fichier_type: "image", url: `http://localhost:54321/storage/v1/object/public/documents-fichiers/${f.id}.jpg`, ...f }));

const initialFixtures = JSON.parse(JSON.stringify(fixtures));

// « Aujourd'hui » à Paris, comme aujourdhuiParis() (src/lib/date/paris.ts) côté
// serveur : `en-CA` formate en AAAA-MM-JJ. La date UTC serait en retard d'un
// jour entre minuit à Paris et minuit UTC (23 h-24 h UTC en hiver), et les
// données « du jour » du test seraient alors introuvables.
const formatParis = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
function aujourdhuiParisUTC() {
  const [annee, mois, jour] = formatParis.format(new Date()).split("-").map(Number);
  return { annee, mois, jour };
}
function isoDay(offset) {
  const { annee, mois, jour } = aujourdhuiParisUTC();
  return new Date(Date.UTC(annee, mois - 1, jour + offset)).toISOString().slice(0, 10);
}
function isoMonth(offset) {
  const { annee, mois } = aujourdhuiParisUTC();
  return new Date(Date.UTC(annee, mois - 1 + offset, 1)).toISOString().slice(0, 7);
}
function withToday(rows) {
  const json = JSON.stringify(rows)
    .replaceAll('"__TODAY__"', JSON.stringify(isoDay(0)))
    .replace(/__DAY\((-?\d+)\)__/g, (_, n) => isoDay(Number(n)))
    .replace(/__MONTH\((-?\d+)\)__/g, (_, n) => isoMonth(Number(n)));
  return JSON.parse(json);
}
// Les fixtures sont stockées avec leurs jetons de date ; toute écriture les
// fige d'abord pour que les filtres portent sur de vraies dates.
function materialize(table) {
  if (fixtures[table]) fixtures[table] = withToday(fixtures[table]);
  return fixtures[table] ?? (fixtures[table] = []);
}

// Filtres PostgREST utilisés par l'app : eq, neq, gt, gte, lt, lte, in, is,
// ilike, like, or=(…) ; tri `order=col.asc|desc,…` ; `limit`.
function parseValue(raw) {
  if (raw === "null") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return raw;
}
function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  const na = Number(a);
  const nb = Number(b);
  if (typeof a === "number" || (!Number.isNaN(na) && !Number.isNaN(nb) && String(a).trim() !== "" && !/^\d{4}-\d{2}/.test(String(a)))) return na - nb;
  return String(a) < String(b) ? -1 : 1;
}
// Colonne simple, ou chemin dans une table jointe (« entrainement_exercices.exercice_id »).
const lireColonne = (row, column) => column.split(".").reduce((v, cle) => v?.[cle], row);

// Motif LIKE → RegExp : `%` ou `*` (tout), `_` (un caractère), `\` échappe.
function motifLike(motif, insensible) {
  let source = "";
  for (let i = 0; i < motif.length; i++) {
    let c = motif[i];
    if (c === "%" || c === "*") { source += "[\\s\\S]*"; continue; }
    if (c === "_") { source += "[\\s\\S]"; continue; }
    if (c === "\\" && i + 1 < motif.length) c = motif[++i];
    source += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`, insensible ? "iu" : "u");
}
function matchOne(row, column, expr) {
  const negate = expr.startsWith("not.");
  if (negate) expr = expr.slice(4);
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  const v = lireColonne(row, column);
  let ok;
  switch (op) {
    case "eq": ok = v !== null && v !== undefined && String(v) === raw; break;
    case "neq": ok = String(v) !== raw; break;
    case "gt": ok = v !== null && compare(v, raw) > 0; break;
    case "gte": ok = v !== null && compare(v, raw) >= 0; break;
    case "lt": ok = v !== null && compare(v, raw) < 0; break;
    case "lte": ok = v !== null && compare(v, raw) <= 0; break;
    case "is": ok = v === parseValue(raw) || (raw === "null" && v === undefined); break;
    case "in": {
      const list = raw.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
      ok = list.includes(String(v));
      break;
    }
    case "like":
    case "ilike": {
      if (v === null || v === undefined) { ok = false; break; }
      ok = motifLike(raw, op === "ilike").test(String(v));
      break;
    }
    default: ok = true;
  }
  return negate ? !ok : ok;
}
function matchOr(row, raw) {
  return decouperConditions(raw.replace(/^\(|\)$/g, "")).some((part) => matchCondition(row, part));
}
function matchCondition(row, part) {
  const groupe = /^(and|or)\(([\s\S]*)\)$/.exec(part);
  if (groupe) {
    const parts = decouperConditions(groupe[2]);
    return groupe[1] === "and" ? parts.every((p) => matchCondition(row, p)) : parts.some((p) => matchCondition(row, p));
  }
  const dot = part.indexOf(".");
  // Valeur entre guillemets : `\` y échappe le caractère suivant.
  const expr = part.slice(dot + 1).replace(/"((?:\\.|[^"\\])*)"$/, (_, v) => v.replace(/\\(.)/g, "$1"));
  return matchOne(row, part.slice(0, dot), expr);
}
// Coupe sur les virgules, hors guillemets et hors parenthèses.
function decouperConditions(texte) {
  const parts = [];
  let courant = "";
  let profondeur = 0;
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets && c === "\\") { courant += c + (texte[++i] ?? ""); continue; }
    if (c === '"') entreGuillemets = !entreGuillemets;
    else if (!entreGuillemets && c === "(") profondeur++;
    else if (!entreGuillemets && c === ")") profondeur--;
    if (c === "," && !entreGuillemets && profondeur === 0) { parts.push(courant); courant = ""; }
    else courant += c;
  }
  if (courant) parts.push(courant);
  return parts;
}
// Valeurs par défaut des colonnes (DEFAULT en base) que l'app n'envoie pas à la
// création : sans elles, une ligne créée pendant un test disparaît des lectures filtrées.
const DEFAUTS = {
  documents: { categorie: null, notes: null, en_vrac: false },
  document_fichiers: { apercu_url: null, empreinte: null, role: null },
  opinions_idees: { statut: "brouillon", conviction: "plutot", arguments_pour: "", arguments_contre: "", source: "", theme: null, proposition_id: null },
  opinions_propositions: { termes: [], lu: false, favori: false },
  habitudes: { actif: true, archivee_le: null },
  courses_items: { coche: false, termine_le: null },
  menus_repas: { mange: false, journal_repas_id: null },
  films_watchlist: { statut: "a_voir", vu_le: null, genres: null, note: null },
  collection_items: { type: "photo", titre: null, description: null, thumbnail_url: null },
};
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function applyFilters(rows, params) {
  let out = rows;
  for (const [key, value] of params) {
    if (RESERVED.has(key)) continue;
    if (key === "or") out = out.filter((row) => matchOr(row, value));
    else out = out.filter((row) => matchOne(row, key, value));
  }
  return out;
}
function applyOrder(rows, params) {
  const order = params.get("order");
  if (!order) return rows;
  const keys = order.split(",").map((k) => {
    const [col, dir = "asc"] = k.split(".");
    return { col, desc: dir === "desc" };
  });
  return [...rows].sort((a, b) => {
    for (const { col, desc } of keys) {
      const c = compare(a[col], b[col]);
      if (c !== 0) return desc ? -c : c;
    }
    return 0;
  });
}

function send(res, status, body, headers = {}) {
  setTimeout(() => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(body === undefined ? "" : JSON.stringify(body));
  }, LATENCY_MS);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : null);
      } catch {
        resolve(null);
      }
    });
  });
}

const CASCADES = {
  ...CASCADES_SPORT,
  notes: [["note_items", "note_id"], ["notes_tags", "note_id"]],
  documents: [["document_fichiers", "document_id"]],
};

/** Retire les lignes et leurs lignes filles (`on delete cascade`). */
function supprimerEnCascade(table, cibles) {
  fixtures[table] = (fixtures[table] ?? []).filter((row) => !cibles.has(row));
  for (const [fille, cle] of CASCADES[table] ?? []) {
    const ids = new Set([...cibles].map((r) => r.id));
    supprimerEnCascade(fille, new Set((fixtures[fille] ?? []).filter((r) => ids.has(r[cle]))));
  }
}

// Journal des écritures reçues (tests de mutation) : GET /__writes.
const writes = [];


// RPC du module Officine : reproduisent, en mémoire, les fonctions SQL
// (création, semaine jouée, retour arrière, copie). Les autres RPC répondent [].
function officineRpc(nom, a) {
  if (!nom.startsWith("officine_") || !a) return null;
  const now = new Date().toISOString();
  const ajouterEcritures = (partie, semaine, ecritures) => {
    const rows = materialize("officine_ecritures");
    let id = rows.reduce((m, r) => Math.max(m, r.id ?? 0), 0);
    for (const l of ecritures ?? []) rows.push({ id: ++id, partie_id: partie, semaine, ...l });
  };
  if (nom === "officine_creer_partie") {
    const id = randomUUID();
    materialize("officine_parties").push({ id, nom: a.p_nom, parent_id: null, typologie: a.p_typologie, graine: a.p_graine, date_debut: a.p_date_debut, semaine: 0, version_moteur: 1, created_at: now, updated_at: now });
    materialize("officine_etats").push({ partie_id: id, semaine: 0, etat: a.p_etat });
    ajouterEcritures(id, 0, a.p_ecritures);
    return id;
  }
  if (nom === "officine_avancer_semaine") {
    const partie = materialize("officine_parties").find((p) => p.id === a.p_partie);
    if (!partie || partie.semaine !== a.p_semaine_attendue) return { code: "P0001", message: "Conflit : la partie a avancé." };
    const semaine = partie.semaine + 1;
    partie.semaine = semaine;
    partie.updated_at = now;
    materialize("officine_etats").push({ partie_id: partie.id, semaine, etat: a.p_etat });
    materialize("officine_rapports").push({ partie_id: partie.id, semaine, rapport: a.p_rapport });
    ajouterEcritures(partie.id, semaine, a.p_ecritures);
    return null;
  }
  if (nom === "officine_revenir_semaine") {
    const partie = materialize("officine_parties").find((p) => p.id === a.p_partie);
    if (!partie || a.p_semaine > partie.semaine) return { code: "P0001", message: "Semaine hors de la partie" };
    partie.semaine = a.p_semaine;
    for (const t of ["officine_etats", "officine_rapports", "officine_ecritures"]) {
      fixtures[t] = materialize(t).filter((r) => r.partie_id !== partie.id || r.semaine <= a.p_semaine);
    }
    return null;
  }
  if (nom === "officine_forker_partie") {
    const src = materialize("officine_parties").find((p) => p.id === a.p_source);
    if (!src) return { code: "P0001", message: "Partie introuvable" };
    const id = randomUUID();
    materialize("officine_parties").push({ ...src, id, nom: a.p_nom, parent_id: src.id, semaine: a.p_semaine, created_at: now, updated_at: now });
    // Copie en une passe par table : `materialize` relit toute la table (copie JSON), il ne faut donc pas l'appeler par ligne.
    for (const t of ["officine_etats", "officine_rapports"]) {
      const rows = materialize(t);
      const copies = rows.filter((r) => r.partie_id === src.id && r.semaine <= a.p_semaine).map((r) => ({ ...r, partie_id: id }));
      rows.push(...copies);
    }
    const ecritures = materialize("officine_ecritures");
    let prochainId = ecritures.reduce((m, r) => Math.max(m, r.id ?? 0), 0);
    const aCopier = ecritures.filter((r) => r.partie_id === src.id && r.semaine <= a.p_semaine);
    for (const r of aCopier) ecritures.push({ ...r, id: ++prochainId, partie_id: id });
    return id;
  }
  return null;
}

// Faux TMDB (E2E_TMDB_URL) : assez de titres pour paginer. Une recherche « panne… » répond 503, « rien… » ne trouve
// rien, « ailleurs… » trouve quarante pages de titres absents de toute plateforme.
const GENRES_TMDB = [{ id: 35, name: "Comédie" }, { id: 18, name: "Drame" }, { id: 53, name: "Thriller" }];
const FOURNISSEURS_TMDB = ["Netflix", "Canal+", "Disney Plus", "Arte", "OCS", ...Array.from({ length: 25 }, (_, i) => `Chaîne ${i + 1}`)].map((nom, i) => ({
  provider_id: i === 0 ? 8 : 200 + i, provider_name: nom, logo_path: null, display_priority: i,
}));
function titreTmdb(id, segment, nom = `Titre ${id}`) {
  const date = `${2000 + (id % 25)}-05-01`;
  return {
    id, overview: "Un résumé.", poster_path: null, vote_average: 5 + (id % 5), vote_count: 500, genre_ids: [18],
    ...(segment === "movie" ? { title: nom, release_date: date } : { name: nom, first_air_date: date }),
  };
}
function repondreTmdb(chemin, params) {
  const page = Number(params.get("page") ?? 1);
  const pageDe = (segment, base, total, nom) => ({
    page, total_pages: total, results: Array.from({ length: 20 }, (_, i) => titreTmdb(base + (page - 1) * 20 + i, segment, nom && `${nom} ${(page - 1) * 20 + i + 1}`)),
  });
  let m;
  if ((m = /^\/genre\/(movie|tv)\/list$/.exec(chemin))) return { genres: GENRES_TMDB };
  if (/^\/watch\/providers\/(movie|tv)$/.test(chemin)) return { results: FOURNISSEURS_TMDB };
  if ((m = /^\/discover\/(movie|tv)$/.exec(chemin))) return pageDe(m[1], 1000, 3);
  if ((m = /^\/search\/(movie|tv)$/.exec(chemin))) {
    const q = params.get("query") ?? "";
    if (q.startsWith("panne")) return null;
    if (q.startsWith("rien")) return { page: 1, total_pages: 1, results: [] };
    if (q.startsWith("ailleurs")) return pageDe(m[1], 5001, 40, q);
    return pageDe(m[1], 2000, 2, q);
  }
  if ((m = /^\/(movie|tv)\/(\d+)\/recommendations$/.exec(chemin))) return pageDe(m[1], 3000, 1);
  if ((m = /^\/(movie|tv)\/(\d+)$/.exec(chemin))) {
    const id = Number(m[2]);
    if (id >= 900_000) return { introuvable: true };
    const surNetflix = id < 5000 && id % 2 === 1;
    return {
      ...titreTmdb(id, m[1]), genres: [GENRES_TMDB[1]], runtime: 90 + (id % 60), episode_run_time: [45], number_of_seasons: 2, tagline: "",
      "watch/providers": { results: { FR: { link: "https://www.justwatch.com/fr", ...(surNetflix ? { flatrate: [FOURNISSEURS_TMDB[0]] } : { rent: [FOURNISSEURS_TMDB[1]] }) } } },
    };
  }
  return { introuvable: true };
}

// Pannes simulées, deux formes :
//  - GET /__panne?table=notes&methode=PATCH&fois=1 : les prochaines requêtes
//    correspondantes échouent (500) ; `table=storage` vise le stockage.
//  - GET /__panne?tables=a,b ou ?tmdb=1 : échec durable ; sans paramètre, tout remarche.
let pannes = [];
let pannesDurables = { tables: new Set(), tmdb: false };
function panne(table, methode) {
  const p = pannes.find((x) => x.table === table && (!x.methode || x.methode === methode) && x.fois > 0);
  if (!p) return false;
  p.fois -= 1;
  return true;
}

// Stockage : envoi, suppression et lecture publique, en mémoire (seule la liste
// des objets présents est utile aux tests : GET /__objets).
const objets = new Map();
async function stockage(req, res, url) {
  const morceaux = [];
  for await (const m of req) morceaux.push(m);
  if (panne("storage", req.method)) return send(res, 500, { message: "panne simulée" });
  const chemin = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\//, ""));
  if (req.method === "GET" || req.method === "HEAD") {
    const objet = objets.get(chemin.replace(/^public\//, ""));
    if (!objet) return send(res, 404, { message: "Object not found" });
    res.writeHead(200, { "content-type": objet.type, "access-control-allow-origin": "*" }).end(objet.octets);
    return;
  }
  if (req.method === "DELETE") {
    const { prefixes = [] } = JSON.parse(Buffer.concat(morceaux).toString() || "{}");
    for (const p of prefixes) objets.delete(`${chemin}/${p}`);
    return send(res, 200, prefixes.map((name) => ({ name })));
  }
  if (chemin.startsWith("sign/")) return send(res, 200, { signedURL: `/object/public/${chemin.slice(5)}?token=e2e` });
  objets.set(chemin, { type: req.headers["content-type"] ?? "application/octet-stream", octets: Buffer.concat(morceaux) });
  send(res, 200, { Key: chemin, Id: randomUUID() });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === "/__panne") {
    const q = url.searchParams;
    if (q.has("table")) pannes.push({ table: q.get("table"), methode: q.get("methode"), fois: Number(q.get("fois") ?? 1) });
    else pannesDurables = { tables: new Set((q.get("tables") ?? "").split(",").filter(Boolean)), tmdb: q.has("tmdb") };
    res.writeHead(204).end();
    return;
  }
  if (url.pathname === "/__objets") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify([...objets.keys()]));
    return;
  }
  if (url.pathname.startsWith("/storage/v1/object/")) {
    await stockage(req, res, url);
    return;
  }

  // Remise à zéro des fixtures entre deux tests de mutation.
  if (url.pathname === "/__reset") {
    for (const key of Object.keys(fixtures)) delete fixtures[key];
    Object.assign(fixtures, JSON.parse(JSON.stringify(initialFixtures)));
    writes.length = 0;
    pannes = [];
    pannesDurables = { tables: new Set(), tmdb: false };
    objets.clear();
    res.writeHead(204).end();
    return;
  }
  if (url.pathname.startsWith("/tmdb/")) {
    const corps = pannesDurables.tmdb ? null : repondreTmdb(url.pathname.slice("/tmdb".length), url.searchParams);
    if (corps === null) send(res, 503, { status_message: "indisponible" });
    else if (corps.introuvable) send(res, 404, { status_message: "introuvable" });
    else send(res, 200, corps);
    return;
  }
  if (url.pathname === "/__writes") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(writes));
    return;
  }

  const match = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([^/]+)$/);
  if (!match) {
    send(res, 404, { message: "not mocked" });
    return;
  }
  const [, isRpc, table] = match;
  const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
  const body = req.method === "GET" || req.method === "HEAD" ? null : await readBody(req);
  const params = url.searchParams;

  if (pannesDurables.tables.has(table) || panne(table, req.method)) {
    send(res, 500, { code: "XX000", message: "panne simulée" });
    return;
  }

  if (isRpc) {
    const sortie = officineRpc(table, body);
    if (sortie && typeof sortie === "object" && sortie.code) send(res, 400, sortie);
    else send(res, 200, sortie ?? []);
    return;
  }

  let result;
  if (req.method === "GET" || req.method === "HEAD") {
    // Filtre sur une table jointe : la jointure est faite avant de filtrer.
    const filtreJointure = [...params.keys()].some((k) => !RESERVED.has(k) && k.includes("."));
    const lues = filtreJointure ? withRelations(table, fixtures[table] ?? [], params.get("select")) : (fixtures[table] ?? []);
    const rows = applyOrder(applyFilters(withToday(lues), params), params);
    const limit = Number(params.get("limit") ?? NaN);
    const offset = Number(params.get("offset") ?? 0) || 0;
    // `offset` est indispensable : fetchAllRows pagine par .range(), sans lui la
    // lecture relit sans fin la première page (audit officine, constat Compta).
    // Comme PostgREST, 1000 lignes au plus par réponse, sans erreur au-delà.
    result = rows.slice(offset, offset + Math.min(Number.isFinite(limit) ? limit : MAX_LIGNES, MAX_LIGNES));
    // Les lignes jointes portent aussi des jetons de date : withToday s'applique après la jointure.
    result = withToday(withRelations(table, result, params.get("select")));
  } else {
    writes.push({ method: req.method, table, query: url.search, body });
    const rows = materialize(table);
    if (req.method === "PATCH") {
      const targets = new Set(applyFilters(rows, params));
      fixtures[table] = rows.map((row) => (targets.has(row) ? { ...row, ...body } : row));
      result = fixtures[table].filter((row, i) => targets.has(rows[i]));
    } else if (req.method === "DELETE") {
      const targets = new Set(applyFilters(rows, params));
      supprimerEnCascade(table, targets);
      result = [...targets];
    } else {
      // POST : insert ou upsert (on_conflict).
      const inserted = (Array.isArray(body) ? body : body ? [body] : []).map((row) => ({
        id: randomUUID(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        ...DEFAUTS[table],
        ...row,
      }));
      // Un upsert sans `on_conflict` (supabase-js : clé primaire implicite)
      // fusionne sur `id` quand la ligne en fournit un.
      const conflict =
        params.get("on_conflict")?.split(",") ?? (/merge-duplicates/.test(req.headers.prefer ?? "") ? ["id"] : undefined);
      result = [];
      for (const row of inserted) {
        const existing = conflict ? rows.findIndex((r) => conflict.every((c) => String(r[c]) === String(row[c]))) : -1;
        // `ignoreDuplicates` : la ligne existante ne bouge pas et n'est pas rendue.
        if (existing >= 0 && /ignore-duplicates/.test(req.headers.prefer ?? "")) continue;
        if (existing >= 0) {
          rows[existing] = { ...rows[existing], ...row, id: rows[existing].id };
          result.push(rows[existing]);
        } else {
          rows.push(row);
          result.push(row);
        }
      }
    }
    result = withRelations(table, result, params.get("select"));
  }

  if (wantsObject) {
    if (result.length !== 1) {
      send(res, 406, { code: "PGRST116", details: `${result.length} rows`, hint: null, message: "JSON object requested, multiple (or no) rows returned" });
      return;
    }
    send(res, 200, result[0]);
    return;
  }

  send(res, 200, result, { "content-range": `0-${Math.max(result.length - 1, 0)}/${result.length}` });
});

server.listen(PORT, () => {
  console.log(`mock-supabase listening on http://localhost:${PORT} (latency ${LATENCY_MS}ms)`);
});
