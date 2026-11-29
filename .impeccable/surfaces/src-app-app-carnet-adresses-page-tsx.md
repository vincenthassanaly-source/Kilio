---
version: 1
slug: "src-app-app-carnet-adresses-page-tsx"
primary_target: "src/app/(app)/carnet-adresses/page.tsx"
related_targets: []
---

# Carnet d'adresses (/carnet-adresses)

Mode : Operate. Extension d'un monde établi (DESIGN.md Kilio : tableau de bord doux, vert olive, cartes 22px, Sora/Inter) : aucune nouvelle identité. Passe de raffinement (critique, audit, polish), pas de refonte.

Audience : Vincent, seul, au téléphone, une main, souvent pressé (« j'ai besoin du numéro / de l'adresse de X maintenant »). Tâche : retrouver un contact par recherche ou par rôle, puis agir en un tap (appeler, écrire, lancer l'itinéraire) ; ajouter ou corriger un contact ; supprimer avec « Annuler ».
Contenu : contacts (nom obligatoire, rôle, téléphone, e-mail, adresse, ville, note), recherche, pastilles de rôle, liste groupée par rôle, ligne avec trois actions (Appeler en vert plein, E-mail et Itinéraire bordés), feuille de création/modification, états vide et sans résultat.
Contraintes : mobile d'abord, lecture rapide, « Appeler » est la seule action en vert plein (One Accent Rule), cibles de 44 px, pas de nouvelle couleur, aucun changement de logique ni de données. Le carnet n'est pas encore décrit dans PRODUCT.md : ce brief est déduit du code et des tests existants.

## Direction contract

THESIS: un annuaire personnel où l'on trouve quelqu'un en deux secondes et où le geste pour lequel on ouvre l'écran (appeler, itinéraire) est toujours à portée du pouce, plutôt qu'un carnet de fiches à remplir.
OWN-WORLD: surfaces `surface` sur fond `background`, filets `line`, cartes arrondies de la famille existante, accent vert `kcal` réservé à l'action principale et à la pastille de filtre active, pastilles de rôle au gabarit des filtres de Films.
STORY: Vincent cherche « plombier », voit la fiche, touche « Appeler » ou « Itinéraire » sans ouvrir la fiche. Pour corriger un numéro, il touche le nom et modifie dans la feuille.
FIRST VIEWPORT: titre du module, champ de recherche, pastilles de rôle, les premières fiches avec leurs actions, et le bouton d'ajout accessible au pouce.
FORM: liste verticale groupée par rôle quand aucun filtre n'est actif, liste à plat sinon.
FINISH: états chargement, vide, sans résultat, erreur et rempli soignés ; clavier mobile adapté (type tel / email) ; thèmes clair et sombre ; texte en français ; le test `CarnetView.test.tsx` reste vert.

Périmètre de modification : UI uniquement (`src/app/(app)/carnet-adresses/*`). Interdits : server actions, `src/lib/*`, migrations SQL, `globals.css`, `src/lib/ui`, composants partagés (`Modal`, `ErrorInline`, `Skeleton`, icons) ; tout besoin sur ces fichiers est signalé dans le rapport, pas modifié.
