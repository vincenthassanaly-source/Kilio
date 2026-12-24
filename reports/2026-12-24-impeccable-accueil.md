# Accueil / Aujourd'hui : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique. Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/page.tsx`, `_accueil/`, champ « Ajoute… » et recherche, bouton « + », tuiles d'habitude et lignes de tâche, `lib/aujourdhui`. Aucune migration, aucune écriture en base réelle. Hors périmètre strict : la clé `CLE_ENTREE` passe de `HabitudeCard` à `lib/habitudes/compute.ts` pour être partagée, sans changer Habitudes. `EvenementBlock` et `EvenementForm` servent aussi à l'Agenda.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %). `impeccable detect` : aucun signalement, en lecture de code seule.

## Critique design

L'écran au repos est sain : hiérarchie nette, une couleur d'action, contrastes tenus en clair et en sombre, pas de débordement horizontal. Les défauts étaient dans les états dégradés : l'écran affirmait des choses qu'il ne savait pas.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 1 | « Plus rien de prévu », « 0 kcal » alors que rien n'était lu |
| Langage | 4 | mots courants, durées lisibles |
| Contrôle | 2 | boutons de séance bloqués ; « Annuler » incomplet |
| Cohérence | 3 | suppression d'une série annoncée autrement que dans l'agenda |
| Prévention des erreurs | 2 | une séance en cours pouvait être écrasée |
| Reconnaissance | 4 | tout est visible, le rare est replié |
| Efficacité | 3 | second tap sur une habitude ignoré |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | échecs muets une fois la feuille refermée |
| Aide | n/a | app à un seul utilisateur |

## Points signalés par d'autres rapports

- **Supprimer un événement répété** : le message dit maintenant « supprimé, avec toutes ses dates », comme dans l'agenda.
- **`EvenementBlock` sans retour au tap** : ajouté, identique aux blocs de tâche ; aussi sur les événements « journée entière ».
- **Boutons de séance bloqués** : **reproduit** dans Chromium, puis corrigé. Next garde l'état de l'écran quitté, le verrou « démarrage » n'était jamais relâché.
- **Démarrage hors ligne** : l'accueil exigeait le réseau. Il utilise maintenant la copie locale des routines, comme Musculation. Cette copie n'existe que si Musculation a déjà été ouverte en ligne.
- **Pastille « Hors ligne » sur le champ de poids** : composant partagé, non modifié.

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Données absentes (hors ligne, échec ou lecture en cours) : « Plus rien de prévu », « Rien de prévu aujourd'hui », « Aucune habitude », « 0 kcal · objectif à définir », créneaux « libres » ; squelette sans fin pour Séances et Jours libres | message « Pas de connexion », squelette ou erreur selon le cas ; ni créneau ni plan tant que la journée n'est pas connue |
| Haute | Tap sur une séance dès l'ouverture, avant la lecture du téléphone : une séance en cours pouvait être écrasée | elle est reprise |
| Haute | « Annuler » une tâche récurrente cochée ici : sous-tâches et jour du mois perdus. Sur une tâche simple, l'échéance renvoyée remettait son rappel à zéro | même annulation que dans Tâches |
| Haute | Réseau coupé pendant l'ajout des sous-tâches (saisie en une phrase) : la tâche déjà créée était dite « en échec », « Valider » la recréait | seules les sous-tâches manquantes sont signalées |
| Haute | Aperçu refermé pendant l'ajout : une phrase tapée ensuite pouvait être effacée, et après un ajout partiel la phrase entière restait, prête à créer des doublons | seule la phrase concernée est remplacée, par ce qui reste |
| Moyenne | Événement enregistré après la fermeture de sa feuille : l'app reculait de deux écrans. En cas d'échec, aucun message | l'écran reste ; l'échec est annoncé avec le titre |
| Moyenne | Deux coches rapprochées : la première se décochait un instant. Second tap sur une habitude ignoré | une seule relecture, à la fin ; les taps partent dans l'ordre |
| Moyenne | Habitude en cours d'archivage encore affichée et comptée pendant 6 s | masquée, comme dans Habitudes |
| Moyenne | Plan du jour : au-delà de cinq propositions, « ne tiennent pas aujourd'hui », même avec de la place | « 3 autres tâches seront proposées ensuite. » |
| Moyenne | Case à cocher : 30 px de zone de tap | 44 px sur les lignes avec « Planifier » ou « Reporter » |
| Basse | « Journée bouclée » possible avec un domaine illisible | attend toutes les lectures |
| Basse | Recherche hors ligne : « rien n'a été enregistré » | message adapté, relance au retour du réseau |
| Basse | Recherche au clavier : la liste restait ouverte par-dessus la page ; rôles ARIA invalides sans résultat ; « Aucun résultat » non annoncé | fermée en sortant ; rôles et annonce corrigés |
| Basse | Nouvel événement après 23 h : heure proposée déjà passée | 23 h 30 jusqu'à 23 h 29 |
| Basse | Fermer « Planifier » perdait le focus ; une planification finie refermait le panneau d'une autre tâche | focus rendu ; chaque panneau est indépendant |
| Basse | « Reporter » : le nom lu ne commençait pas par le mot visible ; pastilles à 42 px | nom et zone (44 px) corrigés |

## Vérifié, rien à corriger

- « Aujourd'hui », salutation et heure courante suivent Paris. À minuit et au retour au premier plan, l'écran est redemandé au serveur (code partagé, lu et non rejoué).

## À décider

1. **Case à cocher des tâches avec heure ou terminées** : zone de 30 px, faute de place entre les lignes. La porter à 44 px demande d'espacer la liste, donc un changement visible.
2. **« Peser » depuis le Bilan** : la carte reste affichée après l'enregistrement, tant que l'adresse garde `?peser=1`.
3. Texte à 200 % sur 320 px : le titre d'une tâche se réduit à quelques lettres à côté de « Planifier ». Passer le bouton dessous, comme dans Courses ?

## Partagé ou autre module, non modifié

- Coche hors ligne puis relecture du serveur avant le rejeu : l'ancien état peut revenir un moment (Tâches et Habitudes ont la même limite ; Courses l'a corrigée). Lu, non reproduit.
- `Modal` : toucher le fond ferme la feuille et perd le brouillon (événement, tâche, aperçu).
- `RoutinesSection` (Musculation) : mêmes défauts que la carte Séances, verrou jamais relâché et séance en cours écrasable. Lu, non reproduit.
- Reporter ou planifier hors ligne échoue avec un message au lieu de partir dans la file.
- `IndicateurConnexion` recouvre le champ de poids.

## Tests

21 cas unitaires ajoutés et 2 adaptés ; hormis les témoins, ils échouent sur l'ancien code. Un e2e ajouté : démarrer une séance après en avoir quitté une.

- `tsc`, eslint sur les fichiers changés, 3 984 tests unitaires et `next build --webpack` : verts.
- e2e `aujourdhui`, `coquille-serveur` et `habitudes`, fichiers entiers, bureau et mobile : 150 sur 150.

## Non testé

- Téléphone réel, clavier virtuel, bouton Retour d'Android, lecteur d'écran.
- Vraie coupure réseau et démarrage d'une séance sans serveur : simulés en tests unitaires seulement.
- `hors-ligne.spec.ts` (sauté dans la pile isolée) et le reste des e2e, laissés à la CI. Build Turbopack, impossible ici.
- Captures avec retards, habitudes ou tâches nombreuses : absents des données de test.
