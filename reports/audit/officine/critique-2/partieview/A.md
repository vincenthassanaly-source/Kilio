# Critique n° 2 · zone « partieview » · Agent A (revue de design)

Zone : le cadre d'une partie `/officine/<id>`. Couvre l'en-tête (titre, période), les boutons de jeu (Semaine suivante, +4, +13), la région d'annonce, la bascule d'onglets, l'état « partie introuvable », ainsi que la carte « Cette partie » de Réglages (renommer, revenir en arrière, copier, supprimer).

Sources lues : `src/app/(app)/officine/[partieId]/PartieView.tsx`, `Reglages.tsx`, `page.tsx`, `loading.tsx`, `src/app/actions/officine.ts` (avancer, revenir, forker, renommer, supprimer), `src/components/ErrorInline.tsx`, `src/lib/ui.ts`, `src/lib/officine/format.ts`, `PRODUCT.md`, `DESIGN.md`.

Captures : `$CAPT/parcours/<scénario>/NN-action.png`, avec `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/partieview/A`. Six scénarios, tous sur mobile 390 px : `jeu-clair`, `reglages-clair`, `introuvable-clair`, `introuvable-attente`, `introuvable-sombre` et `sombre`. Les scénarios JSON sont dans `$CAPT/scenarios/`.

---

## Verdict de spécificité du design

**Le cadre est correct mais générique.** Il assemble proprement les composants du système : `screenTitle`, `primaryButton` et `secondaryButton`, `SegmentedControl` glissant, `ErrorInline`. Tout respecte DESIGN.md (One Accent Rule, vert Kcal sur les contrôles, teinte officine réservée aux données). En revanche, rien dans ce cadre ne dit « je pilote une pharmacie semaine après semaine ».

- L'en-tête ne montre que le nom et la période. Le type d'officine, la trésorerie ou un repère d'état n'y figurent pas.
- Les trois boutons de jeu sont des boutons de formulaire posés en vrac et se replient sur deux lignes, « +13 semaines » restant seul en dessous (`jeu-clair/01-goto.png`).

Le seul détail propre au domaine est la date « prochaine semaine : lundi 4 janvier 2027 », qui ancre bien la simulation dans un calendrier réel. Ce même cadre servirait tel quel à un tracker d'habitudes. Comme c'est un outil (mode Operate), c'est acceptable, mais la commande de jeu, qui est l'action centrale du module, mérite une forme dédiée.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Problème clé |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 2 | Le message « Semaine jouée. » s'affiche et les boutons redeviennent actifs avant que les nouvelles données arrivent. Retour en arrière, renommage et copie ne confirment rien. Quitter la page pendant « +13 » laisse un calcul invisible. |
| 2 | Correspondance avec le monde réel | 3 | Vocabulaire métier juste et date réelle de la semaine. « Année 1 · semaine 0 » et les abréviations « Bord » et « Labos » restent des termes d'outil. |
| 3 | Contrôle et liberté | 3 | Retour arrière, copie et confirmations existent. Mais le retour arrière est destructif, alors que le serveur sait déjà copier à une semaine donnée, et la suppression n'a pas d'annulation. |
| 4 | Cohérence et standards | 2 | Pas de `BackLink`, contrairement aux autres pages de détail. Bouton danger compact posé à côté d'un « Annuler » pleine taille. Mélange du « vous » et du « tu ». Valeurs d'URL différentes des libellés d'onglets. |
| 5 | Prévention des erreurs | 3 | Garde contre le double tap, confirmation chiffrée du retour arrière. En revanche, on peut jouer sur un affichage périmé, et un « +13 » interrompu passe inaperçu. |
| 6 | Reconnaissance plutôt que rappel | 3 | Le champ « Revenir à la semaine » attend un compteur brut (60), alors que l'interface affiche « Année 2 · semaine 8 ». Les boutons de jeu disparaissent dès qu'on fait défiler. |
| 7 | Flexibilité et efficacité | 2 | Les raccourcis +4 et +13 sont bons. Mais il n'y a pas de commande de jeu toujours accessible : il faut remonter en haut à chaque tour. La gestion de la partie est enfouie en bas de Réglages. |
| 8 | Esthétique et minimalisme | 3 | Propre et calme. Restent un trou vertical au repos (région d'annonce vide réservée) et le repli 2+1 des boutons. |
| 9 | Reconnaître et réparer les erreurs | 2 | « Partie introuvable. » ne propose que « Réessayer » (inutile) et aucun lien vers la liste. Une erreur de conflit dit « Recharge la page ». |
| 10 | Aide et documentation | 3 | Les aides sous chaque curseur et la confirmation du retour arrière (qui liste ce qui sera effacé) sont exemplaires. Le cadre lui-même n'explique rien à la semaine 0. |
| **Total** | | **26/40** | **Correct : fonctionnel, mais des trous de statut et de cohérence** |

## Charge cognitive

Résultat : 3 échecs sur 8, soit une charge **modérée**.

- ❌ **Choix minimaux.** Le haut de l'écran présente 8 contrôles d'un coup (3 boutons de jeu et 5 onglets). Les 5 onglets dépassent aussi la fourchette « 2 à 4 options » que DESIGN.md donne au contrôle segmenté.
- ❌ **Hiérarchie visuelle dans « Cette partie ».** Les quatre actions de gestion (Renommer, Revenir en arrière…, Créer une copie…, Supprimer la partie) ont exactement le même poids : des `secondaryButton` pleine largeur empilés. Supprimer pèse autant que Copier (`reglages-clair/02-scroll.png`).
- ❌ **Mémoire de travail.** Pour revenir en arrière, il faut traduire « Année 2 · semaine 8 » en « 60 », et le libellé « Revenir à la semaine » laisse croire qu'on tape un numéro de semaine dans l'année (`Reglages.tsx:228-247`, `format.ts:33-35`).
- ✅ Groupement, découpage, une chose à la fois (confirmations en ligne), divulgation progressive (la confirmation n'apparaît qu'au clic) et focus principal sont bons.

Points de décision à plus de 4 options : le bandeau du haut (8 contrôles) et la barre d'onglets (5 segments en `text-small`).

## Parcours émotionnel

- **Entrée (semaine 0).** L'accueil est rassurant : la carte « Votre officine à la reprise » explique quoi faire. Le cadre, lui, affiche « semaine 0 » et un bouton « Semaine suivante », ce qui est un peu froid pour un tout premier tour.
- **Pic.** Jouer et voir les chiffres bouger. Mais la récompense est diluée : « Semaine jouée. » apparaît en texte de 13 px gris au moment où l'écran montre encore l'ancienne semaine (`jeu-clair/03-wait.png` : annonce faite, en-tête toujours à « semaine 0 »). Le pic arrive en deux temps désynchronisés.
- **Creux.** Le retour arrière est irréversible et rien ne confirme le résultat : la carte se réinitialise en silence et seul l'en-tête, hors de l'écran, change (`reglages-clair/13-wait.png`, puis `14-scroll.png`). La copie fait basculer dans une autre partie sans le dire : seul le suffixe « (copie) » du titre l'indique (`reglages-clair/20-click.png`).
- **Fin.** Une partie introuvable se termine en cul-de-sac : boîte rouge, un « Réessayer » sans issue, aucun chemin vers la liste (`introuvable-attente/03-wait.png`). C'est une mauvaise note finale selon la règle pic-fin.

## Forces

1. **La confirmation du retour arrière est exemplaire.** Elle chiffre ce qui sera perdu (« efface définitivement 2 semaines jouées : leurs rapports, leurs écritures comptables et les réglages enregistrés depuis »), recalcule à chaque frappe, et le bouton porte la cible exacte (« Revenir à la semaine 38 ») (`reglages-clair/11-click.png`).
2. **L'onglet est dans l'adresse, avec `replaceState`.** Il survit au rechargement (`jeu-clair/12-reload.png`) sans polluer l'historique : le retour système ramène directement à l'accueil Officine (`jeu-clair/15-back.png`). L'enregistrement en attente des réglages est vidé avant de jouer (`PartieView.tsx:67-82`), ce qui est une bonne garantie.
3. **Le retour pendant le calcul est sobre et cohérent.** Les boutons passent en `aria-disabled` (le focus reste sur le bouton), le contenu est atténué et `aria-busy`, et la région `role="status"` est permanente (« Calcul de 13 semaines… ») (`jeu-clair/09-screenshot.png`). Le thème sombre est propre (`sombre/03-wait.png`).

## Problèmes prioritaires

1. **[P1] On joue sur des données périmées, et le résumé de période ment.**
   - **Code.** `jouer()` remet `enCours` à faux et annonce « Semaine jouée. » avant d'attendre `invalidateQueries` (`PartieView.tsx:84-88`). Les boutons redeviennent actifs alors que l'en-tête montre encore l'ancienne semaine.
   - **Observé.** On a cliqué « +4 » alors que l'écran affichait « semaine 0 » (`jeu-clair/04-click.png`). La valeur `avant` a donc été lue sur des données périmées (`PartieView.tsx:79`), et le Bord annonce **« Pendant ces 5 semaines »** pour 4 semaines jouées (`jeu-clair/10-wait.png`).
   - **Correction.** Attendre le rechargement des données avant de lever `enCours` et d'annoncer. Prendre `avant` dans la réponse serveur (`semaine` renvoyée moins `nombre`).
2. **[P1] Un « +13 » interrompu (rechargement, sortie, téléphone en veille) laisse la partie dans un état intermédiaire invisible.**
   - **Observé.** Rechargement pendant « Calcul de 13 semaines… » : la requête est abandonnée (POST `ERR_ABORTED`) et l'écran revient à « semaine 12 » au lieu de 18, avec les boutons actifs. Pendant ce temps, Compta montre un exercice qui va déjà jusqu'au 17 avril, c'est-à-dire que le serveur continue (`jeu-clair/12-reload.png`).
   - **Code.** La boucle serveur continue semaine par semaine (`officine.ts:197-216`). Rejouer à ce moment donne au mieux l'erreur « La partie a avancé entre-temps. Recharge la page. », formulée au « tu ».
   - **Correction.** Avertir avant de quitter pendant le calcul (`beforeunload`). Au chargement, détecter qu'une avance est en cours ou que l'état a changé (rafraîchir après coup). Montrer une progression du type « semaine 7/13 ».
3. **[P1] « Partie introuvable » est un cul-de-sac.**
   - **Observé.** `ErrorInline` s'affiche avec « Réessayer » pour une erreur définitive. Il n'y a ni titre, ni lien « Retour aux parties » (`PartieView.tsx:103` ; `introuvable-attente/03-wait.png`, `introuvable-sombre/02-wait.png`).
   - **Lenteur.** Le message n'apparaît qu'après une nouvelle tentative (`retry: 1`, `providers.tsx:36`), même pour un identifiant manifestement invalide (« pas-un-id ») : plus de 1,8 s de squelette (`introuvable-attente/02-wait.png`, `introuvable-clair/03-click.png`).
   - **Correction.** Distinguer « introuvable » (pas de nouvelle tentative, titre de niveau 1 « Partie introuvable », lien vers `/officine`) de l'erreur réseau (qui garde « Réessayer »).
4. **[P2] La gestion de la partie ne donne aucun retour.**
   - **Renommer** : aucun « Renommé », et le bouton reste actif tant que la requête n'est pas revenue (`reglages-clair/06-wait.png`).
   - **Revenir en arrière** : la carte se réinitialise sans message, et le nouvel état n'est visible qu'en remontant (`reglages-clair/13-wait.png`).
   - **Copier** : on passe dans une autre partie, sans le dire, après un squelette plein écran (`reglages-clair/19-wait.png`, `20-click.png`).
   - **Supprimer** : aucun état « Suppression… », et « Annuler » reste actif pendant l'appel (`reglages-clair/23-click.png`).
   - **Correction.** Un toast ou un statut en ligne pour chaque action (« Partie renommée », « Revenu à la semaine 38 », « Vous êtes dans la copie · revenir à l'original »).
5. **[P2] La commande de jeu n'est pas toujours accessible et sa mise en page est faible.** Les trois boutons se replient en 2+1 à 390 px (`jeu-clair/01-goto.png`) et disparaissent dès qu'on descend dans le Bord (`jeu-clair/06-scroll.png`). Pour enchaîner des tours, il faut remonter à chaque fois. **Correction** : une barre de jeu compacte et collante (« Semaine suivante » en primaire, plus un segment « +4 · +13 ») sur une seule ligne.

## Alertes par persona

- **Alex (utilisateur avancé qui enchaîne les tours).** Il doit remonter en haut à chaque tour (P2-5). Il clique « +4 » dès que « Semaine jouée. » apparaît, donc sur des données périmées, et obtient un résumé faux (P1-1). Il ne peut pas copier la partie à une semaine passée depuis l'interface, alors que `forkerPartie` accepte `semaine` (`officine.ts:361-373`).
- **Sam (lecteur d'écran).** Les points forts sont la région `role="status"`, `aria-busy` et `aria-disabled`. En revanche, l'erreur « introuvable » n'a pas de titre (l'appel `niveau={2}` est fait sans `titre`), donc aucune structure de titres sur la route. Le renommage et le retour arrière ne produisent aucune annonce.
- **Casey (mobile, interrompu).** C'est le cas typique du téléphone verrouillé pendant « +13 » : la partie reprend à mi-chemin sans explication (P1-2). La confirmation de suppression arrive tout en bas, contre la barre de navigation flottante (`sombre/06-click.png`).
- **Jordan (premier essai).** « Année 1 · semaine 0 » et « Semaine suivante » au tout premier tour sont déroutants (« suivante de quoi ? »). Les quatre actions de « Cette partie » ont le même poids : « Supprimer la partie » ressemble à « Créer une copie ».
- **Vincent (persona du projet : apprend l'économie de l'officine sur son téléphone, par sessions courtes).** Il veut comparer deux stratégies. Le chemin « copier » est bon, mais il ne sait pas dans quelle partie il se trouve après la copie (seul le suffixe « (copie) » le dit), et il n'a pas de lien direct vers la liste pour basculer entre les deux.

## Observations mineures

- La région d'annonce réserve `min-h-5` en permanence, plus deux `gap-4`, ce qui laisse un trou d'environ 52 px entre les boutons et les onglets au repos (`jeu-clair/01-goto.png`, `PartieView.tsx:126`).
- Les valeurs d'URL ne correspondent pas aux libellés : `?onglet=fournisseurs` pour « Labos », `?onglet=comprendre` pour « Savoir », `?onglet=tableau` pour « Bord » (`PartieView.tsx:23-29`).
- Le message d'aide invalide (« Choisissez un nombre de semaines entre 0 et 39 ») est en `metaText` gris, au lieu d'un texte d'erreur sous le champ (`reglages-clair/09-fill.png`).
- Vider le nom désactive « Renommer » sans explication (`reglages-clair/03-fill.png`).
- Le champ de retour est prérempli à « semaine − 4 » : la cible destructive est choisie par défaut à la place de l'utilisateur (`Reglages.tsx:66`).
- Pendant le calcul, l'atténuation `opacity-60` du bouton primaire en thème sombre se distingue mal d'un état actif (`sombre/02-click.png`).
- Le résumé « Pendant ces N semaines » disparaît au rechargement (état local, `PartieView.tsx:74`).

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | « Semaine jouée. » est annoncé et les boutons sont réactivés avant le rechargement des données : on rejoue sur un affichage périmé. | `PartieView.tsx:84-88` ; `jeu-clair/03-wait.png` (annonce faite, en-tête à semaine 0), `04-click.png` | Attendre `invalidateQueries` (ou un `refetch`) avant `setEnCours(false)` et l'annonce |
| 2 | P1 | bug-usage | Le résumé de période est faux : « Pendant ces 5 semaines » après « +4 », parce que `avant` est lu dans des données périmées. | `PartieView.tsx:79,87` ; `TableauDeBord.tsx:94` ; `jeu-clair/10-wait.png` | Calculer `depuis = resultat.data.semaine - nombre` |
| 3 | P1 | bug-usage | Un « +13 » interrompu (rechargement ou sortie) laisse la partie à mi-chemin, sans indication ; le serveur continue et l'écran se contredit (semaine 12 dans l'en-tête, exercice jusqu'au 17 avril dans Compta). | `jeu-clair/12-reload.png` (POST `ERR_ABORTED`) ; `officine.ts:197-216` | `beforeunload` pendant le calcul, progression « k/13 », rafraîchissement ou verrou de calcul en cours |
| 4 | P1 | ux | « Partie introuvable » ne propose que « Réessayer », sans lien vers la liste ni titre. | `PartieView.tsx:103` ; `introuvable-attente/03-wait.png` ; `introuvable-sombre/02-wait.png` | Lien « Retour aux parties », `titre`, pas de « Réessayer » pour une erreur définitive |
| 5 | P2 | perf | Un identifiant inconnu ou invalide fait l'objet d'une nouvelle tentative avant l'erreur : squelette prolongé. | `providers.tsx:36` (`retry: 1`) ; `introuvable-attente/02-wait.png` | `retry` à faux quand le message est « Partie introuvable. » |
| 6 | P2 | coherence-DESIGN | Pas de `BackLink` vers `/officine`, alors que les autres pages de détail en ont un (films, collection). | `PartieView.tsx:108-113` ; `films/[id]/FicheFilmView.tsx` ; `jeu-clair/01-goto.png` | `BackLink` « Officine » au-dessus du titre |
| 7 | P2 | ux | Le retour arrière, irréversible, ne confirme pas son résultat : la carte se réinitialise en silence. | `Reglages.tsx:133-136` ; `reglages-clair/13-wait.png` | Toast « Revenu à Année 1 · semaine 38 » et défilement vers le haut |
| 8 | P2 | ux | Après une copie, on est dans une autre partie sans en être averti (seul le suffixe « (copie) » l'indique). | `Reglages.tsx:151-159` ; `reglages-clair/19-wait.png`, `20-click.png` | Toast « Copie créée · Revenir à l'original » |
| 9 | P2 | ux | Renommer ne donne aucun retour, et le bouton reste actif jusqu'au retour de la requête. | `Reglages.tsx:142-149` ; `reglages-clair/06-wait.png` | Statut « Nom enregistré » et `occupe` jusqu'à l'invalidation |
| 10 | P2 | ux | Les boutons de jeu sortent de l'écran dès qu'on défile : il faut remonter à chaque tour. | `jeu-clair/06-scroll.png` | Barre de jeu collante et compacte |
| 11 | P2 | visuel | Les boutons de jeu se replient en 2+1 (« +13 semaines » seul sur sa ligne) à 390 px. | `jeu-clair/01-goto.png` ; `PartieView.tsx:115` | Une ligne : primaire et segment « +4 · +13 » |
| 12 | P2 | ux | Les 4 actions de « Cette partie » ont le même poids visuel ; Supprimer est au même niveau que Copier. | `reglages-clair/02-scroll.png` ; `Reglages.tsx:212-292` | Supprimer en lien `ink-2` qui passe à `alert` au focus, ou ranger dans `MenuActions` |
| 13 | P2 | ux | « Revenir à la semaine » attend un compteur absolu, alors que l'interface affiche « Année N · semaine k ». | `Reglages.tsx:228-247` ; `format.ts:33-35` ; `sombre/06-click.png` | Sélecteur par année et semaine, ou liste des dernières semaines |
| 14 | P2 | ux | Le retour arrière est destructif alors que le serveur sait copier à une semaine donnée ; cette alternative non destructive n'est pas proposée. | `officine.ts:361-373` ; `Reglages.tsx:249-264` | Dans la confirmation : « Copier la partie à la semaine 38 » |
| 15 | P2 | coherence-DESIGN | Dans les confirmations, le `dangerButton` compact (text-label, environ 38 px) est posé à côté d'un « Annuler » `secondaryButton` pleine taille : hauteurs et graisses différentes. | `reglages-clair/11-click.png`, `23-click.png` ; `ui.ts:71-72` | Même géométrie pour les deux, ou suivre le modèle `ConfirmDialog` |
| 16 | P2 | coherence-DESIGN | Barre d'onglets à 5 segments en `text-small`, alors que DESIGN.md donne au contrôle segmenté 2 à 4 options. | `PartieView.tsx:23-29,130-140` ; `DESIGN.md` § Navigation | Assumer l'écart en « Exception » dans DESIGN.md, ou regrouper (Labos dans Réglages ?) |
| 17 | P2 | a11y | « Partie introuvable » n'a aucun titre : `niveau={2}` sans `titre`, donc aucun h1 ni h2 sur la route. | `PartieView.tsx:103` ; `ErrorInline.tsx:35` | `titre="Partie introuvable"` avec `niveau={1}` |
| 18 | P2 | ux | La suppression n'a ni état « Suppression… » ni blocage d'« Annuler » pendant l'appel. | `Reglages.tsx:161-169,276-287` ; `reglages-clair/23-click.png` | Libellé « Suppression… » et désactiver les deux boutons |
| 19 | P3 | contenu | Mélange du « vous » (interface : « Choisissez », « Vos choix ») et du « tu » (erreurs serveur : « Réessaie », « Recharge la page », « Choisis entre 1 et 13 »). | `Reglages.tsx:206,247` ; `officine.ts:189,211,353` | Uniformiser au « vous » dans le module |
| 20 | P3 | contenu | « Année 1 · semaine 0 » et « Semaine suivante » au tout premier tour. | `jeu-clair/01-goto.png` | « Avant ouverture » et « Jouer la première semaine » quand `semaine === 0` |
| 21 | P3 | visuel | Région d'annonce vide réservée au repos : trou d'environ 52 px entre les boutons et les onglets. | `jeu-clair/01-goto.png` ; `PartieView.tsx:126` | Annonce en surimpression ou sous les boutons, sans `gap` supplémentaire |
| 22 | P3 | coherence-DESIGN | Valeurs d'URL différentes des libellés (`fournisseurs`/Labos, `comprendre`/Savoir, `tableau`/Bord). | `PartieView.tsx:20-29` | Aligner (`?onglet=labos`, `savoir`) en gardant les anciennes en alias |
| 23 | P3 | ux | La cible de retour est préremplie à « semaine − 4 » : une valeur destructive est proposée par défaut. | `Reglages.tsx:66` | Champ vide ou semaine précédente, avec saisie explicite |
| 24 | P3 | ux | Le message de saisie invalide pour la semaine de retour est en gris (`metaText`), pas en texte d'erreur. | `Reglages.tsx:244-248` ; `reglages-clair/09-fill.png` | `errorText` et `aria-describedby` quand la saisie est invalide |
| 25 | P3 | visuel | En thème sombre, le bouton primaire atténué pendant le calcul se distingue mal d'un bouton actif. | `sombre/02-click.png` | Ajouter un indicateur (petite roue ou libellé « Calcul… ») dans le bouton touché |

## Questions de fond

- Si jouer est le geste central du module, pourquoi ce geste vit-il dans des boutons génériques qui défilent avec la page, plutôt que dans une commande de jeu toujours présente qui affiche la date ?
- Le retour arrière destructif est-il nécessaire, alors qu'une copie à la semaine N donne le même pouvoir sans rien effacer ?

## Ce qui est solide

- Onglet persistant dans l'adresse, avec un historique propre (`jeu-clair/12-reload.png`, `15-back.png`).
- Garde contre le double tap avec `aria-disabled`, contenu `aria-busy`, région `role="status"` permanente.
- Confirmation du retour arrière chiffrée et précise ; vidage des réglages en attente avant de jouer.
- Thème sombre cohérent (`sombre/*`), aucun débordement horizontal détecté sur les parcours.

## Ce que je n'ai pas pu vérifier

- **Comportement avec une latence réelle.** La course entre l'annonce et le rechargement (constats 1 et 2) est élargie par la latence artificielle de 400 ms du faux Supabase. L'ordre des opérations est toutefois un fait du code (`PartieView.tsx:84-88`), donc la fenêtre existe aussi en production, en plus courte.
- **Issue réelle d'un « +13 » interrompu côté serveur.** On l'a observée indirectement (en-tête à la semaine 12, Compta jusqu'au 17 avril). Je n'ai pas relu l'état final après la fin de la boucle, ni tenté de rejouer pendant que la boucle tournait encore.
- **Le message de conflit** « La partie a avancé entre-temps » n'a pas été déclenché.
- **Le parcours au clavier et un vrai lecteur d'écran** n'ont pas été testés : les constats d'accessibilité viennent du code et des captures.
- **Le cas de suppression** : l'arrivée sur `/officine` après la suppression n'est pas visible dans les captures (`reglages-clair/24-wait.png` est encore sur la confirmation après 1,5 s, URL sans `?onglet`). La redirection a probablement eu lieu plus tard, mais ce n'est pas observé.
