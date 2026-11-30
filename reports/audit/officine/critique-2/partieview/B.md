# Critique impeccable n° 2, zone « partieview », Assessment B (détecteur + navigateur)

Zone : le cadre d'une partie `/officine/<id>` (en-tête, titre, boutons de jeu, région d'annonce, bascule d'onglets,
partie introuvable) et les actions de gestion qui le modifient (renommer, revenir en arrière, copier, supprimer,
rangées dans l'onglet Réglages).
Fichiers : `src/app/(app)/officine/[partieId]/PartieView.tsx`, `page.tsx`, `loading.tsx` ; section « Cette partie »
de `Reglages.tsx` (l. 210-295) ; `src/components/SegmentedControl.tsx`, `src/components/ErrorInline.tsx`.

Captures (hors dépôt) : `$CAPT=/tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/partieview/B`
(`parcours/<scénario>/NN-action.png`, `sonde/*.png`, `sonde/sonde.json`, `detect*.json`, scénarios dans `scenarios/`).

## 1. Détecteur `impeccable detect`

| Cible | Sortie | Règles déclenchées |
|---|---|---|
| `PartieView.tsx`, `page.tsx`, `loading.tsx` (source) | `[]`, exit 0 | aucune |
| `Reglages.tsx`, `SegmentedControl.tsx`, `ErrorInline.tsx` (source, contexte) | `[]`, exit 0 | aucune |
| URL `/officine/<A>` (page rendue, dans la pile isolée) | 3 avertissements, exit 2 | `overused-font` (Inter 80 % du texte), `cream-palette` (fond `rgb(247,245,236)`), `nested-cards` (« Card inside card (and 5 more) », `div.grid.grid-cols-2 > div.flex.flex-col`) |
| URL `/officine/<B>?onglet=reglages` | 2 avertissements, exit 2 | `overused-font` (97 %), `cream-palette` |

Lecture :
- `overused-font` et `cream-palette` : **faux positifs pour ce projet**. Inter + Sora et le fond crème sont des choix
  explicites de `DESIGN.md` (« Two-Voice Rule », palette de surfaces). Rien à corriger dans la zone.
- `nested-cards` : réel, mais il vise les tuiles de chiffres du Bord (carte « Semaine du… » qui contient des cartes
  `grid-cols-2`, visible dans `parcours/01-jouer-onglets-clair/10-wait.png`). C'est le contenu de `TableauDeBord`, pas le
  cadre : je le signale pour la zone « bord », hors de ma zone.
- Le source du cadre est propre pour le détecteur : 0 constat sur les 3 fichiers.
- Surimpression `detect.js` dans le navigateur (live-server) **non faite** : l'app ne tourne que dans l'espace réseau
  privé de `pile-isolee.sh`, sans navigateur visible ; j'ai utilisé le mode URL du détecteur dans la pile à la place.

## 2. Preuves navigateur et usage réel

Parcours joués (Playwright, 390×844, tactile, `parcours.mjs` puis une sonde maison `sonde.mjs`, faux Supabase remis à
zéro entre scénarios) :

| Scénario | Thème | Étapes | Résultat |
|---|---|---|---|
| 01 jouer + onglets (A) | clair | 5 onglets, reload sur Savoir, +1 semaine, attente 5,5 s, double tap +1, reload | toutes ok ; **désynchro URL/onglet** |
| 02 +4 semaines + renommer (B) | sombre | +4, capture pendant/après, Réglages, nom vide, nom de 66 car., Renommer, reload | ok (PATCH écrit) ; **reload rouvre Bord** |
| 03 revenir en arrière (B) | clair | cible 45 (invalide), 38, confirmation, retour | ok |
| 04 copie + suppression (A) | clair | copier, Réglages de la copie, Supprimer, confirmer, retour navigateur | ok (DELETE écrit) ; **« Partie introuvable » affiché après suppression** |
| 05 introuvable | clair | uuid inconnu, id invalide, `?onglet=nimporte` | message seul, sans sortie |
| 06 navigation retour | sombre | liste → partie → Compta → retour système, introuvable sombre | retour → `/officine` ok |
| sonde | clair + sombre | cibles tactiles, contrastes, ordre de focus, chronologies d'URL, suppression, +4, hors ligne, texte à 200 % | voir ci-dessous |

Mesures (sonde, `sonde/sonde.json`) :
- **Erreurs console / requêtes** : aucune erreur applicative. Seule erreur récurrente : `GET /_vercel/speed-insights/script.js` 404 + refus MIME,
  à chaque chargement (artefact de `next start` hors Vercel, ignoré).
- **Débordement horizontal** : aucun à 390 px (`scrollWidth = 390`), clair et sombre, sur toutes les étapes.
- **Cibles tactiles** : boutons de jeu 169/134/140 × 46 px ; segments d'onglet 67 × 44 px. Rien sous 44 px dans le cadre.
  Dans « Cette partie », le bouton de confirmation `dangerButton` (≈ 32 px visibles) porte une zone étendue `zoneTap44` (non mesurée par la sonde).
- **Contrastes** (calculés sur les couleurs rendues) : titre 15,8:1 (clair) / 16,5:1 (sombre) ; ligne méta 13 px 7,7:1 ;
  « Semaine suivante » 5,5:1 (clair) / 8,2:1 (sombre) ; secondaires 17:1 / 15:1 ; segments 14,3:1 / 12,9:1. Tout ≥ 4,5:1.
- **Focus clavier** : ordre logique Semaine suivante → +4 → +13 → Bord → Réglages → Labos → Compta → Savoir → barre du bas ;
  anneau visible (`box-shadow`) sur chaque arrêt, clair et sombre (`sonde/repos-focus-light.png`, `repos-focus-dark.png`).
- **Structure** : un seul `h1` (nom de la partie), `lang="fr"`, `<title>` = « Kilio » quelle que soit la partie.
- **Pendant le calcul** : les 3 boutons passent `aria-disabled="true"` et opacité 0,6 ; le contenu est `aria-busy` et atténué ;
  un double tap sur « Semaine suivante » ne joue qu'**une** semaine (semaine 1 → 2, `01-…/13-reload.png`). +4 semaines : 2,7 s.
- **Hors ligne** (réseau coupé côté navigateur, puis « Semaine suivante ») : toast `role="alert"` « Pas de connexion : rien n'a été
  enregistré… », annonce vidée, semaine inchangée. Bon comportement.
- **Chronologie après « Semaine suivante »** depuis `?onglet=compta` → Bord : t=0 « Calcul de la semaine… » ; t=1,25 s « Semaine
  jouée. » mais en-tête encore « semaine 0 » ; t=2,5 s en-tête « semaine 1 » **et l'adresse redevient `?onglet=compta`** alors que Bord est actif.
- **Chronologie de la suppression** : t=2,25 s, encore sur l'adresse de la partie, l'écran affiche « Partie introuvable. Réessayer »
  sans `h1` ; t=2,75 s la liste « Officine » arrive.
- **Texte agrandi à 200 %** (taille de police racine) : les boutons de jeu grandissent, le titre et la ligne méta ne bougent pas,
  la rangée d'onglets déborde de son cadre (`scrollWidth 334 > clientWidth 326`, « Savoir » coupé, `sonde/zoom200.png`).

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | **L'adresse et l'onglet affiché se désynchronisent après toute action serveur.** `setOnglet` écrit l'onglet par `history.replaceState` (PartieView.tsx:43-50), mais la revalidation qui suit une action serveur (jouer, renommer…) remet l'adresse de la dernière navigation Next. Observé : sur Bord après avoir joué, l'adresse redevient `?onglet=comprendre` / `?onglet=compta` ; sur Réglages après un renommage, l'adresse perd `?onglet=reglages`. Un rechargement (ou un partage de lien) rouvre alors un autre onglet que celui affiché, ce que PRODUCT.md promet justement d'éviter. | `parcours/01-jouer-onglets-clair/10-wait.png` (Bord, URL `?onglet=comprendre`) → `13-reload.png` (rouvre Savoir) ; `02-plus4-sombre-B/13-scroll.png` (Réglages) → `14-reload.png` (rouvre Bord) ; `sonde.json` `chronoJouer` | Passer par le routeur (`router.replace(url, { scroll: false })` ou `useSearchParams`) pour que Next connaisse l'onglet, ou relire `?onglet=` après chaque revalidation ; test e2e : jouer puis recharger sur un onglet ≠ Bord. |
| 2 | P1 | ux | **Partie introuvable = impasse.** L'écran montre seulement un encadré « Partie introuvable. » + « Réessayer » : pas de `h1`, pas de lien vers la liste des parties, `<title>` « Kilio ». « Réessayer » relance une requête vouée à échouer (et l'erreur arrive après 1,3 s à cause du `retry: 1`). | `parcours/05-introuvable/02-wait.png`, `04-wait.png`, `06-nav-retour-sombre/06-wait.png` ; `sonde.json` `introuvable` (`h1: 0`, `liens: []`) ; PartieView.tsx:103 (`ErrorInline niveau={2}` sans `titre`) | Distinguer « introuvable » d'une erreur réseau : `titre="Partie introuvable"` (h1), texte « Elle a peut-être été supprimée », bouton « Voir mes parties » vers `/officine` à la place de « Réessayer » ; `retry: false` pour ce cas. |
| 3 | P2 | bug-usage | **Après « Supprimer », l'écran affiche « Partie introuvable » avant (ou au lieu de) la liste.** `supprimer()` invalide le cache *avant* `router.push("/officine")` (Reglages.tsx:162-169) : la partie supprimée est relue, échoue, et l'encadré d'erreur s'affiche. Dans un des runs, il était encore à l'écran 2,3 s après le tap, avec l'adresse déjà sur `/officine`. | `parcours/04-copie-suppression/10-wait.png` ; `sonde.json` `chronoSuppr` (t=2,25 s) | Naviguer d'abord (`router.replace("/officine")`), puis `removeQueries` de la partie et invalider la liste ; ou ne pas invalider la clé de la partie supprimée. |
| 4 | P2 | ux | **« Semaine jouée. » / « 4 semaines jouées. » est annoncé avant que l'écran change.** `setAnnonce` passe au résultat (PartieView.tsx:86) avant `await invalidateQueries` (l. 88) : pendant ~1 s l'annonce dit « jouée » alors que l'en-tête affiche encore l'ancienne semaine et que le contenu n'est plus atténué (`enCours` déjà faux). La latence du faux Supabase allonge l'écart, mais l'ordre est dans le code. | `parcours/01-jouer-onglets-clair/09-expect_text.png` (« Semaine jouée. » + « semaine 0 ») ; `02-plus4-sombre-B/05-screenshot.png` (« 4 semaines jouées. » + « semaine 40 ») ; `sonde.json` `metaJusteApres` | Attendre `invalidateQueries` (ou `refetch`) avant `setEnCours(false)` et `setAnnonce(...)`. |
| 5 | P2 | coherence-DESIGN | **Aucun lien de retour vers la liste des parties.** L'en-tête n'a pas de `BackLink` (utilisé par 37 écrans de détail de l'app) ; la barre du bas mène à « Plus », pas à « Officine ». Revenir à la liste dépend du geste/bouton retour système (absent dans une PWA iOS plein écran). | `parcours/01-jouer-onglets-clair/01-goto.png` ; PartieView.tsx:108-113 ; `src/components/BackLink.tsx` | Ajouter `<BackLink href="/officine">Officine</BackLink>` au-dessus du `h1` (et dans l'état introuvable). |
| 6 | P2 | ux | **Renommer, revenir en arrière : succès silencieux.** Après « Renommer », le bouton se grise ; après « Revenir à la semaine 38 », la confirmation disparaît et le champ se remet à « 34 ». Aucun message à l'endroit où l'utilisateur regarde ; la preuve (titre, ligne méta) est en haut de page, hors écran. | `parcours/02-plus4-sombre-B/12-wait.png` ; `03-revenir-B-clair/08-wait.png` ; Reglages.tsx:142-149, 125-137 | Ligne `role="status"` sous chaque action (« Partie renommée. », « Revenu à la semaine 38 : 2 semaines effacées. ») ou toast. |
| 7 | P2 | contenu | **Nom tronqué sans prévenir.** `maxLength={60}` coupe la saisie (66 caractères → « …très long pour t »), sans compteur ni message ; le titre enregistré finit au milieu d'un mot. | `parcours/02-plus4-sombre-B/13-scroll.png` ; Reglages.tsx:216 | Compteur « 60 / 60 » ou aide « 60 caractères au plus » sous le champ. |
| 8 | P2 | a11y | **Texte agrandi : les onglets débordent et le titre ne grandit pas.** À taille de police racine 200 %, « Savoir » est coupé hors de la pilule ; titre et ligne méta restent à 28/13 px pendant que les boutons grossissent (mélange d'unités px/rem). | `sonde/zoom200.png` ; `sonde.json` `zoom200` | Rangée d'onglets défilante ou retour à la ligne quand elle ne tient pas ; tailles de texte en rem. (Simulation par `font-size` racine, pas par le réglage système iOS.) |
| 9 | P3 | coherence-DESIGN | **Contrôle segmenté à 5 options.** DESIGN.md : « Tout choix à 2-4 options passe par lui ». Ici 5 segments de 67 px en `text-small` (13 px), « Réglages » au ras du bord. | `parcours/01-jouer-onglets-clair/01-goto.png` ; PartieView.tsx:23-29, 130-140 | Soit amender DESIGN.md (sous-navigation à 5 sections), soit regrouper (ex. Labos dans Réglages). |
| 10 | P3 | visuel | **Rangée de boutons de jeu en 2 + 1** à 390 px : « +13 semaines » seul sur une deuxième ligne, alignement bancal sous le titre. | `parcours/01-jouer-onglets-clair/01-goto.png` | Grille à 3 colonnes égales, ou primaire pleine largeur puis +4 / +13 côte à côte. |
| 11 | P3 | visuel | **Bande vide permanente entre les boutons et les onglets** : la région `role="status"` réserve `min-h-5` + deux `gap-4`, soit ~50 px blancs au repos. | `parcours/01-jouer-onglets-clair/01-goto.png` vs `09-expect_text.png` | Réserver la hauteur sous les boutons sans `gap` supplémentaire (région en `absolute` ou placée dans la même ligne). |
| 12 | P3 | a11y | **`<title>` du document = « Kilio »** pour toute partie (et pour l'état introuvable) : l'onglet du navigateur et l'historique ne nomment pas la partie (WCAG 2.4.2). | `sonde.json` `repos-light.titre`, `introuvable.titre` | `document.title = \`${partie.nom} · Officine\`` une fois la partie chargée. |
| 13 | P3 | ux | **Confirmation de retour en arrière : l'action sûre n'est pas mise en avant.** « Annuler » est un bouton secondaire plein de 44 px, l'action irréversible un `dangerButton` compact ; c'est conforme, mais le champ invalide (45 > 39) n'a ni `aria-invalid` ni style d'erreur, seulement l'aide « Choisissez un nombre… ». | `parcours/03-revenir-B-clair/03-fill.png`, `06-screenshot.png` ; Reglages.tsx:231-245 | `aria-invalid` + `aria-describedby` vers l'aide quand la saisie est hors bornes. |
| 14 | P3 | perf | **Copie : écran squelette seul pendant plus de 2 s**, sans indication que la copie a été créée ni où l'on arrive ; on atterrit sur Bord même si l'on venait de Réglages. | `parcours/04-copie-suppression/04-wait.png`, `05-click.png` | Message « Copie créée » (toast) ; garder `?onglet=` dans le `router.push` de la copie. |

## 4. Étapes sautées ou échouées

- **« +13 semaines » non rejoué** (consigne : calcul très long avec la latence du faux Supabase). Son état pendant le calcul est
  couvert par +4 (même code, PartieView.tsx:76-92).
- **Surimpression `detect.js` dans le navigateur** non faite (pas de navigateur visible, app dans un espace réseau privé) :
  remplacée par `impeccable detect` sur URL dans la pile isolée.
- **Lecteur d'écran réel** non testé : seuls les rôles et attributs (`role="status"`, `aria-busy`, `aria-pressed`, `aria-disabled`) ont été vérifiés dans le DOM.
- **Zoom système iOS / Dynamic Type** non testé : simulé par la taille de police racine (constat 8).
- Le retour système depuis `/officine` mène à `/plus` : comportement voulu (`BackNavigationHandler` → parent logique), pas un constat.
- Aucune étape en échec dans les 6 scénarios (59 étapes) ; les « anomalies » relevées par le script sont toutes le 404 speed-insights.

## 5. Ce qui est solide

- Protection contre le double tap et l'action concurrente : `aria-disabled` + garde `if (enCours) return`, une seule semaine jouée sur double tap ; le focus reste sur le bouton.
- Région d'annonce permanente visible et lue (« Calcul de 4 semaines… » → « 4 semaines jouées. »), contenu `aria-busy` et atténué pendant le calcul.
- Erreur réseau à l'action bien gérée (toast `role="alert"`, rien d'enregistré, état inchangé).
- Cibles ≥ 44 px, contrastes ≥ 5,5:1 en clair et en sombre, focus visible et ordonné, aucun débordement à 390 px.
- Onglet lu depuis l'adresse au chargement (`?onglet=compta` ouvre Compta ; `?onglet=nimporte` retombe sur Bord sans erreur).
- Confirmations des actions irréversibles explicites et chiffrées (« efface définitivement 2 semaines jouées : leurs rapports, leurs écritures… »).
- Détecteur : 0 constat sur le source de la zone.

## 6. Non vérifié (et pourquoi)

- +13 semaines de bout en bout (durée, consigne).
- Rendu sur appareil réel (Safari iOS, PWA plein écran, encoche) : uniquement Chromium headless émulé.
- Comportement avec la vraie latence Supabase : l'écart du constat 4 et la durée du constat 14 sont amplifiés par les 400 ms artificielles ; l'ordre des opérations reste fautif dans le code.
- Conflit « La partie a avancé entre-temps » (deux onglets qui jouent en même temps) : non reproduit.
