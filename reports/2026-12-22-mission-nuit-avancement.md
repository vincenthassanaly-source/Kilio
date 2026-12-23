# Mission de nuit (2026-12-22 au 2026-12-23)

Journal d'avancement et cadre commun. Il sert à reprendre la mission après une limite d'utilisation ou un redémarrage.

## Cadre validé par Vincent

- Coordinateur : la session principale. Exécutants : 4 à 6 agents Opus en parallèle, chacun dans son worktree.
- Axes : parcours réels (cliquer chaque bouton et formulaire), fiabilité des données (dates, fuseaux, hors ligne, synchro, doubles clics, notifications, pertes), finitions visuelles (mobile d'abord).
- Ordre : quotidien, santé et sport, pharmacie et officine, le reste.
- Arbitrages : appliquer les petits choix réversibles et les noter ; les vrais choix produit restent à Vincent. La liste « à décider » des rapports du 2026-12-18 suit la même règle.
- Fonctionnalités : seulement de petits ajouts évidents (ex. annuler une suppression). Les autres idées vont dans ce rapport.
- Mise en ligne : une PR par lot, fusion (squash) vers `kiliomain` après CI verte (`verifier` et `e2e`), vérification du déploiement Vercel, retour arrière si la production casse.
- Base réelle : ajouts non destructifs uniquement (index, contraintes sûres, règles d'accès), appliqués par le coordinateur, en dernier. Aucune modification ni suppression de données.
- Sécurité : pas d'audit dédié. Une faille croisée en route est signalée.
- Fin : rapport au plus tard à 9h (Europe/Paris) le 2026-12-23.

## Consignes aux agents

- Lire `CLAUDE.md`, `AGENTS.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `instant-nav.rig.md` et les rapports `reports/2026-12-18-mission-*.md` (ne pas refaire ce qui est fait). Les règles de fusion et de notification de `CLAUDE.md` concernent le coordinateur seul.
- Installer les dépendances dans le worktree : `cp -al /home/user/Kilio/node_modules .` (sinon `npm ci`).
- Tester l'usage réel avec Playwright (Chromium préinstallé, ne rien installer) contre un build de production : `E2E_SUPABASE_URL=http://localhost:54321 SUPABASE_SERVICE_ROLE_KEY=e2e-dummy EXPOSE_TESTING_API=1 E2E_VERROU_DESACTIVE=1 npx next build` (le faux Supabase doit répondre pendant le build), puis `e2e/pile-isolee.sh <commande>` : réseau privé, faux Supabase neuf, aucun conflit de port entre agents. 4 cœurs partagés : ne pas lancer de builds inutiles.
- Ne jamais toucher à la base réelle (aucun outil Supabase d'écriture). Aucun secret dans le code.
- Le faux Supabase est partiel : un écran vide ou en erreur peut venir de lui. Vérifier dans le code avant de conclure. Compléter ses données si besoin.
- Chaque bug corrigé a un test qui échouait avant. Ne jamais désactiver un test pour passer.
- Avant de rendre : `npm run lint`, `npm run typecheck`, `npx vitest run` verts.
- Commits petits et fréquents dans le worktree, un sujet par commit, messages en français. **Ne pas pousser, ne pas ouvrir de PR** : le coordinateur intègre.
- Rester dans son périmètre ; un problème hors périmètre est signalé, pas corrigé.
- Compte rendu final (court) : branche et commits (SHA), bugs corrigés, choix appliqués, choix à laisser à Vincent, idées, non vérifié.

## Bilan (2026-12-23 au matin)

Arrêt des agents Opus vers 3h (Paris) puis à nouveau ensuite : limite d'utilisation de 5 heures, puis limite **hebdomadaire** (remise à zéro le 24 décembre à 9h UTC).

| Lot | Périmètre | État |
|---|---|---|
| A | Accueil, coque, saisie rapide, recherche, Plus | terminé, intégré |
| B | Tâches, Agenda | terminé, intégré |
| C | Habitudes, Courses | terminé, intégré |
| D | Hors ligne, dates, notifications | terminé, intégré (Edge Functions à déployer) |
| E | Nutrition, Musculation | interrompu après ses correctifs, intégré, sans compte rendu |
| F | Pharmacie, Officine, Opinions | interrompu après ses correctifs, intégré, sans compte rendu |
| G | Notes, Journal, Documents, Carnet d'adresses | **non fait** |
| H | Collection, Films, Séries, Wishlist, Revue, Réglages | **non fait** |
| I | Finitions visuelles transverses | **non fait** |

Aucune migration appliquée, aucune Edge Function déployée, aucune donnée touchée.

## Principaux bugs corrigés

- Données : notes d'événement effacées à la modification ; coches et séries d'habitudes fausses au-delà de 1000 entrées ; correction de séance qui pouvait supprimer des données ; rejeu hors ligne dans le désordre ou abandonné ; fiches en double (notes, huiles, opinions).
- Dates : « aujourd'hui » après minuit ; récurrences du 29, 30 et 31 (tâches, calendrier exporté) ; changement d'heure ; échéances de révision en jours de Paris.
- Calculs : ingrédient en pièces compté en grammes (3 œufs = 3 g) ; « 1.5 L » lu « 5 L » dans les Courses.
- Usage : double tap ou double Échap qui quittait la page ; bandeau de séance par-dessus le bouton « + » ; recherche sensible aux accents ; saisie perdue après une erreur réseau.

## À faire par toi (ou sur ton accord)

1. **Edge Functions** à redéployer (les correctifs de notifications n'agissent qu'après) : `envoyer-rappels-taches`, `envoyer-briefing-matin`, `envoyer-rappel-vidage`, `envoyer-alertes-nutrition`, `envoyer-rappel-repos`, `nettoyage-auto`. Toutes avec `verify_jwt`. Ne pas toucher `envoyer-revue-hebdo`.
2. **Migration** `supabase/migrations/20261222230000_taches_recurrence_jour.sql` (colonne facultative, non destructive) : sans elle, une tâche du 31 calée en février ne revient pas au 31.
3. Vérifier que le cron `bilan-hebdo` ne tourne plus (sinon deux notifications hebdomadaires).

## Choix pour toi

- Corriger un jour passé depuis l'Historique des habitudes (recommandé).
- Zones tactiles sous 44 px (coche de tâche 22 px, filtres 41 px).
- Événements sur plusieurs jours ; modifier une seule date d'une série.
- Proposer les notes dès la création d'un événement ; masquer les tâches terminées dans la recherche.
- Fonctions déployées mais absentes du dépôt (`envoyer-bilan-hebdo`, `envoyer-rappels-documents`, `envoyer-rappels-seances`, `tmp-import-docs-balcons`) : à supprimer après vérification de leurs crons.

## Choix appliqués (réversibles)

Pastille « Hors ligne » en bas ; action hors ligne abandonnée après 24 h ; 15 min de tolérance sur les rappels ; minuit enregistré 23:59 ; Historique des habitudes arrêté au mois en cours ; objectif d'habitude entre 0,01 et 100 000.

## Non vérifié

Téléphone réel, vraies notifications push, vraie base, envoi réel de photos, Edge Functions sous Deno.

## Mission 2 (2026-12-23) : finir les modules puis les finitions

Cadre : mêmes règles que la mission 1, sauf que tout arrive dans une PR **non fusionnée** (Vincent fusionne en le demandant). Ni migration ni déploiement par les agents. Agents Opus.

| Lot | Contenu | Branche | État |
|---|---|---|---|
| G | Notes, Journal, Documents, Carnet d'adresses | nuit2/lot-g | fait |
| H | Collection, Films, Séries, Wishlist, Revue, Réglages | nuit2/lot-h | fait |
| I | Finitions visuelles transverses (mobile, texte agrandi, cibles tactiles, liste « à décider ») | nuit2/lot-i | fait |

Base : 7ed7e479. Déclencheur de reprise : trig_01NbAGeJVoDcGcQ4vSmwi7zt (à désactiver à la fin).

Fonctions Edge redéployées le 2026-12-23 : envoyer-rappels-taches, envoyer-briefing-matin, envoyer-rappel-vidage, envoyer-alertes-nutrition, envoyer-rappel-repos, nettoyage-auto (verify_jwt conservé). envoyer-revue-hebdo non touchée.

### Bilan

Trois lots intégrés sur claude/practical-gates-y2yhg2, dans une PR à fusionner par Vincent.

**À trancher par Vincent**
1. Renommer une collection avec un nom déjà pris : faut-il le refuser, comme à la création ?
2. Note modifiée puis fermée : enregistrement automatique, ou « Reprendre » (actuel) ?
3. Cibles sous 44 px qui demandent de changer le dessin : cases de l'accueil et de la Revue, bascule ajout/recherche, outils du Journal, jours du Bilan et du calendrier.
4. Le « + » flottant couvre parfois du contenu (« Planifier » sur l'accueil).
5. Sous 1280 px, un toast peut encore couvrir un formulaire placé dans la page.
6. Texte à 20 px : champ « Ajoute… » tronqué, longs noms de courses et lignes de Listes & tags serrés.
7. Agenda : espace en trop au-dessus du titre, bandeau de la semaine non collant.

**Non vérifié** : vrai téléphone et Safari, vrais TMDB, Supabase et IA, notifications reçues sur l'appareil.

**Attention** : `E2E_TMDB_URL` (src/lib/films/tmdb.ts) sert au banc de test local et ne doit jamais être posée sur Vercel.
