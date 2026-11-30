# Audit « partieview » : le cadre d'une partie Officine

Périmètre : en-tête, boutons de jeu (« Semaine suivante », « +4 semaines », « +13 semaines »), barre d'onglets
(Bord, Réglages, Labos, Compta, Savoir), états de chargement et d'erreur, et gestion de la partie (bloc
« Cette partie » de l'onglet Réglages : revenir en arrière, copier, supprimer ; le renommage n'existe pas dans l'interface).
Sources : `src/app/(app)/officine/[partieId]/PartieView.tsx`, `page.tsx`, `loading.tsx`, `Reglages.tsx:47-157`,
`src/app/actions/officine.ts`. Mobile 390 × 844, clair et sombre, pile isolée.

Captures : `parcours/<scénario>/NN-action.png` (planche : `parcours/index.html`) ; scénarios dans `scenarios/`
(9 parcours JSON + `mesures.mjs` pour les tailles, le focus et les durées).
Méthode impeccable : ⚠️ DEGRADED: single-context (pas d'outil de sous-agent dans cette session). Le détecteur
`impeccable detect` sur PartieView, page, loading et Reglages ne remonte rien (`[]`).

| # | Gravité | Type | Constat (une phrase) | Preuve (capture / `fichier:ligne`) | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | « Revenir 4 semaines en arrière » efface en un toucher, sans confirmation, les états, rapports et écritures des 4 dernières semaines. Rien n'indique ensuite que l'action a réussi. | `07-gestion-b/04-click.png` → `05-wait.png` (rien ne change à l'écran, la semaine passe pourtant de 40 à 36, vérifié à l'étape 7) ; `Reglages.tsx:66-72,131` ; suppression : `scripts/migration-officine-parties-2026-11-29.sql:139-141` | Confirmation en ligne comme pour la suppression (« Les semaines 37 à 40 seront effacées ») ; toast de réussite ; remonter en haut ou afficher la nouvelle semaine. |
| 2 | P1 | ux | Renommer une partie est impossible dans l'interface, alors que PRODUCT.md l'annonce dans l'onglet Réglages et que l'action serveur existe. | `09-renommer` étapes 2, 5 et 6 : aucune cible « renommer » ni champ nom ; `officine.ts:363` (`renommerPartie`) n'est appelée nulle part dans `src/` ; PRODUCT.md §Officine (« … renommer, supprimer ») | Ajouter « Renommer » dans « Cette partie » (champ prérempli, 60 caractères au plus, compteur, message d'erreur de `nomValide`), ou corriger PRODUCT.md. |
| 3 | P1 | ux | « +13 semaines » prend environ 7,6 s. Pendant ce temps, seuls les trois boutons pâlissent : pas d'indicateur, pas de texte « Calcul… », pas d'`aria-busy`. | `03-jouer-a/06-screenshot.png` ; mesure `mesures.mjs` : 7 636 ms de la semaine 0 à 13, 0 `aria-busy`, aucune région live ; `PartieView.tsx:42-47,70-80` | Libellé d'attente sur le bouton touché (« 13 semaines en cours… ») ou barre de progression, et `aria-busy` sur le cadre. Idéalement, un avancement semaine par semaine. |
| 4 | P2 | a11y | Après un jeu, rien n'annonce le résultat (pas de toast ni de région live), et le focus retombe sur `body` parce que le bouton touché passe à `disabled`. | `mesures.mjs` : après « Semaine suivante », `document.activeElement` = `body` ; `PartieView.tsx:71-79` (`disabled={enCours}`) | Utiliser `aria-disabled` plutôt que `disabled` pendant l'action, ou rendre le focus au bouton ; région `role="status"` du type « Semaine 14 jouée : CA 44 475 € ». |
| 5 | P2 | ux | Une partie introuvable (uuid inexistant ou id invalide) affiche « Partie introuvable. » avec un bouton « Réessayer » qui échouera toujours. L'écran n'a ni `<h1>` ni lien vers la liste des parties. | `06-introuvable/01-goto.png`, `03-goto.png` ; mesure : 0 `h1`, aucun lien ; `PartieView.tsx:58` (`niveau={2}` sans `titre`) | Distinguer « introuvable » (titre `h1`, lien « Voir mes parties » vers `/officine`, sans Réessayer) de l'échec réseau (Réessayer) ; éviter la nouvelle tentative de la requête sur « introuvable ». |
| 6 | P2 | ux | Ni les boutons de jeu ni les onglets ne restent visibles : en bas du Bord (environ 3 écrans sur la partie B), il faut tout remonter pour jouer la semaine suivante ou changer d'onglet. | `02-repos-b-sombre/03-scroll.png` (ni boutons ni onglets visibles) ; `PartieView.tsx:70-92` | Barre de jeu compacte collante (sous la pastille Hors ligne / au-dessus de la barre du bas) ou rappel « Semaine suivante » en fin de Bord. |
| 7 | P2 | ux | L'onglet actif est perdu au rechargement et au retour arrière : on revient toujours sur Bord. | `08-navigation/06-click.png` (Compta) → `07-reload.png` (Bord) ; `PartieView.tsx:33` (`useState("tableau")`) | Garder l'onglet dans l'URL (`?onglet=compta`, `router.replace`). |
| 8 | P2 | coherence-DESIGN | Le titre de l'écran (`h1`, nom de la partie) est en `text-heading-sm` (17 px), alors que DESIGN.md réserve `screenTitle` (28 px) au titre d'écran. L'accueil Officine l'applique bien. | `01-repos-a-clair/01-goto.png` vs `07-gestion-b/19-wait.png` ; mesure : h1 17px/600 ; `PartieView.tsx:64` ; DESIGN.md « Display … screenTitle — titre d'écran » | `screenTitle` (ou `text-heading` 22 px si un nom long doit tenir), avec `text-wrap: balance`. |
| 9 | P2 | coherence-DESIGN | La confirmation de suppression (action sans retour) utilise deux boutons secondaires identiques. « Supprimer » n'a pas le style `dangerButton` et « Annuler » n'est pas mis en avant. | `07-gestion-b/15-click.png` ; `Reglages.tsx:141-146` ; DESIGN.md « Le rouge plein (`dangerButton`) reste réservé aux confirmations d'actions sans retour » | `dangerButton` pour Supprimer, bouton sûr en primaire (`ConfirmDialog` `gardePrimaire`). |
| 10 | P2 | contenu | Si une semaine échoue au milieu d'un « +13 », les semaines déjà jouées restent enregistrées, mais le message dit seulement « Impossible de jouer la semaine. Réessaie. ». | `officine.ts:181-198` (boucle, `return fail` après des écritures déjà validées) ; non reproduit (le faux Supabase n'échoue pas) | Renvoyer le nombre de semaines jouées (« 6 semaines jouées sur 13, la 7e a échoué ») et invalider la requête même en cas d'échec. |
| 11 | P3 | visuel | « Supprimer la partie » et le « Supprimer » de confirmation devaient être rouges (`text-alert`) mais s'affichent en encre normale : `text-ink` de `secondaryButton` l'emporte. | `07-gestion-b/03-scroll.png`, `15-click.png` (texte noir) ; `Reglages.tsx:144,150` ; `src/lib/ui.ts:38` | Variante de bouton dédiée (ou `dangerButton`) plutôt qu'une classe de couleur ajoutée qui entre en conflit. |
| 12 | P3 | ux | L'en-tête n'offre aucun retour visible vers la liste des parties : il ne reste que le geste ou le bouton système, ou Plus → Officine. | `01-repos-a-clair/01-goto.png` ; `PartieView.tsx:63-68` | Lien discret « ‹ Parties » au-dessus du titre, comme les autres écrans de détail. |
| 13 | P3 | visuel | Les trois boutons de jeu passent sur deux lignes à 390 px : « +13 semaines » se retrouve seul en dessous, ce qui brouille la rangée d'actions. | `01-repos-a-clair/01-goto.png` ; `PartieView.tsx:70` (`flex-wrap`) | Grille de 3 colonnes à largeur égale, ou libellés courts sans abréviation (« 1 semaine », « 4 semaines », « 13 semaines » sous un intitulé « Jouer »). |
| 14 | P3 | ux | La boîte de confirmation de suppression arrive juste au-dessus de la barre du bas flottante : la carte est en partie masquée au moment de choisir. | `07-gestion-b/15-click.png` | Faire défiler la confirmation en vue (`scrollIntoView`) ou la passer en feuille. |
| 15 | P3 | contenu | Après 52 semaines, l'en-tête affiche « Année 2 · semaine 0 », ce qui laisse croire que rien n'a été joué. | `src/lib/officine/format.ts:33-35` ; partie B après 54 semaines : « Année 2 · semaine 2 » (`04-jouer-b/06-expect_text.png`) | Compter les semaines de 1 à 52 (`semaine % 52 + 1` pour la semaine à jouer) ou afficher « 52 semaines jouées ». |
| 16 | P3 | contenu | Une copie s'appelle « … (copie) », puis « … (copie) (copie) » si on la recopie. Le nom n'est pas modifiable (voir #2) et l'en-tête n'indique pas de quelle partie elle vient. | `07-gestion-b/12-expect_text.png` ; `Reglages.tsx:76` ; `parentId` présent dans `PartieResume` mais jamais affiché | Demander le nom à la copie ; ligne « Copie de X à la semaine N » dans l'en-tête. |
| 17 | P3 | a11y | Le titre du document reste « Kilio » sur la page d'une partie, ce qui la rend indiscernable dans l'historique et les onglets. | `mesures.mjs` : `title` = « Kilio » sur A, B et introuvable ; `page.tsx` sans `generateMetadata` | `document.title` = nom de la partie (côté client après chargement, ou metadata). |
| 18 | P3 | perf | Le squelette est en double (`loading.tsx` et `PartieView.tsx:49-57`), en `aria-hidden`, sans statut annoncé. Une partie introuvable reste en squelette le temps d'une nouvelle tentative (`retry: 1`). | `loading.tsx:3-10` ; `PartieView.tsx:49-57` ; `src/app/providers.tsx:36` | Un seul composant de squelette avec `role="status"` et « Chargement de la partie » ; `retry: false` quand l'erreur est « introuvable ». |

## Détail

**1. Retour arrière destructeur et muet.** Le bouton est placé entre « Créer une copie » et « Supprimer », sur le même style secondaire.
Il appelle directement `revenirSemaine(partie.id, semaine - 4)`. La fonction SQL supprime les lignes `officine_etats`, `officine_rapports` et
`officine_ecritures` au-delà de la semaine cible. Les mêmes semaines peuvent être rejouées (moteur déterministe), mais pas
les réglages ou les négociations faits entre-temps. Dans le parcours, l'utilisateur fait défiler l'onglet Réglages. Après le toucher, l'écran
(`05-wait.png`) est identique à celui d'avant : l'en-tête qui passe à « semaine 36 » est hors de vue. Il manque une confirmation (le motif
existe déjà pour la suppression, juste en dessous) et un retour visible. Le pas fixe de 4 semaines ne correspond pas non plus à la promesse de
PRODUCT.md (« revenir à une semaine passée ») : il faut 10 touchers pour revenir de la semaine 40 à la semaine 0.

**2. Renommage absent.** Aucun parcours ne permet de renommer, que ce soit depuis l'en-tête, l'onglet Réglages ou l'accueil (le scénario 09
échoue à chaque recherche de cible). La validation serveur (`nomValide` : vide refusé, 60 caractères au plus) n'a donc
pas pu être testée depuis l'interface (« renommage vide / très long » : non vérifiable).

**3-4. Jouer plusieurs semaines.** Le double clic est bien protégé : `05-double-clic` → une seule semaine jouée, puis +4 et non +8
(`08-reload.png` : semaine 5). En revanche, l'attente de 7 à 8 s sur +13 (latence artificielle de 400 ms par appel au faux
Supabase, donc plus courte en production mais toujours proportionnelle à 13 RPC séquentielles) n'est signalée que par l'opacité
60 % des boutons. Une fois le calcul fini, seul le chiffre de l'en-tête change : pas de résumé de ce qui s'est passé pendant le
trimestre. Le focus perdu oblige un utilisateur au clavier ou au lecteur d'écran à repartir du début de la page.

**5. Introuvable.** L'id invalide (`/officine/pas-un-id`) est bien filtré côté serveur (`estUuid`), sans erreur 500 ni exception console.
L'état affiché est le même que pour un uuid inexistant. Les deux sont propres visuellement, mais c'est une impasse : il ne reste que la barre du bas.

## Score impeccable

Audit technique : Accessibilité 2 · Performance 3 · Thème 3 (sombre correct, `02-repos-b-sombre/*`) · Responsive 3 · Intégrité 3 =
**14/20 (Bon)**. Critique (Nielsen, mode Operate) : visibilité de l'état 2, contrôle et liberté 1 (retour arrière sans
confirmation, pas de renommage), prévention des erreurs 2, cohérence 3, reconnaissance 3, flexibilité 2, minimalisme 3,
récupération après erreur 2, aide 3 (onglet Savoir), correspondance au monde réel 3 = **24/40**. Détecteur : 0 constat.

- **Solide :** le double clic est sans effet (une seule semaine jouée), la persistance est vérifiée au rechargement (semaine 14 conservée),
  la copie ouvre directement la nouvelle partie, la suppression est confirmée, revient à `/officine` et le retour
  arrière ne rouvre pas la partie supprimée (`20-back.png` → Plus). Les onglets font 67 × 44 px avec `aria-pressed` et un anneau de focus,
  les boutons de jeu 46 px de haut. Aucun débordement horizontal, et le mode sombre est correct.
- **Non vérifié :** renommage vide ou très long (aucune interface), échec réel d'une semaine au milieu d'un +13 (le faux Supabase ne
  sait pas échouer), état de chargement de la route (trop bref pour une capture), lecteur d'écran réel (seuls les rôles et le focus ont été
  contrôlés).
- **Bruit d'environnement écarté :** le badge « Hors ligne » et l'erreur 404 sur `/_vercel/speed-insights/script.js` qui apparaît à chaque chargement.
