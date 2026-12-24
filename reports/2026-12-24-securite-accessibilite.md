# Sécurité et accessibilité transversale (24/12/2026)

Passe sur `src/app/actions`, `src/app/api`, `next.config.ts`, `public/sw.js`, `supabase/migrations`, les appels externes et les composants partagés.
Ce dépôt est public : les points encore ouverts sont décrits par leur nature et leur remède, sans mode opératoire.
**Aucune base, aucun stockage et aucune Edge Function n'ont été modifiés.** Le SQL ci-dessous est une proposition, volontairement absente de `supabase/migrations`.

## Grave : à décider

### 1. L'application n'a pas de contrôle d'identité, sauf le Journal

L'app est mono-utilisateur et sans connexion ; seul le Journal est verrouillé (passkey et cookie signé). Les contrôles de propriétaire (IDOR) n'ont donc pas d'objet aujourd'hui : il n'y a pas d'identité à comparer. Déjà relevé dans l'audit du 07/11.

- **Remède proposé** : une porte unique dans `src/proxy.ts`, qui exige un cookie signé et réutilise la passkey et le jeton du Journal (`src/lib/vidage/jeton.ts`).
- **À laisser passer** : flux agenda (`/api/agenda/feed.ics`, qui a son propre jeton), manifeste, `sw.js`, icônes.
- **À tester avant de publier** : partage Android, actions des notifications, coquilles hors ligne, premier appairage de chaque appareil.
- **Pourquoi ce n'est pas fait** : cela change l'usage quotidien (déverrouillage) et une erreur enferme dehors.

### 2. Les fichiers de Documents sont dans un bucket public

Les adresses sont imprévisibles et le listage est bloqué depuis le 26/10, mais une adresse connue reste lisible sans contrôle ni expiration. Les autres buckets publics (collection, tâches, wishlist, vinted, exercices) contiennent des images moins sensibles ; `vider-tete` est privé.

Ordre à respecter :

1. Code d'abord : URL signées de courte durée, générées côté serveur, pour l'affichage, les aperçus, le partage et l'indexation. `document_fichiers.url` et `apercu_url` contiennent aujourd'hui des adresses publiques.
2. Une fois ce code en ligne et vérifié, le SQL :

```sql
-- PROPOSITION, non appliquée
update storage.buckets set public = false where id = 'documents-fichiers';
```

- **Risque** : si le SQL passe avant le code, tous les documents et aperçus cessent de s'afficher.
- **Retour** : `update storage.buckets set public = true where id = 'documents-fichiers';` (immédiat, aucun fichier touché).

## Moyen : à décider

- **Edge Functions planifiées** : elles n'ont pas de secret propre. Proposition : un secret dédié dans Vault, envoyé par `pg_cron` et vérifié par chaque fonction. Déployer d'abord des fonctions qui acceptent les deux formes, puis changer les tâches planifiées, puis retirer l'ancienne. Risque : des rappels muets si l'ordre est inversé. Retour : redéployer la version précédente.
- **Actions Gemini sans limite de débit** : seules la saisie, le carnet d'adresses et le réveil en ont une, en mémoire donc par instance. Il faut un compteur en base, ou la porte du point 1.
- **CSP complète** : les directives sans effet sur les scripts sont posées (voir plus bas). Un `script-src` strict demande des nonces, difficiles à concilier avec les coquilles statiques et le script de thème en ligne.

## Faible

- `pg_net` est installé dans le schéma `public` (avertissement Supabase). À ne pas déplacer sans raison : les tâches planifiées en dépendent.
- La protection contre les mots de passe divulgués est désactivée, sans effet ici : Supabase Auth n'est pas utilisé.

## Corrigé

| Sujet | Changement |
| --- | --- |
| Requêtes sortantes (SSRF) | TikTok : chaque redirection est suivie à la main et doit rester sur tiktok.com, 5 au plus. Documents : le serveur ne télécharge que depuis le stockage de l'app, sans redirection. |
| Saisies | Longueurs bornées (tâches, listes, étiquettes, sous-tâches, événements, recettes, courses, collections), couleurs hexadécimales, identifiants UUID, modules de navigation connus et sans doublon. |
| Plages de dates | Agenda, jours fériés, jours libres et habitudes : dates valides et 732 jours au plus. Avant, les jours fériés lançaient un appel externe par année demandée, sans limite. |
| Notifications | Un clic n'ouvre qu'une adresse de l'app, sinon `/agenda`. |
| En-têtes | Ajout de `base-uri`, `object-src`, `form-action`, `frame-ancestors` et de `Cross-Origin-Opener-Policy`. |

Tests ajoutés : `validation`, `telecharger`, `garde-fous`, `entetes-securite`, et des cas dans `tiktok` et `notificationclick`.

### Cibles tactiles

Mesurées dans Chromium à 390 px, base contre branche. Aucune position n'a bougé.

| Élément | Avant | Après |
| --- | --- | --- |
| Interrupteurs (`Switch`) | 42,5 px | 44,5 px |
| Tri de la liste de films | 29 px | 45 px |
| Muscles du sélecteur d'exercices | 36 px | 48 px |
| Rôles du carnet d'adresses | 41 px | 45 px |

Les rangées de films et du sélecteur défilaient dans un conteneur qui rognait la zone de tap. Captures : carnet et sélecteur identiques au pixel près, films à 2/255 près.

## Accessibilité : à décider

- **Pills sur plusieurs rangées** (Notes, Documents, Wishlist, envies de films, étiquettes) : environ 41 px. Atteindre 44 px demande 4 px d'écart de plus entre rangées, donc un changement visible.
- **Toast d'erreur** : `role="alert"` est posé sur un `<button>`, qui perd son rôle de bouton. À séparer en conteneur et bouton.
- **Contrastes calculés depuis les couleurs du thème** : accent Officine sur fond clair 4,39 et sur `surface-alt` 3,95 (il faut 4,5) ; bordure de champ sur `surface-alt` 2,77 en clair et 2,98 en sombre (il faut 3).

## Vérifié sans problème

- `npm audit --omit=dev` : 0 vulnérabilité.
- Aucune clé de service côté client. Dans l'historique git, un seul jeton, de rôle `anon` (public par nature).
- RLS active sur les 79 tables publiques, sans policy : tout est refusé hors clé de service, ce qui est voulu.
- Un seul `dangerouslySetInnerHTML`, le script de thème statique ; filtres PostgREST échappés.
- Focus visible, fermeture par Échap et piège de focus des feuilles, noms des boutons à icône partagés.

## Non vérifié

- Réglages de production : protection Vercel, visibilité réelle des buckets, `verify_jwt` des Edge Functions.
- Provenance des envois à la cible de partage Android (`/collection/partage`), laissée ouverte pour ne pas casser le partage.
- Usage réel du texte tertiaire sur les notes colorées (contraste calculé 4,14 en clair, 3,79 en sombre).
- Lecteur d'écran et vrai téléphone.

## Vérifications

- `tsc`, eslint, `next build --webpack` : sans erreur.
- vitest : 4017 réussis sur 4017. Au passage précédent, `SeanceFlottante.test.tsx` avait échoué une fois ; rejoué seul 5 fois, il passe : test sensible à la charge de la machine, sans lien trouvé avec ces changements.
- e2e hors Officine : 201 réussis et 3 ignorés en bureau, 204 réussis en mobile. Officine a été joué en bureau seulement, sans échec, mais la série a été coupée par la limite de temps avant le mobile.
- **Défaut de `e2e/pile-isolee.sh`** : l'espace réseau privé n'a que `lo`, donc Chromium se croit hors ligne (`navigator.onLine` faux). Quatre tests échouent alors (courses, notes, parité, tâches), aussi sur la base sans ces changements. Avec une interface factice ajoutée, tout passe. Script laissé tel quel.
