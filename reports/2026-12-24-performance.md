# Performance : 2026-12-24

Baseline mesurée d'abord, un changement à la fois, puis nouvelle mesure. Aucun
changement d'apparence, aucune écriture en base, aucune migration.

## Méthode

- Build `next build --webpack`, faux Supabase du banc (latence 400 ms). Next 16
  n'affiche plus la taille des routes : on additionne tous les fichiers
  `static/chunks/*.js` cités par le HTML servi (hors polyfills), gzip niveau 6.
- 41 routes mesurées avant (`c74247c6`) et après. La composition des chunks vient
  des statistiques webpack.
- Requêtes : durée de chaque lecture contre le faux Supabase, 3 essais. Un
  aller-retour vaut 400 ms.

## 1. JS de première charge (Ko)

| Route | Brut avant | Brut après | gzip avant | gzip après | Écart gzip |
|---|---|---|---|---|---|
| `/officine/[partieId]` | 928,0 | 883,8 | 293,4 | 281,9 | -3,9 % |
| `/` | 959,0 | 923,3 | 306,1 | 295,3 | -3,5 % |
| `/habitudes` | 846,8 | 823,4 | 267,3 | 260,2 | -2,7 % |
| `/revue` | 846,2 | 822,1 | 268,9 | 261,6 | -2,7 % |
| `/opinions/[id]` | 837,0 | 813,0 | 265,7 | 258,5 | -2,7 % |
| `/opinions` | 874,8 | 851,3 | 276,6 | 269,6 | -2,6 % |
| `/agenda` | 920,8 | 897,8 | 293,5 | 286,7 | -2,3 % |
| `/taches/listes` | 811,9 | 793,5 | 255,6 | 250,3 | -2,1 % |
| `/taches` | 909,3 | 890,9 | 291,2 | 286,3 | -1,7 % |
| `/collection` | 828,1 | 815,4 | 263,2 | 259,6 | -1,4 % |
| `/collection/[id]` | 848,3 | 838,1 | 269,4 | 266,4 | -1,1 % |
| `/nutrition/recettes` | 829,3 | 821,9 | 264,2 | 262,4 | -0,7 % |

Les autres routes sont stables. Quatre prennent 0,2 à 0,7 Ko gzip, car webpack
répartit autrement les morceaux partagés : `/nutrition/menus` et
`/documents/categories` (+0,7), `/nutrition/bilan` (+0,6), `/courses` (+0,2).

- **`format` de date-fns retiré du JS client** (-5 à -7,5 Ko gzip sur 7 routes
  principales et `/opinions/[id]`). Il embarquait un analyseur de motifs et deux
  locales. L'accueil le chargeait uniquement parce que `heureToMinutes` vivait
  dans `agenda/date-utils.ts`. Remplacé par `lib/date/format-fr.ts` (11 motifs)
  et par `toISODate`, qui existait déjà. Un test compare `formatFr` à date-fns
  pour chaque motif, sur 731 jours. Les calculs (`addDays`…) gardent date-fns.
- **Composants chargés à la demande** : onglets Labos, Compta et Savoir
  d'Officine ; fenêtres IA « Réorganiser » et « Décrire » de Collection ; aperçu
  de la saisie en langage naturel. Les premiers sont préchargés quand le
  navigateur est inactif (`lib/prechargement.ts`), l'aperçu pendant l'attente de
  Gemini. Le total téléchargé reste donc proche : c'est le démarrage qui s'allège.

## 2. Requêtes

| Lecture | Avant | Après |
|---|---|---|
| `getIdee` (Opinions) | 808 ms | 404 ms |
| `getStatsExercice` (Musculation) | 816 ms | 421 ms |
| `lireRoutine` | 1 211 ms | 814 ms |
| `lireEntrainement` | 1 209 ms | 814 ms |
| `getSuggestions` (Films) | 2 lectures en série | 2 en parallèle (non chronométré : TMDB inaccessible) |

Résultats identiques avant et après, sauf l'horodatage de l'idée créée pour le test.

- **Officine** : l'historique relisait jusqu'à 52 rapports complets pour 6 champs.
  Postgres extrait maintenant ces champs (`rapport->…`). Sur les 40 rapports des
  données de test : 38,1 → 5,9 Ko. La durée ne bouge pas sur le banc, qui ne
  simule pas le débit.
- **Habitudes** : un an de coches lu avec 3 colonnes au lieu de 5. Estimation pour
  5 habitudes à série : 317 → 153 Ko par lecture.

## 3. Regardé, sans changement

- **Listes longues** : les lignes de Tâches, Courses, Notes et Habitudes sont déjà
  mémoïsées, avec des références stables. Lecture du code, sans profilage.
- **Images et polices** : `next/image` avec `sizes`, ou `<img>` différés et
  justifiés ; 2 polices préchargées (73 Ko). Rien à gagner sans effet visible.
- **Librairies lourdes** : pdfjs-dist est déjà hors du JS initial. framer-motion
  et @dnd-kit restent dans le layout, pour les raisons du rapport du 2026-11-04.
- **Index SQL** : aucun ne manque. Les conseils Supabase (lecture seule, ce jour)
  n'en signalent aucun, mais 22 index jamais utilisés. Pas de migration écrite.

## 4. À décider

1. **Formulaires du « + »** (Événement, Courses) : les charger à la demande
   allégerait encore `/` et `/taches`, mais peut retarder l'ouverture du clavier
   et gêner le hors ligne. Non fait.
2. **22 index inutilisés** : les supprimer allégerait à peine les écritures.
   Certains servent des clés étrangères. Conseil : ne rien faire.

## 5. Vérifications

- `tsc`, eslint sur les fichiers changés, build webpack : sans erreur. Vitest
  complet : 4 008 tests réussis.
- E2e mobile en pile isolée (coquille-serveur, instant-navigation, officine-rendu,
  collection, agenda, habitudes, opinions, revue, taches, aujourdhui,
  detail-pages, hors-ligne) : 180 réussis, 2 ignorés, 1 échec, 8 non lancés.
- L'échec (« crée une tâche ») existe aussi sur le code de départ dans cette pile :
  l'app s'y croit hors ligne. Hors de la pile, taches, agenda, habitudes,
  collection et officine-rendu passent (61 sur 61).
- **Non lancé** : projet `desktop`, autres specs, build Turbopack, LCP Lighthouse.
- **Non vérifié sur la vraie base** : l'extraction `rapport->…`, syntaxe documentée
  de PostgREST, testée seulement sur le faux Supabase (étendu pour l'occasion).
  Ouvrir une partie d'Officine après déploiement suffit à le confirmer.
