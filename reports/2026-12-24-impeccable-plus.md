# Plus : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/plus`, la grille (`ModulesGrid`, utilisée seulement ici), l'ordre et l'épinglage (`src/lib/navigation`, `src/app/actions/preferences-navigation.ts`). La barre du bas a été relue, pas modifiée. Aucune migration, aucune écriture en base réelle, **aucun changement d'apparence** (hors texte des messages d'échec).

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px), avec vrais gestes tactiles simulés, requêtes coupées et deux écrans ouverts en même temps. `impeccable detect` : aucun signalement, mais en lecture de code seule.

## Critique design

La page est claire : une tuile par module, un indice visible, « Terminé » en vert Kcal. Les défauts étaient dans le geste et l'enregistrement, pas dans l'image.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 2 | après deux échecs, un ordre jamais enregistré restait affiché |
| Langage | 4 | « Appui long », « Terminé » |
| Contrôle | 1 | au doigt, tout trajet vertical annulait le déplacement |
| Cohérence | 3 | cascade d'apparition non plafonnée, contrairement à Collection et Opinions |
| Prévention des erreurs | 1 | un écran périmé écrasait l'ordre personnalisé |
| Reconnaissance | 3 | l'indice ne change pas en mode édition |
| Efficacité | 3 | épinglage impossible sans glisser |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | « réessaie », même hors ligne |
| Aide | 3 | un indice, bien placé |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | **Au doigt, déplacer une tuile vers le haut ou l'épingler dans la barre échouait** : le navigateur prenait le geste pour un défilement et annulait (`pointercancel`, reproduit dans Chromium). C'est une cause plausible des ratés notés le 2026-09-05 | tant qu'une tuile est saisie, la grille retient le défilement ; le capteur de dnd-kit n'est pas touché, un balayage simple défile toujours |
| Haute | **Ordre personnalisé perdu** : chaque geste réécrit la liste entière. Un second écran resté ouvert effaçait l'ordre fait ailleurs (reproduit). Même chemin quand l'ordre par défaut s'affiche pendant une panne de la base (couvert en test unitaire) | l'écriture transmet l'ordre que l'écran croyait enregistré ; s'il ne correspond plus, rien n'est écrasé, l'ordre réel s'affiche avec un message |
| Moyenne | Deux déplacements en échec : retour à l'ordre du premier, jamais enregistré | retour au dernier ordre confirmé par le serveur, un seul message |
| Moyenne | Un ordre changé ailleurs n'apparaissait qu'au rechargement complet | repris au retour au premier plan, sauf si un geste est en cours d'enregistrement |
| Moyenne | Ligne de préférences absente : l'enregistrement « réussissait » sans rien écrire | erreur, donc message |
| Basse | Hors ligne : message d'échec vague | « Pas de connexion : la disposition d'avant est rétablie. » |
| Basse | Clavier : « Terminé » et Échap faisaient perdre le focus | focus rendu à la première tuile, ou à celle de la poignée |
| Basse | Module enregistré deux fois : deux tuiles identiques | une seule |

## Vérifié, rien à corriger

- Réordonner au clavier, annonces en français, poignées de 44 px et nommées, « Terminé » : zone de tap de 47 px.
- Pas de débordement à 320 px. Toucher un onglet depuis le mode édition, puis Retour : bon écran.
- `loading.tsx` n'est pas modifié ; le HTML de la page non plus.

## À décider

1. **À essayer sur ton téléphone** : appui long, puis monter une tuile, puis en glisser une dans la barre du bas. Deux tentatives de septembre sur ce geste avaient dû être retirées après essai réel ; celle-ci est différente et plus petite, mais seul le téléphone tranche.
2. **Épingler sans glisser** : impossible au clavier ou au lecteur d'écran. Il faudrait un menu sur la poignée (« Mettre dans la barre du bas »).
3. **Entrer en mode édition sans appui long** : au clavier, seulement par Réglages. Un bouton « Modifier » dans l'en-tête réglerait le point.
4. **Texte en mode édition** : l'indice pourrait devenir « Glisse une tuile… ou pose-la sur la barre du bas ».
5. **Cascade d'apparition** : la 19e tuile finit d'apparaître après environ 0,75 s, à chaque visite. Collection et Opinions plafonnent le délai vers 0,3 s.

## Partagé, non modifié

- `BottomNav` : l'onglet « Plus » fait 39 px de large à 390 px d'écran, 31 px à 320 px (hauteur 57 px), sous la règle des 44 px.
- La pastille « Hors ligne » recouvre le texte des tuiles au-dessus de la barre.

## Tests

18 cas unitaires ajoutés (file d'enregistrement, écran périmé, actions, focus, défilement retenu, doublon) et 2 e2e (geste tactile, écran périmé). Le test e2e de la poignée enregistrait son déplacement et faussait le projet suivant : il n'enregistre plus rien.

- `tsc`, eslint sur les fichiers changés, 3 937 tests unitaires, `next build --webpack` : verts.
- e2e `preferences-navigation` et `coquille-serveur` : 140 sur 140, bureau et mobile.

## Non testé

- Téléphone réel (Brave sur Android en particulier), iOS, lecteur d'écran.
- Vraie coupure réseau : simulée par des requêtes interrompues.
- Deux écritures exactement simultanées depuis deux appareils : la vérification et l'écriture sont deux requêtes, un intervalle très court subsiste.
- Le reste de la suite e2e, laissé à la CI. Build Turbopack, impossible ici.
