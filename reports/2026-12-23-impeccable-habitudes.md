# Habitudes : critique impeccable et audit fonctionnel (2026-12-23)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent dans cette session). La revue de design a été faite avant le détecteur, dans le même contexte.

Méthode : écrans vus avec 7 habitudes et 30 jours d'entrées sur le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %), chaque commande suivie jusqu'à son état final (click-path-audit), puis `impeccable detect` sur les fichiers modifiés : aucun signalement. Aucune écriture en base réelle, aucune migration.

## Critique design

Écran calme et propre au produit : un geste central, l'anneau orange réservé à la donnée, le vert aux commandes. Le polish du 16/12 tient. Les défauts restants étaient dans les états et les recouvrements, pas dans le style.

| Heuristique (0-4) | Note avant | Motif |
|---|---|---|
| État du système | 2 | mois non lu annoncé « non fait », fausses listes vides hors ligne |
| Langage | 3 | « Série » et « Oui / non » restent proches |
| Contrôle | 3 | second tap ignoré pendant l'envoi |
| Cohérence | 3 | nom accessible différent du mot affiché |
| Prévention des erreurs | 2 | coches envoyées sur la veille |
| Reconnaissance | 3 | échelle de couleur de l'historique non expliquée |
| Efficacité | 3 | un jour oublié ne se rattrape pas |
| Sobriété | 4 | rien à retirer |
| Récupération | 3 | messages techniques de la base à l'écran |
| Aide | n/a | app à un seul utilisateur |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | `/habitudes` rouvert depuis la copie hors ligne de la veille continuait d'enregistrer sur hier après le retour du réseau (l'accueil avait la garde, pas ce module) | `VerifierJour` dans `HabitudesView` |
| Haute | À l'appui, le bouton « … » de la carte suivante passait devant le menu ouvert et pouvait recevoir le tap | la carte au menu ouvert passe devant (`z-20`) |
| Haute | Deux habitudes cochées vite : la fin de la première relisait le serveur et décochait la seconde un instant | seule la dernière coche en vol relit |
| Moyenne | Second tap ignoré pendant l'envoi | envois d'une même habitude mis à la suite, le dernier tap gagne |
| Moyenne | Hors ligne sans données : « Aucune habitude », « Aucune habitude archivée », tous les jours « non fait » | message d'attente du réseau ; un mois non lu n'affirme rien |
| Moyenne | Menu de la carte du bas ouvert sous le « + » et la barre | il s'ouvre vers le haut |
| Moyenne | Chiffre des jours faits à 4,3:1 en clair | teinte plafonnée à 75 % : 5,1:1 |
| Moyenne | Focus clavier perdu en ouvrant et en fermant « Modifier » | formulaire, puis retour au « … » |
| Moyenne | « Quantité » et « Oui / non » avaient un autre nom accessible (WCAG 2.5.3) | le nom commence par le mot affiché |
| Basse | Compteur « X / Y cette semaine » figé hors ligne | suit la coche |
| Basse | Ligne désarchivée encore active le temps de la relecture ; boutons tous nommés « Désarchiver » | retirée tout de suite ; nom de l'habitude ajouté |
| Basse | Ordre illisible à la création : habitude placée en tête ; erreurs de la base affichées telles quelles | erreur en français, détail au journal serveur |
| Basse | Saisie illisible effacée sans un mot | message « La valeur doit être un nombre. » |
| Basse | Emoji d'exemple du champ Icône pris pour une valeur ; pastille et « … » flottant au milieu d'un nom long ; champ de valeur débordant à 320 px / 200 % ; échelle de l'historique sans légende | « Un emoji » ; alignés sur la première ligne ; largeur bornée ; une phrase avec l'objectif |

## Tests
22 cas ajoutés ou réécrits (coches rapprochées, second tap, échec du premier tap, hors ligne, veille, focus, menu, archives, actions), plus un e2e sur le menu.

## Hors périmètre (non modifié)
- `DashboardHabitItem` (Aujourd'hui) : même décoche passagère entre deux coches rapides, second tap ignoré.
- Une habitude archivée réapparaît sur Aujourd'hui pendant les 6 s d'annulation : `DashboardHabitudesSection` et `ScoreDuJourCard` ne lisent pas `elementsMasques`.
- `SegmentedControl` : à 320 px et 200 %, « Archives » dépasse du cadre.
- `AttenteReseau` existe maintenant dans Films et dans Habitudes : à partager.
- Tant que le réseau n'est pas revenu, une copie de la veille enregistre encore sur la veille (même limite sur Aujourd'hui).

## À trancher
- Corriger un jour passé depuis l'Historique.
- Consulter l'historique d'une habitude archivée : l'écran dit qu'il est conservé, mais il faut la désarchiver pour le voir.
- Expliquer ou fusionner « Série » et « Oui / non ».

## Vérifications
Lint sans erreur, types et build verts, 3 813 tests unitaires verts, e2e Habitudes verts (bureau et mobile). `e2e/notes.spec.ts` échoue dans la pile réseau isolée utilisée ici ; module non touché, à lire sur la CI.
