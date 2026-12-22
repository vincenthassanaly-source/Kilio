// Données de sport du faux Supabase (Musculation, carte Séances d'Aujourd'hui) :
// un catalogue couvrant les six modes de saisie, deux dossiers, quatre routines et
// neuf semaines d'historique (progression, échauffements, durées, marche).
// Dates relatives (« __DAY(-7)__ »), remplacées à la lecture par mock-supabase.mjs.
const ts = "2026-09-01T00:00:00+00:00";
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const exercice = (n, nom, mode_saisie, muscle_principal, materiel, repos_defaut_s, animation = null) => ({
  id: uuid(n), nom, mode_saisie, muscle_principal, muscles_secondaires: [], materiel, repos_defaut_s, animation, created_at: ts, updated_at: ts,
});
export const EXERCICES = {
  couche: exercice(2001, "Développé couché (barre)", "poids_reps", "pectoraux", "Barre", 120, "developpe-couche-barre"),
  arnold: exercice(2002, "Développé Arnold (haltère)", "poids_reps", "epaules", "Haltère", 90, "developpe-arnold-haltere"),
  butterfly: exercice(2003, "Butterfly (pec deck)", "poids_reps", "pectoraux", "Machine", 90, "butterfly"),
  tractions: exercice(2004, "Tractions", "poids_corps_reps", "dos", null, 120),
  rowing: exercice(2005, "Rowing poulie assis prise en V", "poids_reps", "dos", "Poulie", 90),
  curl: exercice(2006, "Curl biceps (haltère)", "poids_reps", "biceps", "Haltère", 60, "curl-biceps"),
  squat: exercice(2007, "Squat (barre)", "poids_reps", "quadriceps", "Barre", 180),
  legcurl: exercice(2008, "Leg curl assis (machine)", "poids_reps", "ischios", "Machine", 90),
  planche: exercice(2009, "Planche", "duree", "abdos", null, 60),
  rameur: exercice(2010, "Rameur", "distance_duree", "cardio", "Machine", 120),
  fermier: exercice(2011, "Marche du fermier", "poids_duree", "avant_bras", "Haltère", 90),
  marche: exercice(2012, "Marche", "duree_vitesse", "cardio", "Tapis", null),
};

const dossiers = [{ id: uuid(2101), nom: "Prise de masse", ordre: 0, created_at: ts, updated_at: ts }];

const routines = [];
const routine_exercices = [];
const routine_series = [];
let suivant = 2300;
/** exos : [clé, repos, [[type, poids, reps, duree, distance, vitesse], …]] */
function routine(n, nom, type_seance, dossier_id, exos) {
  routines.push({ id: uuid(n), nom, type_seance, dossier_id, ordre: n, created_at: ts, updated_at: ts });
  exos.forEach(([cle, repos_s, series], ordre) => {
    const id = uuid(suivant++);
    routine_exercices.push({ id, routine_id: uuid(n), exercice_id: EXERCICES[cle].id, ordre, repos_s, created_at: ts });
    series.forEach(([type_serie, poids_kg = null, reps = null, duree_s = null, distance_m = null, vitesse_kmh = null], i) =>
      routine_series.push({ id: uuid(suivant++), routine_exercice_id: id, ordre: i, type_serie, poids_kg, reps, duree_s, distance_m, vitesse_kmh, created_at: ts }),
    );
  });
}
const fois = (n, ...serie) => Array.from({ length: n }, () => serie);
routine(2201, "Push A", "PUSH", uuid(2101), [
  ["couche", 120, [["echauffement", 40, 10], ...fois(3, "normale", null, 8)]],
  ["arnold", null, fois(3, "normale", null, 10)],
  ["planche", 30, fois(2, "normale", null, null, 45)],
]);
routine(2202, "Pull A", "PULL", uuid(2101), [
  ["tractions", null, fois(3, "normale", null, 8)],
  ["rowing", null, fois(3, "normale", null, 12)],
  ["curl", null, fois(2, "normale", null, 12)],
]);
routine(2203, "Legs A", "LEGS", null, [
  ["squat", null, fois(3, "normale", null, 8)],
  ["legcurl", null, fois(2, "normale", null, 12)],
  ["marche", null, [["normale", null, null, 1200, null, 5.5]]],
]);
routine(2204, "Routine vide", null, null, []);

const entrainements = [];
const entrainement_exercices = [];
const entrainement_series = [];
let ligne = 3000;
function seance(jour, heure, titre, type_seance, routine_id, dureeMin, exos) {
  const id = uuid(ligne++);
  const [h, m] = heure.split(":").map(Number);
  const fin = h * 60 + m + dureeMin;
  const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  entrainements.push({
    id, seance_id: null, routine_id, type_seance, titre, date: `__DAY(${jour})__`,
    debut_at: `__DAY(${jour})__T${heure}:00+00:00`, fin_at: `__DAY(${jour})__T${hhmm(fin)}:00+00:00`,
    duree_s: dureeMin * 60, created_at: `__DAY(${jour})__T${hhmm(fin)}:00+00:00`, updated_at: ts,
  });
  exos.forEach(([cle, series], ordre) => {
    const idLigne = uuid(ligne++);
    entrainement_exercices.push({
      id: idLigne, entrainement_id: id, exercice_id: EXERCICES[cle].id, ordre, repos_s: EXERCICES[cle].repos_defaut_s,
      created_at: `__DAY(${jour})__T${hhmm(fin)}:00+00:00`,
    });
    series.forEach(([type_serie, poids_kg = null, reps = null, duree_s = null, distance_m = null, vitesse_kmh = null], i) =>
      entrainement_series.push({ id: uuid(ligne++), entrainement_exercice_id: idLigne, ordre: i, type_serie, poids_kg, reps, duree_s, distance_m, vitesse_kmh, created_at: ts }),
    );
  });
}
for (let s = 8; s >= 0; s--) {
  const p = 8 - s;
  seance(-7 * s - 3, "16:30", "Push A", "PUSH", uuid(2201), 58, [
    ["couche", [["echauffement", 40, 10], ["normale", 60 + p * 2.5, 8], ["normale", 60 + p * 2.5, 8], ["normale", 60 + p * 2.5, 6]]],
    ["arnold", [["normale", 14 + Math.floor(p / 2), 10], ["normale", 14 + Math.floor(p / 2), 9]]],
    ["planche", [["normale", null, null, 40 + p * 2], ["normale", null, null, 35 + p * 2]]],
  ]);
  seance(-7 * s - 2, "17:00", "Pull A", "PULL", uuid(2202), 64, [
    ["tractions", [["normale", p > 5 ? 2.5 : -10, 8], ["normale", p > 5 ? 2.5 : -10, 7]]],
    ["rowing", [["normale", 45 + p * 2.5, 12], ["normale", 45 + p * 2.5, 11], ["dropset", 35, 12]]],
    ["curl", [["normale", 12.5, 12], ["echec", 12.5, 9]]],
  ]);
  if (s % 2 === 0) {
    seance(-7 * s - 1, "09:15", "Legs A", "LEGS", uuid(2203), 75, [
      ["squat", [["normale", 80 + p * 2.5, 8], ["normale", 80 + p * 2.5, 8]]],
      ["marche", [["normale", null, null, 1500, null, 5.5]]],
    ]);
  }
}
seance(-20, "18:00", "Séance libre du dimanche au parc avec un nom assez long", null, null, 32, [
  ["rameur", [["normale", null, null, 480, 2000]]],
  ["fermier", [["normale", 24, null, 40]]],
]);

export const fixturesSport = {
  exercices: Object.values(EXERCICES),
  routine_dossiers: dossiers,
  routines,
  routine_exercices,
  routine_series,
  entrainements,
  entrainement_exercices,
  entrainement_series,
};

/** Suppressions en cascade du schéma (table parente → tables filles). */
export const CASCADES_SPORT = {
  routines: [["routine_exercices", "routine_id"]],
  routine_exercices: [["routine_series", "routine_exercice_id"]],
  entrainements: [["entrainement_exercices", "entrainement_id"]],
  entrainement_exercices: [["entrainement_series", "entrainement_exercice_id"]],
};
