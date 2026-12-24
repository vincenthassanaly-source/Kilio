# Module Musculation : audit design et fonctionnel (2026-12-24)

Périmètre : `src/app/(app)/musculation`, `src/lib/musculation` et leurs tests. Aucune migration, aucune écriture dans la vraie base, aucun code partagé modifié.

**Méthode.** Lecture complète du module en suivant chaque geste, puis captures (390 et 360 px en clair, 390 px en sombre) et tests dans Chromium contre le faux Supabase. Critique et relevé faits par la même personne, sans second regard indépendant. Détecteur impeccable : aucun signalement.

## Résumé

L'apparence était cohérente et n'a presque pas bougé. Les vrais défauts étaient des pertes de données, dont une grave. Avec `cacheComponents`, Next garde les trois derniers écrans quittés en vie, avec leur état. **Une seconde séance lancée peu après la première n'était ni sauvegardée sur le téléphone ni enregistrable.** Reproduit dans un navigateur avant correction, puis couvert par `e2e/musculation.spec.ts`.

| Audit, avant correction (jugement, pas mesure) | /4 | Constat principal |
|---|---|---|
| Accessibilité | 3 | Points du graphique muets, champ du nom à 32 px de haut |
| Performance | 3 | Le préchargement des routines retardait la séance lancée |
| Thème | 4 | Jetons partout, clair et sombre corrects |
| Mobile | 3 | Aucun débordement à 360 px ; flèches de routine à 40 px |
| Solidité | 1 | Écrans gardés en vie, lectures hors ligne en pause |
| **Total** | **14/20** | |

## Corrections

### P1 : perte de données ou écran bloqué
1. **Seconde séance perdue** : l'écran rouvert se croyait encore terminé, donc n'écrivait plus rien et « Terminer » ne répondait pas. Il repart à neuf dès qu'on le quitte. Un retour arrière ne peut plus non plus ressusciter une séance finie.
2. **Deux « Séances passées » de suite** : le formulaire rouvert gardait l'identifiant de la première, que la seconde aurait remplacée dans l'historique. Une saisie non enregistrée, elle, est toujours retrouvée.
3. **Boutons « Démarrer » bloqués** au retour sur Musculation après une séance.
4. **Séance en cours écrasée** : démarrer vérifie maintenant, dans la même transaction, qu'aucune séance n'existe. Sinon elle est gardée et un message le dit.
5. **Routines et catalogue indisponibles** quand le réseau tombait app ouverte : la copie du téléphone existait mais n'était jamais lue (lecture mise en pause).
6. **Saisie effacée par une relecture ratée** : au retour d'un réseau instable, une erreur démontait le formulaire de séance ou de routine.
7. **Remplacer un exercice** effaçait ses séries validées sans prévenir ; même chose pour « Retirer la dernière série ». Une confirmation est demandée si des séries sont validées.

### P2
8. **« Précédent » et records hors ligne** : gardés sur le téléphone, préchargés avec les routines et mis à jour à la fin de chaque séance.
9. **Poids préremplis décalés** : avec un échauffement, la 1re série de travail recevait la charge de la 2e, et l'échauffement une charge de travail.
10. **Portail Wi-Fi de la salle ou déploiement en cours** : la séance était marquée refusée. Elle reste simplement en attente.
11. Séance pas encore envoyée : une ligne le dit dans Musculation (elle n'apparaissait nulle part). Séance refusée : bouton « Réessayer l'envoi ». Le bandeau suit l'envoi sans rouvrir l'écran.
12. Exercice ajouté affiché tout de suite, au lieu d'attendre jusqu'à 4 s sans aucun signe.
13. « Refaire cette séance » : sans repères, reprend les valeurs de la séance copiée ; les animations sont de retour.
14. Statistiques rafraîchies aussi après un envoi en arrière-plan.
15. Le préchargement des routines s'interrompt dès qu'on lance quelque chose.
16. Hors ligne, une séance, une routine ou un exercice n'est plus dit « introuvable ».
17. Une routine rouverte est toujours relue, jamais l'ancien formulaire.

### P3
18. Un même refus du serveur n'est annoncé qu'une fois, pas à chaque retour dans l'app.
19. Retirer la série qui a lancé le repos arrête le minuteur.
20. Erreurs affichées pour « Dernières séances » et « Progression par exercice », avant silencieuses.
21. Accessibilité : titre de page dans la séance, points du graphique lisibles un par un, 44 px à toucher pour le nom de séance et les flèches de routine (dessin inchangé).
22. Coche de l'en-tête de colonne centrée sur les cases.

**Changements visibles** : la coche recentrée (n° 22). Le reste n'apparaît que dans des cas précis : deux confirmations, la ligne « gardée sur ton téléphone », « Réessayer l'envoi », deux messages d'erreur.

## À décider (non corrigé)

- **Séance oubliée** : au-dessous de 24 h, la durée réelle n'est pas demandée. Une séance laissée ouverte 5 h compte 5 h (corrigeable ensuite).
- **Série validée sans répétitions** : acceptée et enregistrée vide.
- **Repos après la toute dernière série** : le minuteur et la notification partent quand même.
- **Corriger le poids d'une série déjà faite** change aussi les suivantes non faites.
- **« Séance passée » et routines hors ligne** : le message est clair et la saisie reste, mais rien n'est mis en file.

## Hors du module (signalé, non touché)

- **`_accueil/SeancesCard.tsx`, à corriger vite** : même défaut que le n° 3. Après une séance lancée depuis Aujourd'hui, ses pastilles peuvent rester désactivées au retour ; il faut `setDemarrage(false)` dans un `finally`. La carte lit aussi la routine sans la copie du téléphone (`routineAvecCache`), donc ne démarre pas hors ligne. Lu dans le code, pas reproduit.
- **Autres modules** : tout formulaire de création qui garde un identifiant dans son état a le même risque que le n° 2. À vérifier.
- **Pastille « Hors ligne »** : elle recouvre un champ de poids pendant la séance, juste au-dessus du minuteur.
- **`e2e/pile-isolee.sh`** : Chromium s'y croit hors ligne. Une interface TAP nommée `eth…` suffit (une interface `tun…` est ignorée).

## Vérifications

- `tsc`, eslint sur les fichiers changés, `next build --webpack` : verts. Tests unitaires : 3 921 verts.
- `e2e/musculation.spec.ts` (5 tests, mobile) : verts. Les 3 premiers échouaient avant correction, dont celui des séances passées dès le formulaire non vierge : l'écrasement lui-même est déduit du code.
- e2e `aujourdhui` et `hors-ligne` : verts sur mobile. `coquille-serveur` et `instant-navigation` : verts sur mobile pour les écrans de Musculation.
- Un premier passage groupé, sur les deux projets, a été coupé par sa limite de temps ; `aujourdhui` y avait échoué une fois sur mobile. Relancé seul, il passe. Cause non recherchée.

**Non testé** : rien n'a été essayé sur un téléphone réel. Notification de fin de repos écran verrouillé, son, vibration, maintien de l'écran allumé et vrai portail Wi-Fi : lus dans le code seulement. Pas de lecteur d'écran réel.
