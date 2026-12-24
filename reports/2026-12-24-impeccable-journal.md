# Module Journal : critique impeccable et audit fonctionnel (2026-12-24)

Périmètre : `src/app/(app)/journal`, `src/lib/vidage`, `src/app/actions/vidage.ts` et leurs tests. Suite de `2026-11-12-audit-design-journal.md`. (`src/lib/journal` n'existe pas : la logique du module vit dans `src/lib/vidage`.) Aucune migration, aucune écriture dans la vraie base, aucun code partagé modifié.

**Méthode.** Lecture complète du code en suivant chaque geste (saisie, bascule de mode, reverrouillage, réseau coupé, minuit), puis captures à 390 px (clair) et 360 px (sombre) contre le faux Supabase. Une seule personne a fait la critique et les corrections, sans second regard. Détecteur impeccable : aucun signalement.

## Résumé

L'apparence était déjà cohérente et n'a presque pas bougé. Les vrais défauts touchaient le texte tapé ou corrigé et les réponses tardives du serveur : les traits au stylet étaient bien protégés, pas le reste.

| Audit, avant correction (jugement, pas mesure) | /4 | Constat principal |
|---|---|---|
| Accessibilité | 3 | Boutons d'outils à 40 px sous 416 px de large (choix de `DESIGN.md`) |
| Performance | 4 | Canvas à fenêtre bornée, base locale chargée à la demande |
| Thème | 4 | Jetons partout, clair et sombre corrects |
| Mobile | 3 | Même réserve que l'accessibilité |
| Solidité | 2 | Échecs de lecture et d'écriture muets |
| **Total** | **16/20** | |

## Corrections

### P1 : perte de données ou écran trompeur
1. **Corrections de texte perdues au reverrouillage** : une transcription relue ou un texte du jour corrigé disparaissait après 15 minutes sans activité. Ils sont gardés en mémoire (jamais dans le stockage du téléphone) et la fenêtre se rouvre. Une transcription n'est pas reprise si la feuille a changé : la valider aurait vidé d'autres traits.
2. **Note tapée pendant l'envoi de la précédente** : elle était effacée à la fin de l'envoi.
3. **Note emportée par une suppression** : supprimer le texte, quitter le Journal, revenir et ajouter une note dans les 6 secondes supprimait aussi la note.
4. **Minuit** : la feuille en cours était remplacée par une page blanche. Elle reste ouverte, avec « Passer à aujourd'hui ». La note tapée de la veille n'est plus écrasée et reste accessible par un lien.
5. **Feuille vide sans explication** quand le serveur ne répondait pas : l'écran le dit, propose « Réessayer », et relit seul au retour du réseau. Une réponse arrivée après 4 secondes est intégrée au lieu d'être jetée.
6. **« Voir le texte » absent** dès qu'un trait attendait son envoi : le texte du jour est lu dans tous les cas.
7. **« Enregistré » affiché à tort** quand le téléphone refusait l'écriture (stockage plein) : message clair et nouvel essai toutes les 3 secondes.
8. **Note perdue côté serveur** : si la ligne du jour disparaissait entre la lecture et l'écriture, l'action répondait « réussi » sans rien écrire. Elle recrée la ligne. Les suppressions vérifient dans la même requête qu'il n'y a ni texte ni trait.

### P2
9. Transcrire était bloqué par la feuille refusée d'un **autre** jour ; de même pour la vignette du calendrier.
10. Transcription fermée par mégarde (un toucher à côté suffit) : « Transcription non ajoutée · Reprendre ». Fermer pendant l'ajout est ignoré.
11. Texte du jour corrigé hors ligne : la fenêtre ne pouvait plus se fermer. « Fermer sans enregistrer » apparaît après un échec.
12. Calendrier hors ligne : le mois s'affichait comme jamais écrit. Il dit « Pas de connexion ». Un rechargement raté garde les jours affichés.
13. Feuilles refusées parce que le module était verrouillé : elles repartent à l'ouverture de l'écran.
14. Vignette d'une feuille vidée pendant son envoi : le manuscrit pouvait réapparaître au calendrier. L'image est retirée.
15. Trait écrit pendant la mise en cache ou la confirmation d'envoi : lecture et écriture locales dans une même transaction.

### P3
16. Statut en ligne : « pas encore envoyé », et non « dès que le réseau revient ».
17. Coup de gomme pendant l'arrivée des traits du serveur : il vise toujours les bons traits.
18. Déverrouillage sans réseau : « Impossible de joindre le serveur » au lieu de « La lecture a échoué ».

**Changements visibles** : seulement des messages et des boutons dans les cas ci-dessus (n° 4, 5, 7, 10, 11, 12, 16). L'écran normal est identique.

## À décider (non corrigé)

- **Ouvrir le Journal hors ligne** : impossible, le verrou exige le serveur. On ne peut donc pas commencer à écrire sans réseau. Décision de sécurité.
- **Notes tapées et fermeture de l'app** : un brouillon non ajouté est perdu si le téléphone ferme l'app, par choix (rien de lisible dans le stockage). Les traits, eux, y sont déjà enregistrés : la règle mérite d'être tranchée pour les deux.
- **Boutons d'outils à 40 px** sur les téléphones étroits, contre 44 px conseillés : règle écrite dans `DESIGN.md`, qui permet à la barre de tenir à 360 px.
- **Deux appareils** : une copie locale ouverte hors réseau puis modifiée remplace la version du serveur. Sans effet avec un seul téléphone enregistré.
- **Réponse perdue juste après un ajout réussi** : l'app annonce un échec, un second essai ajoute la note en double.

## Code partagé (signalé, non touché)

- `src/components/Modal.tsx` : le bouton retour du téléphone quitte l'écran au lieu de fermer la fenêtre. Au Journal, les corrections sont maintenant reprises au retour.
- Pastille « Hors ligne » : posée sur la feuille, juste au-dessus de la barre d'outils.

## Vérifications

- `tsc`, eslint sur les fichiers changés, `next build --webpack` : verts.
- Tests unitaires : 3 926 verts, dont une trentaine nouveaux sur ce module.
- e2e `journal-intime` et `coquille-serveur` (ordinateur et mobile) : 148 verts. Dans ce banc isolé, `navigator.onLine` vaut `false` malgré un serveur joignable : l'envoi de la vignette du calendrier n'y est donc pas exercé, seulement en test unitaire côté serveur.
- `e2e/mock-supabase.mjs` sait maintenant comparer une colonne JSON à `[]`, filtre utilisé par les actions du module.

**Non testé** : rien n'a été essayé sur un téléphone réel, ni avec un vrai S Pen, ni avec l'empreinte. Une transcription réussie n'est vérifiée qu'en test unitaire (pas de clé Gemini ici). Les filtres SQL modifiés n'ont pas été joués sur un vrai Postgres. Les transactions locales sont vérifiées avec un faux stockage, pas avec Dexie.
