# Mission design de nuit (2026-12-18) : audit, critique, harden, polish avec `impeccable`

Six agents en parallèle (un par module), une PR chacun, fusionnée vers `kiliomain` après CI verte (`verifier` et `e2e`). Rendu inspecté à 390 px, en clair et en sombre, parfois en texte agrandi, sur un faux Supabase local. Aucune écriture en base, aucune migration, aucun secret.

L'app était déjà très propre : peu de défauts évidents, surtout en texte agrandi.

## Livré
| Module | PR | Corrigé |
|---|---|---|
| Tâches + Habitudes | #438 | Habitudes : avec un nom long et une pastille de série, le nom se coupait lettre par lettre à 200 % ; pastille et menu passent sous le titre quand la place manque |
| Aujourd'hui + coque | #439 | Carte Jours libres : le squelette restait indéfiniment si la lecture échouait, elle affiche maintenant une erreur avec « Réessayer » ; repère `<main>` ajouté à `not-found` et `global-error` ; 3 tests |
| Agenda | #440 | Noms accessibles (WCAG 2.5.3) des puces de la vue Jour et des événements de la vue Liste : ils commencent par le texte visible ; 2 fichiers de test |
| Nutrition, Courses, Sport | #441 | Recettes : `step="0.1"` bloquait l'envoi d'une quantité comme 0,25 ; passé à `step="any"` sur 3 champs ; test |
| Pharmacie, Officine, Notes, Journal | #442 | Notes : grille à 1 colonne sous 18 rem (titres coupés à 200 %) ; Révision : le délai ne se coupe plus entre nombre et unité ; tests |
| Documents, Collection, Réglages | #443 | Texte agrandi : boutons Partager/Télécharger qui débordaient, bouton « Ajouter » qui écrasait le champ (Opinions, Catégories, Carnet), retrait des détails de Réglages converti en rem |

Axe-core : 0 violation sur les écrans vérifiés (Aujourd'hui, Plus, Revue, 12 écrans Nutrition/Courses/Sport).

## À décider par toi
- **Texte agrandi** (déjà dans la liste d'hier) : placeholder tronqué du champ « Ajoute… » à 150 %, barre d'onglets Tâches et barre du bas comprimées à 200 %. Recommandation : attendre un vrai besoin.
- **Pastille « Hors ligne »** : elle recouvre le début du titre de l'écran (vu par 3 agents). Recommandation : la décaler.
- **Cibles tactiles** : coche de tâche 22 px sans zone étendue (Aujourd'hui, Tâches, Agenda) ; pastilles de filtre d'environ 41 px (`zoneTapPill`, passer `after:-inset-y-2` à `-inset-y-2.5` dans `ui.ts`) ; calendrier du Bilan 43 px au lieu de 44 (écart sans conséquence).
- **Agenda, vue Semaine** : la bande sans heure / journée entière défile avec la grille alors que les en-têtes sont collants. Recommandation : la rendre collante.
- **Agenda, vue Jour** : le défilement initial se cale sur l'heure courante, le matin est hors champ le soir (choix produit).
- **Libellés** : deux boutons « Ajouter » sur l'accueil (envoi de la saisie et FAB), ambigu pour un lecteur d'écran ; `DayTimeline` (événements journée entière) a un nom accessible qui ne commence pas par le texte visible ; aucune page n'a de `<title>` propre.
- **Échap** ne referme pas `AddCardToggle` (composant partagé).
- **FAB** : recouvre le bouton « Planifier » de la première tâche au repos.
- **Fiche recette** : une carte haute par ingrédient (densité).

## À vérifier avec de vraies données
Non vérifiable dans le conteneur : démarrage d'une séance depuis une routine (rien à l'écran avec le faux Supabase) et « Séries 0 » dans les Statistiques malgré 2 séances (probablement le faux Supabase, jointures absentes) ; Historique et Archives des Tâches vus seulement en état d'erreur ; caméra et OpenCV du Scanner ; TMDB (Films, Séries) ; images Supabase. L'éditeur de notes, l'Assistant IA, les écrans d'édition de Pharmacie et les écrans d'écriture/verrouillage du Journal n'ont pas été ouverts.

## Points de processus
- Le proxy refuse la suppression des branches distantes (403) : à supprimer à la main, `claude/nuit-taches-habitudes-202612182141`, `claude/nuit-aujourdhui-shell-202612182147`, `claude/nuit-agenda-202612182148`, `claude/nuit-nutrition-courses-sport-202612182149`, `claude/nuit-pharmacie-officine-notes-20261218`, `claude/nuit-documents-collection-reglages-20261218-2207`.
- La PR #442 a été fusionnée sans refusionner `kiliomain` ni relancer la CI après le dernier push (modules disjoints, aucun conflit) ; le cumul a été vérifié ensuite sur `kiliomain`.
- Les agents n'ont pas l'outil de notification push ; la notification finale vient du coordinateur.
