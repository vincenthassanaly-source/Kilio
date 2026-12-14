---
version: 1
slug: "src-app-app-wishlist-page-tsx"
primary_target: "src/app/(app)/wishlist/page.tsx"
related_targets: []
---

# Wishlist (/wishlist)

Mode : Operate. Extension d'un monde établi (DESIGN.md Kilio : tableau de bord doux, vert olive, cartes 22px, Sora/Inter) : aucune nouvelle identité. Passe de raffinement (critique, audit, polish), pas de refonte.

Audience : Vincent, seul, au téléphone, une main, par petites touches (« ça, j'aimerais l'avoir »). Tâche : noter une envie en quelques secondes (nom seul suffit), la retrouver plus tard, filtrer par étiquette ou par destinataire de cadeau, supprimer une fois acheté.
Contenu : liste unique d'articles (nom, prix estimé facultatif, photo facultative, étiquettes jusqu'à 6, destinataire si « Cadeaux »), bascule de tri Récents / Prix, pastilles de filtre « Tous » + étiquettes (+ rangée de personnes quand « Cadeaux » est active), feuille de création/modification, suppression différée avec « Annuler ».
Contraintes : mobile d'abord, saisie rapide, aucun total ni synthèse, aucun jugement sur le budget, accent propre `--accent-wishlist`, pas de nouvelle couleur, aucun changement de logique ni de données.

## Direction contract

THESIS: un carnet d'envies léger, où ajouter coûte un tap et où la liste se lit d'un coup d'oeil (photo, nom, prix), plutôt qu'un catalogue ou un outil de budget.
OWN-WORLD: surfaces `surface` sur fond `background`, filets `line`, cartes arrondies de la famille existante, accent `--accent-wishlist` réservé aux indicateurs passifs (prix, cadeau, vignette sans photo), les contrôles restant verts (One Accent Rule de DESIGN.md), pastilles de filtre au gabarit des autres modules (Films).
STORY: Vincent voit quelque chose qu'il veut, ouvre Wishlist, touche « + », tape le nom (photo et prix si dispo), c'est fait. Plus tard il filtre par « Cadeaux » pour une occasion, ou supprime ce qu'il a acheté.
FIRST VIEWPORT: titre du module, bascule de tri, pastilles de filtre, les premières lignes avec photo, et le bouton d'ajout accessible au pouce.
FORM: liste verticale de lignes (pas de grille) : photo de 96 px à gauche, nom, destinataire et prix empilés à droite.
FINISH: les quatre états sont soignés (chargement, vide, erreur, rempli) ; cibles tactiles de 44 px ; thèmes clair et sombre ; texte en français.

Périmètre de modification : UI uniquement (`src/app/(app)/wishlist/*`). Interdits : server actions, `src/lib/*`, migrations SQL, `globals.css`, `src/lib/ui`, composants partagés (`Modal`, `SegmentedControl`, `ErrorInline`, `Skeleton`, icons) ; tout besoin sur ces fichiers est signalé dans le rapport, pas modifié.
