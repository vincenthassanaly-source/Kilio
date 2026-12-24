# Collection : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites sans second regard. **Rien n'a été testé sur un téléphone réel.**

Une première session, interrompue, avait laissé l'essentiel des corrections non enregistrées sur cette branche. Elles ont été relues, complétées et retestées ici.

Périmètre : `src/app/(app)/collection`, `src/lib/collection`, plus ce dont le module dépend directement : `src/app/actions/collections.ts`, `collection-reorganisation.ts` et le formulaire de partage `ChoisirCollectionForm.tsx`. Aucune migration, aucune écriture en base réelle, aucun composant partagé modifié.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390 px clair et sombre, 320 px avec texte à 200 %), avec requêtes coupées et réponses perdues. `impeccable detect` : aucun signalement, mais en lecture de code seule.

## Critique design

L'écran est simple et cohérent avec le reste de l'app. Les défauts étaient dans l'envoi des photos et dans les suppressions.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 2 | hors ligne sans données : « introuvable » ou vide |
| Langage | 4 | « Réorganiser », « Décrire », « Annuler » |
| Contrôle | 2 | un envoi échoué obligeait à rechoisir les photos |
| Cohérence | 4 | alignée sur DESIGN.md |
| Prévention des erreurs | 1 | photos en double, fichier d'une autre collection effacé |
| Reconnaissance | 4 | rien de caché |
| Efficacité | 3 | envoi multiple, tri par IA |
| Sobriété | 4 | rien à retirer |
| Récupération | 1 | pas de reprise, annulation de fusion à un seul essai |
| Aide | n/a | app à un seul utilisateur |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Envoi interrompu : toutes les photos à rechoisir, et celles déjà arrivées ajoutées en double | les photos non envoyées restent, avec « Réessayer l'envoi (N) » et « Abandonner » ; chaque photo garde son identifiant, le serveur reconnaît celles qu'il a |
| Haute | Une photo illisible faisait échouer tout son lot | les autres passent, seule la fautive est signalée |
| Haute | Même photo dans deux collections (retour arrière après un partage) : supprimer l'une effaçait le fichier de l'autre | le fichier n'est effacé que s'il ne sert plus nulle part ; en cas de doute, rien n'est effacé |
| Haute | Fusion : la collection source était supprimée sans vérifier qu'elle était vide, donc avec les éléments ajoutés entre-temps | supprimée seulement si elle est vide |
| Haute | « Annuler » une réorganisation : un échec réseau rendait la fusion définitive | « Réessayer » pendant 30 s, et l'annulation peut être relancée sans erreur |
| Moyenne | Création d'une collection : une coupure remplaçait l'écran par la page d'erreur ; un nouvel essai pouvait en créer deux | message sous le champ, nom gardé, une seule collection. Idem depuis le partage |
| Moyenne | Même lien vidéo ajouté deux fois | « Cette vidéo est déjà dans la collection. » |
| Moyenne | Hors ligne sans données : « Collection introuvable » ou aucune collection | « Pas de connexion. Le contenu se chargera dès ton retour en ligne. » |
| Moyenne | Quitter l'écran pendant un envoi : l'échec était perdu, et l'envoi pouvait retarder le changement de page | message en bas de l'écran ; navigation libre |
| Moyenne | Supprimer la vidéo ouverte ramenait le fil à la première | le fil reste en place |
| Moyenne | Élément supprimé réapparu si on revenait pendant les 6 secondes d'annulation | il reste masqué, et n'est plus proposé à « Décrire » |
| Basse | Réponse perdue pendant « Réorganiser » : listes périmées | listes relues même après un échec |
| Basse | Renommer : l'ancien nom revenait un instant ; collection disparue annoncée comme renommée | nom à jour tout de suite ; message clair |
| Basse | Fichiers orphelins dans le stockage après un partage échoué en partie | retirés |
| Basse | Lecteur d'écran et clavier : boutons de tuiles tous homonymes, focus perdu après fermeture ou suppression, anneau de focus coupé, erreurs non reliées aux champs | noms distincts, focus rendu, anneau intérieur, `aria-describedby` |
| Basse | 320 px et texte à 200 % : champ vidéo et « Annuler » débordaient | retour à la ligne ; aucun changement visible aux tailles courantes |

## Vérifié, rien à corriger

- Cibles de 44 px : « Renommer » et « Supprimer » font 35 px à l'œil, leur zone de tap est étendue par le style partagé.
- Pas de débordement horizontal à 390 px, clair et sombre.

## À décider

1. **Photos non envoyées** : gardées en mémoire seulement. Quitter la collection ou fermer l'app les fait oublier. Les garder demanderait un stockage local.
2. **Partage abandonné** : les photos partagées sont envoyées avant le choix de la collection. Fermer l'écran à ce moment laisse des fichiers inutilisés dans le stockage. Il faudrait les envoyer après le choix, ou un nettoyage périodique.
3. **Réorganisation dont la réponse se perd** : elle a pu être appliquée, mais sans « Annuler » possible, faute d'avoir reçu l'état d'avant. Le lever demande d'en garder une trace côté serveur.
4. **Ouvrir Collection sans réseau** après une fermeture complète : même limite que celle relevée pour Courses dans `public/sw.js` (partagé). Non rejouée ici.

## Non corrigé, faible

- La couverture et le nombre d'éléments dans la liste comptent encore un élément supprimé pendant les 6 secondes d'annulation.
- À la suppression, le fichier part avant la ligne en base : si la seconde étape échoue, il reste une tuile sans image, à supprimer de nouveau. L'ordre inverse laisserait des fichiers orphelins.

## Partagé, non modifié

- Le message « Pas de connexion… » existe maintenant dans Films, Habitudes, Courses et Collection : à partager.
- `src/components/VideoFeed.tsx` importe un bouton depuis le dossier de Collection : dépendance à l'envers.

## Tests

- Tests unitaires ajoutés pour l'envoi des photos, les suppressions, la réorganisation, la création, le partage, le hors ligne et le focus ; nouveau `e2e/collection.spec.ts` (6 scénarios, bureau et mobile). Sans test dédié : le retour à la ligne à 320 px (vu sur capture) et les échecs signalés après fermeture de « Décrire » ou « Réorganiser ».
- `tsc`, eslint sur les fichiers changés, toute la suite unitaire (3 996) et `next build --webpack` : verts.
- `collection.spec.ts` : un premier essai a échoué une fois sur trois passages (sélecteur qui voyait la copie cachée du streaming de Next). Sélecteurs corrigés, puis 48 sur 48, et 36 sur 36 sur la version finale. `detail-pages` et `instant-navigation` : 104 sur 104.
- Chromium 1243 au lieu de la version attendue par Playwright, absente d'ici.

## Non testé

- Téléphone réel, appareil photo, galerie Android, partage Android réel, lecteur d'écran.
- Lecture TikTok et YouTube (YouTube est bloqué ici), réponses réelles de Gemini. Le fil vidéo n'est couvert que par un test unitaire.
- Vraies photos à l'écran : le faux stockage ne renvoie pas les images, les tuiles étaient grises.
- Le reste de la suite e2e, laissé à la CI. Build Turbopack, impossible ici.
