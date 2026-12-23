# Module Tâches : critique impeccable et audit fonctionnel (2026-12-23)

Périmètre : `src/app/(app)/taches`, `src/app/actions/taches.ts`, `src/lib/taches/selection.ts` et leurs tests. Suite de `reports/audit/taches` et `reports/refonte-modules/taches.md`. Aucune migration, aucun code partagé modifié.

**Méthode.** Critique en mode « Operate » sur captures (390, 360 et 1280 px, clair ; 390 px, sombre) contre le faux Supabase. Aucun sous-agent n'était disponible : la critique et le relevé du détecteur ont été faits par la même personne, sans second regard indépendant. Détecteur impeccable : aucun signalement.

## Résumé

Le module était déjà cohérent après le polish du 16/12. Ce qui restait relevait surtout de la justesse : un écran qui dit « Tout est à jour » avec un badge de retard à côté, des couleurs qui changent de teinte, des suppressions perdues hors ligne, une coche annulée à moitié.

## Critique design

Notes de l'écran **avant** correction (jugement, pas mesure).

| Heuristique de Nielsen | /4 | Constat |
|---|---|---|
| Visibilité de l'état | 2 | « Rien en retard. Tout est à jour. » sous un badge « En retard 2 » |
| Langage de l'utilisateur | 3 | « Ce week-end » désignait le samedi suivant quand on était déjà samedi |
| Contrôle et liberté | 3 | « Annuler » partout ; Retour quittait l'écran depuis l'édition d'une liste |
| Cohérence | 3 | Pastille violette affichée bleue, rouge affichée brune |
| Prévention des erreurs | 3 | Appui long pour coller dans une sous-tâche : entrée en sélection |
| Reconnaissance | 3 | Noms de listes tronqués ; raccourci de date choisi invisible |
| Efficacité | 3 | Recherche limitée à la vue courante, sans le dire |
| Sobriété | 3 | Champs visibles sous le bouton « Ajouter » collant |
| Reprise sur erreur | 2 | Page d'erreur hors ligne sur les listes et tags |
| Aide | 3 | Note des éphémères claire et bien placée |
| **Total** | **28/40** | |

Personas : **Casey** (mobile, réseau instable) perdait ses suppressions groupées et ses formulaires ; **Sam** (lecteur d'écran) entendait quatre fois « Modifier » et « Réordonner » sans savoir quoi ; **Riley** (cas limites) déclenchait les cartes fantômes et l'ordre non restauré.

## Corrections

### P1
1. **Faux « Tout est à jour »** : avec un filtre, l'écran dit « Rien en retard avec ces filtres. »
2. **Suppression groupée hors ligne** : elle part dans la file (une entrée par tâche) au lieu d'échouer.
3. **Carte fantôme** : une tâche supprimée réapparaissait si l'actualisation suivante échouait.
4. **Coche annulée d'une mensuelle du 29, 30 ou 31** : « Annuler » rend aussi le jour du mois retenu ; la récurrence dérivait sinon au 28.
5. **Listes et tags hors ligne** : message sous le formulaire et saisie conservée, au lieu d'une page d'erreur.

### P2
6. Passage de minuit : les cartes déjà affichées restaient sur « Aujourd'hui ».
7. Recherche sans résultat dans la vue : « Voir N résultats dans toutes les tâches ».
8. Liste filtrée supprimée : retour à « Toutes » au lieu d'un écran vide inexplicable.
9. Tâches en cours de suppression exclues du badge, des comptes et de « Tout sélectionner ».
10. « Tout sélectionner » apparaît tant qu'il manque une tâche active et garde les terminées déjà choisies.
11. Ordre non enregistré : l'ordre précédent est restauré, avec un message d'erreur.
12. Tâche supprimée entre-temps : message clair à l'enregistrement. Plus de 200 tâches choisies : le message dit la limite.
13. `enregistrerOrdreTaches` valide les identifiants et les ordres.
14. Couleurs de liste et de tag mélangées en `oklab` : la teinte choisie est conservée. Contraste calculé des 8 couleurs : de 7,2 à 8,3:1 en clair, de 6,3 à 7,2:1 en sombre.
15. Bouton « Ajouter » collant : plus de champ visible dessous.
16. Retour ferme l'édition d'une liste ou d'un tag.
17. Bouton « Réessayer » quand l'actualisation échoue.

### P3
18. « Toute la journée » placée juste au-dessus des champs d'heure qu'elle masque.
19. Raccourcis d'échéance avec état choisi visible et annoncé ; « Week-end prochain » le samedi et le dimanche.
20. Noms complets des listes ; chevron sur la pastille des sous-tâches ; « Il ne reste rien à cocher ici. »
21. Accessibilité : « Modifier Maison », « Réordonner « titre » », « Priorité » annoncée, images numérotées, flèches dans le choix de couleur, focus rendu au champ après « Effacer la recherche ».

## Parcours (click-path-audit)

| Geste | Problème trouvé | Motif |
|---|---|---|
| Réinitialiser les filtres | effaçait aussi le tri | effet de bord |
| Supprimer (carte) | la fin de l'action réaffichait la carte | annulation séquentielle |
| Annuler une coche | jour du mois non rétabli | transition manquante |
| Échap dans le menu des listes | effaçait aussi la recherche | double gestionnaire |
| Glisser-déposer hors ligne | ordre faux conservé | transition manquante |

Tous corrigés. Créer, cocher, modifier, reporter, changer de liste, sous-tâches et images : rien d'autre à signaler.

## À décider ou à traiter hors du module (non corrigé)

- **`DashboardTaskItem.tsx` (accueil)** : son « Annuler » ne transmet ni le jour du mois ni les sous-tâches ; même défaut que le n° 4. `annulerCochage` accepte maintenant le jour en 5e argument.
- **Pastille « Hors ligne » (partagée)** : elle recouvre « Changer de liste » dans la barre de sélection.
- **Modal (partagée)** : toucher le fond perd le brouillon de « Nouvelle tâche ».
- Entrer en sélection pendant qu'une autre carte est en édition perd les modifications non enregistrées.
- Les tags ne filtrent rien ; « Reporter » reste caché derrière l'appui long ; pas de « Marquer comme fait » groupé.
- « 7 jours » couvre aujourd'hui et les 7 suivants, soit 8 jours.
- Renommer la liste « Général » la rend supprimable.

## Vérifications

- `next build`, `tsc`, tests unitaires (3 821) : verts. Lint : 0 erreur, 2 avertissements préexistants dans `reports/`.
- e2e tâches, hors ligne, coquille serveur, parité : verts, 2 tests hors ligne ignorés par projet. `parite.spec.ts` a échoué une fois sur mobile (carte de l'accueil absente) quand il suivait `taches.spec.ts` et `hors-ligne.spec.ts` dans la même pile ; il passe lancé à part, sur les deux projets. Cause probable, non démontrée : cache serveur de 60 s partagé entre les projets.
- Piège : `e2e/pile-isolee.sh` n'a que l'interface locale, donc `navigator.onLine` vaut `false`. La création de tâche et `AppResumeRefresh` y échouent à tort. Avec une interface TUN factice dans l'espace réseau, ils passent. Le script gagnerait à le faire.
