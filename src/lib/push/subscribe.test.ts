import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ saveSubscription: vi.fn(), deleteSubscription: vi.fn() }));
vi.mock("@/app/actions/notifications", () => actions);

import { getExistingSubscription, isPushSupported, resynchroniserAbonnement, subscribeToPush, unsubscribeFromPush } from "./subscribe";

const unsubscribe = vi.fn();
const subscribe = vi.fn();
const getSubscription = vi.fn();

function installerPush() {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve({ pushManager: { subscribe, getSubscription } }) },
  });
  vi.stubGlobal("PushManager", class {});
  localStorage.clear();
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn().mockResolvedValue("granted") });
}

const abonnement = (json: unknown) => ({ toJSON: () => json, unsubscribe, endpoint: "https://push.example.com/abc" });
const JSON_OK = { endpoint: "https://push.example.com/abc", keys: { p256dh: "pk", auth: "au" } };

beforeEach(() => {
  vi.resetAllMocks();
  unsubscribe.mockResolvedValue(true);
  installerPush();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "AQAB");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  // @ts-expect-error nettoyage du stub navigateur
  delete navigator.serviceWorker;
});

describe("isPushSupported / getExistingSubscription", () => {
  it("faux sans PushManager, et pas d'abonnement lu", async () => {
    vi.stubGlobal("PushManager", undefined);
    delete (window as unknown as Record<string, unknown>).PushManager;
    expect(isPushSupported()).toBe(false);
    expect(await getExistingSubscription()).toBeNull();
    expect(getSubscription).not.toHaveBeenCalled();
  });

  it("renvoie l'abonnement existant du navigateur", async () => {
    const sub = abonnement(JSON_OK);
    getSubscription.mockResolvedValue(sub);
    expect(isPushSupported()).toBe(true);
    expect(await getExistingSubscription()).toBe(sub);
  });

  it("service worker jamais prêt : échoue au bout de 10 s au lieu d'attendre sans fin", async () => {
    vi.useFakeTimers();
    try {
      Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: new Promise(() => {}) } });
      const attente = expect(getExistingSubscription()).rejects.toThrow(/Service worker/);
      await vi.advanceTimersByTimeAsync(10_000);
      await attente;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("subscribeToPush", () => {
  it("enregistre l'abonnement côté serveur", async () => {
    subscribe.mockResolvedValue(abonnement(JSON_OK));
    await subscribeToPush();
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(actions.saveSubscription).toHaveBeenCalledWith({ endpoint: JSON_OK.endpoint, keys: { p256dh: "pk", auth: "au" } });
  });

  it("convertit la clé VAPID base64url en octets", async () => {
    subscribe.mockResolvedValue(abonnement(JSON_OK));
    await subscribeToPush();
    const cle = subscribe.mock.calls[0][0].applicationServerKey as Uint8Array;
    expect(Array.from(cle)).toEqual([1, 0, 1]);
  });

  it("échoue sans support navigateur", async () => {
    delete (window as unknown as Record<string, unknown>).PushManager;
    await expect(subscribeToPush()).rejects.toThrow(/pas supportées/);
  });

  it("échoue sans clé VAPID publique, avant de demander la permission", async () => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    await expect(subscribeToPush()).rejects.toThrow(/VAPID/);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("échoue si la permission est refusée", async () => {
    vi.mocked(Notification.requestPermission).mockResolvedValue("denied");
    await expect(subscribeToPush()).rejects.toThrow(/refusée/);
    expect(subscribe).not.toHaveBeenCalled();
  });

  it.each([["sans endpoint", { keys: { p256dh: "a", auth: "b" } }], ["sans clé auth", { endpoint: "https://x.y/z", keys: { p256dh: "a" } }], ["sans clés", { endpoint: "https://x.y/z" }]])(
    "annule l'abonnement navigateur s'il est invalide (%s)",
    async (_n, json) => {
      subscribe.mockResolvedValue(abonnement(json));
      await expect(subscribeToPush()).rejects.toThrow(/invalide/);
      expect(unsubscribe).toHaveBeenCalledTimes(1);
      expect(actions.saveSubscription).not.toHaveBeenCalled();
    }
  );

  it("désabonne le navigateur et relance l'erreur si l'enregistrement serveur échoue", async () => {
    subscribe.mockResolvedValue(abonnement(JSON_OK));
    actions.saveSubscription.mockRejectedValue(new Error("serveur"));
    await expect(subscribeToPush()).rejects.toThrow("serveur");
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("relance l'erreur d'origine même si le désabonnement échoue aussi", async () => {
    subscribe.mockResolvedValue(abonnement(JSON_OK));
    actions.saveSubscription.mockRejectedValue(new Error("serveur"));
    unsubscribe.mockRejectedValue(new Error("unsub"));
    await expect(subscribeToPush()).rejects.toThrow("serveur");
  });

  it("propage l'échec de pushManager.subscribe sans rien enregistrer", async () => {
    subscribe.mockRejectedValue(new Error("AbortError"));
    await expect(subscribeToPush()).rejects.toThrow("AbortError");
    expect(actions.saveSubscription).not.toHaveBeenCalled();
  });
});

describe("unsubscribeFromPush", () => {
  it("ne fait rien sans abonnement", async () => {
    getSubscription.mockResolvedValue(null);
    await unsubscribeFromPush();
    expect(actions.deleteSubscription).not.toHaveBeenCalled();
  });

  it("supprime côté serveur puis côté navigateur", async () => {
    getSubscription.mockResolvedValue(abonnement(JSON_OK));
    await unsubscribeFromPush();
    expect(actions.deleteSubscription).toHaveBeenCalledWith("https://push.example.com/abc");
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("garde l'abonnement navigateur si la suppression serveur échoue", async () => {
    getSubscription.mockResolvedValue(abonnement(JSON_OK));
    actions.deleteSubscription.mockRejectedValue(new Error("serveur"));
    await expect(unsubscribeFromPush()).rejects.toThrow("serveur");
    expect(unsubscribe).not.toHaveBeenCalled();
  });
});

describe("resynchroniserAbonnement", () => {
  it("redonne au serveur l'abonnement du navigateur, une seule fois par jour", async () => {
    getSubscription.mockResolvedValue(abonnement(JSON_OK));
    await resynchroniserAbonnement();
    await resynchroniserAbonnement();
    expect(actions.saveSubscription).toHaveBeenCalledTimes(1);
    expect(actions.saveSubscription).toHaveBeenCalledWith({ endpoint: JSON_OK.endpoint, keys: { p256dh: "pk", auth: "au" } });
  });

  it("abonnement perdu par le navigateur : réabonne l'appareil", async () => {
    localStorage.setItem("kilio-push-confirme", "2026-01-01");
    getSubscription.mockResolvedValue(null);
    subscribe.mockResolvedValue(abonnement(JSON_OK));
    await resynchroniserAbonnement();
    expect(actions.saveSubscription).toHaveBeenCalledTimes(1);
  });

  it("jamais activé ou désactivé ici : ne réabonne pas", async () => {
    getSubscription.mockResolvedValue(abonnement(JSON_OK));
    await resynchroniserAbonnement();
    await unsubscribeFromPush();
    getSubscription.mockResolvedValue(null);
    await resynchroniserAbonnement();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("échec du serveur : silencieux, et retenté à la prochaine ouverture", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    getSubscription.mockResolvedValue(abonnement(JSON_OK));
    actions.saveSubscription.mockRejectedValueOnce(new Error("serveur"));
    await expect(resynchroniserAbonnement()).resolves.toBeUndefined();
    await resynchroniserAbonnement();
    expect(actions.saveSubscription).toHaveBeenCalledTimes(2);
  });
});
