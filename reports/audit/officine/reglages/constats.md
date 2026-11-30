# Audit « reglages » : l'onglet Réglages d'une partie Officine

Périmètre : bloc « Vos choix de gestion » (stock visé, prix de la vente libre, génériques achetés en direct, bouton
« Enregistrer les choix ») et bloc « Cette partie » (revenir en arrière, copier, supprimer), vus sous l'angle des réglages.
Sources : `src/app/(app)/officine/[partieId]/Reglages.tsx`, `src/lib/officine/moteur/etat.ts:29-47` (`LIMITES_DECISIONS`,
`validerDecisions`), `src/app/actions/officine.ts:214-245` (`changerDecisions`), `PartieView.tsx:103` (montage de l'onglet).
Mobile 390 × 844, clair et sombre, pile isolée (`e2e/pile-isolee.sh`, faux Supabase remis à zéro avant chaque scénario,
écritures relevées avec `--mock`).

Captures : `parcours/<scénario>/NN-action.png` (planche : `parcours/index.html`) ; 8 scénarios dans `scenarios/` ;
`mesures.mjs` → `mesures/mesures.json` (tailles, crans, ARIA, focus, taps au doigt, état après enregistrement).
Validation serveur testée directement sur `validerDecisions` (cas limites, voir #13).
Méthode impeccable : `audit` puis `critique`, ⚠️ DEGRADED: single-context (pas d'outil de sous-agent dans cette session).
`impeccable detect` sur `Reglages.tsx` : aucun constat (analyse regex seulement, donc incomplète).

| # | Gravité | Type | Constat (une phrase) | Preuve (capture / `fichier:ligne`) | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | Des réglages modifiés mais pas enregistrés sont jetés sans avertissement dès qu'on joue une semaine ou qu'on change d'onglet. La semaine est jouée avec les anciennes valeurs. | `04-non-enregistre-semaine/04-press.png` (90 j, +25 %) → `06-wait.png` (semaine 1 jouée, retour à 49 j, +0 %) ; `09-press` → `11-click.png` (15 j perdu après passage par Compta) ; `PartieView.tsx:103` (`key=…-${partie.semaine}` remonte le composant), `Reglages.tsx:52` | Enregistrer à chaque changement (curseur relâché), sans bouton. À défaut : désactiver les boutons de jeu ou demander « Enregistrer avant de jouer ? » tant que `modifie` est vrai, et garder le brouillon d'un onglet à l'autre. |
| 2 | P1 | ux | Au repos, « Enregistrer les choix » est caché derrière la barre du bas, alors que « Semaine suivante » reste bien visible en haut. Le chemin naturel « je règle, puis je joue » mène donc droit au #1. | `01-repos-a-clair/02-click.png` (bouton sous la barre) ; `mesures.json` : bouton 755–799 px, barre du bas dès 758 px (écran de 844 px) | Supprimer le bouton (enregistrement automatique, voir #1) ou le placer en tête du bloc, ou bien en barre collante au-dessus de la navigation quand `modifie` est vrai. |
| 3 | P1 | a11y | Les trois curseurs sont la seule saisie possible et ne font que 16 px de haut. Le stock offre 75 crans sur 324 px, soit 4,3 px par jour : impossible de viser une valeur précise au doigt. | `mesures.json` (`hauteur: 16`, `pxParCran: 4.3 / 8.1 / 16.2`) ; taps à 1 px d'écart : 53, 53, 53, 53, 53, 54… ; prix : 1,05 → 1,06 en 4 px ; `Reglages.tsx:109-118` | Zone tactile de 44 px (hauteur de l'input ou pseudo-élément), plus des boutons − / + de 44 px de chaque côté (un pas par toucher). Pour le stock, un pas de 5 jours suffirait. |
| 4 | P1 | ux | Enregistrer ne produit aucun retour : pas de toast ni de message « Enregistré », pas d'`aria-busy`. Le bouton redevient pâle, exactement comme avant toute modification, et le focus tombe sur `body`. | `03-min-max-clavier-a/11-wait.png` et `12-wait.png` (identiques à l'état « rien à enregistrer ») ; `mesures.json` `apres` : `actif: BODY`, aucune région live hors « Hors ligne » ; `Reglages.tsx:59-64,123` | Message bref « Réglages enregistrés : ils s'appliqueront à la semaine N+1 » (`role="status"`) ; libellé « Enregistrement… » pendant l'appel ; `aria-disabled` plutôt que `disabled` pour garder le focus. |
| 5 | P1 | bug-usage | « Revenir 4 semaines en arrière » efface aussi, sans le dire, les réglages enregistrés depuis : à la semaine 40, stock réglé à 90 j et enregistré, puis retour à 36 → le curseur revient à 49 j. Ce point s'ajoute à `partieview` #1 (retour arrière sans confirmation, que je confirme). | `08-revenir-b/04-click.png` (PATCH semaine 40, `joursStockCible: 90`) → `09-scroll.png` (semaine 36, 49 jours) ; `Reglages.tsx:66-72` | Dans la confirmation à ajouter, préciser « vos réglages reviendront à ceux de la semaine 36 », ou proposer de garder les réglages actuels après le retour. |
| 6 | P2 | bug-usage | Le bouton Enregistrer reste actif pendant « +13 semaines ». L'enregistrement est alors mis en file et appliqué après les 13 semaines, qui sont jouées avec l'ancien stock, sans que rien ne le signale. | `07-course-13/05-click.png` (Enregistrer touché à la semaine 0) ; écriture : `PATCH …&semaine=eq.13` (et non 0) ; `09-click.png` : 90 j affiché en semaine 13 ; `Reglages.tsx:123` ignore `enCours` de `PartieView.tsx:36` | Désactiver les réglages pendant un calcul (partager l'état « en cours »), ou enregistrer avant de lancer les semaines. |
| 7 | P2 | a11y | Aucun curseur n'a d'`aria-valuetext`. Un lecteur d'écran annonce « 1,05 » au lieu de « +5 % », « 0,5 » au lieu de « 50 % », sans l'unité « jours ». L'aide n'est pas non plus reliée par `aria-describedby`. | `mesures.json` (`ariaValuetext: null`, `ariaDescribedby: null`) ; `Reglages.tsx:107,109-119` | `aria-valuetext={reglage.affichage(valeur)}` ; `aria-describedby` vers le paragraphe d'aide. |
| 8 | P2 | ux | Baisser la part d'achat direct sous un engagement pris auprès d'un labo fait perdre le palier en fin d'année. Réglages ne montre pourtant ni les engagements en cours ni d'alerte. | `fournisseurs.ts:142-147` (palier perdu si part < engagement − 10 points) ; l'information n'existe que dans Labos (`Fournisseurs.tsx:112-114`) ; `Reglages.tsx:39-44` | Sous le curseur : « Engagements pris : 60 % chez Generika » et un avertissement en ligne si la valeur passe sous ce seuil moins 10 points. |
| 9 | P2 | ux | Les réglages n'affichent aucun point de comparaison avec la situation réelle (stock actuel en jours, effet du prix sur les volumes). Sur la partie B (semaine 40), l'écran est identique à celui d'une partie neuve. Le stock ne rejoint sa cible que par quart chaque semaine, ce qui n'est expliqué nulle part : après un passage de 49 à 15 j, le Bord affiche toujours 48 jours. | `02-repos-b-sombre/04-press.png` vs `01-repos-a-clair/02-click.png` ; `05-effet-b-reference/04-screenshot.png` vs `06-effet-b-modifie/10-click.png` (CA 43 648 → 42 247 €, marge 29,4 → 33,6 %, stock 48 j dans les deux cas) ; `semaine.ts:190-191` (`/ 4`) | À côté du stock visé, ajouter « Actuel : 48 jours » et la phrase « le stock s'en rapproche en quelques semaines ». Afficher aussi le dernier résultat lié à chaque réglage (marge de la vente libre, part directe réelle). |
| 10 | P2 | contenu | L'aide du stock mélange les unités : la cible est en jours d'achats (`etat.ts:21`), le repère en « jours de CA » (« benchmark CGP : environ 36 ») et la valeur par défaut est de 49 jours. Un non-expert ne sait pas si 49 est trop élevé, et « benchmark CGP » ou « vs » relèvent du jargon. | `01-repos-a-clair/02-click.png` ; `Reglages.tsx:27,36` ; `etat.ts:20-21` | Une seule unité, en clair : « Repère du secteur : environ 36 jours ». Remplacer « vs prix de référence » par « par rapport au prix conseillé » et ajouter un lien « Comprendre » vers le glossaire (DESIGN.md §Officine prévoit ces liens). |
| 11 | P2 | coherence-DESIGN | Le focus clavier d'un curseur est l'anneau par défaut du navigateur (rectangle noir de 1 px), pas l'anneau `focus-visible` vert Kcal des autres contrôles. | `03-min-max-clavier-a/09-press.png`, `04-non-enregistre-semaine/04-press.png` ; `mesures.json` `focus.outline: auto 1px rgb(16,16,16)` ; `Reglages.tsx:117` | Ajouter les classes de focus communes (`focus-visible:ring-kcal…`) à l'input range, comme pour les boutons et les champs. |
| 12 | P3 | visuel | Avec une valeur longue (« +25 % vs prix de référence »), le libellé « Prix de la vente libre » passe sur deux lignes et toute la rangée bouge pendant le glissement. | `03-min-max-clavier-a/09-press.png` vs `01-repos-a-clair/02-click.png` ; `Reglages.tsx:103-107` | Valeur courte (« +25 % ») dans la rangée, la mention « par rapport au prix conseillé » dans l'aide ; `shrink-0` sur la valeur. |
| 13 | P3 | bug-usage | La validation serveur accepte un stock non entier (30,5 jours), et son message d'erreur affiche le nom interne du champ (« Réglage « joursStockCible » hors limites (15 à 90) »). L'interface ne permet aucun de ces deux cas : le navigateur borne les curseurs (200 → 90, « abc » → 53). | test direct de `validerDecisions` : `30.5` OK, `"30"`, `NaN`, `null`, `14`, `91`, `1.2500001` refusés ; `etat.ts:42-43` ; `officine.ts:231` (message renvoyé tel quel au toast) ; `mesures.json` `horsLimitesDom` | Imposer un entier pour `joursStockCible` (`Number.isInteger`) et traduire les messages (« Le stock visé doit être compris entre 15 et 90 jours »). |
| 14 | P3 | ux | En partie A (semaine 0), « Revenir 4 semaines en arrière » est grisé sans explication. Pendant un enregistrement, « Créer une copie » pâlit aussi alors qu'il n'a pas de rapport avec cette action. | `01-repos-a-clair/03-scroll.png` ; `03-min-max-clavier-a/11-wait.png` ; `Reglages.tsx:131,134` (un seul état `occupe` pour tout l'écran) | Masquer le retour arrière en semaine 0 ou ajouter « Aucune semaine jouée » ; prévoir un état d'attente par action. |

## Détail

**1-2. Le piège principal.** Toute la vue est conçue autour d'un bouton « Enregistrer » explicite, mais ce bouton est sous la barre du bas,
alors que « Semaine suivante » est toujours en vue en haut. Dans `04-non-enregistre-semaine`, je règle stock 90 j et prix +25 %, puis je
touche « Semaine suivante » : la semaine se joue avec 49 j et +0 %, et les curseurs reviennent à ces valeurs (le composant est remonté
par la clé `partie.semaine`). Rien n'est dit, la mention « s'appliquent à partir de la prochaine semaine jouée » laisse même croire le
contraire. Le même brouillon disparaît en passant sur un autre onglet. Pour un simulateur dont le but est de voir l'effet de ses décisions,
c'est la gêne la plus grave de l'écran.

**3. Curseurs au doigt.** Le choix des curseurs supprime les cas « vide », « non numérique » et « hors limites » : il n'y a aucun champ texte
(`champsTexte: 0`), donc pas de clavier mobile ni d'`inputmode` à juger, et le navigateur borne toute valeur. Il a en revanche un coût :
une hauteur de 16 px et une précision de 4,3 px par jour de stock. Les extrêmes s'atteignent bien (Home et End : 15/90 j, −15/+25 %,
0/100 %, enregistrés et retrouvés après rechargement : `03-min-max-clavier-a` étapes 15-17, PATCH `semaine=eq.0` avec 90 / 1,25 / 0,95).
Le double toucher sur Enregistrer ne produit qu'une écriture.

**5-6. Ordre des écritures.** `changerDecisions` met à jour l'état de la semaine en cours (`officine.ts:233-237`). Les actions serveur
s'exécutent l'une après l'autre : un enregistrement lancé pendant +13 s'applique à la semaine 13. Ce n'est pas une perte, mais un
décalage silencieux de 13 semaines. Le retour arrière, lui, supprime les états postérieurs et donc les réglages qu'ils portaient.

**9. Effet sur la semaine suivante.** Le moteur prend bien en compte les réglages dès la semaine suivante. Sur B, avec stock 15 j,
prix +25 % et achat direct à 100 %, la semaine 41 donne un CA de 42 247 € au lieu de 43 648 € et une marge de 33,6 % au lieu de 29,4 %. Mais
l'utilisateur doit le découvrir seul : « À retenir : rien à signaler cette semaine » (`06-effet-b-modifie/12-scroll.png`), et le stock n'a pas bougé
à l'écran.

**Rapport avec `partieview`.** Je confirme ses constats #1 (retour arrière sans confirmation ni retour, nuancé par mon #5 : les réglages sont
aussi perdus), #2 (pas de renommage dans Réglages) et #9/#11 (« Supprimer » en encre normale, pas de `dangerButton` : visible sur
`01-repos-a-clair/03-scroll.png`). Je ne les répète pas dans le tableau.

## Score impeccable

Audit technique : Accessibilité 2 (curseurs de 16 px, pas d'`aria-valuetext`, focus par défaut) · Performance 4 · Thème 3 (sombre correct,
`accent-color` officine qui bascule en clair et en sombre, `02-repos-b-sombre/*`) · Responsive 2 (bouton sous la barre, cibles tactiles) ·
Intégrité 3 = **14/20 (Bon)**. Critique (Nielsen, mode Operate) : visibilité de l'état 1, correspondance au monde réel 2, contrôle et liberté 2,
cohérence 3, prévention des erreurs 1, reconnaissance 3, flexibilité 2, minimalisme 3, récupération 2, aide 3 = **22/40**.

- **Solide :** les bornes sont cohérentes entre l'interface et le serveur (`LIMITES_DECISIONS` partagé), le serveur refuse chaînes, NaN, null et
  valeurs hors limites, la persistance au rechargement est vérifiée, le double toucher ne produit qu'une écriture, `label`/`htmlFor` sont corrects,
  la valeur est affichée en chiffres tabulaires, et il n'y a ni débordement ni erreur console (hors bruit d'environnement).
- **Non vérifié :** l'échec réel d'un enregistrement (toast d'erreur), car le faux Supabase n'échoue pas ; un lecteur d'écran réel (seuls les attributs
  sont contrôlés) ; le geste de glissement sur un vrai téléphone (taps synthétiques Chromium uniquement) ; l'alerte de palier perdu en fin d'année
  (il faudrait négocier puis jouer jusqu'à la semaine 52, ce qui sort de la zone).
- **Bruit écarté :** le badge « Hors ligne » et le 404 sur `/_vercel/speed-insights/script.js` à chaque chargement.
