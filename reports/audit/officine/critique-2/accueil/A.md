# Critique impeccable n° 2, officine, zone « accueil » : Assessment A (revue de design)

Périmètre : `/officine` (liste des parties, états vide / chargement), feuille « Nouvelle partie » (nom, type d'officine, graine, validation) et arrivée sur la partie créée.
Mode « Operate », mobile 390 px, clair et sombre. Agent A isolé : je n'ai lu ni l'ancien audit, ni les constats, ni le fichier de l'agent B.

Sources lues : `src/app/(app)/officine/page.tsx`, `loading.tsx`, `OfficineAccueil.tsx`, `src/app/actions/officine.ts` (`listerParties`, `creerPartie`), `src/lib/officine/scenarios/typologies.ts`, `src/lib/officine/format.ts`, `src/lib/ui.ts`, `src/components/Modal.tsx`, `src/lib/actions/runAction.ts`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md` (Vocabulaire des actions).

Captures (hors dépôt) : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/accueil/A`. Six scénarios (`$CAPT/scenarios/*.json`), chacun dans sa propre pile isolée :
- `creation-clair` et `creation-sombre` : liste, ouverture de la feuille, tap sur le bouton désactivé, saisie, choix « Centre commercial », graine 42, validation, arrivée, retour à la liste ;
- `limites` : nom fait d'espaces, nom de 77 caractères, graine 99999999999, Échap puis réouverture ;
- `vide` et `vide-sombre` : suppression des deux parties de test, puis état vide ;
- `clavier` : Tab et flèches dans la feuille, retour arrière.

Les chemins de capture ci-dessous sont relatifs à `$CAPT`.

---

## 1. Verdict de spécificité du design

**Plutôt générique.** L'accueil est le gabarit Kilio standard (titre d'écran, carte d'ajout, liste de cartes, état vide en pointillés) avec un autre texte. Il reste propre et cohérent avec le reste de l'app, mais rien dans la composition ne dit « simulation de gestion d'une officine ».
- Une carte de partie (`creation-clair/.../14-wait.png`) montre le nom, le type, « Année 1 · semaine N » et une date. Elle ne dit rien de l'état économique de la partie : trésorerie, résultat, alerte. C'est pourtant la seule information qui distingue « une partie de jeu de gestion » d'« une note » ou d'« une liste ».
- La feuille de création est un formulaire neutre. Le seul moment où le produit pourrait enseigner quelque chose (le choix du type d'officine) n'affiche aucune donnée, alors que `TYPOLOGIES` contient le CA moyen CGP, la part des officines, les frais de personnel et le multiplicateur de loyer (`typologies.ts:27-64`).
- La teinte `--accent-officine` n'apparaît qu'en point de radio. Cette retenue est conforme à DESIGN.md:164.

Une autre app Kilio pourrait reprendre l'écran tel quel en changeant les libellés. Ce n'est pas grave pour un outil personnel, mais l'écran perd une occasion pédagogique qui fait partie de la promesse du module (PRODUCT.md:45 : « comprendre les mécanismes économiques réels »).

## 2. Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | Squelettes au chargement. Le bouton reste verrouillé pendant la création (`OfficineAccueil.tsx:30-38`) et la navigation vers la partie confirme le succès (`creation-clair/.../12-screenshot.png`). En revanche, le bouton en cours se contente de pâlir (opacité 60 %) sans changer de libellé (`10-click.png`) : rien ne distingue « désactivé » de « en cours ». |
| 2 | Correspondance avec le monde réel | 2 | « Reprendre cette officine » se lit comme « reprendre (continuer) la partie ». Les sous-libellés CGP sont soit tautologiques (« Centre commercial / Centre commercial »), soit contradictoires (« Petite ville / péri-urbaine » → « Gros bourg », alors que « bourg » désigne déjà l'option rurale). |
| 3 | Contrôle et liberté | 3 | Bouton Fermer de 44 px, Échap, retour arrière matériel qui ferme la feuille (`clavier/.../13-wait.png`). La saisie est en revanche perdue à la fermeture (`limites/.../16-screenshot.png`). |
| 4 | Cohérence et standards | 2 | Le texte passe du vouvoiement au tutoiement dans le même parcours. La carte d'ajout n'a pas le « + » des autres modules. Les verbes s'écartent de la charte GLOSSARY. En sombre, les radios restent natives et claires. L'anneau de focus des radios est natif (noir) au lieu du vert Kcal. |
| 5 | Prévention des erreurs | 3 | Bouton désactivé tant que le nom est vide ou fait d'espaces (`limites/.../05-screenshot.png`), `maxLength` 60, chiffres seuls dans la graine, verrou anti double tap. Aucune borne en revanche sur la graine (pas de `maxLength`), si bien qu'une valeur trop grande ne se découvre qu'au serveur. |
| 6 | Reconnaissance plutôt que rappel | 3 | Tout est visible et le type est présélectionné. En revanche, rien n'aide à choisir le type (voir 2). |
| 7 | Flexibilité et efficacité | 2 | La graine est un vrai accélérateur pour les experts (rejouer à l'identique). Il manque le raccourci « nouvelle partie comme celle-ci » depuis la liste. Le tri n'est pas expliqué. |
| 8 | Esthétique et minimalisme | 3 | Écran calme et aéré. La carte d'ajout et les cartes de partie ont exactement le même poids, et la graine est montrée d'emblée à un premier joueur. |
| 9 | Diagnostic et récupération des erreurs | 2 | Graine trop grande : le toast dit « La graine doit être un entier positif. » alors que la valeur est positive. Le toast recouvre aussi le libellé du champ fautif (`limites/.../11-screenshot.png`). La saisie, elle, est conservée. |
| 10 | Aide et documentation | 2 | Bonne phrase d'aide sous la graine (`:85`). Aucune aide sur les types d'officine. L'état vide ne dit pas ce qu'on va apprendre ni comment se joue une partie. |
| | **Total** | **25 / 40** | Correct, sans plus : il y a des frictions de cohérence et de contenu, mais rien de bloquant. |

## 3. Charge cognitive

Checklist (8 items) : **2 échecs, donc une charge modérée.**
- ❌ **Hiérarchie visuelle** : sur la liste, l'action « Ajouter une partie » et les parties existantes ont la même forme, le même fond, la même ombre et la même taille de titre (`creation-clair/.../01-goto.png`). Rien n'indique au premier coup d'œil que c'est une action, et non la première partie.
- ❌ **Divulgation progressive** : la « Graine du hasard » (concept d'expert, utile pour comparer deux stratégies) a le même rang que le nom et le type dans la feuille (`03-wait.png`). Pour un premier joueur, c'est un champ de plus à comprendre avant de jouer.
- ✅ Focus unique, regroupement (fieldset et cartes de radio), ≤ 4 options par décision, aucune mémoire de travail inter-écrans, une décision à la fois.

Décisions à plus de 4 options : **aucune**. Le choix du type compte exactement 4 options. La liste des parties est une navigation, pas une décision.

## 4. Parcours émotionnel

1. **Entrée sur /officine** : calme, familier. Mais pas d'envie : les cartes ne donnent aucun signe de vie des parties (pas de chiffre, pas de tendance).
2. **Ouverture de la feuille** : trois champs, le moment est rassurant et court.
3. **Choix du type (moment à enjeu)** : c'est le creux du parcours. Ce choix conditionne toute la partie et ne se modifie pas ensuite (seuls le renommage, le fork et la suppression existent dans Réglages). Il se fait pourtant à l'aveugle, sur quatre étiquettes dont les sous-titres répètent ou contredisent le titre. Aucune donnée ne rassure (« CA moyen 3,9 M€, loyer plus cher ») et aucune ne permet un choix délibéré.
4. **Graine** : légère hésitation (« dois-je remplir ? »). Le placeholder « Aléatoire » rassure.
5. **Validation « Reprendre cette officine »** : le verbe surprend, car on ne reprend rien, on crée.
6. **Arrivée** (`12-screenshot.png`) : c'est le pic. Titre au nom choisi, phrase d'accueil « Votre officine à la reprise… », chiffres de la reprise. La fin est bonne (règle pic-fin respectée), et c'est elle qui donne son sens au verbe « Reprendre », après coup seulement.

## 5. Forces

1. **Création sûre** : bouton verrouillé jusqu'à la navigation, avec un commentaire qui explique le doublon évité (`OfficineAccueil.tsx:34`), et une gestion fine du `history.back()` de la feuille avant le `router.push` (`:42-54`). Le parcours nominal aboutit du premier coup en clair comme en sombre, sans écran intermédiaire.
2. **Feuille de création réduite à l'essentiel** : 3 champs, type présélectionné, cartes de radio entièrement tapables (label englobant, cibles d'environ 75 px de haut), bouton primaire dans la zone du pouce en bas de feuille.
3. **Pédagogie de la graine** : la phrase « Deux parties avec la même graine et les mêmes choix donnent exactement les mêmes résultats » (`:85`) explique un concept technique en une ligne, dans la langue du joueur.

## 6. Problèmes prioritaires

1. **Choix du type d'officine sans information, avec des sous-libellés trompeurs** (P1, contenu). Les sous-titres affichent `zoneCgp` (`OfficineAccueil.tsx:74`). Ils sont tautologiques pour trois types (« Zone urbaine », « Zone rurale », « Centre commercial ») et contradictoires pour le quatrième : « Petite ville / péri-urbaine » → « Gros bourg » (`typologies.ts:49`), alors que « bourg » figure déjà dans « Rurale / bourg ». Les vraies données (CA moyen, frais de personnel, loyer relatif) existent à côté et restent invisibles, alors que c'est la seule décision irréversible du parcours et le cœur pédagogique du module.
2. **Radios illisibles en thème sombre** (P1, visuel / a11y). Les radios non cochées apparaissent comme des disques blancs pleins, plus voyants que la radio cochée (petit anneau teal) : l'état « non choisi » paraît plus actif que l'état choisi (`zoom-radios-sombre.png`, `creation-sombre/.../09-screenshot.png`). Cause : aucun `color-scheme: dark` n'est déclaré (aucune occurrence dans `globals.css` ni dans `layout.tsx`), donc le contrôle natif reste en rendu clair. Par ailleurs, la carte sélectionnée n'a aucun état visuel propre (ni bordure ni fond) dans les deux thèmes (`09-screenshot.png`) : seul un point de 13 px porte la sélection.
3. **Verbes et ton incohérents dans un parcours de 3 écrans** (P2, contenu / cohérence). L'entrée dit « Ajouter une partie », le titre « Nouvelle partie », le bouton « Reprendre cette officine » (`:89`) et l'état vide « Créez-en une » (`:122`). La charte GLOSSARY:90-91 veut « Ajouter » pour valider une création et proscrit « Créer ». Le sous-titre et l'état vide vouvoient (« Reprenez », « Créez-en »), alors que les messages serveur du même flux tutoient (« Donne un nom à la partie », « Choisis un type d'officine », « Réessaie », `officine.ts:122-123`). Le reste de l'app tutoie (ex. Opinions : « Ajoute le premier ci-dessus »).
4. **Carte d'ajout indiscernable des parties** (P2, ux / cohérence). Elle n'a pas la pastille `addCardIcon` + `PlusIcon` que portent toutes les autres cartes d'ajout de l'app (Listes, Tags, Opinions, Collection, Carnet…), alors qu'ici `OfficineAccueil.tsx:107-112` n'a que du texte. Elle a donc le même rendu qu'une partie (`01-goto.png`), et les cartes de partie n'ont ni chevron ni retour au tap (voir 5).
5. **Erreur de graine fausse et mal placée** (P2, contenu / a11y). 99999999999 renvoie « La graine doit être un entier positif. » (`officine.ts:127`, qui teste aussi `< 2^31`). Le toast se pose sur le libellé « Graine du hasard » et le masque (`limites/.../11-screenshot.png`). Le champ n'a pas de `maxLength` (`OfficineAccueil.tsx:84`).

## 7. Alertes par persona

**Jordan (premier contact)**
- « Reprendre cette officine » sur un écran qui liste des parties : risque de croire qu'on va rouvrir une partie existante.
- Choix du type à l'aveugle, avec des sous-titres qui n'expliquent rien.
- L'état vide (`vide/.../11-screenshot.png`) répète la carte d'ajout au lieu d'expliquer ce qu'est une partie : semaines, reprise le 4 janvier 2027, ce qu'on apprend.
- « Année 1 · semaine 0 » pour une partie neuve (`format.ts:33`) se lit comme un compteur à zéro un peu technique. La partie elle-même dit mieux : « Aucune semaine n'a encore été jouée ».

**Sam (accessibilité)**
- Le focus clavier sur la radio est un anneau natif noir (`clavier/.../09-press.png`), pas l'anneau vert Kcal décalé de DESIGN.md:232.
- En sombre, l'état coché ou non se lit mal (P1 ci-dessus).
- Le toast d'erreur est annoncé (`role="alert"` via `runAction`), mais il n'est pas relié au champ et recouvre son libellé.

**Casey (mobile, interrompu)**
- Bouton de validation en bas de feuille, dans la zone du pouce : bien.
- Fermer la feuille (Échap, retour, tap hors feuille) efface le nom saisi (`limites/.../16-screenshot.png`). C'est mineur, avec trois champs seulement.
- La feuille occupe 85 dvh et le bouton est déjà au ras du bas à 844 px (`03-wait.png`). Avec le clavier ouvert sur le champ nom, il sera hors d'écran : je ne l'ai pas vérifié sur un vrai clavier virtuel.

**Riley (cas limites)**
- Graine hors bornes : message faux (voir 6.5).
- Nom de 77 caractères tronqué en silence à 60 (`maxLength`, `:64`), sans compteur ni signal (`limites/.../08-screenshot.png`). Le serveur annonce pourtant « 60 caractères au plus » dans son message.

**Vincent, apprenant en gestion d'officine** (persona projet, d'après PRODUCT.md:45)
- Il veut comparer des stratégies et des contextes. La liste ne montre aucun indicateur (trésorerie, résultat cumulé) pour savoir où en est chaque partie sans l'ouvrir.
- Il voudrait savoir pourquoi choisir « centre commercial » plutôt que « rural ». Les chiffres CGP existent dans le code, mais pas à l'écran.
- La graine choisie n'est pas rappelée dans la liste. Pour rejouer une partie à l'identique, il faut l'avoir notée ailleurs. Je ne l'ai pas vérifié dans Réglages, hors zone.

## 8. Observations mineures

- **Squelette décalé** : le squelette de `loading.tsx:21` fait 70 px pour la carte d'ajout, qui mesure en réalité environ 91 px à 390 px (sous-titre sur 2 lignes, `01-goto.png`). Ceux des parties font 84 px pour environ 98-110 px réels. On a donc un petit saut de mise en page à l'arrivée des données.
- **Pas de retour au tap sur les cartes-liens** : la classe `card` (`ui.ts:9`) n'a pas de `hover/active:bg-surface-alt`, alors que DESIGN.md:247 l'exige pour une « carte entièrement lien ».
- **Bouton désactivé muet** : un tap sur « Reprendre cette officine » avec le nom vide ne produit rien (`creation-clair/.../04-click.png`, clic refusé). Il manque une indication du type « Donne un nom pour continuer ».
- **Tri implicite** : les parties sont triées par `updated_at desc` (`officine.ts:110`), mais rien à l'écran ne le dit. Dans le faux Supabase, la partie créée apparaît en dernier (`creation-clair/.../14-wait.png`), mais les fixtures ont un `updated_at` en 2027 : c'est un artefact, pas un bug.
- **Ordre des types** : il vient de `Object.values(TYPOLOGIES)` (`:69`) plutôt que de `TYPOLOGIES_ORDRE`, qui existe pour ça (`typologies.ts:66`). Le rendu est identique aujourd'hui, mais l'ordre est fragile.
- **Titre de la feuille** : 15 px gras, contre 28 px Sora pour le titre de l'écran derrière. C'est conforme au composant `Modal`, rien à signaler.
- **Hors périmètre** : la date « Prochaine semaine : lundi 4 janvier 2027 » est une date de jeu fictive, présentée comme une date réelle, sans marqueur « (date de jeu) ». Le risque de confusion avec l'agenda réel reste faible.

## 9. Questions provocantes

- Et si le choix du type était le premier moment d'apprentissage de la partie : quatre mini-fiches avec CA moyen, poids du loyer, frais de personnel et leur source CGP ?
- La liste des parties devrait-elle être un petit tableau de bord (une valeur clé et sa tendance par partie), plutôt qu'un index de noms ?
- La graine doit-elle vraiment figurer dans la feuille d'un premier joueur, ou dans « Options avancées » et dans « Copier la partie » ?

---

## 10. Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | contenu | Le choix du type d'officine, seule décision irréversible, n'affiche aucune donnée. Les sous-titres CGP sont tautologiques (3 sur 4) ou contradictoires (« Petite ville / péri-urbaine » → « Gros bourg »). | `OfficineAccueil.tsx:74`, `typologies.ts:31,40,49`. Captures `creation-clair/creation-clair/03-wait.png`, `09-screenshot.png` | Remplacer `zoneCgp` par une ligne utile tirée de `TYPOLOGIES` (« CA moyen 3,9 M€ · loyer élevé ») et, éventuellement, un lien « Comprendre » vers le glossaire. |
| 2 | P1 | visuel / a11y | Thème sombre : radios non cochées en disques blancs pleins, plus visibles que la radio cochée. Aucun `color-scheme` n'est déclaré. | `zoom-radios-sombre.png`, `creation-sombre/creation-sombre/09-screenshot.png`. Aucun `color-scheme` dans `globals.css` ni dans `layout.tsx` | Déclarer `color-scheme: light dark` (ou `dark` sous la classe sombre) sur `:root`, ou dessiner une radio personnalisée avec les tokens. |
| 3 | P2 | ux / visuel | La carte de type sélectionnée n'a aucun état propre (ni bordure, ni fond). Seul un point natif de 13 px porte la sélection. | `creation-clair/creation-clair/09-screenshot.png`, `OfficineAccueil.tsx:70` | `has-[:checked]:border-kcal/60 has-[:checked]:bg-kcal-soft` (ou l'équivalent officine en bordure) sur le label. |
| 4 | P2 | coherence-DESIGN | La validation de création dit « Reprendre cette officine » et l'état vide « Créez-en une ». La charte GLOSSARY veut « Ajouter » et proscrit « Créer ». « Reprendre » se lit comme « continuer une partie ». | `OfficineAccueil.tsx:89,122`, `GLOSSARY.md:90-91` | Bouton « Ajouter la partie » (en gardant éventuellement « Reprise d'officine » comme sous-titre ou texte d'aide). État vide : « Ajoute-en une ». |
| 5 | P2 | contenu | Le même flux mélange vouvoiement (« Reprenez », « Créez-en ») et tutoiement (« Donne un nom », « Choisis », « Réessaie »). | `OfficineAccueil.tsx:110,122`, `officine.ts:122-123` | Passer l'accueil au tutoiement, comme le reste de l'app. |
| 6 | P2 | coherence-DESIGN | La carte « Ajouter une partie » n'a pas la pastille `addCardIcon` / `PlusIcon` des autres cartes d'ajout et a le même rendu qu'une partie. | `OfficineAccueil.tsx:107-112` contre `taches/listes/AddListeToggle.tsx:15-19`. Capture `creation-clair/creation-clair/01-goto.png` | Ajouter la pastille « + » comme partout ailleurs. |
| 7 | P2 | contenu / a11y | Graine hors bornes : message faux (« entier positif » pour une valeur positive). Le toast masque le libellé du champ, et le champ n'a pas de borne côté client. | `limites/limites/11-screenshot.png`, `officine.ts:127`, `OfficineAccueil.tsx:84` | `maxLength={10}` plus une validation en ligne sous le champ (« entre 0 et 2 147 483 647 »). Corriger le message serveur. |
| 8 | P2 | ux | Les cartes de partie ne donnent aucun indicateur (trésorerie, résultat) : on ne sait pas où en est une partie sans l'ouvrir. | `creation-clair/creation-clair/14-wait.png`, `OfficineAccueil.tsx:127-133` | Ajouter une ligne chiffrée (trésorerie actuelle ou résultat de l'exercice) dans le résumé `PartieResume`. |
| 9 | P2 | ux | La graine (concept d'expert) est montrée d'emblée au même rang que le nom et le type. | `creation-clair/creation-clair/03-wait.png`, `OfficineAccueil.tsx:80-86` | La replier sous « Options avancées » (`<details>`), le texte d'aide restant inchangé. |
| 10 | P2 | coherence-DESIGN | Les cartes-liens de partie n'ont aucun retour au tap (ni teinte ni échelle). | `ui.ts:9`, `OfficineAccueil.tsx:127`, DESIGN.md:247 | Ajouter `transition-colors hover:bg-surface-alt active:bg-surface-alt` au lien. |
| 11 | P3 | a11y / coherence-DESIGN | Focus clavier sur la radio : anneau natif noir au lieu de l'anneau vert Kcal décalé. | `clavier/clavier/09-press.png`, DESIGN.md:232 | `focus-visible:ring-2 ring-kcal` sur le label via `has-[:focus-visible]`. |
| 12 | P3 | contenu | L'état vide répète la carte d'ajout sans présenter le jeu (reprise, semaines, ce qu'on apprend). | `vide/vide/11-screenshot.png`, `vide-sombre/vide-sombre/11-screenshot.png`, `OfficineAccueil.tsx:122` | Deux phrases concrètes : « Tu reprends une officine le 4 janvier 2027 et la pilotes semaine après semaine : marge, trésorerie, labos. » |
| 13 | P3 | contenu | Une partie neuve affiche « Année 1 · semaine 0 ». | `creation-clair/creation-clair/14-wait.png`, `format.ts:33-35` | « Pas encore commencée » quand `semaine === 0`. |
| 14 | P3 | ux | Fermer la feuille (Échap, retour, voile) efface la saisie. | `limites/limites/16-screenshot.png` | Garder l'état du brouillon dans `OfficineAccueil` (le relever d'un niveau). Optionnel. |
| 15 | P3 | ux | Nom tronqué en silence à 60 caractères, sans compteur. | `OfficineAccueil.tsx:64`, `limites/limites/08-screenshot.png` | Afficher un compteur `n/60` à partir de 50 caractères. |
| 16 | P3 | ux | Bouton désactivé muet : un tap avec le nom vide ne dit pas pourquoi rien ne se passe. Aucun libellé « en cours » pendant la création. | `creation-clair/creation-clair/04-click.png`, `10-click.png`, `OfficineAccueil.tsx:88-90` | Texte d'aide sous le bouton quand le nom est vide. Libellé « Ajout… » pendant `enCours`. |
| 17 | P3 | visuel | Les hauteurs des squelettes (70 et 84 px) ne correspondent pas au rendu réel (environ 91 et 98-110 px) : petit saut à l'arrivée des données. | `loading.tsx:21-23`, `OfficineAccueil.tsx:116-117`, `creation-clair/creation-clair/01-goto.png` | Aligner les hauteurs (environ 92 px pour la carte d'ajout, environ 100 px par partie). |
| 18 | P3 | coherence | Ordre des types tiré de `Object.values` au lieu de `TYPOLOGIES_ORDRE`. | `OfficineAccueil.tsx:69`, `typologies.ts:66` | `TYPOLOGIES_ORDRE.map((id) => TYPOLOGIES[id])`. |

---

## Ce qui est solide

- Le parcours nominal de création aboutit du premier coup en clair comme en sombre, sans doublon possible, avec navigation directe vers la partie, et un premier écran de partie accueillant (`12-screenshot.png`).
- La feuille est courte, avec des cibles larges (labels-cartes), un bouton dans la zone du pouce, et trois sorties qui fonctionnent : Fermer, Échap, retour arrière.
- Validation de base saine : nom vide ou fait d'espaces bloqué, chiffres seuls pour la graine, double contrôle serveur.
- L'état vide, l'état de chargement et la liste sont cohérents avec le gabarit Kilio et les tokens du thème, en clair comme en sombre (en dehors des radios).

## Ce que je n'ai pas pu vérifier

- **Clavier virtuel réel** (iOS / Android) : je n'ai pas pu vérifier si le bouton de validation reste atteignable avec le clavier ouvert, ni le comportement de la feuille à 85 dvh. Playwright n'ouvre pas de clavier logiciel.
- **État d'erreur de chargement** (`ErrorInline`, `OfficineAccueil.tsx:120`) : le faux Supabase ne sait pas faire échouer `listerParties` à la demande, donc cet état n'a pas été vu.
- **Ordre réel de la liste** : les fixtures ont un `updated_at` en 2027, donc la partie créée apparaît en dernier dans la pile de test. En production, elle devrait apparaître en premier ; je ne peux pas le confirmer ici.
- **Lecteur d'écran réel** (VoiceOver / TalkBack) : je n'ai inspecté que la structure (fieldset, legend, labels, toast `role="alert"`), sans l'écouter.
- **Détecteur `impeccable detect`** : non lancé, il relève de l'Assessment B.
- Les erreurs console relevées dans toutes les pistes (`/_vercel/speed-insights/script.js` en 404) viennent de l'environnement isolé et ne sont pas retenues.
