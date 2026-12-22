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

## Lots

| Vague | Lot | Périmètre | État |
|---|---|---|---|
| 1 | A | Aujourd'hui, coque, barre du bas, Plus, saisie rapide et naturelle, recherche globale | à lancer |
| 1 | B | Tâches, Agenda | à lancer |
| 1 | C | Habitudes, Courses | à lancer |
| 1 | D | Transversal : hors ligne, file de synchro, service worker, dates et fuseaux, notifications push, Edge Functions | à lancer |
| 1 | E | Nutrition, recettes, Musculation | à lancer |
| 2 | F | Pharmacie, Officine, Opinions | en attente |
| 2 | G | Notes, Journal, Documents, Carnet d'adresses | en attente |
| 2 | H | Collection, Films, Séries, Wishlist, Revue, Réglages | en attente |
| 3 | I | Finitions visuelles transverses (mobile, texte agrandi, cibles tactiles, liste « à décider ») | en attente |

## Journal

- 2026-12-22 23:20 (Paris) : base de départ lint 0 erreur, typecheck 0 erreur, 3455 tests verts. Tâches planifiées « reprise » (horaire) et « rapport final » (8h21) créées.
