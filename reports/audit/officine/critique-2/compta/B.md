# Critique impeccable n° 2, zone « compta » : Assessment B (détecteur + navigateur)

Agent B, isolé de A et de l'ancien audit. Mobile 390 × 844, tactile, `fr-FR`, clair puis sombre, pile isolée
(`e2e/pile-isolee.sh`, faux Supabase neuf). Captures hors dépôt dans
`$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/compta/B`
(sous-dossiers `parcours/`, `sonde/`, `sonde2/` ; scénarios dans `scenarios/`, sondes `../../../sonde-compta.mjs` et `sonde2.mjs`).

Fichiers de la zone : `src/app/(app)/officine/[partieId]/Comptabilite.tsx` (204 lignes), `src/components/SegmentedControl.tsx`,
action `lireComptabilite` (`src/app/actions/officine.ts:306-343`), `src/lib/officine/compta/exercices.ts`, appelant `PartieView.tsx`.

## 1. Détecteur `impeccable detect`

| Cible | Résultat | Code |
|---|---|---|
| `Comptabilite.tsx` + `SegmentedControl.tsx` | `[]` (0 constat) | 0 |
| tout `src/app/(app)/officine/[partieId]/` + `ErrorInline.tsx` + `Skeleton.tsx` | `[]` (0 constat) | 0 |

Aucune règle déclenchée, donc aucun faux positif à trier. Le détecteur ne voit que le balisage statique : tous les constats
ci-dessous viennent du navigateur et de la lecture du code. Un faux positif vient de ma propre sonde de contraste
(segment actif mesuré à 1,21:1) : elle remonte les parents pour trouver le fond, alors que la pastille verte est un `span`
frère en `absolute`. Les captures montrent un texte actif bien lisible ; je l'écarte.

## 2. Preuves navigateur et usage réel

### Parcours joués
| Parcours | Étapes | Résultat |
|---|---|---|
| `b-vues-clair` / `b-vues-sombre` : Résultat → Bilan → Balance → Journal, défilement, rechargement | 13 + 13 | ok (seule anomalie : 404 `speed-insights`, artefact) |
| `b-cloture` : +13 semaines depuis Compta (passage du 31 décembre), exercice clos, retour, rechargement | 20 | 2 échecs de **mon** sélecteur (`/^2027/` : le nom accessible est « Exercice 2027 clos ») ; parcours rejoué dans `sonde`/`sonde2` |
| `a-vide` : partie A semaine 0, les 4 vues, puis « Semaine suivante » depuis Compta | 11 | ok |
| `sonde` : mesures DOM des 4 vues × 2 thèmes, focus, changement d'exercice, jeu depuis un exercice clos | — | voir ci-dessous |
| `sonde2` : chronologie fine de « +13 semaines » (échantillon toutes les 250 ms), panne de l'action serveur | — | voir ci-dessous |

Attention : les scénarios d'un même appel partagent le faux Supabase. `b-vues-*` ont donc tourné sur la partie B déjà
avancée à la semaine 53 (exercices 2027 clos + 2028 en cours), ce qui a l'avantage de couvrir l'état à deux exercices.

### Mesures
- **Erreurs console / requêtes en échec** : aucune liée à la zone. Seule erreur : `GET /_vercel/speed-insights/script.js` en 404 (artefact de l'environnement).
- **Débordement horizontal** : aucun (page et éléments internes) dans les 4 vues, clair et sombre (`sonde/sonde.json`).
- **Cibles tactiles** : 6 cibles en Résultat/Bilan, 0 sous 44 px (segments `min-h-11`). Les 39 `<abbr>` de la Balance et les 80 du Journal ne sont pas des cibles, mais leur `title` (« solde débiteur », « débit ») est inaccessible au toucher.
- **Taille de texte** : minimum 12 px (`text-caption`), au-dessus du plancher de 11 px de `DESIGN.md`.
- **Contrastes** (texte réel sur fond calculé) : 12 px `ink-3` à 5,41:1 en clair et 5,65:1 en sombre ; 13 px `metaText` à 7,69 / 7,05 ; 15 px 8,26 / 7,05. Tout ≥ 4,5:1.
- **Focus clavier** : anneau `ring-2 ring-kcal ring-offset-2` présent sur les segments (box-shadow mesurée), capture `sonde/focus-segment.png`.
- **Structure** : `h1` (nom de partie) puis un seul `h2` par vue (« Compte de résultat », « Actif »/« Passif », « Balance générale », « Dernières écritures ») ; trois `role=group` nommés (« Sections de la partie », « Exercice », « État comptable »), `aria-pressed` correct.
- **Temps** : première ouverture de Compta (partie B, ~1 170 écritures) 2,5 s jusqu'au « Compte de résultat » (latence artificielle de 400 ms comprise, donc en partie artefact) ; changement d'exercice 1,05 s ; « +13 semaines » 9,2 s jusqu'aux nouveaux chiffres (6,2 s de calcul, puis 1,3 s de données périmées, puis 1,8 s de squelette).

### Chronologie de « +13 semaines » vue depuis Compta (`sonde2/sonde2.json`, captures `sonde2/tl-01…05.png`)
```
  308 ms  semaine 40 · « Calcul de 13 semaines… » · aria-busy=true · anciens chiffres atténués   (CA 1 753 396 €)
 6162 ms  semaine 40 · « 13 semaines jouées. »    · aria-busy=false · anciens chiffres à pleine opacité
 7450 ms  semaine 1  · « 13 semaines jouées. »    · squelette, sélecteur d'exercice absent
 9249 ms  semaine 1  · sélecteur revenu · Exercice 2028 (en cours) · du 8 janv. au 8 janv. 2028 (CA 47 981 €)
11297 ms  l'annonce s'efface (5 s après « jouées »), soit 2 s après l'arrivée des nouveaux chiffres
```

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | **« 13 semaines jouées. » s'affiche sur des chiffres périmés.** `jouer()` repasse `enCours` à faux et annonce la fin **avant** `invalidateQueries` : pendant ~1,3 s l'en-tête dit encore « semaine 40 », le compte de résultat montre l'ancien exercice à pleine opacité et `aria-busy=false`. On croit que rien n'a changé. | `sonde/treize-fin.png` ; `sonde2` 6162 ms ; `PartieView.tsx:84-88` | `await invalidateQueries(...)` (ou `refetchQueries`) **avant** `setEnCours(false)` et l'annonce. |
| 2 | P1 | bug-usage | **Le sélecteur d'exercice disparaît à chaque chargement.** La clé de requête change (exercice choisi, semaine jouée) et `data` devient `undefined`, donc `optionsExercices` vaut `null` : le contrôle qu'on vient de toucher s'efface, le sélecteur de vue remonte de 70 px et un squelette de 256 px remplace tout. | `sonde/switch-exercice-150ms.png` (après le tap sur « 2027 ») ; `parcours/b-cloture/04-wait.png` ; `Comptabilite.tsx:164-182` | `placeholderData: keepPreviousData` sur la requête (garder chiffres et sélecteur, atténuer avec `aria-busy`), ou mémoriser la liste des exercices hors de `data`. |
| 3 | P1 | bug-usage | **En cas d'échec, l'utilisateur est bloqué sur l'exercice fautif et lit un message technique en anglais.** Action serveur coupée : la carte affiche « Failed to fetch » ; le sélecteur d'exercice a disparu (cf. 2), seul « Réessayer » relance… le même exercice. On ne peut pas revenir à 2028. | `sonde2/erreur.png`, `sonde2/erreur-reessai.png` ; `Comptabilite.tsx:186-187` | Message en français (« Impossible de charger la comptabilité. Vérifie la connexion. ») ; garder le sélecteur visible pendant l'erreur. |
| 4 | P2 | contenu | **Le premier exercice d'une année affiche un résultat flatteur et une période étrange.** Exercice 2028 après une semaine : « du 8 janv. au 8 janv. 2028 », charges externes 0 €, personnel 0 €, cotisations 0 €, donc « Résultat net 14 086 € · 29,4 % » = marge brute. Les charges mensuelles ne sont pas encore passées et rien ne le dit. Même formule « du 4 janv. au 4 janv. 2027 » sur la partie A à la semaine 0. | `parcours/b-vues-clair/04-scroll.png`, `parcours/b-vues-sombre/04-scroll.png` ; `exercices.ts:22-33` (`debut` = 1re écriture, pas le 1er janvier) | Écrire l'exercice civil (« du 1er janv. au 31 déc. 2028, chiffres arrêtés au 8 janv. ») ; signaler les charges mensuelles pas encore passées tant qu'aucune fin de mois n'est franchie. |
| 5 | P2 | ux | **La vue et l'exercice choisis sont perdus au rechargement**, alors que l'onglet, lui, est gardé dans l'adresse (`?onglet=compta`). Journal ouvert → rechargement → retour sur « Résultat » de l'exercice en cours. | `parcours/b-vues-clair/13-screenshot.png` ; `parcours/b-cloture/20-screenshot.png` ; `Comptabilite.tsx:162-163` (`useState`) | Mettre `vue` et `exercice` dans l'adresse (`&vue=journal&exercice=2027`) avec le même `replaceState` que l'onglet. |
| 6 | P2 | contenu | **Journal d'un exercice clos limité à 80 lignes, presque toutes de clôture.** Sur 2027 clos, les premières lignes sont toutes « 31 déc. · Clôture de l'exercice : détermination du résultat (…) » ; le reste de l'année est inaccessible, sans indication de troncature ni moyen de voir plus. | `sonde/exercice-2027-journal.png` ; `parcours/b-vues-clair/10-scroll.png` ; `officine.ts:36` (`LIGNES_JOURNAL = 80`), `:332` | Dire « 80 dernières lignes » et proposer « Afficher plus », ou grouper par pièce/semaine repliables. |
| 7 | P2 | ux | **Le journal n'est pas lisible en partie double.** Liste plate ligne à ligne, le libellé de la pièce répété à chaque ligne, le compte réduit à son numéro (« (44566) »), et l'ordre inversé jusque dans une pièce : crédit `401` avant les débits `6071…` ; le `120` avant les comptes soldés à la clôture. | `parcours/b-vues-clair/09-click.png`, `parcours/b-cloture/13-click.png` ; `Comptabilite.tsx:136` (`reverse()` sur les lignes, pas sur les pièces) | Inverser l'ordre des **pièces** en gardant l'ordre interne (débits puis crédits) ; un en-tête par pièce (date, libellé, total), lignes en dessous avec le libellé du compte. |
| 8 | P2 | perf | **Chaque lecture recharge tout le grand livre.** `lireComptabilite` lit toutes les écritures de la partie (`fetchAllRows`), recalcule tout, pour chaque exercice, chaque semaine jouée et chaque `invalidateQueries`. Environ 53 lignes par semaine : ~1 170 lignes à la semaine 40, ~2 800 après un an, ~14 000 après cinq ans. Il faut déjà 1,05 s pour changer d'exercice. L'invalidation de `["officine"]` relance aussi la requête de l'ancienne clé, qu'on ne verra plus. | `officine.ts:310-317` ; `sonde.json` `tSwitchExercice: 1047` ; `PartieView.tsx:88` | Filtrer par date côté base (`lte('date', fin d'exercice)`), mettre en cache les exercices clos (immuables), limiter l'invalidation à la clé courante. |
| 9 | P2 | a11y | **Le squelette de chargement n'est pas annoncé.** Un `div animate-pulse` seul, sans `aria-busy`, ni texte, ni `role=status`. Au changement d'exercice, un lecteur d'écran voit le contenu disparaître sans rien entendre. | `Comptabilite.tsx:184-185` ; `Skeleton.tsx` | `aria-busy` sur le conteneur et un texte masqué « Chargement de l'exercice 2027… » (inutile si `keepPreviousData` est adopté, cf. 2). |
| 10 | P3 | ux | **Une semaine jouée alors qu'on regarde l'exercice clos laisse l'écran sur 2027.** « Bilan arrêté au 31 déc. 2027 » reste affiché, l'effet de la semaine ne se voit pas, sans signe que l'exercice en cours a bougé. | `sonde/apres-jeu-depuis-2027.png` (`apresJeuExercice: ["2027"]`) | Après un jeu, revenir sur l'exercice en cours, ou afficher « Exercice 2028 mis à jour » sur le segment. |
| 11 | P3 | contenu | **« Bilan arrêté au 9 oct. 2027 » pour un exercice en cours.** « Arrêté » désigne en comptabilité le bilan de clôture ; en cours d'exercice c'est une « situation au ». | `sonde2/B40-bilan.png` ; `Comptabilite.tsx:84-86` | « Situation au 9 oct. 2027 (exercice en cours) » ; garder « arrêté au 31 déc. » pour un exercice clos. |
| 12 | P3 | visuel | **Colonne vide de 56 px dans le Bilan.** `Ligne` réserve toujours la colonne « part du CA » (`w-14`), vide au Bilan : les montants s'arrêtent loin du bord droit de la carte, et les libellés longs passent inutilement sur 2 lignes (« Immobilisations / corporelles nettes », « Résultat des exercices / clos »). | `parcours/b-vues-clair/05-click.png`, `06-scroll.png` ; `Comptabilite.tsx:31` | Ne rendre la colonne que si `part` est défini, ou passer une prop `sansPart` au Bilan. |
| 13 | P3 | a11y | **Les infobulles D/C sont inaccessibles au toucher.** 39 `<abbr title>` en Balance et 80 au Journal : le `title` ne s'affiche pas sur mobile. La légende écrite compense, mais elle est placée **sous** la Balance (après 30+ lignes) et au-dessus du Journal : incohérent. | `sonde.json` (`abbr: 39`, `abbr: 80`) ; `Comptabilite.tsx:120-128`, `140` | Légende au-dessus dans les deux vues ; `aria-label` (« débit ») plutôt que `title`. |
| 14 | P3 | contenu | **Signe moins typographique et soldes nuls.** « Résultat financier -61 137 € » avec un trait d'union ; la Balance liste « 421 Personnel, rémunérations dues 0,00 € C » : un solde nul n'a ni sens D ni sens C. | `sonde/exercice-2027-resultat.png` (`sonde.json` `resultat2027`) ; `parcours/b-vues-clair/08-scroll.png` ; `Comptabilite.tsx:112` | Utiliser le vrai moins `−` dans `eurosEntiers` ; masquer les comptes soldés à zéro ou les marquer « soldé ». |
| 15 | P3 | a11y | **Les noms accessibles des exercices ne commencent pas par le mot affiché** (« 2027 » → « Exercice 2027 clos »). Le texte visible reste contenu dans le nom (WCAG 2.5.3 respecté), mais la convention de `PRODUCT.md` (« noms accessibles commencent par le mot affiché ») n'est pas suivie, et la commande vocale « toucher 2027 » est moins fiable. | `sonde.json` `segments` ; `Comptabilite.tsx:174` | `ariaLabel: "2027, exercice clos"`. |

## 4. Étapes sautées ou échouées
- `b-cloture` étapes 6 et 14 : échec de **mon** sélecteur (`name=/^2027/`), le nom accessible étant « Exercice 2027 clos ». Rejoué avec le bon nom dans `sonde` et `sonde2` (constat 15 pour la convention).
- Premier essai d'état d'erreur (`sonde`) : aucune requête n'est partie (clé déjà en cache), donc aucune erreur affichée. Rejoué dans `sonde2` sur une clé non mise en cache : erreur obtenue.
- Lecteur d'écran réel, zoom texte à 200 % et `prefers-reduced-motion` : non testés (pas d'outil d'assistance dans le bac à sable ; la pastille glissante coupe déjà l'animation via `useReducedMotion`, lu dans le code).
- Écritures base : le relevé `__writes` du faux Supabase est resté vide pour ces parcours (seules les RPC officine écrivent, et elles ne passent pas par ce relevé). La persistance a été vérifiée par l'en-tête et les rechargements.

## 5. Ce qui est solide
- Détecteur propre (0 constat), aucun débordement, aucune cible tactile sous 44 px, texte ≥ 12 px, contrastes ≥ 5,4:1 en clair comme en sombre, anneau de focus visible.
- Les chiffres tiennent ensemble : bilan équilibré à chaque date testée (2 031 692 €, 2 208 797 €, 2 223 902 €) ; « Résultat des exercices clos 73 520 € » = résultat net 2027 = écriture `120 C 73 519,80` ; résultat de l'exercice en cours séparé dans le bilan 2028.
- Les états vides de la partie A sont clairs (« Aucune vente pour le moment : jouez une première semaine… »), le bilan d'ouverture s'affiche dès la semaine 0.
- Onglet gardé dans l'adresse au rechargement ; segments partagés conformes à `DESIGN.md` (vert Kcal, `aria-pressed`, 44 px, pastille glissante).

## 6. Non vérifié (et pourquoi)
- Temps de chargement réels : la latence artificielle de 400 ms par requête du faux Supabase gonfle les durées (2,5 s à l'ouverture, 1,05 s au changement d'exercice). Seuls les ordres de grandeur et la croissance linéaire du grand livre (constat 8) sont fiables.
- Plusieurs exercices clos (3 ans et plus) : le sélecteur glissant à 3 ou 4 options n'a pas été atteint (il faudrait plus de 60 semaines jouées dans un même scénario).
- Mode hors ligne réel de la PWA (Dexie/service worker) : l'erreur a été simulée en coupant les POST d'action serveur, pas par une vraie coupure réseau.
