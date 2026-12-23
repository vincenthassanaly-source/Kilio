# Audit impeccable et fonctionnel du module Agenda (23/12/2026)

Périmètre : `src/app/(app)/agenda`, `src/app/actions/evenements.ts`, flux ICS et `src/lib/agenda` (lecture seule). Aucune migration, aucune écriture dans la base réelle, aucun composant partagé modifié.

## Méthode

Lecture du code, suivi de chaque bouton jusqu'à son effet final (click-path-audit), puis usage réel d'un build de production avec le faux Supabase du dépôt : 390 px clair et sombre, 320 px, clavier, coupure réseau simulée, serveur en UTC comme en production. Critique menée dans le fil, sans sous-agent. Détecteur impeccable : aucun constat.

## Corrigé

### Important

1. **Lien de la recherche ouvert au mauvais jour.** Next garde l'agenda en mémoire quand on le quitte, et le lien n'était lu qu'au premier affichage. Après une première visite, chercher un événement puis le toucher rouvrait l'ancien jour. Reproduit avant correction. Même défaut dans le code pour les liens vers une tâche.
2. **Hors ligne.** Un mois jamais chargé laissait un squelette sans fin, et une ouverture sans réseau montrait une erreur avec un « Réessayer » sans effet. Un message le dit, et le contenu se charge au retour du réseau.
3. **Faux « Rien de prévu ».** En Liste, un échec de lecture des événements laissait affirmer que rien n'était prévu.
4. **Focus clavier perdu** à chaque changement de période : le bouton utilisé était recréé et le focus repartait en haut de page. Il revient sur la flèche, et la nouvelle période est annoncée.

### Moyen

5. **Trait « maintenant » décalé.** Le serveur le dessinait en UTC, une ou deux heures trop tôt, puis il sautait. Il n'est plus rendu côté serveur (profite aussi à la frise d'Aujourd'hui).
6. **Matin invisible le soir.** La grille Jour s'ouvre sur l'heure courante. Un bouton « 4 plus tôt » signale les éléments au-dessus et y ramène.
7. **Tâches en retard cachées en Liste** : le pli « Jours passés » en donne maintenant le nombre.
8. **Modifier un événement supprimé ailleurs** annonçait « Événement modifié ». L'erreur est affichée.
9. **Ajout depuis la Liste** : la date proposée était celle laissée dans une autre vue. C'est aujourd'hui.
10. **Tâche terminée visée par un lien** alors que son jour est déjà affiché : la section restait repliée.
11. **Lien vers une tâche supprimée ou sans date** : rien ne se passait. Un message l'explique.
12. **Retour du téléphone avec le menu « + » ouvert** quittait l'agenda. Il ferme le menu.

### Mineur

- La surbrillance s'éteint après trois secondes : revenir sur le jour ne refait plus défiler l'écran.
- Un événement supprimé reste masqué même si la relecture suivante échoue.
- Zoom conservé quand le stockage du navigateur est bloqué ; gestes interrompus par le système correctement conclus.
- Nom accessible des blocs de tâche aligné sur le texte visible (WCAG 2.5.3).
- Flèches de période alignées sur le titre, et larges de 44 px à 320 px (36 px avant).
- Vue Mois à 320 px : les deux compteurs d'une case ne débordent plus (« 9+ » au-delà de neuf).
- Vue Jour : indicateur de chargement des événements, comme en Semaine et en Mois.

## Tests

Ajoutés : 23 tests unitaires (liens, hors ligne, focus, zoom, trait de l'heure, Liste, action serveur) et 3 scénarios de bout en bout. `e2e/aujourdhui.spec.ts` : une ligne adaptée au nouveau nom accessible des blocs de tâche.

## Non corrigé, à décider

- **Retour depuis un jour ouvert dans le Mois** : il quitte l'agenda au lieu de revenir au Mois.
- **Zoom de la grille** : seulement par pincement. Il manque une commande à un doigt ou au clavier (WCAG 2.5.1).
- **Raccourcis d'une seule lettre** (j, s, m, l, t, n, e) : non désactivables (WCAG 2.1.4).
- **Semaine** : pas de bouton « plus tôt », réservé à la vue Jour.
- **Liste et `/taches`** : toujours en doublon partiel (rapport du 14/11).

## Hors du module, signalé

- **Aujourd'hui (`_accueil/AujourdhuiView`)** : supprimer un événement répété n'annonce pas que toutes ses dates partent, contrairement à l'agenda.
- **Aujourd'hui** : une suppression lancée dans l'agenda n'y est pas masquée pendant les six secondes d'annulation. Il suffirait d'y lire le masque partagé `evenement`.
- **`EvenementBlock` (`_accueil`)** : pas de retour visuel au tap, alors que les blocs de tâche en ont un.
- **`navArrowButton` (`lib/ui`)** : peut rétrécir sous 44 px dans une rangée étroite. Corrigé localement ici seulement.

## Non testé

Vraie base, lecteur d'écran réel, téléphone physique, pincement réel (simulé en test unitaire).
