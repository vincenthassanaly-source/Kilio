# Courses : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/courses`, `src/lib/courses`. Aucune migration, aucune écriture en base réelle, aucun code partagé modifié.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %), avec réponses ralenties et requêtes coupées. `impeccable detect` : aucun signalement, mais en lecture de code seule (les règles qui demandent une page rendue n'ont pas tourné).

## Critique design

L'écran courant est sain : un geste central, des rayons lisibles, « Annuler » partout. Les défauts étaient dans le réseau faible, c'est-à-dire en magasin.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 1 | un ajout « enregistré » disparaissait de l'écran ; actualisation en échec muette |
| Langage | 4 | « à prendre », « pris », « Supprimer » |
| Contrôle | 3 | article ajouté hors ligne ni cochable ni supprimable |
| Cohérence | 4 | alignée sur Tâches et DESIGN.md |
| Prévention des erreurs | 3 | suggestion « remettre » pour un article déjà à prendre |
| Reconnaissance | 3 | renommage caché derrière l'appui long |
| Efficacité | 4 | ajout multiple, habituels, F2 |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | la mauvaise saisie était rendue après un échec |
| Aide | n/a | app à un seul utilisateur |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Réseau faible : un ajout ou un renommage mis en file disparaissait de l'écran environ 5 s (mesuré), plus si le réseau restait mauvais, parce que la relecture ignorait la file. Même chemin de code pour la suppression, non reproduite | la lecture côté client rejoue la file par-dessus la réponse du serveur (`lib/courses/attente.ts`) ; idem à l'ouverture et au retour au premier plan |
| Haute | Deux ajouts rapprochés dont le premier échoue : le champ rendait le second, le premier était perdu. Et si une frappe était en cours, rien n'était rendu | la saisie échouée revient devant la frappe en cours ; le message nomme les articles |
| Haute | Hors ligne sans données : « Aucun article pour l'instant » | « Pas de connexion. La liste se chargera dès ton retour en ligne. » |
| Moyenne | Portail captif, 502 ou page datant d'avant un déploiement : geste annulé | mis en file, comme une coupure réseau (toutes ces actions sont rejouables) |
| Moyenne | « Annuler » une suppression : une relecture déjà partie pouvait effacer l'article restauré | relecture annulée d'abord |
| Moyenne | Actualisation en échec sans un mot | bandeau « Actualisation impossible » et « Réessayer », comme Tâches |
| Moyenne | 320 px et texte à 200 % : noms coupés toutes les deux lettres | « Supprimer » passe dessous ; aucun changement aux tailles courantes |
| Basse | « Annuler » affiché comme réussi si la file locale est indisponible | message d'échec |
| Basse | Suggestion de « remettre » un article déjà à prendre | écartée |
| Basse | Message d'ajout peu fiable au lecteur d'écran ; erreur non reliée au champ ; focus perdu après F2 | zone d'annonce permanente, `aria-invalid` et description, retour à la coche |

## Vérifié, rien à corriger

- Trois coches rapprochées avec réponses ralenties de 700 ms : aucune ne revient en arrière.
- Cibles : 44 px (la coche visible fait 22 px, sa zone de tap 44). Pas de débordement horizontal.

## À décider

1. **Ouvrir Courses sans réseau.** Le service worker ne garde que l'accueil et l'écran de séance : `/courses` rouvert hors ligne tombe sur « Hors connexion ». C'est le manque le plus gênant en magasin. Il touche `public/sw.js` (partagé).
2. Un article ajouté hors ligne ne peut être ni coché ni supprimé avant l'envoi. Le lever demande que l'identifiant soit créé sur le téléphone.
3. « Tout est dans le chariot ! » reste affiché tant que des articles pris existent, donc parfois des jours après.
4. Renommer est inaccessible à un lecteur d'écran tactile (appui long ou F2 seulement).

## Partagé, non modifié

- File hors ligne : une suppression annulée puis refaite en ligne avant le rejeu peut être défaite par l'ancienne restauration (`idsActionsPerimees` ne couvre pas ce cas ; lu dans le code, non reproduit).
- Hors ligne, chaque coche affiche deux messages : « pris · Annuler » et « Enregistré, sera synchronisé… ».
- Le message « Pas de connexion » existe maintenant dans Films, Habitudes et Courses : à partager.

## Tests

20 cas unitaires ajoutés (file rejouée, échecs d'ajout, états de la liste, annulation, focus, clés, suggestions) et un e2e « un ajout mis en file reste affiché, puis part au rejeu ».

- `tsc`, eslint sur les fichiers changés, 3 919 tests unitaires et `next build --webpack` : verts.
- e2e `courses.spec.ts` : 12 sur 12, bureau et mobile. `coquille-serveur.spec.ts` : vert avant le dernier ajustement (retour à la ligne de « Supprimer »), non relancé depuis.

## Non testé

- Téléphone réel, clavier virtuel, appui long tactile, lecteur d'écran.
- Vraie coupure réseau : elle est simulée par des requêtes interrompues. Le portail captif et l'annulation concurrente ne sont couverts que par des tests unitaires.
- Le reste de la suite e2e, laissé à la CI. Build Turbopack, impossible ici.
