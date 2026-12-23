# Audit du module Séries (23 décembre 2026)

## Périmètre

`/series` ne possède que quatre fichiers : `page`, `loading`, `[id]/page`, `[id]/loading`. Écrans, actions serveur et règles viennent de `films` (`FilmsView`, `FicheFilmView`, `actions/films.ts`, `lib/films/`), audité en parallèle dans une autre branche. Ce code partagé n'a pas été modifié : ses défauts sont listés plus bas.

Aucune migration, aucune écriture en base réelle.

## Corrigé

| Gravité | Constat | Correction |
| --- | --- | --- |
| Moyenne | Une série absente de TMDB affichait « Série indisponible » avec un « Réessayer » qui ne pouvait jamais aboutir. | 404 dédiée « Série introuvable ». Une panne de TMDB ou de la base garde l'écran « Réessayer ». |
| Moyenne | Une adresse invalide (`/series/abc`) tombait sur la 404 racine, dont la seule issue est l'accueil. | `series/[id]/not-found.tsx` : barre du bas conservée, retour vers les séries. |
| Moyenne | Pendant le chargement d'une fiche (délai TMDB : 6 s au plus par appel), aucun lien de retour, puis un saut à son arrivée. | Le vrai lien de retour est dans la coquille instantanée ; attente signalée par `aria-busy`. |
| Faible | Pendant le chargement de `/series`, la bascule Films / Séries était un bloc gris de 44 px, pour 52 px une fois rendue. | La vraie bascule est affichée d'emblée. |

## Tests ajoutés

- `series/SeriesPage.test.tsx` : lectures et ajout limités aux séries, liens, durées d'épisode, liste vide, panne puis « Réessayer », chargement.
- `series/[id]/FicheSerie.test.tsx` : adresses invalides, préchargement, 404 ou panne passagère, écran introuvable, chargement.
- `e2e/series.spec.ts` : retour présent dans la coquille instantanée, adresse invalide puis retour.

## À corriger dans le code partagé (non modifié ici)

Les deux premiers points ont été reproduits par un test temporaire sur `useActionsFilms`, non conservé.

1. **Haute. « Annuler » peut perdre le statut « Vu ».** `retirer` lit l'ancien statut dans le cache des statuts, et prend « À voir » s'il est absent. Or « Ma liste » ne charge pas ce cache, que TanStack Query supprime après 5 minutes sans usage (durée par défaut). Retirer une série vue puis annuler l'enregistre alors « À voir », et la date de visionnage est effacée. Piste : lire aussi le statut dans le cache de la liste.
2. **Moyenne. Un échec peut faire disparaître une ligne.** Même cause : si `marquer` échoue sans ce cache, le retour arrière retire le titre de l'écran jusqu'au prochain rechargement réussi.
3. **Moyenne. Le retour arrière d'un retrait échoué ne remet pas la ligne** : `fixerStatut` modifie les lignes présentes, sans réinsérer celle qui a été enlevée. Hors ligne, elle reste absente. (Lecture du code.)
4. **Moyenne. Une relecture en cours peut écraser un tap** : les mises à jour immédiates n'appellent pas `cancelQueries`. (Lecture du code.)
5. **Faible. Même avec le cache, « Annuler » sur un titre vu remplace la date de visionnage** par celle du jour, et la date d'ajout est aussi renouvelée, car la ligne est recréée. (Lecture du code.)
6. **Faible. Accords au masculin côté séries** : « Voir tous les séries », « Où le regarder en France », « sous chaque film », « Données de films », « retiré de ta liste ».
7. **Faible. Titres** : la vue « Par catégorie » passe du `h1` au `h3`.

La fiche d'un film (`/films/[id]`) a les mêmes défauts que ceux corrigés ici.

## Vérifications

- Parcours sur mobile (390 px), clair et sombre, contre un faux Supabase et un faux TMDB : découvrir, ajouter, ma liste, fiche, introuvable, retour.
- axe (WCAG 2.2 AA et bonnes pratiques) : aucune violation sur ces quatre écrans, aucun débordement horizontal.
- Dans ce parcours, « Ma liste » affichait « Disponibilité inconnue » : artefact du faux Supabase, qui n'applique pas la valeur par défaut de `statut`.

Non testé : vraie base, vrai TMDB (affiches et logos compris), recommandation par humeur (Gemini), coupure réseau réelle, gestes tactiles et lecteur d'écran.
