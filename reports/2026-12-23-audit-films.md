# Audit approfondi du module Films (23/12/2026)

Périmètre : `src/app/(app)/films`, `src/app/actions/films.ts`, `src/lib/films`. Aucune migration, aucune écriture dans la base réelle.
Les écrans Séries réutilisent ces composants et profitent des corrections ; les fichiers de `src/app/(app)/series` ne sont pas modifiés.

## Méthode

Lecture du code et suivi de chaque bouton jusqu'à son effet final, puis usage réel sur un build de production avec le faux Supabase du dépôt et un faux TMDB (mobile clair et sombre, 390 et 320 px, coupure réseau simulée).

## Corrigé

### Important

1. **Fausse liste vide hors ligne.** Sans réseau, « Ma liste » affirmait « Ta liste est vide » et la recherche « Aucun film ne correspond », alors que la lecture était en pause. Un message d'attente s'affiche, et le contenu se charge au retour du réseau.
2. **Titre disparu après un retrait en échec.** Le retour arrière ne remettait pas la ligne dans la liste ; hors ligne, le film restait absent. Il reprend maintenant sa place.
3. **Recherche sans fin.** Après cinq pages vides, « Recherche en cours… » restait affiché pour toujours. L'écran propose « Chercher plus loin ».
4. **Boucle de requêtes.** Si une page suivante échouait alors qu'aucun film n'était encore trouvé, elle était redemandée sans arrêt.
5. **Contenu masqué par une relecture en échec.** Liste, fiche et plateformes déjà affichées étaient remplacées par une erreur. Elles restent visibles.

### Moyen

6. **« Annuler » un retrait** remettait le film avec la date du jour (il changeait de place) et une nouvelle date de visionnage, en deux écritures. Statut et dates d'origine reviennent en une seule écriture. Un film « vu » retiré depuis sa fiche avant le chargement des statuts revenait « à voir » : corrigé.
7. **Taps rapprochés** (coches, plateformes) : une relecture intermédiaire pouvait ramener brièvement l'ancien état. La relecture attend la dernière écriture.
8. **Interrupteur de plateforme** resté dans le mauvais état après un échec hors ligne : retour arrière immédiat. Le catalogue et les genres ne sont plus rechargés à chaque tap.
9. **Message technique en anglais** (« Failed to fetch ») remplacé par un message en français.
10. **Changement de statut d'un titre déjà retiré ailleurs** : annoncé comme réussi, il est maintenant signalé.
11. **Proposition « Décris ton envie » perdue** en ouvrant une fiche : elle est conservée pendant la session.
12. **Longue liste** : une requête TMDB par film partait d'un coup. Vingt au plus à la fois.

### Mineur

- Un film marqué « vu » quitte tout de suite les suggestions et les films similaires.
- « Mes plateformes » ramène à Séries quand on en vient.
- « Choisir mes plateformes » n'apparaît plus un instant pendant le chargement ; les compteurs n'affichent plus « 0 » avant la réponse.
- Vue par catégorie : la liste simple reste affichée si les genres sont indisponibles, au lieu de tout ranger dans « Sans catégorie ».
- Accessibilité : nombre de résultats annoncé, focus conservé après ajout ou retrait depuis la fiche, titres de catégorie au bon niveau, bouton « Annuler » nommé avec le titre du film.
- Textes accordés pour les séries ; « hors de tes plateformes » n'apparaît plus si aucune n'est choisie.
- L'ordre des plateformes ne crée plus d'entrées de cache en double.

## Tests ajoutés

`src/app/actions/films.test.ts`, `src/app/(app)/films/films.test.tsx`, `recherche.test.ts`, `parallele.test.ts`, `lireAffichable.test.ts` : le module n'avait de tests que sur ses règles pures.

## Non corrigé

- **Lectures l'une après l'autre** : elles passent par des Server Actions, que Next exécute en série côté client. Une recherche lente retarde donc les suivantes. Des routes GET régleraient le point, mais c'est un choix d'architecture.
- **Ajouts hors ligne** : refusés avec un message, pas mis en file comme les tâches ou les courses.
- **Genres indisponibles** : le menu « Genre » des filtres ne propose alors que « Tous », sans explication.
- **Focus dans « Ma liste »** : il est perdu quand une ligne disparaît après une coche ou un retrait.
- **Plus de 1 000 titres** : Supabase tronque la lecture à 1 000 lignes (limite théorique ici).
- **Tests de bout en bout** : pas de scénario Films dans `e2e/`, car le dépôt n'a pas de faux TMDB.

## Non testé

Vraie base, vrai TMDB, vraie réponse de Gemini, lecteur d'écran réel.
