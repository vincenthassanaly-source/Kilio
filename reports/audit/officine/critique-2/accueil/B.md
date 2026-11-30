# Critique impeccable n° 2, officine, zone « accueil » : Assessment B

Détecteur déterministe, preuves navigateur et usage réel. Zone : `/officine` (liste des parties, états chargement / vide / erreur) et feuille « Nouvelle partie » (nom, type, graine).
Fichiers : `src/app/(app)/officine/page.tsx`, `loading.tsx`, `OfficineAccueil.tsx` (+ `src/lib/ui.ts`, `src/app/actions/officine.ts` pour la validation serveur).
Mobile 390 × 844 (et 320 × 640, et 390 × 500 pour simuler le clavier ouvert), clair et sombre, pile isolée `e2e/pile-isolee.sh`.

`$CAPT` = `/tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/accueil/B` (le dossier était vide au départ : aucune capture d'une tentative précédente n'a été réutilisée).

## 1. Détecteur `impeccable detect`

| Cible | Résultat | Code |
|---|---|---|
| `src/app/(app)/officine/page.tsx`, `loading.tsx`, `OfficineAccueil.tsx` | `[]` | 0 |
| `src/components/Modal.tsx`, `src/lib/ui.ts` (feuille et classes utilisées) | `[]` | 0 |

0 constat, aucune règle déclenchée, donc aucun faux positif à écarter. Le détecteur lit le balisage statique : il ne voit pas
les classes partagées (`card`, `addCard`, `primaryButton` dans `ui.ts`), les états à l'exécution (en attente, erreur, sombre),
ni les contrôles natifs. Tous les constats ci-dessous viennent donc du navigateur et de la lecture du code.
L'overlay `detect.js` injecté dans la page n'a pas été lancé (voir § 5).

## 2. Parcours joués (`parcours.mjs`, une pile neuve par parcours)

Scénarios : `$CAPT/scenarios/*.json` ; planches et captures : `$CAPT/run-<scénario>/`.

| # | Parcours | Thème | Étapes | Résultat |
|---|---|---|---|---|
| 01 | Liste (2 parties), ouvrir la partie B, retour | clair | 6 | ok |
| 02 | idem | sombre | 6 | ok |
| 03 | Créer « Test centre commercial », Centre commercial, graine 42 → arrivée sur la partie → retour liste → rechargement | clair | 13 | ok, la partie est persistée et listée après rechargement |
| 04 | Ouvrir la feuille, saisir un nom, Échap | sombre | 7 | ok, la feuille se ferme et le focus revient sur « Ajouter une partie » |
| 05 | Cas limites : nom vide, espaces seuls, nom de plus de 60 caractères, graine « abc-12.5e3 », graine 99999999999, double tap sur le bouton | clair | 15 | ok fonctionnellement (constats 4, 9, 13) |
| 06 | Ouvrir la feuille, retour système | clair | 6 | ok, la feuille se ferme, on reste sur la liste |
| 07 | Supprimer A et B (Réglages) → état vide | clair | 10 | ok |
| 08 | idem | sombre | 10 | ok |

Mesures complémentaires (`$CAPT/mesures/`, script `scratchpad/scripts/mesures.mjs`) : captures à 250 / 600 ms de chargement,
parcours au clavier (Tab) sur la liste et dans la feuille, focus des boutons radio, hauteur 500 px, largeur 320 px, contrastes calculés,
échec simulé de l'action de lecture (POST `/officine` renvoyé en 500). Arbre d'accessibilité : `scratchpad/scripts/aria.mjs`.

### Relevés

- **Erreurs console / exceptions** : aucune venant de l'app. Seul bruit : `GET /_vercel/speed-insights/script.js` en 404 (+ MIME refusé), à chaque chargement : artefact de l'exécution hors Vercel, à ignorer.
- **Requêtes en échec** : 07/08 étape 5, `POST /officine/…0001?onglet=reglages` interrompu : c'est mon `goto` qui coupe la navigation lancée après la suppression (artefact du scénario, la suppression a bien eu lieu, cf. état vide).
- **Débordement horizontal** : aucun, à 390 px et à 320 px (`scrollWidth` = largeur de la fenêtre).
- **Double tap sur « Reprendre cette officine »** : une seule partie créée (`05-limites/15-wait.png`). Le verrou `enCours` fonctionne.
- **Zones tactiles** : « Ajouter une partie » 358 × 93, cartes de partie 358 × 100, « Fermer » 44 × 44, champs 356 × 46, cartes de type 356 × 76 (le `<label>` entier est cliquable), bouton principal 356 × 44. Rien sous 44 px, sauf la pastille radio native (13 × 13), qui n'est pas la cible réelle puisque toute la carte l'est.
- **Contrastes (calculés)** : sous-titre de « Ajouter une partie » 12 px : 5,41:1 (clair) / 5,65:1 (sombre) ; métadonnées d'une partie : 8,26:1 / 7,05:1 ; nom de partie : 16,98:1 / 15,12:1. Tout passe AA. Bouton principal désactivé (état par défaut de la feuille) : ≈ 2,6:1 estimé (blanc sur vert Kcal à 60 % d'opacité) ; un bouton désactivé est exempté par les WCAG, mais voir le constat 8.
- **Focus** : piège de focus correct dans la feuille (Fermer → Nom → groupe radio → Graine → Fermer), focus initial sur le dialogue, retour du focus au déclencheur après Échap. Cartes de partie : contour natif du navigateur (`outline: auto 1px`), pas l'anneau Kcal (constat 6).
- **Arbre d'accessibilité** : `dialog "Nouvelle partie"`, `group "Type d'officine"`, `textbox "Nom de la partie"`, liens de partie au nom complet et lisible. Défauts : constats 11 et 12.

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | visuel / a11y | **En sombre, les boutons radio non cochés sont des disques blancs pleins**, plus voyants que le radio coché (point turquoise sur fond sombre). Au premier regard, on croit que les trois autres types sont sélectionnés. Cause : aucune déclaration `color-scheme` dans l'app (grep vide dans `src/`), donc les contrôles natifs restent en rendu clair. | `$CAPT/zoom-radios-sombre.png`, `run-04-creation-sombre/04-creation-sombre/05-scroll.png`, `mesures/dark-feuille-320.png` | Déclarer `color-scheme: light` / `dark` sur `:root` selon le thème (corrige tous les contrôles natifs de l'app), ou dessiner un radio personnalisé. |
| 2 | P2 | ux / visuel | **La carte de type choisie ne se distingue que par un radio de 13 px** : ni bordure, ni fond, ni coche. Sur quatre cartes identiques de 76 px, on voit mal la sélection, surtout en sombre (constat 1). | `run-03-creation-clair/03-creation-clair/07-fill.png` (Centre commercial coché), `mesures/light-radio-focus-clavier.png` | `has-[:checked]:border-kcal` + fond `kcal-soft` (ou bordure de l'accent officine, déjà autorisé par DESIGN.md pour le choix du type) sur le `<label>`. |
| 3 | P2 | contenu / ux | **Les sous-libellés des types n'aident pas à choisir** : « Centre commercial / Centre commercial » est redondant ; « Petite ville / péri-urbaine / Gros bourg » est un terme technique (zonage CGP) qui contredit le libellé ; rien ne dit ce qui change d'un type à l'autre (chiffre d'affaires, concurrence, clientèle). Pour un outil d'apprentissage, c'est le choix le plus structurant de la partie. | `03-wait.png` ; `OfficineAccueil.tsx:74` (`t.zoneCgp`) ; arbre a11y : `radio "Centre commercial Centre commercial"` | Remplacer `zoneCgp` par une ligne d'effet (« Patientèle âgée, peu de concurrence… », « Gros volume, marges serrées… »), et garder le zonage en détail. |
| 4 | P2 | bug-usage / contenu | **Graine trop grande : message faux et mal placé.** Le champ accepte 11 chiffres ou plus (`inputMode="numeric"`, pas de `maxLength`) ; le serveur refuse au-delà de 2³¹−1 avec « La graine doit être un entier positif. », alors que la valeur est positive. Le message arrive en toast flottant posé **sur le libellé « Graine du hasard »**, sans lien avec le champ (`aria-invalid` absent). | `run-05-limites/05-limites/10-screenshot.png` ; `OfficineAccueil.tsx:84` ; `actions/officine.ts:127` | `maxLength={10}` + contrôle côté client avant envoi ; message « Graine entre 0 et 2 147 483 647 » affiché sous le champ (`errorText`, `aria-describedby`). |
| 5 | P2 | contenu / a11y | **Échec de chargement de la liste : message brut en anglais**, « An unexpected response was received from the server. ». `lireResultat` ne traduit que les échecs `ActionResult` ; une erreur de transport (500, version déployée différente) remonte telle quelle dans `ErrorInline`. | `mesures/erreur-liste.png` (POST simulé en 500) ; `OfficineAccueil.tsx:120`, `src/lib/films/lire.ts` | Envelopper `listerParties()` d'un `catch` qui renvoie le message français (« Impossible de charger les parties. Réessaie. »), ou normaliser dans `lireResultat`. |
| 6 | P2 | coherence-DESIGN / a11y | **Les cartes de partie n'ont ni l'anneau de focus Kcal, ni d'état pressé.** Elles utilisent `card` (conteneur), pas une classe de ligne : au clavier, c'est le contour natif noir (clair) ou blanc (sombre), contrairement à DESIGN.md (« Focus : même anneau focus-visible que les boutons ») ; au tap, aucun retour (`active:scale`) alors que « Ajouter une partie » juste au-dessus en a un. | `mesures/light-focus-carte-partie.png`, `mesures/dark-focus-carte-partie.png` vs `mesures/dark-focus-ajouter.png` (anneau vert) ; `OfficineAccueil.tsx:127` | Utiliser `cardTight` (ou ajouter `focusRing` + `active:scale-[0.985]`), avec le rayon `rounded-row` des lignes de liste. |
| 7 | P2 | coherence-DESIGN / visuel | **« Ajouter une partie » est la seule carte d'ajout de l'app sans pastille « + »** (`addCardIcon` utilisé par les 10 autres `addCard`). Résultat : en clair comme en sombre, elle a exactement le même aspect que les cartes de partie en dessous, et l'action ne se distingue pas du contenu. | `run-01-liste-clair/01-liste-clair/01-goto.png`, `run-02-liste-sombre/02-liste-sombre/01-goto.png` ; `OfficineAccueil.tsx:107` ; `grep addCardIcon` : 11 fichiers, tous sauf l'officine | Ajouter `<span className={addCardIcon}><PlusIcon /></span>` comme les autres modules. |
| 8 | P2 | ux | **Aucun retour pendant la création** (400 ms et plus) : le bouton passe à 60 % d'opacité et garde « Reprendre cette officine », soit exactement l'aspect qu'il a quand il est désactivé faute de nom. Pas de libellé « Création… », pas de `aria-busy`. Rien n'explique non plus pourquoi le bouton est désactivé à l'ouverture (nom requis, sans astérisque ni aide). | `run-03-creation-clair/03-creation-clair/08-click.png` vs `03-wait.png` (identiques) ; relevé a11y « pendant : ['Reprendre cette officine', true, null] » | Libellé « Création… » + `aria-busy` pendant `enCours` ; laisser le bouton actif et afficher « Donne un nom à la partie » sous le champ au premier envoi vide. |
| 9 | P3 | ux | **Nom tronqué en silence à 60 caractères**, au milieu d'un mot (« … Saint-Honoré prolongé »), sans compteur ni avertissement. | `run-05-limites/05-limites/15-wait.png`, `13-wait.png` ; `OfficineAccueil.tsx:64` | Compteur « n/60 » sous le champ à partir de 50 caractères. |
| 10 | P3 | contenu / coherence-DESIGN | **Quatre vocabulaires pour une seule action** : « Ajouter une partie » (carte), « Nouvelle partie » (titre de feuille), « Reprendre cette officine » (bouton), « Créez-en une » (état vide). Le bouton « Reprendre cette officine » ne correspond à aucun verbe de la charte (Ajouter / Enregistrer…) et sort l'utilisateur du « partie » de la carte. | `03-wait.png`, `run-07-vide/07-vide/10-wait.png` ; `OfficineAccueil.tsx:89,107,122` | Un seul verbe : « Créer la partie » ou « Ajouter la partie » sur le bouton, et « Ajoutez-en une » dans l'état vide (ou garder « Reprendre » partout, mais délibérément). |
| 11 | P3 | a11y | **L'aide de la graine n'est pas liée au champ** (`aria-describedby` absent) : un lecteur d'écran annonce « Graine du hasard (facultatif) » sans dire à quoi elle sert. | mesures : `graine.describedby: null` ; `OfficineAccueil.tsx:84-85` | `id` sur le `<p>` et `aria-describedby` sur l'input. |
| 12 | P3 | a11y / contenu | **Nom accessible des types bégayé** : « Centre commercial Centre commercial » (libellé + sous-libellé dans le `<label>`). Conséquence directe du constat 3. | arbre a11y (`aria.mjs`) | Résolu avec le constat 3 ; sinon `aria-describedby` pour la ligne secondaire. |
| 13 | P3 | ux | **Échap, retour ou fond referment la feuille et jettent la saisie**, sans confirmation ni conservation : l'état (`nom`, `typologie`, `graine`) vit dans `NouvellePartie`, qui est démonté à la fermeture. La perte est faible (trois champs). Fermeture observée, perte déduite du code (pas de réouverture testée). | `run-04-creation-sombre/04-creation-sombre/06-press.png` → `07-wait.png` ; `OfficineAccueil.tsx:23-26,139` | Garder l'état du formulaire dans `OfficineAccueil` pendant la session (réouverture pré-remplie). |
| 14 | P3 | perf / visuel | **Squelettes de taille différente du contenu** : 84 px (`rounded-row`) pour des cartes réelles de 100 px (`rounded-card`), et dans `loading.tsx` 70 px pour une carte d'ajout qui en fait 93. Décalage d'environ 16 px par carte à l'arrivée des données. | `mesures/light-chargement-600ms.png` vs `01-goto.png` ; `OfficineAccueil.tsx:116-117`, `loading.tsx:9-11` | `h-[100px] rounded-card` et `h-[93px]`. |
| 15 | P3 | ux / contenu | **État vide pauvre et mal ordonné** : l'appel à l'action est *au-dessus* d'un message qui dit « Créez-en une », sans flèche ni bouton dans l'état vide ; le message ne dit rien de ce qu'est une partie (durée, ce qu'on y apprend, les 4 types). Premier écran de l'utilisateur neuf. | `run-07-vide/07-vide/10-wait.png`, `run-08-vide-sombre/08-vide-sombre/10-wait.png` | Remplacer, quand la liste est vide, la carte + le texte par un seul bloc d'accueil (2 lignes de contexte + bouton « Ajouter une partie »). |
| 16 | P3 | contenu | « Année 1 · semaine 0 » pour une partie jamais jouée : « semaine 0 » est un terme de moteur, pas d'utilisateur. | `01-goto.png` (Pharmacie du Marché) | « Pas encore commencée » quand `semaine === 0`. |
| 17 | P3 | coherence-DESIGN | DESIGN.md : « Tout choix à 2-4 options passe par `<SegmentedControl>` ». Le type d'officine (4 options) est en cartes radio. L'écart est défendable (libellés longs avec sous-ligne, impossibles en segments à 390 px), mais il n'est pas documenté comme exception. | `03-wait.png` ; DESIGN.md l. 258 | Documenter l'exception « cartes radio pour un choix à description » dans DESIGN.md, avec l'état sélectionné du constat 2. |

## 4. Ce qui est solide

- Création de bout en bout fiable : persistance vérifiée après rechargement, double tap sans doublon, navigation vers la nouvelle partie qui n'est pas annulée par la fermeture de la feuille (`popstate` + repli).
- Feuille accessible : `dialog` nommé, `aria-modal`, piège de focus, Échap et retour système qui ferment, focus rendu au déclencheur, bouton Fermer de 44 × 44.
- Champ graine qui filtre les non-chiffres à la saisie (« abc-12.5e3 » → « 1253 ») ; nom limité côté client et revalidé côté serveur.
- Pas de débordement à 320 px, la feuille défile correctement avec une hauteur de 500 px (bouton atteignable) ; contrastes de texte AA partout, en clair comme en sombre.
- Détecteur propre (0 anti-pattern).

## 5. Étapes sautées, échouées ou non vérifiables

- **Overlay `detect.js` dans la page (live-server)** : pas lancé. La pile isolée tourne dans un espace réseau privé (`unshare -n`) inaccessible depuis l'extérieur, et le brief demande `parcours.mjs` plutôt qu'un onglet piloté. Le scan CLI a bien été fait ; l'overlay n'aurait pas lu davantage que les classes rendues déjà mesurées ici.
- **Ordre de la liste** : une partie créée apparaît en dernier (`03-creation-clair/13-expect_text.png`). Le tri est `updated_at desc`, et les fixtures ont un `updated_at` en 2027, postérieur à « maintenant » : c'est un artefact des données de test, pas un constat. Non vérifié avec des dates réalistes.
- **Clavier virtuel réel iOS / Android** : simulé par une fenêtre de 500 px de haut ; le comportement de `visualViewport` sur un vrai téléphone n'est pas vérifié.
- **Hors ligne réel** (création ou liste sans réseau) : non testé ; le badge « Hors ligne » est un artefact de l'environnement.
- **Lecteur d'écran réel** : seul l'arbre d'accessibilité de Chromium a été lu, pas VoiceOver / TalkBack.
- **Échec de `creerPartie` côté transport** : le toast d'erreur métier a été vu (graine), pas le cas d'une erreur 500 pendant la création.
- Écran de la partie après création (`09-wait.png`, squelette sans titre) : hors zone, laissé à la zone concernée.
