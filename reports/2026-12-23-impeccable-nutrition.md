⚠️ DEGRADED: single-context (aucun outil de sous-agent exposé)

# Critique design et audit fonctionnel du module Nutrition (23/12/2026)

Périmètre : `src/app/(app)/nutrition` (Carnet, Bilan, Recettes, Menus), ses actions serveur et `src/lib/nutrition`. Aucune migration, aucune écriture dans la base réelle.

Questions skipped: exécution en sous-agent, sans outil pour interroger Vincent ; les choix de produit sont listés plus bas.

## Méthode

- Lecture de tout le code du module, suivi de chaque bouton jusqu'à son effet final (`click-path-audit`).
- Critique `impeccable` avec PRODUCT.md et DESIGN.md. Le détecteur automatique ne trouve rien (0 signalement).
- Captures avant et après sur un build de production avec le faux Supabase du dépôt : 390 px clair et sombre, 320 px clair. Aucun débordement horizontal, aucune erreur de page.

## Critique design

Module de type « Operate ». Il est propre au produit, pas générique : anneau kcal, verdict du Bilan en trois niveaux, moments de repas, lien Menus vers Courses. Clair et sombre sont cohérents. Les défauts restants étaient surtout des états et des cas limites.

Notes sur 4, attribuées à la lecture (avant corrections) :

| Heuristique de Nielsen | Note | Constat principal |
|---|---|---|
| Visibilité de l'état | 3 | Catalogue d'ajout périmé jusqu'à 5 minutes |
| Langage de l'utilisateur | 4 | Vocabulaire simple et constant |
| Contrôle et liberté | 2 | Retour perdait l'édition d'une recette |
| Cohérence | 3 | Protéines en alerte, contre PRODUCT.md |
| Prévention des erreurs | 2 | Valeurs nutritionnelles effacées en silence |
| Reconnaissance | 3 | Calendrier du mois lisible par la couleur seule |
| Efficacité | 3 | « oeuf » ne trouvait pas « Œuf » |
| Sobriété | 3 | Menus longs quand la semaine est vide |
| Récupération après erreur | 2 | Une panne se lisait « recette introuvable » |
| Aide | 3 | Impasse quand un aliment n'existe pas |
| **Total** | **28/40** | |

## Corrigé

### Perte de données et informations fausses

1. **Valeurs nutritionnelles effacées.** Enregistrer une recette avec le volet replié, ou une recette « Manuel » qui portait des valeurs, les vidait toutes les seize.
2. **Pesée supprimée puis ressaisie.** À la même date, le nouveau relevé restait invisible ; ressaisi dans les six secondes, il était effacé par la suppression en attente.
3. **Panne sur la fiche recette.** Elle s'affichait « introuvable » ou « Aucun ingrédient, 0 kcal ». C'est maintenant l'écran d'erreur avec « Réessayer ».
4. **Repas supprimé ailleurs.** Le corriger dans le Carnet ou les Menus affichait « modifié » sans rien écrire.
5. **Suppression d'une recette.** Ses repas passés du Carnet et des Menus partent avec elle, sans que rien ne le dise. Le message annonce maintenant combien.
6. **Catalogue d'ajout périmé.** Une recette neuve y manquait, une recette corrigée y gardait ses anciennes kcal.
7. **Objectifs illisibles dans les Menus.** Une panne se lisait « pas d'objectif défini ».
8. **Recette sans ingrédient.** Elle affichait « 0 kcal » et passait le filtre « < 300 kcal ».

### Parcours

9. Retour ferme l'édition d'une recette au lieu de la quitter.
10. « oeuf » trouve « Œuf » (Carnet, Recettes, ingrédients). La recherche des Recettes accepte plusieurs mots dans le désordre.
11. Une recette manuelle sans étape a un bouton « Ajouter des étapes » ; c'était impossible.
12. Le catalogue déjà chargé reste affiché si son rafraîchissement échoue.
13. Glisser sur le voile d'une feuille ne change plus le jour derrière elle.
14. Tirer pour actualiser fonctionne aussi dans le Carnet et les Menus.
15. Le moment proposé sur la fiche recette suit l'heure de Paris, pas celle du serveur.
16. Une panne sur l'entraînement ou les jours libres ne remplace plus tout l'écran du Bilan ou des Menus.
17. Quantité trop grande : « − » revient au maximum au lieu de repartir de zéro.
18. Recherche sans résultat : bouton pour tout effacer dans les Recettes, et rappel que les aliments s'ajoutent avec Claude.
19. « Envoyer aux Courses » ne dit plus « Planifie des repas » quand tous sont déjà mangés.

### Design et accessibilité

20. Les protéines ne passent plus jamais en alerte dans le Résumé du jour.
21. À 320 px, l'anneau se resserre : « Protéines » et sa valeur ne se touchent plus.
22. Chaque jour du calendrier du mois porte le signe de la légende, plus seulement une couleur.
23. Ingrédients et étapes : « Modifier » dit ce qu'il modifie, le focus entre dans le champ puis revient au bouton, Entrée enregistre.
24. Ajout d'un repas : le focus suit d'une étape à l'autre, le nom de l'aliment n'est plus coupé, « Pièces / Grammes » a plus de place.
25. Une erreur de pesée est rattachée au champ concerné.

## À décider par Vincent

- **Garder les repas passés quand une recette est supprimée.** La base les efface en cascade. Les conserver demande une migration.
- **DESIGN.md contredit PRODUCT.md.** Le premier parle encore d'alerte pour « kcal ou macro », le second exclut les protéines. J'ai suivi PRODUCT.md.
- **Repas du Carnet venu d'un menu.** Le corriger dans le Carnet ne change pas le menu (l'inverse fonctionne).

## À corriger dans le code partagé (non touché)

- La pastille « Hors ligne » recouvre le bouton « Ajouter un repas » (`IndicateurConnexion`).
- `useBackClose` : après la création d'une recette, il faut un Retour de plus sur la liste. Constaté dans le navigateur ; tout formulaire d'ajout qui redirige est sans doute concerné.
- `TabSwipeWrapper` réagit aussi aux touchers venus d'une feuille ; corrigé seulement pour le Carnet et les Menus.
- `normalizeSearch` ne traite pas « œ » : même limite probable dans les autres recherches.

## Laissé tel quel

- Pas d'enregistrement hors ligne pour la nutrition : la saisie reste à l'écran avec un message.
- Changer un objectif réécrit aussi le jugement des jours passés du Bilan.
- Retour, pendant l'édition des objectifs, quitte le Carnet.
- Les Menus d'une semaine vide restent longs : chaque créneau garde sa cible de 44 px.

## Vérifications

- Typecheck et lint sans erreur (deux avertissements anciens, hors module).
- Suite Vitest : deux échecs dans `LignesGestion.test.tsx`, qui cherchait l'ancien nom du bouton « Modifier ». Test adapté puis relancé seul.
- Playwright, build de production : 236 tests réussis (saisie, coquille serveur, fiches, navigation).
- Vérifié dans le navigateur : Retour pendant l'édition, enregistrement, focus des lignes, adresse de recette invalide.

Non testé : iPhone réel, lecteur d'écran réel, gestes tactiles de tirage et de glissement dans un navigateur (glissement couvert par un test unitaire).
