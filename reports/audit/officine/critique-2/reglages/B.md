# Critique impeccable n° 2 : zone « Réglages » (Agent B, détecteur + preuves navigateur et usage réel)

Périmètre : `src/app/(app)/officine/[partieId]/Reglages.tsx` (296 lignes) et son intégration dans `PartieView.tsx`
(onglet `?onglet=reglages`, enregistrement avant jeu). Mobile 390 × 844, tactile, clair et sombre, pile isolée
(`e2e/pile-isolee.sh`, faux Supabase neuf à chaque appel). Isolation respectée : `A.md` non lu.

`$CAPT` = `/tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/reglages/B`
(captures, `mesures.mjs`, `mesures-statique.json`, `usage-log.txt`, `stale-log.txt`, `scenarios/`, `parcours/`).

## 1. Détecteur déterministe

| Fichier | Commande | Résultat |
|---|---|---|
| `Reglages.tsx` | `impeccable detect --json` | `[]`, code 0 : aucun constat |
| `PartieView.tsx`, `src/lib/ui.ts` (contre-vérification) | idem | `[]` |

- 0 règle déclenchée, 0 faux positif à écarter. Le détecteur statique ne voit pas ce qui compte ici
  (cycle de vie de l'enregistrement automatique, focus, hiérarchie des boutons de confirmation) : tout ce qui suit vient
  du navigateur et de la lecture ciblée du code.
- Overlay `detect.js` injecté dans la page : non fait (voir § 5).

## 2. Preuves navigateur et usage réel

### Parcours joués

| Parcours | Outil | Résultat |
|---|---|---|
| Repos A (sem. 0) et B (sem. 40), clair + sombre, mesures DOM | `mesures.mjs statique` | 0 débordement horizontal, 0 erreur hors artefact |
| Curseurs au clavier (flèches, Home/End), statut, persistance au rechargement | `mesures.mjs usage` | OK : « Enregistrement… » à 515 ms, « Enregistré. » à 1,7 s, valeurs relues après rechargement |
| Tap sur la piste du curseur | idem | OK (90 % de la piste → 84 jours) |
| Changement puis rechargement à ~100 ms | idem | **valeur perdue** (15 → 52 après rechargement) |
| Changement puis changement d'onglet immédiat, retour, puis réglage d'un autre curseur | `mesures.mjs stale` | **valeur enregistrée puis écrasée** (90 → affiché 49 → 49 en base) |
| Changement puis « Semaine suivante » à 0 ms | idem | OK : la semaine part avec 15 jours (relu après rechargement) |
| Retour arrière : vide, -1, 2.5, 41, abc, 0, 40 puis confirmation et exécution | `usage` | validation correcte ; retour à la semaine 37 effectué |
| Renommer : espaces, 80 caractères, nom long, Entrée | `usage` | validation correcte ; aucun retour visible |
| Copie puis suppression de la copie | `usage` | OK : navigation vers la copie (2,1 s), puis retour `/officine` |
| Parcours scénarisé A sombre (curseur, nom vide, renommer, supprimer → annuler, rechargement) | `parcours.mjs` | 18 étapes ; l'échec de l'étape 5 est un faux échec de scénario (tap au milieu d'un curseur déjà à 50 % : rien à enregistrer) |

### Console et réseau

- Seules erreurs : `/_vercel/speed-insights/script.js` 404 + MIME refusé (artefact d'environnement, toutes les pages).
- `POST …/officine/<B>?onglet=reglages net::ERR_ABORTED` : action serveur coupée par le rechargement immédiat
  (lié au constat n° 2).

### Zones tactiles (mesurées, `mesures-statique.json`)

Aucune cible < 44 px : curseurs 324 × 44 (`h-11`), champs 46, boutons 46 (copie 70 sur deux lignes), bouton
« Revenir à la semaine N » / « Supprimer » de confirmation 46 de haut. Les `<label>` font 21 px mais ne sont pas des cibles.

### Contrastes (calculés sur la couleur rendue et le premier fond opaque)

| Texte | Clair | Sombre |
|---|---|---|
| Titres, libellés, boutons (`ink`) | 16,98:1 | 15,12:1 |
| Valeurs, aides, statut (`ink-2`, 13-14 px) | 8,26:1 | 7,05:1 |
| « Renommer » désactivé (opacité 0,6) | exempté | exempté |

Pas d'échec WCAG AA. Curseurs en `--accent-officine` (conforme à l'exception Officine de `DESIGN.md`).

### Focus

Anneau `ring-2 ring-kcal ring-offset-2` présent et `:focus-visible` vrai sur curseur et champ, clair et sombre
(`focus-curseur-B-sombre.png`, `focus-nom-B-sombre.png`). En revanche le focus est perdu (`BODY`) après
« Revenir en arrière… », « Supprimer la partie » et après l'exécution du retour (constat n° 5).

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P0 | bug-usage | **Réglage enregistré puis écrasé en silence.** On bouge un curseur et on quitte l'onglet en moins de 500 ms (geste naturel : « je règle, je vais voir le Bord »). Le démontage enregistre bien la valeur (90 j relus après rechargement dans `usage-log.txt`), mais sans invalider le cache : au retour l'onglet affiche l'ancienne valeur (49 j). Toucher ensuite un autre curseur renvoie l'objet complet périmé et remet le stock à 49 en base. | `stale-log.txt` (« stock End → 90 … retour Réglages : 49 … après reload : stock=49 prix=1.01 ») ; `stale-01-retour-reglages.png` ; `Reglages.tsx:113-119` (pas d'`invalider()`), `:61` et `:70` (état initial lu dans `etat.decisions` périmé), `:96` (fusion sur l'objet complet) | Au démontage, mettre à jour le cache de requête (`setQueryData` optimiste ou `invalidateQueries` après l'action) ; idéalement n'envoyer que la clé modifiée (`Partial<Decisions>`, `validerDecisions` sait déjà fusionner) |
| 2 | P1 | bug-usage | Réglage perdu si la page est rechargée ou fermée moins de 500 ms après le geste (aucun `pagehide`/`beforeunload`, le nettoyage React ne tourne pas au déchargement). La requête part et est coupée (`ERR_ABORTED`). | `usage-log.txt` (« stock Home : 15 … après rechargement immédiat : stock = 52 ») ; `usage-02-apres-reload-immediat.png` ; `Reglages.tsx:102` | Envoyer sur `pagehide`/`visibilitychange` (hidden) ; ou réduire le délai au relâchement (`onPointerUp`/`onKeyUp` → enregistrement immédiat) |
| 3 | P2 | ux | Pendant le calcul d'une semaine, seuls les curseurs sont désactivés : « Créer une copie », « Supprimer la partie », « Renommer » et « Revenir en arrière… » restent actifs (copier ou revenir en arrière en plein calcul). | `usage-log.txt` (« pendant le jeu : curseur disabled=true ; … Copier/Supprimer disabled=false/false ») ; `usage-03-pendant-jeu.png` ; `Reglages.tsx:218,266,273,289` | Passer `enCours` à `occupe` (`disabled={occupe \|\| enCours}`) pour toute la section « Cette partie » |
| 4 | P2 | contenu | Le champ « Revenir à la semaine » demande un index absolu, mais l'aide parle d'« un nombre de semaines entre 0 et 39 » (lu comme une durée) et l'écran affiche les semaines au format « Année N · semaine S ». Au-delà de 52 semaines, taper 60 donne « Année 2 · semaine 8 » : le nombre tapé ne correspond plus à rien de visible. | `usage-log.txt` (messages d'aide) ; `Reglages.tsx:228-247` ; `format.ts:34` | Choisir une période dans une liste (« Année 1 · semaine 36 »…) ou demander « Annuler les N dernières semaines » ; aide : « Semaine 0 à 39 » |
| 5 | P2 | a11y | Focus perdu sur `BODY` quand un bouton est remplacé par son bloc de confirmation (« Revenir en arrière… », « Supprimer la partie ») et après le retour exécuté (remontage par la `key`). Au clavier ou au lecteur d'écran, on repart du haut de la page. | `usage-log.txt` (« focus après … : BODY », trois fois) ; `Reglages.tsx:249-269, 276-291` ; `PartieView.tsx:154` | Focaliser « Annuler » (ou le texte `role="alert"`) à l'ouverture, et rendre le focus au bouton d'origine à l'annulation |
| 6 | P2 | visuel / coherence-DESIGN | Hiérarchie inversée dans les deux confirmations destructives : « Annuler » est un `secondaryButton` (16 px, gras, encre) alors que l'action confirmée est un `dangerButton` plus petit (14 px, poids moyen, texte rouge sur fond transparent). L'action la plus lourde paraît secondaire. | `usage-06-confirmation-retour.png`, `parcours/reglages-A-sombre/13-screenshot.png` ; mesures (`Annuler` 16 px / `Revenir à la semaine 37` 14 px) ; `ui.ts:71-72` | Bouton destructif plein (fond `alert`, texte `on-accent`) de même taille que « Annuler », ou les deux en `secondaryButton` avec texte rouge à 16 px |
| 7 | P2 | ux | Renommer ne donne aucun retour : la région « Enregistré. » appartient aux curseurs, rien ne change dans la section, le seul indice est le titre `h1` hors écran quand on est descendu jusqu'au champ. | `usage-09-apres-renommer.png` ; `usage-log.txt` (« retour visible ? » vide) ; `Reglages.tsx:142-149` | Message de statut court sous le champ (« Nom enregistré. ») ou réutiliser une région `role="status"` |
| 8 | P2 | ux | Précision au doigt : « Stock visé » compte 75 crans sur 324 px (≈ 4,3 px par jour), « Prix » 40 crans (≈ 8 px par point). Viser une valeur précise (36 jours, le repère CGP cité dans l'aide) est un jeu d'adresse ; aucun bouton −/+ ni saisie. | mesure tap 90 % → 84 j (`usage-log.txt`) ; `Reglages.tsx:186-198` ; `LIMITES_DECISIONS` 15-90 | Boutons −/+ de part et d'autre de la valeur, ou repère visuel sur la piste (36 j), voire valeur tapable |
| 9 | P3 | visuel | Grand vide (~60 px) dans la carte « Vos choix de gestion » entre la dernière aide et la phrase d'enregistrement : ligne de statut réservée (`min-h-5`) et `gap-5` de part et d'autre, même quand elle est vide. | `focus-nom-B-sombre.png`, `usage-06-confirmation-retour.png` ; `Reglages.tsx:173, 203-206` | Fusionner statut et phrase d'explication (« Enregistré · s'applique à la prochaine semaine ») sur une seule ligne |
| 10 | P3 | ux | « Enregistré. » reste affiché indéfiniment (encore là 6 s après et après une semaine jouée) : il ne date plus rien. | `usage-log.txt` (« statut 6 s plus tard : Enregistré. », « après jeu : … statut Enregistré. ») | Effacer après 3-4 s, comme l'annonce de `PartieView` (5 s) |
| 11 | P3 | a11y | Les aides de chaque curseur ne sont pas reliées (`aria-describedby` absent) : un lecteur d'écran annonce « Stock visé, 49 jours » sans la phrase qui explique l'arbitrage. | `mesures-statique.json` (`describedby: None` ×3) ; `Reglages.tsx:186-199` | `aria-describedby={`${id}-aide`}` sur l'`input`, `id` sur le `<p>` |
| 12 | P3 | visuel | Champ « Nom de la partie » réduit à 198 px par le bouton « Renommer » (118 px) : le nom par défaut est tronqué au repos (« Pharmacie des Tilleuls ») et défile au focus (« acie des Tilleuls (an 1) »). | `focus-nom-B-sombre.png`, `usage-09-apres-renommer.png` | Bouton sous le champ, ou bouton icône (coche) une fois le nom modifié |
| 13 | P3 | contenu | Valeurs négatives écrites avec un trait d'union (« -15 % vs prix de référence ») alors que le positif a son « + » ; le moins typographique « − » est attendu en français. « vs » est un anglicisme dans une app tout en français. | `usage-log.txt` (Home → « -15 % ») ; `Reglages.tsx:36` | `"−"` pour le négatif ; « par rapport au prix de référence » ou « du prix de référence » |
| 14 | P3 | a11y | Anneau de focus du curseur rectangulaire à angles vifs autour d'une zone de 44 px, seul élément non arrondi de la carte (tous les contrôles du système sont arrondis). | `focus-curseur-B-sombre.png` ; `Reglages.tsx:197` | Ajouter `rounded-xl` à l'`input type=range` |

## 4. Ce qui est solide

- Enregistrement automatique nominal fiable : statut annoncé (`role="status"`), valeurs persistées au rechargement, et
  vidage avant « Semaine suivante » vérifié (la semaine part avec la valeur juste touchée, même à 0 ms).
- Validation du retour arrière et du nom sans faille aux entrées limites (vide, négatif, décimal, hors borne, texte,
  espaces, 80 caractères tronqués à 60) ; message de confirmation explicite sur ce qui sera effacé.
- Zones tactiles ≥ 44 px partout, contrastes AA largement tenus en clair (8,3:1 minimum) et en sombre (7,1:1), aucun
  débordement, `aria-valuetext` lisible sur les curseurs, anneau de focus du design système sur chaque contrôle.

## 5. Non vérifié, étapes sautées

- **Overlay `detect.js` dans la page** : non injecté. La pile isolée tourne dans un espace réseau privé (`unshare -n`)
  le temps d'un seul appel, et le live-server du skill aurait dû y être lancé en parallèle ; le scan CLI ayant rendu `[]`,
  le gain attendu était faible. Pas d'overlay revendiqué.
- **« +4 / +13 semaines »** non rejoués (consigne : calcul très long avec la latence du faux Supabase). Le vidage avant
  jeu n'est vérifié qu'avec « Semaine suivante ».
- **Partie au-delà de 52 semaines** : le décalage du constat n° 4 est établi par le code (`format.ts:34`), pas à l'écran.
- **Lecteur d'écran réel** (VoiceOver/TalkBack) et vrai glisser au doigt continu sur iOS : non disponibles ; tests au
  clavier et au tap Playwright.
- **Échec serveur de `changerDecisions`** (statut remis à vide, nouvel essai au geste suivant) : non provoqué, le faux
  Supabase ne permet pas d'injecter une erreur ciblée.
