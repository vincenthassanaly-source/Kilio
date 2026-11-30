# Critique impeccable n° 2 : officine, zone « Réglages » (Assessment A, revue de design)

Agent A, regard neuf (ancien audit et rapport de l'agent B non lus). Mode « Operate ». Mobile 390 px, clair et sombre.
Source : `src/app/(app)/officine/[partieId]/Reglages.tsx` (296 lignes), intégration `PartieView.tsx:67-83, 153-154`, styles `src/lib/ui.ts`.
Captures (hors dépôt) : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/reglages/A`
(`parcours/`, `parcours2/`, `parcours3/`, une capture par étape ; scénarios dans `scenarios/`, `scen2/`, `scen3/`).
Parcours joués dans la pile isolée : 12 scénarios, 128 étapes. Seules anomalies techniques relevées : le 404 de `/_vercel/speed-insights/script.js` (artefact d'environnement) et une requête POST interrompue par un rechargement.

## Verdict de spécificité

**Générique, avec un contenu spécifique.** Les textes d'aide sont propres au métier : « benchmark CGP : environ 36 jours de CA », marge du grossiste, prix libre de la parapharmacie. La composition, elle, est un formulaire de réglages standard : trois `input type=range` natifs, chacun avec un libellé, sa valeur et un paragraphe d'aide. Suit une carte « Cette partie » avec quatre boutons pleine largeur. Une app de thermostat utiliserait cette page sans rien changer.

Ce qui manque est ce qui ferait un outil d'apprentissage de la gestion d'officine :
- aucun repère sur les pistes (le benchmark de 36 jours n'apparaît que dans la phrase, alors que la valeur par défaut est de 49 jours) ;
- ni bornes ni conséquences chiffrées (trésorerie immobilisée, volume perdu) ;
- aucun lien avec les engagements pris dans Labos.

Pour un module dont la promesse (`PRODUCT.md`) est de « voir l'effet de ses décisions », l'écran où l'on décide est le moins pédagogique du module.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 2 | Statut « Enregistrement… » puis « Enregistré. » (`role=status`, `Reglages.tsx:203-205`) placé **sous le troisième curseur** : invisible quand on règle le premier (`parcours/01-repos-a-clair/04-press.png`), visible seulement après défilement (`parcours2/10-a-scroll-clair/04-wait.png`, `05-wait.png`). Pendant un calcul, les curseurs sont grisés (`parcours2/12-joue-13/04-wait.png`), ce qui est bien. |
| 2 | Correspondance avec le monde réel | 3 | Vocabulaire juste (stock en jours de CA, vente libre, achat direct). Écarts : « +0 % vs prix de référence » (anglicisme, signe superflu), « -15 % » avec un trait d'union, et un message qui demande « un nombre de semaines » alors que le libellé dit « Revenir à la semaine ». |
| 3 | Contrôle et liberté | 3 | Le retour arrière est bien encadré (confirmation qui chiffre ce qui sera effacé), la copie permet d'explorer. Il n'y a pas de « valeurs de départ » pour revenir aux réglages initiaux d'un curseur. |
| 4 | Cohérence et standards | 2 | Dans les paires de confirmation, « Annuler » est un grand bouton et l'action dangereuse un petit bouton compact. Anneau de focus rectangulaire à angles vifs. Les actions de gestion rares ne passent pas par le menu « … » prévu par DESIGN. « Supprimer la partie » a le même style que « Créer une copie ». |
| 5 | Prévention des erreurs | 2 | Le retour arrière est confirmé et sa saisie validée. En revanche, **un réglage enregistré au changement d'onglet est écrasé par le réglage suivant**, un rechargement rapide perd la saisie, et baisser la part d'achat direct sous un engagement pris dans Labos ne déclenche aucun avertissement. |
| 6 | Reconnaissance plutôt que rappel | 2 | Pour revenir en arrière, il faut se souvenir de la semaine « bonne » vue sur le Bord. Le benchmark n'est donné que dans le texte. Les bornes ne sont pas affichées. |
| 7 | Flexibilité et efficacité | 2 | Le clavier fonctionne (flèches, Début/Fin, Page préc./suiv.). Pas de saisie numérique précise : au doigt, régler « 36 jours » sur une piste de 75 crans et 320 px se fait à environ 4 px près. |
| 8 | Esthétique et minimalisme | 3 | Ton calme, fidèle au « tableau de bord doux ». Mais les trois paragraphes d'aide sont toujours ouverts, un vide réservé au statut est visible au repos, et le libellé « Prix de la vente libre » passe sur deux lignes à -15 %. |
| 9 | Reconnaître et corriger les erreurs | 2 | Un enregistrement en échec affiche un toast générique, mais le statut redevient vide, sans relance ni indication sur le curseur concerné (`Reglages.tsx:85-88`). Le message de saisie invalide est en gris neutre, sans lien avec le champ. |
| 10 | Aide et documentation | 3 | Une aide par curseur, sourcée (CGP). Pas de lien « Comprendre » vers le glossaire de Savoir, alors que DESIGN le prévoit pour l'officine. |
| | **Total** | **24/40** | Correct, mais fragile sur la fiabilité de l'enregistrement automatique et pauvre en repères. |

## Charge cognitive

Checklist : **3 échecs nets et 1 partiel, charge modérée à haute.**
- ❌ **Focalisation unique** : un même onglet mélange les décisions de gestion hebdomadaires (fréquentes, sans risque) et la gestion de la partie (rare : renommer, revenir en arrière, copier, supprimer).
- ❌ **Choix minimaux** : la carte « Cette partie » présente 5 contrôles en même temps (champ de nom et Renommer, champ de semaine et Revenir, Copier, Supprimer), soit plus de 4 options à un même point de décision (`parcours2/11-b-scroll-clair/02-scroll.png`).
- ❌ **Mémoire de travail** :
  - choisir la semaine de retour suppose de se rappeler l'historique du Bord ;
  - comparer 49 jours au benchmark de 36 suppose de lire la phrase ;
  - régler l'achat direct suppose de se souvenir de l'engagement pris chez le labo (Labos renvoie vers Réglages, `Fournisseurs.tsx:136-139, 192-195`, mais pas l'inverse).
- ◐ **Divulgation progressive** : les confirmations s'ouvrent à la demande (bien), mais les aides sont toujours ouvertes et les actions destructrices toujours exposées.
- ✅ Découpage en blocs (3 curseurs), regroupement en deux cartes, une chose à la fois.

Décisions à plus de 4 options : la carte « Cette partie » (5 contrôles). Chaque curseur est un choix continu de 76 valeurs (stock), 41 (prix) ou 21 (achat direct), sans repère intermédiaire.

## Parcours émotionnel

- **Entrée** : rassurant, calme et lisible. « Vos choix de gestion » met l'utilisateur en position de décideur.
- **Creux 1, le doute** : je bouge « Stock visé » et rien ne bouge à l'écran sauf le chiffre. Le « Enregistré. » est caché sous la ligne de flottaison (derrière la barre du bas). Je ne sais pas si c'est pris en compte ni ce que ça change.
- **Creux 2, l'opacité** : 49 jours, est-ce bien ? La phrase parle de 36. Aucune conséquence affichée : il faut jouer une semaine, aller au Bord et comparer de mémoire.
- **Pic, le moment le plus risqué, bien traité** : la confirmation du retour arrière dit exactement ce qui sera effacé (« efface définitivement 40 semaines jouées : leurs rapports, leurs écritures comptables et les réglages enregistrés depuis », `parcours2/11-b-scroll-clair/07-scroll.png`). Rassurant et honnête.
- **Fin** : neutre. Après une copie, on atterrit sur le Bord de la copie (`parcours/06-retour-copie/07-wait.png`) sans phrase qui dise « vous êtes maintenant sur la copie ; l'original est intact ».

## Forces

1. **Une confirmation destructrice exemplaire** : elle chiffre le nombre de semaines, nomme ce qui disparaît, donne la période cible dans le vocabulaire de l'en-tête (« Année 1 · semaine 30 »). Elle se referme si l'on modifie la semaine (`Reglages.tsx:239-242`).
2. **Le flux « jamais d'ancienne valeur au jeu »** : avant de jouer, la partie appelle le réglage en attente (`PartieView.tsx:82`, `Reglages.tsx:106-110`). Vérifié : un changement suivi d'un clic immédiat sur « Semaine suivante » est écrit avant le calcul (`parcours/05-jouer-apres-reglage`, écriture à l'étape 4). Pendant le calcul, les curseurs sont désactivés et la zone est atténuée.
3. **Accessibilité de base des curseurs** : `aria-valuetext` lisible (« 49 jours »), libellé associé par `htmlFor`, zone de toucher `h-11` (44 px), anneau de focus en vert Kcal, conforme à la One Accent Rule pour le focus (la teinte officine reste sur la piste).

## Problèmes prioritaires

1. **[P0] Une valeur enregistrée au changement d'onglet est ensuite écrasée en silence.**
   - Constaté (`parcours3/20-perte`) : je règle l'achat direct à 0 %, je passe aussitôt sur Labos ; l'enregistrement au démontage écrit bien `partDirectGeneriques: 0` (étape 7). De retour dans Réglages, le curseur affiche de nouveau l'ancienne valeur, et le réglage suivant (prix, étape 13) renvoie **toutes** les décisions avec `partDirectGeneriques: 0.5`. Le 0 % est perdu, sans aucun signal.
   - Cause : l'enregistrement au démontage (`Reglages.tsx:113-118`) n'invalide pas le cache, et le remontage relit `etat.decisions` périmé (`:61`, `:70`). `changer` envoie alors l'objet complet (`:96`, `:81`). Labos lit le même cache périmé (`Fournisseurs.tsx:35`, `:191`).
2. **[P0/P1] Un rechargement ou une fermeture dans la seconde perd le réglage.**
   - `parcours3/20-perte` : stock mis à 90 puis rechargement environ 300 ms plus tard : il revient à 49 jours (`04-wait.png`) et aucune écriture n'est partie. Rien n'écoute `pagehide` ou `visibilitychange`.
   - Sur une PWA qu'on quitte d'un geste juste après avoir réglé, c'est plausible. La fenêtre est étroite (500 ms de pause plus la latence de la requête), mais la promesse « enregistrés automatiquement » est rompue.
3. **[P1] Retour d'enregistrement hors de vue.** Le statut est sous le dernier curseur (`Reglages.tsx:203`). En réglant le premier ou le deuxième curseur, il est sous la barre du bas (`parcours/01-repos-a-clair/04-press.png`, `06-wait.png`). L'enregistrement automatique sans retour visible crée du doute, et l'utilisateur ne voit pas non plus un échec, qui remet le statut à vide (`:85-88`).
4. **[P1] Des curseurs sans repères ni conséquences.**
   - Rien sur la piste : ni bornes (15 à 90 jours, -15 % à +25 %, 0 à 100 %), ni marque du benchmark (36 jours), ni valeur de départ.
   - Aucune traduction en euros (trésorerie immobilisée par jour de stock, marge gagnée ou volume perdu par point de prix).
   - L'achat direct ignore les engagements signés chez les labos : on peut descendre sous sa promesse sans avertissement, alors que Labos, lui, le signale.
   - C'est le cœur pédagogique du module.
5. **[P2] Architecture : la gestion rare de la partie est mélangée aux décisions de jeu.** Renommer, revenir, copier et supprimer occupent une carte entière, à poids visuel égal ou supérieur aux décisions. « Créer une copie pour tester une autre stratégie » est le bouton le plus massif de l'écran, sur deux lignes en gras (`parcours2/10-a-scroll-clair/09-scroll.png`). DESIGN range ces actions dans `<MenuActions>` (« … ») « hors de la lecture ».

## Alertes par persona

- **Casey (mobile, distraite)** : règle un curseur, tape aussitôt sur Labos ou quitte l'app, et perd sa valeur (problèmes 1 et 2). Ne voit pas « Enregistré. », masqué par la barre du bas. Le pouce sur une piste de 320 px ne vise pas une valeur précise.
- **Sam (lecteur d'écran, clavier)** :
  - les aides ne sont pas reliées aux curseurs (`aria-describedby` absent, `Reglages.tsx:186-199`) ;
  - le message « Choisissez un nombre de semaines entre 0 et 39 » n'est ni relié au champ ni annoncé (`:244-248`) ;
  - le bouton « Revenir en arrière… » passe à l'état désactivé sans explication vocale ;
  - point positif : `role=status` annonce bien l'enregistrement, et la confirmation est en `role=alert`.
- **Alex (expert pressé)** : pas de saisie numérique ni de préréglages, pas de raccourci « revenir à la semaine précédente ». Il veut comparer deux stratégies : la copie existe, mais rien ne compare les deux parties.
- **Jordan (première fois)** : « 49 jours », est-ce bien ou mal ? « +0 % vs prix de référence », de quelle référence s'agit-il ? Il ne sait pas quoi toucher en premier, et aucun lien ne mène au glossaire de Savoir.
- **Vincent, apprenti gérant d'officine (spécifique au projet, `PRODUCT.md`)** : veut apprendre « en voyant l'effet de ses décisions ». La boucle est longue : régler, jouer, aller sur Bord, comparer de mémoire, revenir. Il ne peut pas prévoir l'effet avant de jouer, ni voir après coup quel réglage a produit quelle courbe : l'historique des réglages n'est visible nulle part.

## Observations mineures

- Anneau de focus du curseur rectangulaire à angles vifs (`parcours/01-repos-a-clair/04-press.png`, sombre : `parcours2/10-a-scroll-sombre/05-wait.png`). DESIGN : « aucun coin vif nulle part ». Il manque un `rounded-*` sur l'input range.
- À -15 %, la valeur « -15 % vs prix de référence » casse la ligne. Le libellé passe sur deux lignes et la ligne saute pendant le glissement (`parcours/05-jouer-apres-reglage/05-wait.png`). Le trait d'union ASCII autorise la césure ; utiliser « − » et un espace insécable.
- « +0 % » à la valeur de référence ; « vs » est un anglicisme (« par rapport au prix de référence », ou simplement « prix de référence » à 0).
- Le statut vide réserve une ligne blanche visible entre l'aide et la note de bas de carte (`parcours2/11-b-scroll-clair/02-scroll.png`).
- Les guillemets imbriqués « « Année 1 · semaine 36 » (la partie est à « Année 1 · semaine 40 ») » sont lourds à lire.
- La troncature du nom à 60 caractères se fait en silence, au milieu d'un mot (« …prix libres a », écriture `parcours/03-b-clair` étape 11). Aucun compteur.
- Champ de nom étroit à 390 px : « Pharmacie des Tilleuls » est coupé par le bouton « Renommer » (`parcours2/11-b-scroll-clair/02-scroll.png`).
- Après un retour arrière ou un renommage réussi, aucune confirmation dans l'onglet : seul l'en-tête, hors de vue, change.
- Le champ de semaine n'a pas de bouton pas à pas tactile. Par défaut, il propose « semaine actuelle − 4 » sans dire pourquoi.

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P0 | bug-usage | Un réglage enregistré au changement d'onglet (dans les 500 ms) est réaffiché à l'ancienne valeur au retour, puis écrasé par le réglage suivant, qui renvoie toutes les décisions périmées. Labos affiche aussi l'ancienne part directe. | `parcours3/20-perte` étapes 5-13 (écritures : `partDirect 0` puis `0.5`) ; `Reglages.tsx:61,70,96,113-118` ; `Fournisseurs.tsx:35,191` | Au démontage, `await` l'écriture puis `invalidateQueries` (ou `setQueryData` avec les décisions renvoyées). N'envoyer que la clé modifiée (`{[cle]: valeur}`) plutôt que l'objet complet. |
| 2 | P0 | bug-usage | Un changement suivi d'un rechargement ou d'une fermeture en moins d'environ 0,5 s est perdu. | `parcours3/20-perte/04-wait.png` (stock revenu à 49 au lieu de 90, aucune écriture) | Vider sur `pagehide`/`visibilitychange` (`navigator.sendBeacon` ou action déclenchée sans attente), ou réduire la pause et enregistrer au `pointerup`/`change`. |
| 3 | P1 | ux | Le statut « Enregistrement… / Enregistré. » est sous le 3e curseur, hors de vue quand on règle les deux premiers. Un échec ne laisse aucune trace. | `parcours/01-repos-a-clair/04-press.png`, `06-wait.png` ; `Reglages.tsx:85-88,203-205` | Indicateur par curseur (coche discrète à côté de la valeur) ou statut épinglé en tête de carte. En cas d'échec : « Non enregistré, réessayer » persistant. |
| 4 | P1 | ux | Curseurs sans repères : ni bornes, ni marque du benchmark CGP de 36 jours (valeur par défaut 49), ni valeur de départ. | `parcours/01-repos-a-clair/02-wait.png` ; `Reglages.tsx:23-45,186-198` | `<datalist>` ou graduation sous la piste : bornes, repère « médiane CGP 36 j », « prix de référence » à 0 %. |
| 5 | P1 | ux | Aucune conséquence chiffrée d'un réglage (trésorerie immobilisée, effet prix/volume) : il faut jouer puis aller sur Bord. | `Reglages.tsx:199` (aide statique) | Ligne d'effet estimé sous chaque curseur (« ≈ 6 400 € de stock en plus »), calculée par le moteur déterministe. |
| 6 | P1 | ux | Baisser l'achat direct sous un engagement pris chez un laboratoire ne déclenche aucun avertissement dans Réglages, alors que Labos le signale. | `Reglages.tsx:38-44` ; `Fournisseurs.tsx:35-36,136-139` | Afficher les engagements sur la piste (repère « engagé : 50 % ») et un avertissement chiffré en dessous, avec un lien vers Labos. |
| 7 | P2 | coherence-DESIGN | Les actions rares (renommer, copier, supprimer, revenir) occupent une carte entière ; « Créer une copie » est le bouton le plus lourd de l'écran. DESIGN prévoit `<MenuActions>`. | `parcours2/10-a-scroll-clair/09-scroll.png` ; `Reglages.tsx:209-293` ; DESIGN §Buttons « Menu … » | Déplacer renommer, copier et supprimer dans un menu « … » de l'en-tête de partie. Garder « Revenir à une semaine » comme action explicite, idéalement depuis l'historique du Bord. |
| 8 | P2 | ux | Revenir en arrière demande de saisir un numéro de semaine de mémoire, sans aperçu de ce qu'elle contenait. | `parcours2/11-b-scroll-clair/02-scroll.png` ; `Reglages.tsx:227-248` | Choisir la semaine depuis la courbe du Bord, ou montrer CA et trésorerie de la semaine cible sous le champ. |
| 9 | P2 | coherence-DESIGN | Paire de confirmation déséquilibrée : « Annuler » est un `secondaryButton` (16 px, gras, `rounded-2xl`), l'action dangereuse un `dangerButton` compact (14 px, `rounded-xl`, environ 32 px). DESIGN : rouge plein pour les confirmations sans retour. | `parcours2/10-a-scroll-clair/09-scroll.png`, `11-b-scroll-clair/07-scroll.png` ; `Reglages.tsx:256-263,279-286` | Même hauteur pour les deux boutons ; action irréversible en danger plein ; ou passer par `ConfirmDialog`/`Modal`. |
| 10 | P2 | ux | Proposer de copier avant d'effacer des semaines : la confirmation de retour arrière n'offre pas « Copier puis revenir ». | `parcours2/11-b-scroll-clair/07-scroll.png` | Bouton secondaire « Garder une copie puis revenir » dans la confirmation. |
| 11 | P2 | a11y | Les aides ne sont pas reliées aux curseurs ; le message de semaine invalide n'est ni relié au champ ni annoncé ; le bouton désactivé n'a pas d'explication. | `Reglages.tsx:186-199,231-248,266` | `aria-describedby` sur chaque curseur et sur le champ de semaine ; `aria-invalid` et message en `role=alert` quand la saisie est hors bornes. |
| 12 | P2 | contenu | Message incohérent avec le libellé : « Choisissez un nombre de semaines entre 0 et 39 » sous « Revenir à la semaine ». | `parcours2/11-b-scroll-clair/04-fill.png` ; `Reglages.tsx:247` | « Choisissez une semaine entre 0 et 39. » |
| 13 | P2 | visuel | À -15 %, la valeur se coupe en deux lignes, le libellé aussi, et la ligne saute pendant le glissement. | `parcours/05-jouer-apres-reglage/05-wait.png` ; `Reglages.tsx:36,180-184` | Signe « − » et espaces insécables, `whitespace-nowrap` sur la valeur, largeur stable (`tabular-nums` déjà présent), « vs » remplacé par un libellé court. |
| 14 | P2 | ux | Pas de moyen de remettre un curseur à sa valeur de départ (ou au benchmark), ni de saisie précise au doigt. | `Reglages.tsx:186-198` | Bouton « Valeur de départ » ou repère cliquable ; boutons −/+ de part et d'autre de la valeur. |
| 15 | P3 | coherence-DESIGN | Anneau de focus du curseur rectangulaire à angles vifs. | `parcours/01-repos-a-clair/04-press.png` ; `parcours2/10-a-scroll-sombre/05-wait.png` ; `Reglages.tsx:197` | Ajouter `rounded-xl` à l'input range. |
| 16 | P3 | contenu | « +0 % vs prix de référence » : signe superflu et anglicisme. | `parcours/01-repos-a-clair/02-wait.png` ; `Reglages.tsx:36` | « au prix de référence » à 0 ; « +8 % par rapport au prix de référence » sinon. |
| 17 | P3 | visuel | Ligne vide réservée au statut, visible au repos entre l'aide et la note. | `parcours2/11-b-scroll-clair/02-scroll.png` ; `Reglages.tsx:203` | Fusionner statut et note (« Enregistré automatiquement · appliqué à la prochaine semaine »). |
| 18 | P3 | contenu | Guillemets imbriqués lourds dans l'aide de la semaine cible. | `parcours2/11-b-scroll-clair/02-scroll.png` ; `Reglages.tsx:246` | « Année 1 · semaine 36 (partie actuellement en semaine 40). » |
| 19 | P3 | ux | Le nom est tronqué à 60 caractères en silence, au milieu d'un mot ; pas de compteur. | écriture de `parcours/03-b-clair` étape 11 ; `Reglages.tsx:217` | Compteur « 52/60 » visible près de la limite. |
| 20 | P3 | ux | Aucune confirmation visible dans l'onglet après un renommage, un retour arrière ou une copie : seul l'en-tête, hors de vue, change. | `parcours/06-retour-copie/05-wait.png`, `07-wait.png` | Phrase de statut (« Partie ramenée à la semaine 39 », « Vous êtes sur la copie, l'original est intact »). |
| 21 | P3 | visuel | « Supprimer la partie » a exactement le style de « Créer une copie » : rien ne distingue l'action destructrice avant le clic. | `parcours2/11-b-scroll-clair/02-scroll.png` | Bouton texte neutre qui passe en `alert` au survol/focus (règle DESIGN « Suppression ») ou rangé dans le menu « … ». |

## Ce qui est solide

- La confirmation du retour arrière (contenu, chiffrage, fermeture quand la cible change) et la confirmation de suppression.
- L'enregistrement automatique branché sur « jouer » : vérifié, la semaine part avec la valeur affichée. Curseurs désactivés et zone atténuée pendant le calcul.
- Thème sombre propre (pistes, pouces, textes et bordures lisibles, `parcours2/10-a-scroll-sombre/09-scroll.png`). Aucun débordement horizontal à 390 px. Aucune erreur console propre au module.
- La persistance après rechargement quand la pause est respectée (valeurs relues à l'identique : `parcours2/10-a-scroll-sombre` reprend les 55 % réglés dans le scénario clair).

## Ce que je n'ai pas pu vérifier

- **L'effet réel d'un réglage sur la semaine jouée** : dans la pile isolée, « Semaine suivante » affiche « Semaine jouée. » mais l'en-tête reste à « semaine 0 », et « +13 semaines » reste sur « Calcul… » plus de 5 s (`parcours/05-jouer-apres-reglage/05-wait.png`, `parcours2/12-joue-13/05-wait.png`). Le calcul n'est probablement pas simulé par le faux Supabase, donc je ne le retiens pas comme constat.
- **Le glissement tactile réel** du pouce (Playwright ne pilote que le clavier sur un range) : précision et conflit éventuel avec le défilement vertical non mesurés.
- **Un échec d'enregistrement** : le faux Supabase ne permet pas d'injecter une erreur. Le comportement décrit au problème 3 vient de la lecture de `Reglages.tsx:85-88`.
- **La requête POST interrompue au rechargement** (`parcours/01-repos-a-clair`, étape 10) : origine non attribuée, peut-être une revalidation. Les valeurs étaient déjà écrites.
- Le lecteur d'écran réel (VoiceOver/TalkBack) n'a pas été testé : les remarques d'accessibilité viennent du code et de l'arbre de rôles Playwright.
