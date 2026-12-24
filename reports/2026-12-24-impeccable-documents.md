# Documents : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/documents`, `src/lib/documents`, `src/app/actions/documents.ts` et `documents-categories.ts`. Aucune migration, aucune écriture en base réelle, aucun code partagé modifié.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase, avec des documents fictifs (390 px clair et sombre, 320 px avec texte à 200 %). `impeccable detect` : aucun signalement, en lecture de code seule.

## Critique design

Écran cohérent avec DESIGN.md en clair et en sombre. Les défauts étaient surtout dans l'envoi et la suppression de fichiers.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 2 | échec d'un envoi muet si le formulaire est refermé ; fichier « supprimé » encore affiché dans la fiche |
| Langage | 3 | « rien n'a été enregistré » pour une simple recherche |
| Contrôle | 2 | Retour quittait la fiche en pleine modification |
| Cohérence | 4 | alignée sur les autres modules |
| Prévention des erreurs | 1 | doublon après une réponse perdue ; photos oubliées en changeant de type |
| Reconnaissance | 3 | catégories derrière une icône sans texte |
| Efficacité | 4 | tri et recherche par IA, partage Android |
| Sobriété | 4 | rien à retirer |
| Récupération | 2 | « Régénérer » en échec effaçait la description affichée |
| Aide | n/a | app à un seul utilisateur |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Réseau faible : si la réponse se perdait après l'envoi, « Réessaie » créait un second document (ou ajoutait les photos en double en modification) | identifiants créés sur le téléphone et gardés d'un essai à l'autre (`lib/documents/idsEnvoi.ts`) ; le serveur reconnaît ce qu'il a déjà |
| Haute | Envoi de plusieurs fichiers dont un échoue : les autres restaient dans le stockage, rattachés à rien | envoi tout ou rien : les fichiers d'abord, le document ensuite, nettoyage en cas d'échec |
| Haute | Passer de « Document » à « Recto / verso » et revenir perdait les photos choisies | la sélection est gardée ; seul le type affiché est envoyé |
| Haute | Suppression d'une catégorie échouée à mi-chemin : ses documents perdaient leur classement alors que l'écran annonçait un échec | la catégorie est rendue aux documents |
| Moyenne | Fichier supprimé en modification : il revenait à l'écran dès le formulaire refermé, et pouvait être partagé | caché dans le formulaire, la fiche et la liste pendant le délai d'annulation |
| Moyenne | « Annuler » la suppression du recto après en avoir choisi un autre : deux rectos envoyés, le second invisible en modification | l'emplacement occupé n'envoie rien ; un second recto est visible, donc supprimable |
| Moyenne | Formulaire refermé pendant l'envoi : échec perdu sans un mot | message en bas de l'écran, succès ou échec |
| Moyenne | Deux formulaires dans la page (Next garde l'écran quitté) : même identifiant pour « recto », la photo pouvait aller dans le formulaire caché. Lu dans le code, non reproduit | identifiants uniques |
| Moyenne | Recherche IA : une réponse tardive remplaçait la liste alors que le texte avait changé | réponse ignorée |
| Moyenne | Trier le vrac sans réseau : chaque document échouait à son tour, puis était écarté du tri suivant | arrêt à la première coupure ; documents repris au tri suivant (idem quota Gemini) |
| Moyenne | Retour quittait la fiche pendant « Modifier », et l'écran Catégories pendant un renommage | Retour ferme le formulaire |
| Moyenne | « Fusionner » restait grisé si l'autre catégorie avait été ajoutée après l'affichage | cible recalculée à chaque affichage |
| Basse | « Régénérer » en échec effaçait la description ; « Réessayer » réécrivait une description déjà enregistrée | l'ancienne reste ; « Réessayer » relit d'abord |
| Basse | Nom de catégorie changé ailleurs : ligne et lien périmés | la ligne suit |
| Basse | Recherche IA limitée à 150 documents sans le dire | phrase sous le résultat |
| Basse | Hors ligne, les lectures disaient « rien n'a été enregistré » | « Pas de connexion. Réessaie une fois en ligne. » |
| Basse | Suppression d'un fichier déjà supprimé annoncée comme un échec | considérée faite |
| Basse | Accessibilité : focus perdu après Modifier, Annuler, Effacer, renommage ; croix toutes nommées « Supprimer ce fichier » ; champs recto et verso sans nom une fois remplis ; deux boutons icône de la fiche à 42 px | focus rendu, noms numérotés, 44 px (zone de tap, visuel inchangé) |
| Basse | 320 px et texte à 200 % : « Récent » coupé hors de l'écran | l'ordre passe sur deux lignes ; identique aux tailles courantes |

Aucun changement d'apparence aux tailles courantes, hors nouveaux messages.

## À décider

1. **Fichiers accessibles par lien.** Pièces d'identité et ordonnances sont dans un espace de stockage public : l'adresse est impossible à deviner, mais quiconque l'obtient peut ouvrir le fichier. Le passer en privé (liens temporaires) demande un réglage Supabase et une reprise de l'affichage.
2. **PDF lourds.** Le formulaire refuse au-delà d'environ 3,6 Mo, alors que le partage Android envoie directement au stockage sans cette limite. On pourrait reprendre ce chemin.
3. **Documents sans réseau.** Ni consultation ni ajout hors ligne : rien ne passe par la file. Consulter demanderait de toucher `public/sw.js` (partagé).
4. **« Arrêter » pendant le tri du vrac** jette les propositions déjà obtenues. On pourrait les montrer.
5. Sans aucun document, l'accès aux catégories disparaît de l'écran (déjà signalé le 14/11).

## Laissé tel quel

- Suppression d'un document : le stockage est vidé avant la base. Si la base refuse ensuite, le document reste sans ses fichiers, et une nouvelle suppression le termine. L'ordre inverse risquerait de laisser un fichier personnel en ligne sans trace. Choix existant, couvert par des tests.
- Partage Android : une réponse perdue à l'enregistrement peut créer un doublon dans le vrac ; le tri signale ensuite les fichiers identiques.
- Le nombre affiché dans Catégories compte aussi le vrac, pas la liste qu'il ouvre.

## Partagé, non modifié

- `zoneTapPill` (`lib/ui`) : pastilles de catégorie à 41 px de haut, pas 44.
- `Modal` : toucher le fond pendant l'aperçu du tri perd les corrections saisies.
- `supprimerAvecAnnulation` : app fermée pendant les 6 secondes, la suppression n'a pas lieu (choix documenté).
- Le message « Pas de connexion » d'une lecture existe maintenant dans Films, Habitudes, Courses et Documents : à partager.

## Tests

30 cas unitaires ajoutés et `e2e/documents.spec.ts` (réponse perdue puis nouvel essai, suppression d'un fichier et Retour, changement de type). `e2e/mock-supabase.mjs` gère désormais le stockage et refuse un identifiant déjà pris, comme Postgres.

- `tsc`, eslint sur les fichiers changés, 3 949 tests unitaires et `next build --webpack` : verts.
- e2e Documents, Courses, Notes, Tâches, Wishlist et parité : 64 sur 64, bureau et mobile.
- Reste de la suite : passé une fois sur bureau avant le dernier ajustement (ordre sur deux lignes), interrompu sur mobile par la limite de temps. Laissé à la CI. Dans la pile isolée, 5 tests échouent parce que le navigateur s'y croit hors ligne ; ils passent hors de cette pile.

## Non testé

- Téléphone réel : appareil photo, feuille de partage, clavier virtuel, lecteur d'écran.
- Vraies images et vrais PDF : le faux stockage ne rend pas le contenu. Aperçu PDF, téléchargement et agrandissement sont lus dans le code.
- Gemini (tri, réorganisation, description, recherche) : réponses simulées dans les tests unitaires.
- Vraie coupure réseau : réponse interrompue par le test, pas par le réseau. Build Turbopack, impossible ici.
