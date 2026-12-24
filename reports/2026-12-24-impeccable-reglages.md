# Réglages : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/reglages`, `src/lib/theme.ts`, `src/lib/push/subscribe.ts`, `src/app/actions/nettoyage.ts`. Aucune migration, aucune écriture en base réelle, aucun composant partagé modifié. Il n'y a pas d'export de données dans Réglages.

Méthode : lecture de chaque geste jusqu'à son état final, puis Chromium contre le faux Supabase (390, 360 et 320 px, clair et sombre, espacements à 200 %). `impeccable detect` : aucun signalement, en lecture de code seule (les règles qui demandent une page rendue n'ont pas tourné).

## Critique design

L'écran est clair : quatre groupes, une phrase par réglage, une confirmation avant le nettoyage. Les défauts étaient dans l'enregistrement sans bouton : un réglage pouvait afficher autre chose que ce que la base contenait.

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 1 | l'écran et la base pouvaient diverger sans message |
| Langage | 4 | phrases simples, conséquences dites |
| Contrôle | 3 | tout est réversible ; rappels bloqués sans notifications sur l'appareil |
| Cohérence | 3 | conforme à DESIGN.md ; dialogue fermé autrement qu'ailleurs |
| Prévention des erreurs | 3 | confirmation du nettoyage ; délai sans maximum |
| Reconnaissance | 4 | tout est visible |
| Efficacité | 4 | un geste par réglage |
| Sobriété | 3 | descriptions longues, surtout la revue |
| Récupération | 2 | base injoignable : tout l'écran remplacé par une erreur, thème compris |
| Aide | 4 | section Astuces |

## Corrigé

| Gravité | Constat | Correction |
|---|---|---|
| Haute | Heure ou délai modifié puis page quittée sans toucher ailleurs (geste Retour, app fermée) : changement perdu sans un mot | enregistré au départ de la page et au passage en arrière-plan ; un échec s'affiche alors en message flottant |
| Haute | Deux gestes rapprochés dont le premier échoue : l'écran revenait à l'ancien réglage alors que la base avait enregistré le second. Si les deux échouaient, l'écran gardait un réglage jamais enregistré | un seul envoi à la fois, et retour au dernier état accepté par le serveur (`useReglage.ts`, commun aux six réglages) |
| Moyenne | Réglage changé sur un autre appareil : l'écran gardait l'ancienne valeur au retour, et le geste suivant la réécrivait | la nouvelle valeur est adoptée, sauf pour un champ en cours de frappe |
| Moyenne | Base injoignable : écran d'erreur complet, même pour le thème et les notifications qui n'en dépendent pas | seuls les blocs concernés affichent l'erreur, avec « Réessayer » |
| Moyenne | Double tap sur « Activer le nettoyage » ou « Garder » : deux retours en arrière, donc sortie de Réglages possible | le dialogue se ferme une seule fois |
| Moyenne | Service worker non installé : interrupteur « Notifications » grisé sans fin ni explication | abandon au bout de 10 s, puis message au toucher |
| Basse | Heure vidée puis interrupteur touché : geste ignoré | le geste compte, l'heure est rétablie |
| Basse | Délai de nettoyage sans maximum : une valeur énorme rend la date limite invalide et arrête le nettoyage (lu dans la fonction, non reproduit) | dix ans au plus, à l'écran et côté serveur |
| Basse | Autorisation coupée dans les réglages du téléphone : interrupteur toujours sur « activé » | relu au retour au premier plan |
| Basse | Notifications hors ligne : « Réessaie dans un instant » ; iPhone dans Safari : « pas supportées » | « Pas de connexion… » ; ajouter Kilio à l'écran d'accueil |
| Basse | « Système » : changement clair/sombre du téléphone manqué pendant l'absence de Réglages | rattrapé à l'ouverture de Réglages (voir Partagé) |
| Basse | Lecteur d'écran : deux champs « Heure du rappel » impossibles à distinguer ; nom de l'alerte kcal différent du texte affiché | chaque réglage est un groupe nommé ; nom identique au texte |
| Basse | 320 px : jour de revue coupé. Espacements à 200 % : interrupteurs sur les titres, heures hors de la carte | retour à la ligne quand la place manque |

À 360 et 390 px, l'apparence ne change pas, hors messages et blocs d'erreur. À 320 px, l'heure de la revue passe sous le jour.

## À décider

1. **Rappels grisés sur un appareil sans notifications.** Les rappels sont communs à tous les appareils, mais un ordinateur sans notifications ne peut pas les régler, et le bandeau dit qu'ils « ne peuvent pas t'être envoyés », ce qui est faux si le téléphone est abonné. Proposition : les laisser réglables et corriger la phrase.
2. **Jour de revue caché.** Il choisit aussi le jour où la carte Revue est mise en avant à l'accueil, mais il disparaît si le rappel est désactivé.
3. **Réglages sans réseau.** Un changement hors ligne est refusé avec un message clair, pas mis en file. À mon avis, c'est suffisant.

## Partagé, non modifié

- **« Système » n'est suivi en direct que dans Réglages.** Ailleurs, l'app garde le thème précédent jusqu'au rechargement. Il suffit d'appeler `suivreThemeSysteme()` dans `providers.tsx`.
- `Switch` : zone de tap de 42 px de haut (26 + 2 × 8), pas 44 comme l'annonce son commentaire.
- `SegmentedControl` : « Système » déborde du cadre à 320 px avec des espacements à 200 %.
- Les tailles de texte sont en px : le réglage de taille du navigateur agrandit les espacements, pas les textes.
- `runAction` : après un déploiement, une page restée ouverte dit « Réessaie » alors qu'il faut recharger.

## Laissé tel quel

- À 320 px avec des espacements à 200 %, l'heure reste coupée dans son champ.
- Le squelette de chargement est plus court que la page réelle : les blocs du bas descendent à l'arrivée des données.

## Tests

34 cas unitaires ajoutés et `e2e/reglages.spec.ts` (heure puis Retour, deux gestes dont le premier échoue, double tap). Les deux défauts de gravité haute ont été reproduits sur l'ancien composant de la revue, puis vérifiés corrigés.

- `tsc`, eslint sur les fichiers changés, 3997 tests unitaires et `next build --webpack` : verts.
- e2e de chargement de `/reglages` : 8 sur 8, bureau et mobile ; les trois scénarios de `reglages.spec.ts` relancés trois fois de suite, 18 passages verts.
- Reste de la suite e2e : laissé à la CI.

## Non testé

- Téléphone réel : sélecteur d'heure natif, lecteur d'écran, fermeture de l'app juste après un choix (l'envoi part, son arrivée n'est pas garantie).
- Vrai abonnement push : simulé partout.
- Vraie coupure réseau : requêtes interrompues par les tests. Build Turbopack, impossible ici.
