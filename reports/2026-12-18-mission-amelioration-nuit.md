# Mission d'amélioration de nuit (2026-12-17 au 2026-12-18)

Mission autonome en 7 lots, un lot par pull request, chacun vérifié (lint, typecheck, vitest, CI e2e) puis fusionné vers `kiliomain`.

## Base de départ
- lint : 0 erreur ; typecheck : 0 erreur ; 3595 tests verts ; knip : 25 éléments morts.
- `AgendaView` sans aucun test ; `AddTaskForm` testé seulement indirectement.
- Environ 150 rapports d'audit déjà présents : seules les recommandations non appliquées ont été reprises.

## Lots livrés
| Lot | PR | Contenu |
|---|---|---|
| A | #431 | `viewportFit: cover`, manifeste PWA (id, orientation libre), validation réelle de la date du journal nutrition, virgule décimale, messages d'erreur serveur génériques (tâches, événements, huiles), `ModulesGrid` : un seul arrêt de tabulation et poignée dédiée |
| B | #432 | Notes : cibles tactiles, suppression d'item avec annulation, épingle hors ligne, `NoteCard` mémoïsé et recherche différée ; Habitudes : seuls l'anneau et le titre cochent |
| C | #433 | Coquille statique (titre + squelette) pour Tâches, Agenda et Courses ; `staleTime` 30 s au lieu de 0 ; cartes d'Aujourd'hui mémoïsées ; test de caractérisation d'`AgendaView` |
| D+E | #434 | `TasksList` 1105 à ~170 lignes, `AddTaskForm` 823 à ~535 lignes (après 12 tests de caractérisation), `actions/taches.ts` 1311 à 1025 lignes (code pur extrait vers `lib/taches` avec tests), code mort knip retiré, motifs ajoutés aux `eslint-disable` |
| F | #435 | 130 migrations déjà appliquées versionnées dans `supabase/migrations` (non rejouables, contenu et secrets omis), tests des routes de rappels et de `lib/push/subscribe`, correctif de validation sur `reporter-rappel`, verrou inter-onglets de la file hors ligne |
| G | #436 | Agenda : archive fenêtrée, erreur avec « Réessayer », squelettes par vue ; `SectionRepliable` et `PastilleCouleur` partagés ; réponses IA mal formées traitées comme des échecs (Documents, Collection) ; indicateur `tronque` côté résultat |

## Mesures et décisions techniques
- `LazyMotion` écarté : gain nul en synchrone, `layout` et `layoutId` exigent `domMax`. En asynchrone, gain d'environ 33 Ko gzip mais animations différées après hydratation : à décider.
- Chargement paresseux de dnd-kit retiré : dnd-kit reste dans le layout via la barre du bas, le gain était nul et un décalage visuel apparaissait.
- Aucune migration appliquée en base pendant la mission.
- Les 15 balises `<img>` restantes sont justifiées (blob, CDN hors `remotePatterns`) : conservées.

## Résultat final
- lint : 0 erreur ; typecheck : 0 erreur ; 3730 tests verts ; knip : 2 entrées utilisées par `scripts/import-bdpm.ts` et un alias de type.
- Aucun lot en échec définitif : un seul échec de CI (sélecteur e2e de `ModulesGrid`), corrigé avant fusion.

## Restant, à décider par le propriétaire
- Figer les macros et cibles nutrition dans l'historique (migration et décision produit).
- Série d'habitude tolérante ; correction d'un jour passé depuis l'Historique ; pas +/- des habitudes quantifiées.
- Comportement de coche des Courses (article barré avec « Annuler »).
- Fermeture des modales au tap sur le fond.
- Affichage de l'indicateur `tronque` dans `DocumentsBrowser`.
- Texte agrandi (barre du bas à 200 %, barre d'outils du Journal) et cibles tactiles du tableau de bord.
- Requête qui charge toutes les tâches terminées (fenêtre ou archive paginée).
- `LazyMotion` asynchrone avec `domMax`.
- Officine D7 à D10.
- Rappels de tâches : marquage « envoyé » malgré un échec d'envoi (choix commenté dans le code).
