# Brief commun, critique impeccable n° 2 du module officine (A/B isolés)

Tu es **un sous-agent d'évaluation** d'une critique `impeccable` menée en mode « dual-agent » :
- **Agent A** = *Assessment A* (revue de design, par un directeur artistique).
- **Agent B** = *Assessment B* (détecteur déterministe + preuves navigateur / usage réel).

Tu traites **une seule zone** du module officine (simulation de pharmacie, mobile uniquement).
Tu ne lances PAS la commande `critique` complète et tu ne crées aucun sous-agent : le parent fait la synthèse.

## Isolation (règle dure)

- **Regard neuf** : ne lis NI `reports/2026-11-30-audit-officine.md`, NI `reports/audit/officine/*/constats.md`,
  NI le dossier `reports/audit/officine/critique-2/` en dehors de ton propre fichier, NI les `docs/officine/etat-v1.md`.
  Tu ne dois pas voir ce que l'autre agent (A ou B) a écrit, ni l'ancien audit.
- Lis en revanche `PRODUCT.md` et `DESIGN.md` à la racine (une contradiction avec `DESIGN.md` est un constat).
- Lecture seule sur `src/`, `e2e/`, la config : **ne modifie rien**. Tu n'écris que ton rapport (voir sortie).
- Captures : **jamais dans le dépôt**. Écris-les dans `$CAPT` (voir plus bas).

## Skill impeccable

Base du skill : `SKILLDIR=/root/.claude/plugins/cache/kilaskills-marketplace/kilaskills/0.23.0/skills/impeccable`.
Lis `$SKILLDIR/reference/critique.md` (sections « Assessment A » et « Assessment B ») et, pour A,
`$SKILLDIR/reference/critique-rubric.md` (heuristiques 0-4, charge cognitive, personas, parcours émotionnel).
Contexte : mode « Operate » (outil d'usage, lisibilité, cohérence, ergonomie tactile, pas de décoration).
Utilisateur type : cf. `PRODUCT.md`.

## Pile de test isolée (pour toute commande qui a besoin de l'app)

L'app est buildée. Préfixe chaque commande par le wrapper (faux Supabase neuf + app, réseau privé, aucun port à choisir) :

```bash
SK=/root/.claude/plugins/cache/kilaskills-marketplace/kilaskills/0.23.0/skills/kilio-audit-module
e2e/pile-isolee.sh node "$SK/scripts/parcours.mjs" <scenario.json> --base http://localhost:3100
```

Lis l'en-tête de `"$SK/scripts/parcours.mjs"` (format des scénarios, sortie, dossier de captures) et `"$SK/SKILL.md"`
§2-3. Un scénario = un appel (l'état ne persiste pas entre deux appels : mets tout le parcours, `reload` compris,
dans un seul scénario). Range tes scénarios JSON dans `$CAPT/scenarios/`. Mobile 390 px, clair puis sombre.
Pour le détecteur : `"$SKILLDIR/scripts/impeccable" detect --json <fichiers .tsx de ta zone>`.

## Données de test

- Partie A « Pharmacie du Marché (début) » : urbain, semaine 0. Id `00000000-0000-4000-8000-0000000f0001`.
- Partie B « Pharmacie des Tilleuls (an 1) » : rural, semaine 40 (historique, rapports, comptabilité). Id `00000000-0000-4000-8000-0000000f0002`.
- Route d'une partie : `/officine/<id>` ; onglets Bord, Réglages, Labos, Compta, Savoir ; l'onglet est dans l'adresse (`?onglet=`).
- Écritures permises (faux Supabase jetable) : jouer, régler, négocier, forker, revenir en arrière, renommer, supprimer, créer.

## À NE PAS signaler (artefacts de l'environnement)

Badge « Hors ligne » (réseau isolé), polices/images externes absentes, latence artificielle de 400 ms du faux Supabase.

## Preuves

**Regarde les captures** (outil Read sur les PNG) avant d'écrire un constat. Chaque constat cite une capture ou
`fichier:ligne`. Ne rapporte rien que tu n'as pas observé. ~25 constats maximum, fusionne les doublons.

## Sortie

Écris `reports/audit/officine/critique-2/<zone>/<A|B>.md`, en français, avec :

- **Agent A** : verdict de spécificité du design ; 10 heuristiques notées 0-4 (tableau, total /40) ; charge cognitive
  (échecs de la checklist, décisions à plus de 4 options) ; parcours émotionnel ; 2-3 forces ; 3-5 problèmes prioritaires ;
  alertes par persona ; observations mineures. Puis un tableau
  `| # | Gravité | Type | Constat | Preuve | Piste de correction |` (P0 bloquant/perte de donnée, P1 gêne réelle, P2 amélioration, P3 détail ;
  types `bug-usage`, `a11y`, `ux`, `visuel`, `contenu`, `perf`, `coherence-DESIGN`).
- **Agent B** : résultats du détecteur (comptes, règles, fichiers, faux positifs) ; preuves navigateur et usage réel
  (parcours joués, erreurs console, requêtes en échec, débordements, zones tactiles < 44 px, contrastes, focus) ; même
  tableau de constats ; étapes sautées ou échouées avec la raison.
- Termine par : ce qui est solide, ce que tu n'as pas pu vérifier (et pourquoi).

Réponds au parent par un résumé de 10 lignes maximum (top 5 constats + chemin de ton fichier).
