# Critique impeccable n° 2, zone Compta : Assessment A (revue de design)

Mode « Operate ». Captures dans `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/compta/A` (hors dépôt) :
- `out2/scroll-clair/*.png`, `out2/scroll-sombre/*.png` : partie B (semaine 40), les 4 vues avec défilement, en clair puis en sombre ; planches `out2/m-res.png`, `m-bilan.png`, `m-bal.png`, `m-jnl.png`, `m-sombre.png`.
- `out/a-vide/*.png` (planche `out/m-avide.png`) : partie A à la semaine 0, puis une semaine jouée.
- `out/b-exercices/*.png` (planche `out/m-exo.png`) : partie B, « +13 semaines » (passage en 2028), sélecteur d'exercice, Bilan 2027 et 2028, Journal, rechargement.
- Scénarios : `$CAPT/scenarios/*.json`, `$CAPT/scen2/*.json`.

Code relu : `src/app/(app)/officine/[partieId]/Comptabilite.tsx` (204 lignes), `src/app/actions/officine.ts:306-343`, `src/lib/officine/compta/etats.ts:83-110`, `src/lib/officine/format.ts`.
Seul bruit console : `/_vercel/speed-insights/script.js` en 404. C'est un artefact de la pile isolée, il n'est pas retenu.

Remarque de périmètre : le brief cite un « grand livre » et les « exercices ». Le grand livre **n'existe pas** dans l'interface : il n'y a que 4 vues, Résultat, Bilan, Balance et Journal (`Comptabilite.tsx:17-22`). L'EBE est une ligne du compte de résultat.

## Verdict de spécificité du design

**Spécifique sur le fond, générique sur la forme.** Le contenu, lui, appartient à ce produit : plan comptable des officines (7061 honoraires de dispensation, 4111 et 4112 tiers payant, 6071 et 6072 achats de médicaments remboursables ou non), EBE « avant rémunération du titulaire » au sens CGP, parts du CA, période de l'exercice toujours écrite, sens D/C. La composition, en revanche, se résume à une carte contenant des paires libellé/montant, sous trois contrôles segmentés empilés. N'importe quel logiciel de compta l'utiliserait tel quel. Rien ne rappelle que le module est **un outil pour apprendre** (PRODUCT : « la règle et sa source affichées à chaque indicateur clé ») : pas de lien « Comprendre », pas de repère sectoriel, pas d'explication des passages d'un solde intermédiaire au suivant. La couleur `--accent-officine` n'apparaît nulle part dans l'onglet.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | La période est toujours écrite (« Exercice 2027 (en cours) · du 4 janv. au 9 oct. 2027 »), les mentions clos/en cours sont présentes, la phrase « bilan équilibré » rassure. Mais le journal est tronqué à 80 lignes sans le dire (`officine.ts:332`). |
| 2 | Correspondance avec le monde réel | 2 | Le vocabulaire PCG est juste. En revanche, le compte de résultat saute des lignes (ventes, honoraires, achats), le journal éclate les pièces et met le crédit avant le débit. |
| 3 | Contrôle et liberté | 2 | La vue et l'exercice choisis sont perdus au rechargement (`m-exo.png`, dernière image). Les écritures antérieures aux 80 dernières lignes sont inaccessibles. |
| 4 | Cohérence et standards | 2 | Euros entiers dans Résultat et Bilan, centimes dans Balance et Journal. D/C après le montant dans la Balance, avant dans le Journal. Colonne % remplie sur 6 lignes sur 14. Liens « Comprendre » présents dans le Bord, absents ici. |
| 5 | Prévention des erreurs | 3 | Écran en lecture seule, sans action risquée. Le sélecteur d'exercice n'apparaît qu'à partir de deux exercices. |
| 6 | Reconnaissance plutôt que rappel | 1 | Le journal n'affiche que des numéros de compte (« (44566) ») sans libellé. La légende D/C de la Balance est en bas de quatre écrans. « 27,2 % » n'est accompagné d'aucun « du CA ». |
| 7 | Flexibilité et efficacité | 1 | Ni recherche, ni filtre par compte, ni grand livre. Toucher une ligne de balance n'ouvre pas ses écritures. Pas de comparaison N/N-1 alors que deux exercices existent. |
| 8 | Esthétique et minimalisme | 3 | L'ensemble est propre, aligné en `tabular-nums`, juste en clair comme en sombre. Mais l'en-tête empilé occupe 60 % du premier écran et une colonne vide réduit la place des libellés. |
| 9 | Diagnostic et récupération des erreurs | 3 | `ErrorInline` propose de réessayer. L'état vide est explicite (« jouez une première semaine… », `out/a-vide/02-wait.png`). |
| 10 | Aide et documentation | 1 | Aucune explication de l'EBE, de la MBG ou du sens D/C à l'endroit où ils s'affichent. Le Savoir est dans un autre onglet. |
| | **Total** | **21/40** | Acceptable mais nettement en dessous de l'ambition pédagogique. |

## Charge cognitive

Échecs de la checklist (4 sur 8, charge **élevée**) :
- **Hiérarchie visuelle** : trois contrôles segmentés de même poids (onglets 5 options, exercice 2 options, état 4 options) et trois boutons de jeu passent avant la première donnée. Le compte de résultat commence à y ≈ 510 px sur 844 et la barre du bas en masque la suite (`out/b-exercices/07-wait.png`).
- **Regroupement par blocs** : la balance aligne environ 35 comptes sans regroupement par classe (1 à 7) ni sous-total (`m-bal.png`). Le bilan ne montre ni actif immobilisé/circulant ni capitaux propres/dettes.
- **Mémoire de travail** : pour comprendre « (44566) » dans le journal, il faut aller lire la Balance (*memory bridge*).
- **Dévoilement progressif** : le journal livre 80 lignes à plat, sans pièce repliable.

Décisions à plus de 4 options visibles : la barre d'onglets en a 5 (Bord, Réglages, Labos, Compta, Savoir). Additionnée aux 4 vues, aux 2 exercices et aux 3 boutons de jeu, cela fait 14 cibles avant le contenu.

## Parcours émotionnel

- **Entrée** (partie A, semaine 0) : l'état vide est bienveillant et dit quoi faire. Bon début.
- **Première semaine jouée** : « Charges externes 0 € 0,0 % » (`out/m-avide.png`, image 5). Ce zéro inquiète ou intrigue sans explication.
- **Partie B** : le compte de résultat se lit bien. Le creux arrive à la **Marge commerciale 266 385 €** suivie de la **Marge brute globale 476 050 €** : la marge « grossit » de 210 k€ sans qu'aucune ligne dise pourquoi (les honoraires sont calculés mais pas affichés). Pour un apprenant, c'est le moment où la confiance se perd.
- **Balance et Journal** : un mur de chiffres, et la fin du parcours est l'expérience la plus pénible (règle *peak-end*).
- **Moment rassurant réussi** : « Le bilan est équilibré : total actif = total passif ». C'est le seul message de ce type ; la balance et le journal n'en ont pas.

## Forces

1. **La période est toujours explicite** : exercice, statut clos/en cours, dates, et la note « Cumul de l'exercice, et non de la dernière semaine affichée dans le Bord » qui désamorce la confusion avec le Bord (`m-res.png`).
2. **La typographie des chiffres est soignée** : `tabular-nums`, alignement à droite, sous-totaux en gras avec un filet. Le rendu en sombre est propre (`m-sombre.png`).
3. **Les états de bord sont prévus** : vide, chargement (Skeleton), erreur avec réessai. La vue choisie survit à une semaine jouée (`out/m-avide.png`, image 4).

## Problèmes prioritaires

1. **Le compte de résultat masque les lignes qui expliquent les soldes.** `CompteDeResultat` contient `ventes`, `honoraires`, `autresPrestations`, `achats`, `remisesObtenues`, `variationStock`, `coutAchatMarchandisesVendues`, `valeurAjoutee` et `loyer` (`etats.ts:83-99`), mais l'écran n'affiche que les soldes (`Comptabilite.tsx:62-75`). Le passage de 266 k€ à 476 k€ reste inexpliqué, alors que les honoraires de dispensation sont l'objectif pédagogique annoncé du module.
2. **Le journal casse la partie double.** Les lignes sont inversées une à une (`[...journal].reverse()`, `Comptabilite.tsx:136`), si bien qu'au sein d'une pièce le crédit précède le débit (« Règlement 401 (512) C » puis « (401) D », `m-jnl.png`). La date et le libellé sont répétés sur chaque ligne, sans regroupement par pièce ni total D = C. Le compte n'apparaît que par son numéro. La troncature à 80 **lignes** et non à 80 pièces (`officine.ts:332`) peut couper une pièce et laisser un affichage déséquilibré.
3. **L'en-tête empilé écrase le contenu.** Trois contrôles segmentés et trois boutons de jeu passent avant la première donnée, et la barre du bas recouvre les lignes suivantes (`out/b-exercices/07-wait.png`, `out2/scroll-clair/02-wait.png`).
4. **Aucun lien vers le savoir.** EBE, MBG, résultat financier et IS à 0 € pour un résultat avant impôt de 71 k€ : aucune ligne n'a de lien « Comprendre » ni de repère sectoriel. C'est contraire à PRODUCT.md (« la règle et sa source affichées à chaque indicateur clé ») et au motif déjà employé dans le Bord (`TableauDeBord.tsx:39`).
5. **La balance est illisible comme outil de contrôle.** Pas de regroupement par classe, pas de total débit/crédit (alors que c'est la raison d'être d'une balance), des soldes nuls affichés (« 421 … 0,00 € C »), une lettre D/C de 12 px en `ink-3` et une légende en bas de liste (`m-bal.png`).

## Alertes par persona

- **Vincent, l'apprenant en pharmacie (spécifique au projet)** : il veut comprendre d'où vient l'EBE. Il voit la MBG dépasser la marge commerciale sans explication, aucun lien vers le glossaire, et l'IS à 0 € sans commentaire. L'écran n'enseigne rien que le Savoir ne dise déjà ailleurs.
- **Casey (mobile, distrait)** : après un rechargement ou un retour, la vue et l'exercice reviennent à « Résultat / exercice en cours » (`m-exo.png`, dernière image), contrairement à l'onglet qui est dans l'adresse. Au premier écran, presque aucune donnée n'est visible.
- **Alex (expert)** : pas de grand livre, de filtre par compte, de passage d'un compte à ses écritures, de comparaison N/N-1 ni d'accès aux écritures plus anciennes que les 80 dernières lignes.
- **Sam (lecteur d'écran)** : les états sont des `div` en flex, pas des `table`. Le pourcentage est lu sans « du CA » (`Comptabilite.tsx:31`) et la colonne vide (`w-14`) est présente dans chaque ligne du bilan. D/C passe par un `abbr title` que les lecteurs d'écran mobiles lisent mal. Le sens d'un solde n'est donné que par une lettre.

## Observations mineures

- La colonne `part` (`w-14`, 56 px) est réservée même quand elle est vide (`Comptabilite.tsx:31`). Dans le Bilan, les montants s'arrêtent à environ 80 px du bord de la carte pendant que les libellés passent sur deux lignes (« Immobilisations / corporelles nettes », « Résultat de l'exercice en / cours », `m-bilan.png`).
- Le chiffre d'affaires n'a pas de « 100 % » : la colonne % ne dit pas quelle est sa base.
- Les dates du journal n'ont pas d'année (`dateCourte`). C'est ambigu juste après un changement d'exercice, puisque le journal 2028 contient aussi des lignes de 2027.
- La ligne de période de la Balance et du Journal affiche l'exercice (« du 8 janv. au 8 janv. 2028 »), alors que la balance et le journal sont **cumulés depuis l'ouverture** (`officine.ts:323-324`). Le libellé induit en erreur dès le deuxième exercice.
- À la semaine 0, la période s'écrit « du 4 janv. au 4 janv. 2027 » (`out/m-avide.png`, image 1). La formulation est maladroite.
- « Cotisations de l'exploitant » est déduite avant l'EBE, mais « Rémunération de l'exploitant » l'est après. La convention CGP est respectée (`etats.ts:103`) mais n'est expliquée nulle part : elle déroute.
- Les chiffres clés (Résultat net, EBE, totaux du bilan) sont en Inter `text-body`. DESIGN.md réserve Sora aux « chiffres-clés » ; un seul chiffre héros (le résultat net, par exemple) donnerait un point d'entrée.
- DESIGN.md pose « une carte = une idée, jamais un tableau dense ». La Balance et le Journal sont par nature des tableaux denses. L'écart se défend mais n'est pas inscrit dans les « Exceptions assumées » d'Officine.
- Le skeleton est un seul bloc de 256 px qui ne préfigure pas les lignes.

## Questions provocatrices

- Si l'onglet sert à apprendre, ne faudrait-il pas que le compte de résultat soit une **cascade** (CA, moins le coût d'achat, plus les honoraires, égale la MBG…) plutôt qu'une liste de soldes ?
- La Balance et le Journal servent-ils Vincent, ou seulement la vérification du moteur ? Un grand livre par compte, ouvert depuis une ligne du bilan ou du résultat, ne remplacerait-il pas les deux ?

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | contenu | Le compte de résultat n'affiche ni ventes, ni honoraires, ni achats, ni coût d'achat, ni valeur ajoutée : la MBG (476 k€) dépasse la marge commerciale (266 k€) sans explication | `Comptabilite.tsx:62-75`, `etats.ts:83-99`, `m-res.png` | Afficher la cascade complète (ventes, coût d'achat, marge commerciale, honoraires et prestations, MBG…), avec des lignes de détail en retrait |
| 2 | P1 | contenu | Journal inversé ligne par ligne : au sein d'une pièce, le crédit passe avant le débit ; pas de regroupement par pièce | `Comptabilite.tsx:136`, `m-jnl.png` | Inverser l'ordre des pièces et non des lignes ; une carte par pièce (date, libellé, lignes D puis C, total) |
| 3 | P1 | ux | Trois contrôles segmentés et trois boutons de jeu avant la première donnée ; le contenu commence à environ 510/844 px et passe sous la barre du bas | `out/b-exercices/07-wait.png`, `out2/scroll-clair/02-wait.png` | Exercice en menu compact ou en sélecteur sur la ligne de période ; en-tête de partie repliable ou collant réduit dans Compta |
| 4 | P1 | ux | Aucun lien « Comprendre » ni repère sectoriel sur EBE, MBG, résultat net, IS, alors que PRODUCT.md promet la règle à chaque indicateur clé | `Comptabilite.tsx:161` (pas de prop `onComprendre`), `TableauDeBord.tsx:39` | Reprendre `LIEN_COMPRENDRE` sur les soldes intermédiaires ; ratio comparé au secteur sur l'EBE et le résultat net |
| 5 | P1 | ux | Balance d'environ 35 comptes à plat, sans regroupement par classe ni total débit/crédit | `m-bal.png`, `Comptabilite.tsx:106-131` | Sections par classe (1 à 7) avec sous-totaux ; ligne finale « Total débit = Total crédit » |
| 6 | P2 | contenu | Troncature à 80 lignes (et non 80 pièces) non signalée : une pièce peut être coupée, les écritures antérieures sont inaccessibles | `officine.ts:36`, `officine.ts:332` | Couper par pièce ; dire « 80 dernières… » ; bouton « Plus ancien » ou pagination |
| 7 | P2 | ux | La vue (Résultat/Bilan…) et l'exercice choisis sont perdus au rechargement, contrairement à l'onglet | `m-exo.png` (dernière image), `Comptabilite.tsx:162-163` | Mettre `vue` et `exercice` dans l'adresse (`?onglet=compta&vue=bilan&exercice=2027`) |
| 8 | P2 | ux | Le journal n'affiche que des numéros de compte, sans libellé : il faut les retenir depuis la Balance | `m-jnl.png`, `Comptabilite.tsx:145` | Libellé court du compte, ou numéro et libellé dans la ligne de détail de la pièce |
| 9 | P2 | coherence-DESIGN | Précision incohérente : euros entiers dans Résultat et Bilan, centimes dans Balance et Journal | `Comptabilite.tsx:30,119,151` | Choisir une règle (entiers partout sauf dans le journal, par exemple) et la noter dans DESIGN.md |
| 10 | P2 | coherence-DESIGN | Position de D/C incohérente : après le montant dans la Balance, avant dans le Journal | `Comptabilite.tsx:119-122` vs `148-151` | Même colonne et même place dans les deux vues ; idéalement deux colonnes Débit et Crédit |
| 11 | P2 | visuel | Colonne % de 56 px réservée même vide : les montants du Bilan sont décalés et les libellés passent sur deux lignes | `Comptabilite.tsx:31`, `m-bilan.png` | Ne rendre la colonne que si au moins une ligne de la carte a une part |
| 12 | P2 | contenu | Les lignes de période de la Balance et du Journal donnent l'exercice alors que les données sont cumulées depuis l'ouverture | `officine.ts:323-324`, `m-exo.png` | Écrire « Cumul depuis l'ouverture, arrêté au … » pour ces deux vues |
| 13 | P2 | a11y | États rendus en `div` et `li` flex plutôt qu'en `table` ; « 27,2 % » lu sans « du CA » ; sens du solde porté par une lettre seule | `Comptabilite.tsx:25-35,114-123` | `<table>` avec en-têtes masqués visuellement ; `aria-label` « 27,2 % du chiffre d'affaires » ; « débit »/« crédit » en texte pour les lecteurs d'écran |
| 14 | P2 | ux | Bilan sans structure : ni actif immobilisé/circulant ni capitaux propres/dettes, pas de sous-totaux | `m-bilan.png`, `Comptabilite.tsx:87-100` | Grouper les postes par masse et ajouter les sous-totaux |
| 15 | P2 | ux | Pas de grand livre, de filtre par compte, de passage d'une ligne à ses écritures, ni de comparaison N/N-1 | `Comptabilite.tsx:15-22` | Toucher une ligne de balance ou de résultat ouvre une feuille listant les écritures du compte ; colonne N-1 si l'exercice précédent existe |
| 16 | P2 | contenu | IS à 0 € pour un résultat avant impôt d'environ 71 k€, sans commentaire ; « Charges externes 0 € » après la première semaine | `m-res.png`, `out/m-avide.png` image 5 | Note sous la ligne (« IS calculé à la clôture », « charges facturées mensuellement ») |
| 17 | P3 | contenu | Dates du journal sans année, ambiguës après un changement d'exercice | `format.ts:23`, `m-exo.png` image 5 | Ajouter l'année quand elle diffère de l'exercice affiché |
| 18 | P3 | contenu | Période « du 4 janv. au 4 janv. 2027 » à la semaine 0 | `out/m-avide.png` image 1 | « Ouverture le 4 janvier 2027 » quand le début et la fin coïncident |
| 19 | P3 | coherence-DESIGN | Aucun chiffre clé en Sora (Résultat net, EBE) ; aucune hiérarchie entre les soldes intermédiaires et le résultat final | `Comptabilite.tsx:28-30` | Chiffre héros en `font-display text-heading` pour le résultat net ou l'EBE |
| 20 | P3 | contenu | Le CA n'a pas de « 100 % » : la base de la colonne % n'est pas dite | `Comptabilite.tsx:62` | `part="100 %"` sur le CA, ou en-tête « % du CA » |
| 21 | P3 | visuel | Soldes nuls listés dans la Balance (« 421 … 0,00 € C ») | `m-bal.png` | Masquer les comptes soldés, ou les griser |
| 22 | P3 | coherence-DESIGN | Les tableaux denses (Balance, Journal) dérogent à « une carte = une idée » sans figurer dans les Exceptions assumées d'Officine | `DESIGN.md:102,164` | Documenter l'exception, ou adopter le format « une pièce = une carte » |
| 23 | P3 | visuel | Skeleton d'un seul bloc de 256 px, sans rapport avec la forme du contenu | `Comptabilite.tsx:185` | Squelette de 8 à 10 lignes libellé/montant |

## Ce qui est solide

- Le rendu clair et sombre est correct, sans débordement horizontal ni erreur console propre à la zone (`out2/*/parcours.json`).
- Les états vide, erreur et chargement sont gérés ; la vue survit au jeu d'une semaine ; le sélecteur d'exercice n'apparaît qu'à bon escient ; un exercice clos 2027 est bien sélectionnable après « +13 semaines ».
- Les chiffres sont cohérents entre eux : EBE = MBG − charges, bilan équilibré, `tabular-nums`.

## Ce que je n'ai pas pu vérifier

- **Grand livre** : absent de l'interface, rien à évaluer.
- **« Résultat des exercices clos »** dans le Bilan 2028 : je n'ai pas fait défiler jusqu'au passif dans ce scénario. La ligne n'est donc pas observée, seulement supposée d'après PRODUCT.md.
- **Lecteur d'écran réel, navigation au clavier et focus** : non testés (rôle de l'Assessment B). Les constats a11y viennent de la lecture du code.
- **Coupure d'une pièce par la troncature à 80 lignes** : déduite du code (`slice(-80)` sur les lignes), pas observée sur une capture.
- **Exactitude comptable fine** (IS à 0 €, part de cotisations) : non vérifiée sur les règles du moteur, qui sont hors zone.
