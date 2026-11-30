# Brief commun des agents d'audit — module officine

Tu audites **un seul écran/zone** du module officine (simulation de pharmacie, mobile uniquement)
avec le skill `impeccable` (commandes `audit` puis `critique`) et un usage réel capturé.
**Lecture seule** : ne modifie aucun fichier de `src/`, `e2e/` ni de config. Tu n'écris que sous
`reports/audit/officine/<ta-zone>/` (scénarios, captures, ton rapport `constats.md`).

## Pile de test isolée (obligatoire pour toute commande qui a besoin de l'app)

L'app est déjà buildée. Préfixe chaque commande avec le wrapper : il démarre un faux Supabase neuf
(fixtures de départ) et l'app dans un espace réseau privé, puis exécute ta commande et nettoie.
Aucun port à choisir, aucun conflit avec les autres agents. L'état repart des fixtures à chaque appel.

```bash
SK=/root/.claude/plugins/cache/kilaskills-marketplace/kilaskills/0.23.0/skills/kilio-audit-module
e2e/pile-isolee.sh node "$SK/scripts/parcours.mjs" reports/audit/officine/<ta-zone>/scenarios/<x>.json --base http://localhost:3100
```

Lis d'abord l'en-tête de `"$SK/scripts/parcours.mjs"` pour le format des scénarios (actions, cibles,
sortie), et `"$SK/SKILL.md"` §2-3. Un scénario = un appel (l'état ne persiste pas entre deux appels :
mets le parcours complet, `reload` compris, dans un seul scénario). Mobile, clair puis sombre si utile.

## Données de test

- Partie A « Pharmacie du Marché (début) » : urbain, semaine 0 (état de départ, aucun rapport).
- Partie B « Pharmacie des Tilleuls (an 1) » : rural, semaine 40 (historique, rapports, comptabilité).
- Ids : A = `00000000-0000-4000-8000-0000000f0001`, B = `00000000-0000-4000-8000-0000000f0002`.
  Route d'une partie : `/officine/<id>` ; les onglets (Bord, Réglages, Labos, Compta, Savoir) s'y trouvent.
- Écritures permises : jouer des semaines, changer les réglages, négocier, forker, revenir en arrière,
  renommer, supprimer, créer une partie. Tout va dans le faux Supabase jetable, jamais en base réelle.

## Artefacts de l'environnement (à NE PAS signaler)

- Le badge « Hors ligne » en haut : l'espace réseau isolé n'a que `lo`, donc `navigator.onLine` est faux.
- Polices ou images externes absentes, latence artificielle de 400 ms du faux Supabase.
- Les choix déjà tranchés dans `reports/*officine*` et `DESIGN.md` / `PRODUCT.md` : ne les remets pas en cause
  (lis-les d'abord ; une contradiction avec `DESIGN.md` est en revanche un constat).

## Méthode

1. Lis `PRODUCT.md` et `DESIGN.md` à la racine, puis invoque le skill `impeccable` (commandes `audit` et
   `critique`) sur TON écran (fichiers source + captures). Mode « Operate » : lisibilité, cohérence,
   ergonomie tactile, pas de décoration.
2. Capture ton écran au repos (clair + sombre) et joue des parcours d'usage réels, une capture par action :
   nominal, états limites (partie neuve vs partie avancée, valeurs extrêmes, double clic, rechargement,
   retour arrière), accessibilité (cibles par rôle, contrastes, focus, zones tactiles ≥ 44 px).
3. Relève aussi : erreurs console, requêtes en échec, débordements, textes tronqués, écritures anormales.
4. **Regarde les captures** (outil Read sur les PNG) avant d'écrire un constat : chaque constat s'appuie sur une
   capture ou une ligne de code citée (`fichier:ligne`). Ne rapporte rien que tu n'as pas observé.

## Format de `reports/audit/officine/<ta-zone>/constats.md`

Un tableau puis le détail, en français, sans jargon inutile :

| # | Gravité | Type | Constat (une phrase) | Preuve (capture / `fichier:ligne`) | Piste de correction |

- Gravité : **P0** bloquant/perte de donnée, **P1** gêne réelle, **P2** amélioration, **P3** détail.
- Type : `bug-usage`, `a11y`, `ux`, `visuel`, `contenu`, `perf`, `coherence-DESIGN`.
- Termine par 3 lignes : ce qui est solide, ce que tu n'as pas pu vérifier (et pourquoi), score impeccable si donné.
- Ne dépasse pas ~25 constats ; fusionne les doublons ; classe par gravité décroissante.

Réponds à la fin avec un résumé de 10 lignes maximum (top 5 constats + chemin de ton `constats.md`).
