import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Charge le vrai public/sw.js (script non bundlé, servi tel quel) dans un
// faux `self` pour tester son comportement réel plutôt qu'une copie qui
// pourrait diverger du fichier déployé.
const swSource = readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");

type FakeClient = {
  url: string;
  focused: boolean;
  focus: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
};

function chargerServiceWorker() {
  const listeners: Record<string, (event: unknown) => unknown> = {};
  const self = {
    location: { origin: "https://kilio.test" },
    addEventListener: (type: string, handler: (event: unknown) => unknown) => {
      listeners[type] = handler;
    },
    skipWaiting: vi.fn(),
    clients: {
      matchAll: vi.fn(),
      openWindow: vi.fn(),
      claim: vi.fn(),
    },
    registration: { showNotification: vi.fn() },
  };
  const fetchFictif = vi.fn().mockResolvedValue({ ok: true });
  const executer = new Function("self", "caches", "fetch", swSource);
  executer(self, { open: vi.fn(), keys: vi.fn(), delete: vi.fn() }, fetchFictif);
  return { self, listeners, fetchFictif };
}

function creerNotification(url: string, tacheId: string) {
  return { data: { url, tacheId }, close: vi.fn() };
}

// CLICK-PATH-605 : un tap sur une notification de rappel de tâche doit
// ramener la PWA au premier plan même si son window client est en
// arrière-plan/minimisé sur Android — `focus()` seul ne le garantit pas
// (limite Chromium connue), il faut passer par `openWindow()` dans ce cas.
describe("sw.js notificationclick (CLICK-PATH-605)", () => {
  it("appelle openWindow() plutôt que focus() quand la fenêtre existante n'est pas au premier plan", async () => {
    const { self, listeners } = chargerServiceWorker();
    const fenetreArrierePlan: FakeClient = {
      url: "https://kilio.test/agenda",
      focused: false,
      focus: vi.fn().mockResolvedValue(undefined),
      navigate: vi.fn().mockResolvedValue(undefined),
    };
    self.clients.matchAll.mockResolvedValue([fenetreArrierePlan]);

    let attendu: Promise<unknown> = Promise.resolve();
    const event = {
      action: "",
      notification: creerNotification("/agenda?tache=abc", "abc"),
      waitUntil: (promise: Promise<unknown>) => {
        attendu = promise;
      },
    };

    listeners.notificationclick(event);
    await attendu;

    expect(self.clients.openWindow).toHaveBeenCalledWith("/agenda?tache=abc");
    expect(fenetreArrierePlan.focus).not.toHaveBeenCalled();
  });

  it("réutilise focus() + navigate() sans openWindow() quand la fenêtre existante est déjà au premier plan", async () => {
    const { self, listeners } = chargerServiceWorker();
    const fenetreAuPremierPlan: FakeClient = {
      url: "https://kilio.test/agenda",
      focused: true,
      focus: vi.fn().mockResolvedValue(undefined),
      navigate: vi.fn().mockResolvedValue(undefined),
    };
    self.clients.matchAll.mockResolvedValue([fenetreAuPremierPlan]);

    let attendu: Promise<unknown> = Promise.resolve();
    const event = {
      action: "",
      notification: creerNotification("/agenda?tache=xyz", "xyz"),
      waitUntil: (promise: Promise<unknown>) => {
        attendu = promise;
      },
    };

    listeners.notificationclick(event);
    await attendu;

    expect(fenetreAuPremierPlan.navigate).toHaveBeenCalledWith("/agenda?tache=xyz");
    expect(fenetreAuPremierPlan.focus).toHaveBeenCalled();
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it.each(["https://ailleurs.test/agenda", "//ailleurs.test/", "javascript:alert(1)"])(
    "ouvre l'Agenda plutôt qu'une adresse d'un autre site (%s)",
    async (adresse) => {
      const { self, listeners } = chargerServiceWorker();
      self.clients.matchAll.mockResolvedValue([]);
      let attendu: Promise<unknown> = Promise.resolve();
      listeners.notificationclick({
        action: "",
        notification: creerNotification(adresse, "abc"),
        waitUntil: (promise: Promise<unknown>) => {
          attendu = promise;
        },
      });
      await attendu;
      expect(self.clients.openWindow).toHaveBeenCalledWith("/agenda");
    }
  );
});

async function cliquer(sw: ReturnType<typeof chargerServiceWorker>, action: string) {
  let attendu: Promise<unknown> = Promise.resolve();
  const notification = {
    title: "Appeler",
    data: { url: "/agenda", tacheId: "abc", echeance: "2026-12-31" },
    close: vi.fn(),
  };
  sw.listeners.notificationclick({ action, notification, waitUntil: (p: Promise<unknown>) => (attendu = p) });
  await attendu;
  return notification;
}

describe("sw.js : boutons d'un rappel de tâche", () => {
  it("« Fait » envoie l'échéance vue et ne réaffiche rien si le serveur a répondu", async () => {
    const sw = chargerServiceWorker();
    await cliquer(sw, "marquer-fait");
    expect(sw.fetchFictif).toHaveBeenCalledWith(
      "/api/taches/abc/marquer-fait",
      expect.objectContaining({ body: JSON.stringify({ echeance: "2026-12-31" }) })
    );
    expect(sw.self.registration.showNotification).not.toHaveBeenCalled();
  });

  it.each([
    ["marquer-fait", "hors ligne", () => Promise.reject(new TypeError("Failed to fetch")), "pas été cochée"],
    ["marquer-fait", "en erreur", () => Promise.resolve({ ok: false, status: 500 }), "pas été cochée"],
    ["reporter-1j", "hors ligne", () => Promise.reject(new TypeError("Failed to fetch")), "pas été reporté"],
  ])("%s %s : la notification revient avec ses boutons", async (action, _cas, reponse, texte) => {
    const sw = chargerServiceWorker();
    sw.fetchFictif.mockImplementation(reponse);
    const notification = await cliquer(sw, action);
    expect(sw.self.registration.showNotification).toHaveBeenCalledWith(
      "Appeler",
      expect.objectContaining({ body: expect.stringContaining(texte), tag: "tache-abc", data: notification.data })
    );
    expect(sw.self.registration.showNotification.mock.calls[0][1].actions).toHaveLength(3);
  });
});

describe("sw.js push : une notification par sujet", () => {
  it.each([
    [{ tacheId: "abc" }, "tache-abc"],
    [{ tag: "evenement-9" }, "evenement-9"],
    [{ title: "Sans sujet" }, undefined],
  ])("%o", (donnees, tag) => {
    const { self, listeners } = chargerServiceWorker();
    listeners.push({ data: { json: () => donnees }, waitUntil: vi.fn() });
    expect(self.registration.showNotification.mock.calls[0][1].tag).toBe(tag);
  });
});

describe("sw.js : accueil hors ligne", () => {
  it("garde la copie de la dernière visite, pas celle de l'installation", async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const listeners: Record<string, (event: unknown) => unknown> = {};
    const self = { location: { origin: "https://kilio.test" }, addEventListener: (t: string, h: (e: unknown) => unknown) => (listeners[t] = h) };
    const page = { ok: true, redirected: false, clone: () => "copie" };
    new Function("self", "caches", "fetch", swSource)(self, { open: async () => ({ put }), match: vi.fn() }, async () => page);

    let reponse: unknown;
    const attentes: Promise<unknown>[] = [];
    listeners.fetch({
      request: { method: "GET", mode: "navigate", url: "https://kilio.test/" },
      respondWith: (r: unknown) => (reponse = r),
      waitUntil: (p: Promise<unknown>) => attentes.push(p),
    });
    expect(await reponse).toBe(page);
    await Promise.all(attentes);
    expect(put).toHaveBeenCalledWith("/", "copie");
  });
});
