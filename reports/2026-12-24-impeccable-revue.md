# Revue : audit impeccable et fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Audit et corrections faits par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/revue`, `src/lib/revue`, `src/app/actions/revue-assistant.ts`. Aucune migration, aucune écriture en base réelle, aucun code partagé modifié.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %, réseau coupé). `impeccable detect` : aucun signalement, mais en lecture de code seule (les règles qui demandent une page rendue n'ont pas tourné).

## Audit

L'écran au repos est sain. Les défauts étaient dans les états intermédiaires (données manquantes, relecture en échec) et dans l'assistant IA.

| Dimension (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| Accessibilité | 2 | contenu des jours muet au lecteur d'écran, focus perdu |
| Performance | 4 | données préchargées, fenêtre IA chargée à la demande |
| Thème | 4 | jetons partout, sombre correct |
| Adaptation | 3 | tuiles qui débordaient à 200 % |
| Intégrité | 2 | états faux, Retour qui quittait l'écran |
| **Total** | **15/20** | |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Sans réseau et sans données : zéros, « Rien en retard. Tout est à jour. » et sept jours « Libre ». Même défaut si seul l'agenda manquait encore | message « Pas de connexion » ou squelette tant qu'une des trois lectures manque |
| Haute | Une relecture en échec (après un report, par exemple) remplaçait toute la revue déjà chargée par une erreur | la revue reste, avec le bandeau « Actualisation impossible » et « Réessayer », comme Tâches et Courses |
| Haute | Assistant IA ouvert, le bouton Retour d'Android quittait la Revue et perdait la réponse | Retour ferme la fenêtre |
| Haute | Constats de l'IA amputés de leur premier nombre : « 12 tâches terminées » devenait « tâches terminées » ; « -0,6 kg » perdait son signe | seules les vraies puces et les numéros de liste sont retirés |
| Moyenne | Replanification en échec : les propositions décochées disparaissaient, et les tâches déjà déplacées restaient affichées à l'ancienne date | liste et choix conservés, tâches relues |
| Moyenne | Une tâche redatée entre la proposition et « Replanifier » était écrasée | seules les tâches encore en retard sont déplacées |
| Moyenne | Replanification finie après la fermeture : elle fermait la fenêtre ouverte entre-temps ; un échec restait muet | chaque fenêtre a son identité ; l'échec passe en message |
| Moyenne | Planning de travail illisible : l'IA recevait « pas de travail » pour chaque jour | rien n'est dit du travail |
| Moyenne | Fuseau : notes écrites entre 0 h et 1 h ou 2 h le premier jour oubliées ; habitude créée la nuit comptée un jour trop tôt | bornes à l'heure de Paris, testées autour du 25 octobre |
| Moyenne | Lecteur d'écran : un jour s'annonçait « Ouvrir lundi… » sans charge, rendez-vous ni tâches | description reliée au lien |
| Moyenne | Focus perdu à la fermeture de l'assistant et pendant « Régénérer » | rendu au bouton « Assistant IA », ou gardé dans la fenêtre |
| Basse | Santé sans réseau : squelette sans fin | message |
| Basse | Assistant sans réseau : « rien n'a été enregistré » pour une simple lecture | « l'assistant a besoin du réseau » |
| Basse | 320 px et texte à 200 % : libellés hors des tuiles | retour à la ligne ; rien ne change aux tailles courantes |
| Basse | Durée maximale de la page non fixée alors que Gemini peut prendre 30 s | 60 s, comme Documents et Journal |

## Vérifié, rien à corriger

- Fenêtres J-6 à J et J+1 à J+7 : jour de Paris, arithmétique en UTC, insensible au changement d'heure. La notification applique les mêmes bornes.
- Passage de minuit : l'écran est redemandé au serveur (code partagé, lu et non rejoué).
- Cibles : 44 px, zone de tap étendue comprise. Pas de débordement horizontal.

## À décider

1. **Replanifier avec l'IA n'a pas d'« Annuler »**, alors que le report à la main en a un. Jusqu'à 15 tâches changent de date d'un coup.
2. **Séances et kcal ne couvrent pas la même période.** Les séances suivent la semaine du lundi au dimanche, le reste les 7 derniers jours. Une revue faite le lundi affiche donc 0/3 séances. Sans effet le dimanche.
3. L'heure d'une tâche n'apparaît pas dans « Les 7 prochains jours » (un point à la place), contrairement aux rendez-vous.
4. Au-delà de 15 retards, l'IA ne traite que les 15 plus anciens, sans le dire.

## Partagé, non modifié

- `/revue` rouverte sans réseau tombe sur « Hors connexion » : le service worker ne garde que l'accueil et la séance (`public/sw.js`, même constat que Courses).
- Reporter un retard hors ligne échoue avec un message au lieu de partir dans la file (`useReporterTaches`, module Tâches).
- Clé Gemini absente : le message technique « Clé GEMINI_API_KEY absente sur le serveur » s'affiche tel quel (`lib/gemini`).

## Tests

14 cas unitaires ajoutés et un e2e (`e2e/revue.spec.ts`, Retour ferme l'assistant).

- `tsc`, eslint sur les fichiers changés, 3 933 tests unitaires et `next build --webpack` : verts.
- e2e Revue : verts, bureau et mobile, sur la version finale. `aujourdhui`, `coquille-serveur` et `parite` ont tourné avant le dernier ajustement (tuiles) ; seule la partie `/revue` de `coquille-serveur` a été relancée.
- 2 échecs dans `parite.spec.ts` (retour au premier plan, sur `/courses`, bureau et mobile). Cause probable, non démontrée ici : la pile isolée se croit hors ligne, piège déjà décrit dans le rapport Tâches. À confirmer par la CI.

## Non testé

- Téléphone réel, vrai bouton Retour d'Android, lecteur d'écran.
- Réponses réelles de Gemini : elles sont simulées dans les tests unitaires, et l'API n'est pas joignable dans le banc.
- Captures avec des retards ou des jours remplis : les données de test n'en contiennent pas sur la période, ces cas ne sont couverts que par des tests unitaires.
- Build Turbopack, impossible ici.
