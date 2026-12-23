# Notes : critique impeccable et audit fonctionnel (2026-12-24)

Périmètre : `src/app/(app)/notes`, `src/lib/notes`, `src/app/actions/notes.ts` et `notes-assistant.ts`. Aucune migration, aucune écriture en base réelle, aucun code partagé modifié.

⚠️ DÉGRADÉ : contexte unique, sans second regard indépendant. Lecture du code et des parcours (click-path-audit), puis captures avant/après à 390 px (clair et sombre) contre le faux Supabase. La capture de bureau n'a servi qu'à vérifier que l'écran s'affiche.

## Critique design

L'écran est calme et cohérent avec le reste de l'app : le style n'avait pas besoin d'être repris. Le vrai défaut était la confiance : plusieurs gestes ordinaires faisaient perdre du texte sans un mot.

| Heuristique (0-4, avant correction, jugement) | Note | Motif |
|---|---|---|
| État du système | 2 | « Aucune note » hors ligne ; liste remplacée par une erreur après une relecture ratée |
| Langage | 3 | « +1 autres » |
| Contrôle | 2 | Retour, Échap ou un tap sur le fond effaçaient la saisie |
| Cohérence | 3 | étiquette rouge affichée brune, déjà corrigé dans Tâches |
| Prévention des erreurs | 1 | modification faite ailleurs écrasée en silence |
| Reconnaissance | 3 | rien de notable |
| Efficacité | 3 | items non modifiables pendant la création |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | une panne du serveur ouvrait la page d'erreur |
| Aide | n/a | app à un seul utilisateur |

## Corrigé

### Pertes de données
| Gravité | Constat | Correction |
|---|---|---|
| Haute | Feuille ouverte tenue par la tuile : si la tuile changeait de colonne (ex. fin des 6 s d'une autre suppression), l'édition se fermait et le texte disparaissait | feuille unique tenue par la grille (`NoteFeuille`) |
| Haute | Retour, fond touché ou app fermée par le téléphone : saisie perdue | brouillon par note sur le téléphone, repris à la réouverture, avec « Effacer » ou « Revenir à la note » ; oublié après 30 jours |
| Haute | Enregistrer écrasait une version plus récente (autre appareil, assistant, chat) | seuls les champs changés sont écrits ; texte changé des deux côtés : choix entre les deux versions |
| Haute | Relecture ratée : toute la liste laissait place à l'erreur et l'édition ouverte était démontée | notes conservées, message et « Réessayer » |
| Haute | Erreur du serveur autre que réseau : page d'erreur, saisie perdue | message sous le formulaire |
| Moyenne | Item tapé sans « Ajouter » en édition : perdu à l'enregistrement | envoyé avec « Enregistrer » |
| Moyenne | Renommage d'item perdu quand Retour ferme la feuille champ actif | envoyé à la fermeture |
| Moyenne | Tags effacés puis réinsérés : un échec au milieu les perdait tous | ajouts d'abord, puis seuls les retraits voulus |
| Moyenne | « Remplacer le texte » de l'assistant écrasait un texte changé entre-temps | refusé, avec message |
| Moyenne | Chaque saut de ligne comptait double : une note longue mais permise était refusée | sauts de ligne normalisés |
| Basse | Texte collé trop long coupé sans un mot | message à la limite |

### Hors ligne et courses entre actions
- Cocher un item depuis « Modifier » hors ligne : passe maintenant par la file, comme sur la tuile.
- Deux coches rapprochées : seule la dernière relit le serveur (la seconde se décochait un instant).
- Coche refusée : seul l'item concerné revient en arrière.
- Suppression : la note reste cachée si l'écran est quitté puis rouvert pendant les 6 s ; mise en file, elle n'est plus relue trop tôt ; l'état vide s'affiche tout de suite.
- Item en cours de suppression : caché aussi sur la tuile et en lecture.
- Hors ligne sans données : message d'attente du réseau au lieu de « Aucune note ».
- Monter / Descendre restait sans effet si deux items avaient la même position : liste renumérotée. Une lecture ratée ne crée plus ces doublons.
- Tag supprimé entre-temps : ignoré au lieu de bloquer l'enregistrement. « voyage » réutilise « Voyage », comme dans Tâches.

### Accessibilité et finitions
- Retour et Échap ferment l'assistant seul (la note se fermait dessous, l'assistant restait).
- Lecture et édition dans la même feuille : le focus ne repart plus vers la liste quand on commence à taper.
- « → Tâche » : zones de tap qui se chevauchaient de quelques pixels d'une ligne à l'autre. Elles sont maintenant disjointes, mais hautes d'environ 33 px et non 44.
- Couleur, Tags et Items sont des groupes nommés ; « +1 autre » ; « Aucun item pour l'instant » ; un libellé vidé reprend l'ancien.

## Changements visibles
Bandeau de brouillon, bloc de choix en cas de conflit, message d'actualisation ratée, couleur du texte des étiquettes colorées, et une seule feuille qui change de contenu au lieu de deux qui glissent. La grille, les tuiles et les formulaires gardent leur mise en page.

## À décider
- **« Annuler » à la création garde le brouillon** : il ne se distingue pas de Retour, car le bouton vient de `AddCardToggle` (partagé). Faut-il qu'il efface ?
- **Créer ou modifier une note hors ligne** reste impossible (la saisie est gardée, il faut réenregistrer). L'ajouter à la file demande de toucher au code partagé.
- **Annuler une reformulation** déjà appliquée : l'ancien texte n'est pas conservé.
- Passer de Texte à Checklist puis enregistrer abandonne le texte tapé : le convertir en items ?
- Modifier ou réordonner les items pendant la création ; liens cliquables en lecture.

## Laissé tel quel
- Cases à cocher de la tuile : 24 px de haut, compromis déjà documenté pour éviter les chevauchements.
- Épingler déplace la tuile et fait perdre le focus clavier.
- Si la réponse du serveur se perd après une création réussie, l'app annonce un échec et réessayer crée un doublon.
- Le contrôle de conflit lit puis écrit : deux enregistrements à la même fraction de seconde peuvent encore se croiser.
- Code partagé : `Modal` laisse Échap atteindre toutes les feuilles empilées (contourné ici).

## Vérifications
- `tsc` et build webpack verts, lint sans erreur. Suite unitaire complète verte.
- e2e Notes : 8 sur 8 verts (bureau et mobile), dont un nouveau parcours brouillon puis conflit. Le reste de la suite e2e n'a pas été lancé.
- **Non testé** : téléphone réel, clavier virtuel, bouton Retour d'Android, lecteur d'écran, texte agrandi, vraie coupure réseau (simulée en test unitaire seulement), assistant avec Gemini.
