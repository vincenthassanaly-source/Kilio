# Audit du Carnet d'adresses (2026-12-23)

Périmètre : `src/app/(app)/carnet-adresses`, `src/app/actions/carnet-adresses.ts`, `src/lib/carnet-adresses`. Aucune migration, aucune écriture dans la base réelle, aucun autre module modifié.

Méthode : lecture du code, suivi de chaque bouton jusqu'à son état final, tests automatiques, puis usage dans un navigateur (360 px, clair et sombre) sur un build de production et un faux Supabase.

## Corrigé

| Gravité | Problème | Correction |
|---|---|---|
| Haute | « Appeler » composait un numéro faux pour « +33 (0)4 42… » (`+330442…`) | Le « (0) » est retiré des numéros internationaux |
| Haute | Une actualisation en échec remplaçait toute la liste déjà chargée par une erreur | La liste reste affichée, avec un avertissement |
| Haute | Un contact ajouté alors que la liste n'avait pas pu être lue s'affichait seul, comme si le carnet n'avait que lui | La liste complète est relue |
| Haute | Feuille fermée pendant l'enregistrement : un échec passait inaperçu, et un succès refermait l'autre fiche ouverte entre-temps | Échec signalé par un message ; l'autre fiche reste ouverte |
| Moyenne | « Remplir » effaçait ce qui avait été tapé à la main quand la phrase ne le donnait pas | La saisie manuelle est gardée ; les restes d'une phrase précédente sont retirés |
| Moyenne | Ouverture hors ligne : chargement sans fin ; coupure : message technique en anglais | Message clair, chargement automatique au retour du réseau |
| Moyenne | Un contact ajouté sous un filtre qui l'exclut semblait perdu | Le filtre est levé, « Contact ajouté » s'affiche |
| Moyenne | Une relecture en cours pouvait écraser une modification à l'écran | La relecture est annulée avant la mise à jour |
| Moyenne | Recherche : ordre des mots imposé ; numéro, adresse et e-mail ignorés | Mots dans tout ordre ; « 06 12 » retrouve « +33 6 12 » |
| Basse | Deux numéros collés dans le champ étaient acceptés | Refus au-delà de 17 chiffres |
| Basse | Un rôle long ne pouvait pas rétrécir à côté du nom ; un texte sans espace pouvait déborder | Rôle coupé à la moitié de la ligne, retour à la ligne forcé |
| Basse | Caractères spéciaux d'un e-mail lus comme des paramètres du lien | Adresse encodée |
| Basse | Chargement et fiche pré-remplie mal annoncés aux lecteurs d'écran | Zones d'annonce permanentes |

## Tests

22 tests ajoutés (29 → 51), dont 8 pour les actions serveur, qui n'en avaient aucun. Les tests des corrections de comportement échouent sur l'ancien code. Sans test dédié : l'annulation de la relecture en cours, l'affichage des textes longs (vérifié au navigateur) et les annonces aux lecteurs d'écran.

## À décider par Vincent

1. **Carnet consultable hors ligne après fermeture de l'app.** Aujourd'hui la liste n'est gardée qu'en mémoire. La conserver sur le téléphone rendrait les numéros accessibles sans réseau, mais y stockerait des données personnelles de tiers.
2. **Fermeture d'une fiche modifiée.** Toucher à côté de la feuille perd la saisie sans prévenir. Une confirmation toucherait la feuille commune à tous les modules, ou un ajout propre au carnet.
3. **Doublons.** Rien ne signale qu'un contact du même nom ou du même numéro existe déjà.

## Signalé, hors périmètre

- La Wishlist a le même code pour l'erreur d'actualisation et l'ajout sans liste chargée (`WishlistView.tsx`) : mêmes défauts probables.
- `SeanceFlottante.test.tsx` a échoué une fois dans la suite complète, puis réussi relancé à part : test sensible à la charge de la machine.

## Non vérifié

Base réelle, lecture de phrase par le vrai Gemini, appel, e-mail et itinéraire sur un vrai téléphone, lecteur d'écran réel. Le navigateur de test se croyait hors ligne (réseau isolé) ; les cas de coupure sont couverts par les tests automatiques.
