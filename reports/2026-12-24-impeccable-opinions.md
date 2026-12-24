# Opinions : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/opinions`, `src/lib/opinions`, `src/app/actions/opinions*.ts`. Aucune migration, aucune écriture en base réelle, aucun code partagé modifié.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %). `impeccable detect` : aucun signalement, en lecture de code seule.

## Critique design

L'écran courant est clair et posé : partis notés sur la même grille, arguments pour et contre au même rang, « Ce n'est pas une recommandation de vote ». Les défauts étaient dans le réseau faible et dans l'éditeur d'idée.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 1 | hors ligne : « Idée introuvable » ; « Lu » restait coché alors que rien n'était enregistré |
| Langage | 3 | « Fiscalité · Plutôt », « Fortement état » |
| Contrôle | 2 | une saisie abandonnée revenait ; coche irrattrapable sous le filtre |
| Cohérence | 3 | pas de bandeau « Actualisation impossible », présent dans Tâches et Courses |
| Prévention des erreurs | 3 | nouveau programme créé mais pas affiché |
| Reconnaissance | 3 | cases « Lu » toutes nommées pareil au lecteur d'écran |
| Efficacité | 4 | saisie rapide, « Prochaine non lue », saut par thème |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | erreur affichée loin du bouton touché |
| Aide | 3 | axes et couverture expliqués |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Une relecture en échec (réseau faible, juste après « Enregistrer » par exemple) remplaçait l'éditeur par une erreur et effaçait la saisie en cours ; même effet sur la liste et les partis | les données restent, avec « Actualisation impossible » et « Réessayer » |
| Haute | Hors ligne : « Idée introuvable. Elle a peut-être été supprimée. » | « Pas de connexion. L'idée s'affichera dès ton retour en ligne. » ; idem pour la liste, les partis, les priorités |
| Haute | Hors ligne, « Lu », favori et priorité restaient affichés comme choisis alors que le message disait « rien n'a été enregistré » | retour à la dernière valeur confirmée ; une lecture déjà partie n'efface plus la coche |
| Haute | « Quitter sans enregistrer » n'abandonnait rien : la saisie revenait en rouvrant l'idée, car Next garde l'écran caché (reproduit dans l'ancien code) | saisie vraiment abandonnée |
| Haute | Idée retouchée depuis le chat pendant une saisie : enregistrer remettait tous les autres champs à leur ancienne valeur (récupérable dans l'historique) | fusion champ par champ |
| Moyenne | Texte tapé pendant l'envoi d'une idée rapide : effacé | conservé |
| Moyenne | Saisie non enregistrée perdue si Next a retiré l'écran de sa mémoire | gardée en mémoire et reprise, avec « Les abandonner » |
| Moyenne | Priorités non lues : « Normal » partout, « 0 définie », et proximité calculée sans elles sans le dire | état réel affiché, et une phrase au-dessus du classement |
| Moyenne | Sous « Non lues » ou « Favoris », la proposition disparaissait au tap | message avec « Annuler » |
| Moyenne | Nouveau programme sans date rangé derrière l'ancien : la proposition suivante partait dans le mauvais | le programme ajouté est affiché |
| Moyenne | Idée validée dont on retire le thème : impossible à remettre en brouillon | le statut change d'abord |
| Moyenne | Formulaire de parti fermé pendant l'envoi : échec muet | message d'erreur |
| Moyenne | 320 px et texte à 200 % : nom du parti coupé lettre par lettre | la proximité et le menu passent dessous ; rien ne change à 390 px |
| Basse | Neutralité : deux partis au même pourcentage classés 1 et 2 | même rang |
| Basse | Neutralité : si un seul des deux arguments est rédigé, l'autre manquait sans un mot | « Pas encore rédigé. » |
| Basse | Textes : « Plutôt », « Fortement état », « Pas encore de position » pour un parti | « Plutôt convaincu », « Fortement État », « Aucune proposition » |
| Basse | Focus perdu après un choix dans le menu « … » ; menu ouvert derrière Tab ; cases « Lu » indistinctes ; erreur de « Valider » affichée loin du bouton | corrigés |

## Vérifié, rien à corriger

- Cibles : 44 px partout. Seuls la case « Lu » et le lien de retour mesurent moins, avec une zone de tap étendue. Les mots définis dans le texte restent à la hauteur de la ligne.
- Pas de défilement horizontal de la page. Double tap sur « Ajouter » : une seule idée.

## À décider

1. **Noms des pôles.** « Ouverture / Souveraineté », « Libertés / Autorité » et « Écologie / Productivisme » ne sont pas à égalité : le premier mot sonne mieux que le second. Une piste : « Ouverture / Fermeté », « Libertés / Ordre », « Écologie / Croissance ». Le skill `kilio-opinions` emploie peut-être les mêmes mots.
2. **Classement et couverture.** Un parti comparé sur 1 position sur 20 peut passer premier avec 100 %. La pastille « Couverture partielle » le dit, mais le rang compte autant. Option : ranger ces partis à part.
3. **« Lu » et favori hors ligne.** Aujourd'hui le geste est refusé, avec un message. Le mettre dans la file hors ligne demande de toucher `lib/offline` et de rejouer la file à l'affichage, comme Courses.
4. **Saisie et rechargement.** Le brouillon d'une idée vit en mémoire seulement, comme au Journal : il ne survit pas à la fermeture de l'app. L'écrire sur le téléphone y laisserait des opinions politiques en clair.
5. **Texte d'une proposition modifié.** Son explication et sa coche « Lu » restent, même si elles ne correspondent plus.

## Partagé, non modifié

- `Modal` : toucher le fond ou Échap ferme « Modifier la proposition » et perd la saisie (déjà signalé pour Tâches).
- `SegmentedControl` : à 320 px et texte à 200 %, le dernier choix sort du cadre (« Prioritaire », « +2 »).
- La pastille « Hors ligne » touche « Supprimer l'idée » en bas de l'éditeur.
- Le service worker ne garde pas `/opinions` : l'écran ne s'ouvre pas sans réseau.

## Tests

- Tests unitaires ajoutés : états réseau, retours après échec, fusion, reprise et abandon de la saisie, ordre statut puis champs, rang, textes, focus. Neuf des douze tests d'états réseau échouent sur l'ancien code ; les trois autres passaient déjà et servent de garde.
- Non couverts par un test : l'affichage du nouveau programme, l'échec d'un formulaire fermé, le retour à la ligne à 320 px (vu sur capture).
- `tsc`, eslint sur les fichiers changés, 3 942 tests unitaires et `next build --webpack` : verts.
- e2e `opinions.spec.ts` (deux cas ajoutés) et `opinions-onglets.spec.ts` : 14 sur 14, bureau et mobile.
- Dans ce conteneur, un cas de `courses.spec.ts` et un de `notes.spec.ts` échouent, à l'identique sur l'ancien code. Cause non cherchée.

## Non testé

- Téléphone réel, clavier virtuel, lecteur d'écran.
- Vraie coupure réseau : simulée dans les tests unitaires seulement.
- Un vrai programme de parti (des dizaines de propositions) : les captures n'en ont que deux.
- Le reste de la suite e2e, laissé à la CI. Build Turbopack, impossible ici.
