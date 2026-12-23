# Audit approfondi du module Wishlist (2026-12-23)

Périmètre : `src/app/(app)/wishlist`, `src/app/actions/wishlist.ts`, `src/lib/wishlist/envies.ts` et leurs tests. Aucune migration, aucune écriture en base : les essais dans le navigateur tournent contre le faux Supabase (`e2e/mock-supabase.mjs`).

Méthode : lecture complète du code, suivi de chaque bouton jusqu'à l'état final, essais dans Chromium (390 px de large, hauteurs de 560 à 844 px, clair et sombre), détecteur `impeccable` (aucun constat).

## Corrigé

### Gênant au quotidien

1. **Tap perdu sur « Ajouter » ou « Enregistrer » après avoir tapé une étiquette.** Quitter le champ ajoutait la pastille (et le champ « Pour qui » avec « Cadeaux ») entre l'appui et le relâchement : le bouton descendait sous le doigt (de 78 à 122 px) et rien n'était enregistré. Reproduit à 560, 620, 664 et 740 px de haut, pas à 844 px. Le champ garde maintenant le focus pendant l'appui, et l'étiquette en cours de frappe est enregistrée avec l'article.
2. **Hors ligne, squelette sans fin.** Une liste jamais chargée restait en attente sans explication. Un message l'indique, et la liste se charge au retour du réseau.
3. **Une relecture ratée cachait toute la liste** derrière un écran d'erreur. Les articles restent affichés, avec « La liste n'est peut-être pas à jour » et « Réessayer ».
4. **Message technique en anglais** (« Failed to fetch ») quand l'appel n'atteignait pas le serveur : remplacé par un message en français.
5. **Article ajouté pendant qu'un filtre est actif** : il restait caché et semblait perdu. Le filtre est retiré s'il cache le nouvel article.

### Courses entre actions

6. **Article ajouté avant la fin du premier chargement** : la liste ne montrait plus que lui. Elle est maintenant relue, et une lecture partie avant l'écriture ne peut plus effacer le changement.
7. **Feuille rouverte pendant l'animation de fermeture** : le formulaire gardait la saisie de l'article précédent, qu'un « Enregistrer » aurait écrite sur le nouveau. Chaque ouverture repart d'un formulaire neuf.
8. **Feuille fermée pendant l'envoi** : l'échec passait inaperçu, et un succès tardif refermait la feuille ouverte ensuite. L'échec s'affiche en toast, et un envoi ne referme que sa propre feuille. « Annuler » est désactivé pendant l'envoi, qu'il n'arrêtait pas ; la croix ferme toujours.
9. **Double tap pendant la fermeture** : article créé en double, ou deux suppressions dont une seule annulable. Un seul envoi, une seule suppression.

### Photos, accessibilité, serveur

10. **Photo qui ne charge pas** : vignette vide, remplacée par le pictogramme (liste et formulaire).
11. **Formulaire de modification** : la photo entière (jusqu'à 1600 px) était téléchargée pour une vignette de 72 px. Elle passe par l'optimiseur d'images.
12. **Filtre** : le nombre d'articles est annoncé aux lecteurs d'écran. Le filtre actif ne se perd plus si la graphie retenue change (« cadeaux » / « Cadeaux »).
13. **Suppression** : la photo restait dans le Storage si la lecture préalable échouait. La ligne supprimée rend elle-même l'adresse de sa photo (une requête au lieu de deux).
14. **Photo refusée par le serveur** : le message propose aussi d'en choisir une autre, réessayer ne suffisant pas pour un format illisible.

## Tests

- `src/app/actions/wishlist.test.ts` (nouveau, 12 tests) : validation, photo envoyée, remplacée ou retirée, pannes.
- `src/app/(app)/wishlist/WishlistView.test.tsx` (nouveau, 11 tests) : constats 2 à 10, et l'étiquette en cours de frappe.
- `src/lib/wishlist/envies.test.ts` : 3 tests ajoutés.
- `e2e/wishlist.spec.ts` (nouveau, 4 scénarios, ordinateur et mobile) : création et modification après rechargement, tap après une étiquette, réseau coupé, photo introuvable.

Rejoués sur l'ancien code, 11 des 23 tests d'action et d'écran échouent ; les autres décrivent un comportement déjà correct. Le constat 1 n'est visible que dans un vrai navigateur : c'est le scénario e2e qui le garde.

## Non corrigé, à décider

- **« Cadeau » au singulier** n'ouvre pas le champ « Pour qui » : seule l'étiquette « Cadeaux » est reconnue. L'accepter change la règle décrite dans PRODUCT.md.
- **Fermer la feuille perd la saisie** (croix, fond, Retour), sans avertissement. Le Carnet d'adresses fait de même.
- **Focus après une suppression** : il revient en haut de page, la ligne d'origine n'existant plus. À traiter dans `useDialogFocus`, partagé.
- **Pas d'ajout hors ligne** : l'échec est clair et la saisie est gardée, mais rien n'est mis en file.
- **Carnet d'adresses** : `CarnetView` a la même structure (constats 2, 3, 6 et 7 probables, non vérifiés).

## Non testé

Base et Storage réels, appareil photo, iPhone et Safari, lecteur d'écran réel. Le glissement tactile n'a pas été essayé non plus.
