const CACHE_NAME = "nutrition-app-shell-v5";
// Photos reçues par le partage natif (Web Share Target), mises de côté le
// temps que la page /collection/partage/choisir les compresse côté client
// (src/lib/images/compression.ts) puis les envoie par lots. Sans ce détour,
// les photos brutes partaient d'un bloc vers le Route Handler et butaient
// sur la limite de 4,5 Mo des fonctions Vercel.
const CACHE_PARTAGE = "kilio-partage-en-attente";
// Animations des exercices (Musculation) : précachées pour jouer hors ligne.
// Garder cette liste identique à ANIMATIONS de src/lib/musculation/animations.ts
// (animations.test.ts compare les deux).
const CACHE_ANIMATIONS = "kilio-animations-v1";
const DOSSIER_ANIMATIONS = "/animations/musculation/";
const ANIMATIONS = [
  "elevation-laterale",
  "developpe-couche",
  "developpe-couche-incline",
  "planche",
  "planche-laterale",
  "crunch",
  "abdos-ciseaux",
  "releve-jambe-barres-paralleles",
  "extension-dos-hyperextension",
  "leg-curl-assis",
  "extension-jambes",
  "adduction-hanche",
  "presse-mollets",
  "presse-cuisses-horizontale",
  "tirage-poitrine-poulie",
  "curl-marteau",
  "curl-biceps",
  "extension-triceps-poulie-haute",
  "chest-press-machine",
  "developpe-epaules-machine",
  "extension-triceps-machine",
  "butterfly",
  "curl-biceps-machine",
  "tirage-poitrine-prise-serree",
  "releve-genoux-allonge",
  "toucher-orteils",
  "developpe-couche-barre",
  "curl-biceps-barre",
  "shrug-haltere",
  "extension-triceps-corde",
  "curl-marteau-poulie",
  "tirage-visage",
  "squat-barre",
  "releve-bassin-barre",
  "rowing-haltere",
  "curl-poignets-inverse-haltere",
  "seal-row-haltere",
  "ecarte-haltere",
  "developpe-arnold-haltere",
  "developpe-militaire-haltere",
  "elevation-frontale-haltere",
  "elevation-y-banc-incline",
  "dips-banc",
  "dips-sol",
  "tractions",
  "tractions-supination",
  "rowing-poulie-assis",
  "rowing-assis-machine",
  "rowing-penche-haltere",
  "rowing-incline-buste-appuye",
  "oiseau-penche-haltere",
  "elevation-disque-frontale",
  "developpe-epaules-haltere",
  "superman",
  "dead-bug",
  "sit-up-jackknife",
  "squat-haltere",
  "goblet-squat",
  "split-squat-bulgare-haltere",
  "fentes-haltere",
  "souleve-terre-roumain-haltere",
  "marche",
  "traction-verticale-machine",
];
const PAGE_SEANCE = "/musculation/seance";
const APP_SHELL = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-badge-v2.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Un par un : une ressource en échec (ex. « / » redirigé) ne doit pas
      // empêcher l'installation du service worker et donc le push.
      await Promise.all(APP_SHELL.map((chemin) => cache.add(chemin).catch(() => {})));
      // L'écran de séance est statique : on le garde pour qu'il s'ouvre sans
      // réseau. Un échec ne doit pas bloquer l'installation.
      await cache.add(PAGE_SEANCE).catch(() => {});
    })
    // Les animations ne sont plus téléchargées d'un coup (~60 fichiers) : elles
    // se mettent en cache à la demande (voir repondreAnimation) et celles des
    // routines sont préchargées par l'appli (lib/musculation/cacheLocal.ts).
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== CACHE_PARTAGE && key !== CACHE_ANIMATIONS)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

// Network-first pour les pages ET les fetch internes du routeur Next.js (payloads
// RSC lors d'une navigation <Link>, qui ont mode "cors" et non "navigate") : sans
// ça, le cache-first servirait indéfiniment une version périmée d'une page après
// qu'une entrée ait été ajoutée côté serveur (ex: Supabase directement, sans passer
// par une Server Action de ce site). Cache-first réservé aux vrais assets statiques
// versionnés par build (_next/static) et aux icônes. Les appels Supabase (autre
// origine) ne passent pas ici.
async function mettreDeCotePartage(request) {
  let formData;
  try {
    formData = await request.formData();
  } catch {
    // Response.redirect exige une URL absolue dans un service worker.
    return Response.redirect(new URL("/collection/partage/choisir", self.location.origin).href, 303);
  }
  const fichiers = formData.getAll("photos").filter((f) => f instanceof File && f.size > 0);
  const suite = new FormData();
  for (const champ of ["text", "url", "title"]) {
    const valeur = formData.get(champ);
    if (typeof valeur === "string") suite.set(champ, valeur);
  }

  if (fichiers.length > 0) {
    try {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const cache = await caches.open(CACHE_PARTAGE);
      await Promise.all(
        fichiers.map((fichier, i) =>
          cache.put(
            `/__partage/${id}/${i}`,
            new Response(fichier, {
              headers: {
                "Content-Type": fichier.type || "application/octet-stream",
                "X-Nom-Fichier": encodeURIComponent(
                  fichier.name || (fichier.type === "application/pdf" ? `document-${i + 1}.pdf` : `photo-${i + 1}.jpg`)
                ),
              },
            })
          )
        )
      );
      suite.set("attente", id);
      suite.set("nb", String(fichiers.length));
    } catch {
      // Stockage indisponible : on retombe sur l'envoi direct des photos.
      for (const fichier of fichiers) suite.append("photos", fichier);
    }
  }

  // Le texte ou le lien (vidéo) continue vers le Route Handler, qui résout
  // ses métadonnées et redirige vers l'écran de choix de collection.
  return fetch("/collection/partage", { method: "POST", body: suite, redirect: "manual" });
}

// Les navigateurs lisent une vidéo par requêtes « Range » (seek, boucle) : une
// réponse 200 complète tirée du cache ne suffirait pas. On sert donc la tranche
// demandée (206) à partir du fichier entier mis en cache.
async function repondreAnimation(request) {
  const cache = await caches.open(CACHE_ANIMATIONS);
  let reponse = await cache.match(request.url);
  if (!reponse) {
    try {
      reponse = await fetch(request.url);
    } catch {
      return Response.error();
    }
    if (!reponse.ok) return reponse;
    await cache.put(request.url, reponse.clone());
  }
  const plage = request.headers.get("range");
  if (!plage) return reponse;

  const blob = await reponse.blob();
  const taille = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(plage);
  if (!m || (m[1] === "" && m[2] === "")) return new Response(blob, { status: 200, headers: reponse.headers });
  let debut;
  let fin;
  if (m[1] === "") {
    debut = Math.max(0, taille - Number(m[2]));
    fin = taille - 1;
  } else {
    debut = Number(m[1]);
    fin = m[2] === "" ? taille - 1 : Math.min(Number(m[2]), taille - 1);
  }
  if (debut >= taille || debut > fin) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${taille}` } });
  }
  return new Response(blob.slice(debut, fin + 1), {
    status: 206,
    headers: {
      "Content-Type": reponse.headers.get("Content-Type") || "application/octet-stream",
      "Content-Range": `bytes ${debut}-${fin}/${taille}`,
      "Content-Length": String(fin - debut + 1),
    },
  });
}

// Écran de repli quand une page est demandée sans réseau et sans copie en cache.
function pageHorsConnexion() {
  const html =
    '<!doctype html><html lang="fr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>Hors connexion</title>" +
    "<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;" +
    "flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;" +
    "text-align:center;background:#fff;color:#111}button,a{font:inherit;padding:12px 20px;" +
    "border-radius:12px;border:1px solid #888;background:transparent;color:inherit;text-decoration:none}" +
    "@media(prefers-color-scheme:dark){body{background:#111;color:#eee}}</style></head><body>" +
    "<h1>Hors connexion</h1>" +
    "<p>Cette page n&rsquo;est pas disponible sans réseau. Ta séance en cours reste enregistrée sur ton téléphone.</p>" +
    '<button onclick="location.reload()">Réessayer</button>' +
    '<a href="/musculation/seance">Reprendre ma séance</a>' +
    "</body></html>";
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

const DELAI_RESEAU_PAGE_MS = 4000;

// Pages Musculation : en salle le réseau est lent ou absent. L'écran de séance
// (statique, entièrement local) est servi depuis le cache et rafraîchi en
// arrière-plan ; les autres pages attendent le réseau au plus DELAI_RESEAU_PAGE_MS
// avant de se rabattre sur leur dernière copie.
async function repondrePageMusculation(event, url) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME);
  const enCache = await cache.match(request);
  const reseau = fetch(request).then((reponse) => {
    if (reponse.ok) cache.put(request, reponse.clone());
    return reponse;
  });

  if (url.pathname === PAGE_SEANCE) {
    if (enCache) {
      event.waitUntil(reseau.catch(() => {}));
      return enCache;
    }
    return reseau.catch(() => pageHorsConnexion());
  }

  if (!enCache) return reseau.catch(() => pageHorsConnexion());
  return Promise.race([
    reseau.catch(() => enCache),
    new Promise((resolve) => setTimeout(() => resolve(enCache), DELAI_RESEAU_PAGE_MS)),
  ]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (
    request.method === "POST" &&
    url.origin === self.location.origin &&
    url.pathname === "/collection/partage"
  ) {
    event.respondWith(mettreDeCotePartage(request));
    return;
  }

  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith(DOSSIER_ANIMATIONS) &&
    ANIMATIONS.includes(url.pathname.slice(DOSSIER_ANIMATIONS.length).replace(/\.(webm|webp)$/, ""))
  ) {
    event.respondWith(repondreAnimation(request));
    return;
  }

  if (request.mode === "navigate" && url.pathname.startsWith("/musculation")) {
    event.respondWith(repondrePageMusculation(event, url));
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/");

  if (!isStaticAsset) {
    event.respondWith(
      fetch(request).then((reponse) => {
        // Copie de l'accueil tenue à jour à chaque visite : sans cela, hors ligne,
        // il restait figé au jour de l'installation du service worker.
        if (request.mode === "navigate" && url.pathname === "/" && !url.search && reponse.ok && !reponse.redirected) {
          const copie = reponse.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put("/", copie)).catch(() => {}));
        }
        return reponse;
      }).catch(async () => {
        const enCache = await caches.match(request);
        if (enCache) return enCache;
        if (request.mode === "navigate") {
          // Seule la racine peut se rabattre sur l'accueil mis en cache : toute
          // autre page tombait sinon silencieusement sur l'accueil (et la
          // séance en cours semblait « éjectée »).
          if (url.pathname === "/") {
            const accueil = await caches.match("/");
            if (accueil) return accueil;
          }
          return pageHorsConnexion();
        }
        // Payload RSC / fetch interne du routeur : une vraie erreur réseau, que
        // Next sait gérer, plutôt que du HTML d'accueil pris pour un payload.
        return Response.error();
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          // Jamais de 404/500 en cache : ils seraient resservis indéfiniment.
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});

// Actions proposées sur les rappels de tâche (data.tacheId présent),
// pas sur les rappels de document. Les valeurs "reporter-*" correspondent
// aux clés attendues par /api/taches/[id]/reporter-rappel ; "marquer-fait"
// appelle /api/taches/[id]/marquer-fait.
const ACTIONS_REPORT_RAPPEL = [
  { action: "marquer-fait", title: "✓ Fait" },
  { action: "reporter-1j", title: "Demain" },
  { action: "reporter-1sem", title: "Semaine prochaine" },
];

// Fin de repos de la séance de musculation (voir supabase/functions/envoyer-rappel-repos).
// Si l'app est visible, elle sonne et vibre déjà elle-même : pas de doublon. Chrome
// autorise de ne rien afficher quand une fenêtre du site est au premier plan.
function notifierFinRepos(data) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    if (clients.some((c) => c.visibilityState === "visible")) return undefined;
    return self.registration.showNotification(data.title || "Repos terminé", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-badge-v2.png",
      tag: "repos",
      renotify: true,
      vibrate: [220, 90, 220],
      data: { url: data.url || "/musculation/seance" },
    });
  });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Charge utile non JSON : on affiche quand même la notification par défaut
    // (le navigateur en impose une avec userVisibleOnly).
  }
  if (data.type === "repos") {
    event.waitUntil(notifierFinRepos(data));
    return;
  }
  // Même `tag` = même sujet : un second envoi (nouvel essai du serveur après une
  // réponse perdue, rappel reporté) remplace le premier au lieu de s'empiler.
  const tag = data.tag || (data.tacheId ? `tache-${data.tacheId}` : undefined);
  event.waitUntil(
    self.registration.showNotification(data.title || "Kilio", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-badge-v2.png",
      ...(tag ? { tag, renotify: true } : {}),
      data: { url: data.url || "/agenda", tacheId: data.tacheId || null, echeance: data.echeance || null },
      actions: data.tacheId ? ACTIONS_REPORT_RAPPEL : [],
    })
  );
});

// Envoie l'action choisie dans la notification. Hors ligne, en erreur ou refusée,
// la notification fermée au tap revient avec ses boutons : sinon rien ne dirait
// que la tâche n'a pas été cochée ou que le rappel n'a pas été reporté.
async function envoyerActionTache(notification, chemin, corps, echec) {
  const { tacheId } = notification.data;
  try {
    const reponse = await fetch(`/api/taches/${tacheId}/${chemin}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    if (reponse.ok) return;
  } catch {
    // Pas de réseau : même suite qu'un refus du serveur.
  }
  await self.registration.showNotification(notification.title || "Kilio", {
    body: `${echec} Réessaie quand tu as du réseau.`,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-badge-v2.png",
    tag: `tache-${tacheId}`,
    data: notification.data,
    actions: ACTIONS_REPORT_RAPPEL,
  });
}

// Une notification n'ouvre que l'app : toute adresse d'un autre site est remplacée par l'Agenda.
function cheminInterne(url) {
  try {
    if (url && new URL(url, self.location.origin).origin === self.location.origin) return url;
  } catch {
    // Adresse illisible : Agenda ci-dessous.
  }
  return "/agenda";
}

self.addEventListener("notificationclick", (event) => {
  const { action, notification } = event;
  const url = cheminInterne(notification.data?.url);
  const tacheId = notification.data?.tacheId;

  if (action === "marquer-fait" && tacheId) {
    notification.close();
    // L'échéance vue dans la notification protège une récurrente d'une
    // double coche (tap répété, nouvel essai après réponse perdue).
    const corps = { echeance: notification.data?.echeance || null };
    event.waitUntil(envoyerActionTache(notification, "marquer-fait", corps, "La tâche n'a pas été cochée."));
    return;
  }

  if (action.startsWith("reporter-") && tacheId) {
    notification.close();
    const corps = { delai: action.slice("reporter-".length) };
    event.waitUntil(envoyerActionTache(notification, "reporter-rappel", corps, "Le rappel n'a pas été reporté."));
    return;
  }

  notification.close();
  // Comparaison sur le pathname (pas l'URL complète) : une fenêtre déjà
  // ouverte sur /agenda est réutilisée même si son ?tache= diffère (ou est
  // absent) de celui de la notification cliquée, plutôt que d'ouvrir une
  // nouvelle fenêtre à chaque notification.
  event.waitUntil(ouvrirApp());

  function ouvrirApp(cible = url) {
    const path = new URL(cible, self.location.origin).pathname;
    return self.clients.matchAll({ type: "window" }).then(async (clients) => {
      // Ne réutiliser focus() que si la fenêtre est déjà au premier plan :
      // sur Android, appeler focus() sur une fenêtre PWA en arrière-plan ou
      // minimisée ne la ramène pas fiablement au premier plan (limite
      // Chromium connue) — elle est bien navigate()-ée en silence, mais
      // reste invisible tant que l'utilisateur ne relance pas l'app
      // lui-même. openWindow() est le seul chemin fiable pour ramener une
      // instance PWA existante au premier plan dans ce cas.
      const existing = clients.find((c) => c.focused && new URL(c.url).pathname === path);
      if (existing) {
        if ("navigate" in existing) {
          try {
            await existing.navigate(cible);
          } catch {
            // navigate() peut échouer selon le navigateur : la fenêtre
            // existante est quand même mise au premier plan ci-dessous,
            // simplement pas repositionnée sur la bonne tâche/jour.
          }
        }
        return existing.focus();
      }
      return self.clients.openWindow(cible);
    });
  }
});
