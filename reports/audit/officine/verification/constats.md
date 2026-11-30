# Vérification de deux points ouverts : doublon de création, carte EBE de Savoir

Script : `verification/verif.mjs` (Playwright, pile isolée ; `creation` puis `ebe`). Mode « en ligne » : `addInitScript` qui force `navigator.onLine` à `true` avant la première navigation, vérifié par `evaluate` (`true`) et badge « Hors ligne » absent (0 contre 1 hors ligne). Un second `addInitScript` journalise chaque appel à `history.back()` avec sa pile d'appels. Captures : `verification/captures/`.

## 1. Doublon de création : défaut CONFIRMÉ en ligne, hypothèse sur la cause INFIRMÉE

| Mesure (après le tap, sur 8 s) | Hors ligne | En ligne |
|---|---|---|
| Création (`creerPartie`) → refetch de la liste → `router.push` | ≈ 0,4 s → 0,85 s → 1,25 s | mêmes temps |
| URL `/officine/<id>` atteinte ? | oui, puis retour à `/officine` environ 5 ms plus tard | idem |
| Feuille encore ouverte à 8 s | oui | oui (`enligne-simple-03-8s.png`) |
| Bouton réactivé avant de quitter la page | oui, 0,82 s après le tap | oui, 0,81 s après le tap |
| Second tap → parties créées | 2 (deux UUID différents) | 2 (`enligne-double-03-8s.png`) |

- **(a) Non.** `router.push` part bien, en ligne comme hors ligne. `invalidateQueries` n'est pas mis en pause : TanStack Query v5 part de « en ligne » et ne lit pas `navigator.onLine` (`node_modules/@tanstack/query-core/build/modern/onlineManager.js:4`, `#online = true`). La vraie cause est `useBackClose`. Le changement de route masque `OfficineAccueil` (Activity, `cacheComponents: true` dans `next.config`), ce qui lance le nettoyage de l'effet alors que `creation` vaut encore `true`. Ce nettoyage appelle `history.back()` (`src/hooks/useBackClose.ts:37`, posé par `OfficineAccueil.tsx:81`), et ce retour annule la navigation qui vient d'avoir lieu. La pile d'appels journalisée pointe sur ce hook dans le bundle (`.next/static/chunks/0opnwevhnvrtu.js:1:17805`, code `backCloseToken`). Avec Activity, l'état est conservé, d'où la feuille encore ouverte au retour.
- **(b) Oui**, avec ou sans connexion : un second tap crée une seconde partie, et chaque tap fait le même aller-retour d'URL.
- **(c) Oui, la fenêtre existe.** `setEnCours(false)` (`OfficineAccueil.tsx:33`) réactive le bouton environ 420 ms avant `router.push` (`:35-36`, attente du refetch de la liste). Comme la navigation est ensuite annulée, cette fenêtre ne se referme en pratique jamais.
- **Gravité : P0, réel en production** (ce n'est pas un artefact de la pile). Correctifs : fermer la feuille (`setCreation(false)`, ce qui retire l'entrée d'historique) avant `router.push`, ou bien `router.replace` après la fermeture ; ne remettre `enCours` à `false` qu'en cas d'échec ; naviguer sans attendre l'invalidation. Tout autre `router.push` lancé depuis une couche `useBackClose` ouverte risque la même annulation. La suppression dans Réglages (`Reglages.tsx:84-91`) n'utilise pas ce hook : son blocage n'a pas été revérifié ici.

## 2. Carte EBE de Savoir : CONFIRMÉ (elle s'affiche maintenant, avec des valeurs cohérentes)

- Partie B, semaine 40, en ligne, faux Supabase avec `offset` : la carte `#indicateur-ebe` s'affiche dès l'ouverture de Savoir, avec « 175 248 € · 10,0 % du chiffre d'affaires, cumul de l'exercice en cours · Proche de la moyenne CGP 2024 (10,13 %) : 9,99 % » (`ebe-02-B-semaine40-a-carte.png`). La ligne « Excédent brut d'exploitation » de l'onglet Compta donne aussi **175 248 € / 10,0 %** (`ebe-01-compta-B.png`) : les deux onglets concordent. « Calcul de l'EBE en cours » n'apparaît plus.
- Dans le glossaire, « Voir le chiffre dans le jeu » pour l'EBE comme pour la CAF amène la carte EBE à l'écran (`…-b-ebe-voir-chiffre.png`, `…-b-caf-voir-chiffre.png`). Le renvoi de la CAF vers l'EBE est déjà relevé (Savoir n° 16).
- Après « +13 semaines » (année 2, semaine 1, prochaine semaine le 10 janvier 2028), la Compta affiche CA 47 981 € et EBE 14 086 € (29,4 %). Savoir masque la carte et affiche « L'EBE apparaît après 8 semaines d'exercice… » (`ebe-07-B-semaine53-a-carte.png`) : **masquage CONFIRMÉ** (`src/lib/officine/pedagogie/indicateurs.ts:291`, `JOURS_MIN_EBE = 56`).
- Déjà connu, pas nouveau : à ce moment, « Voir le chiffre dans le jeu » (EBE, CAF) ne mène nulle part, car la carte n'existe pas et rien ne défile (`ebe-07-…-b-caf-voir-chiffre.png`, Savoir n° 8). L'EBE 2027 n'est plus lisible nulle part après la clôture (Compta n° 1). **Aucun nouveau défaut** relevé sur ce point.

Non vérifié : un vrai appareil hors ligne (le forçage ne touche que `navigator.onLine`) ; la suppression depuis Réglages.
