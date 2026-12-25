import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import type { Capture } from "./compute";

type Ligne = { id: string; contenu: ArrayBuffer; type: string; cree_le: string; erreur?: string };
// Base du téléphone : survit au rechargement du module (app fermée puis rouverte).
const base = vi.hoisted(() => ({ lignes: new Map<string, unknown>(), enPanne: false }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    captures_photos: {
      toArray: async () => [...base.lignes.values()],
      get: async (id: string) => base.lignes.get(id),
      put: async (l: Ligne) => {
        if (base.enPanne) throw new Error("QuotaExceededError");
        base.lignes.set(l.id, l);
      },
      update: async (id: string, patch: Partial<Ligne>) => void base.lignes.set(id, { ...(base.lignes.get(id) as Ligne), ...patch }),
      delete: async (id: string) => void base.lignes.delete(id),
    },
  },
}));
vi.mock("@/app/actions/captures", () => ({ supprimerCapture: vi.fn(async () => ({ ok: true, data: null })) }));

let magasin: typeof import("./photosLocales");
let client: QueryClient;
let supprimerCapture: ReturnType<typeof vi.fn>;
const envoi = vi.fn<(id: string) => Response | Promise<Response>>();

const recue = (id: string): Capture => ({ id, texte: "Photo", creeLe: "2026-12-25T10:00:00Z", etat: "a_analyser", propositions: [], classee: false, photo: { url: "https://s/x", gardee: null } });
const accepter = (id: string) => Response.json({ capture: recue(id) });
const reseau = (enLigne: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(enLigne);
const fichier = (contenu: BlobPart = "photo") => new File([contenu], "IMG.jpg", { type: "image/jpeg" });
const affichees = () => renderHook(() => magasin.usePhotosLocales()).result.current;
const prendre = () => act(() => magasin.capturerPhoto(client, fichier()));
const envoyer = () => act(() => magasin.envoyerPhotos(client));
const enBase = () => [...base.lignes.values()] as Ligne[];

async function ouvrirApp() {
  vi.resetModules();
  magasin = await import("./photosLocales");
  supprimerCapture = vi.mocked((await import("@/app/actions/captures")).supprimerCapture) as unknown as ReturnType<typeof vi.fn>;
}

beforeEach(async () => {
  vi.clearAllMocks();
  base.lignes.clear();
  base.enPanne = false;
  client = new QueryClient();
  client.setQueryData(queryKeys.captures, []);
  reseau(true);
  envoi.mockReset().mockImplementation(accepter);
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => envoi(String((init.body as FormData).get("id")))));
  let n = 0;
  // Absents de jsdom.
  Object.assign(URL, { createObjectURL: () => `blob:${++n}`, revokeObjectURL: () => {} });
  await ouvrirApp();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("photos gardées sur le téléphone", () => {
  it("écrite avant l'envoi, retirée seulement une fois confirmée", async () => {
    envoi.mockImplementation((id) => {
      expect(enBase().map((l) => l.id)).toEqual([id]);
      return accepter(id);
    });
    expect(await prendre()).toBeNull();
    expect(affichees()).toMatchObject([{ enEnvoi: false, erreur: null }]);
    expect(await envoyer()).toBe(0);
    expect(enBase()).toEqual([]);
    expect(affichees()).toEqual([]);
    expect(client.getQueryData<Capture[]>(queryKeys.captures)).toHaveLength(1);
  });

  it("hors ligne puis app fermée : retrouvée à l'ouverture, envoyée une seule fois avec le même id", async () => {
    reseau(false);
    await prendre();
    expect(await envoyer()).toBe(1);
    expect(envoi).not.toHaveBeenCalled();
    const { id } = enBase()[0];

    await ouvrirApp();
    await act(() => magasin.relirePhotosLocales());
    expect(affichees()).toMatchObject([{ id }]);
    reseau(true);
    await act(() => Promise.all([magasin.envoyerPhotos(client), magasin.envoyerPhotos(client)]));
    expect(envoi.mock.calls).toEqual([[id]]);
    expect(enBase()).toEqual([]);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ["réseau coupé", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["serveur en panne ou migration absente", () => Response.json({ error: "x" }, { status: 503 })],
    ["portail Wi-Fi qui répond 200", () => new Response("<html>connecte-toi</html>")],
    ["autre capture confirmée", () => accepter("autre")],
  ])("%s : la photo reste et repart ensuite", async (_nom, reponse) => {
    await prendre();
    envoi.mockImplementationOnce(reponse);
    expect(await envoyer()).toBe(1);
    expect(enBase()).toHaveLength(1);
    expect(affichees()).toMatchObject([{ enEnvoi: false, erreur: null }]);
    expect(await envoyer()).toBe(0);
    expect(enBase()).toEqual([]);
  });

  it("refusée par le serveur : gardée avec le motif, sans nouvel essai, sans bloquer les autres", async () => {
    await prendre();
    await prendre();
    envoi.mockImplementationOnce(() => Response.json({ error: "Cette photo est illisible." }, { status: 415 }));
    expect(await envoyer()).toBe(0);
    expect(enBase()).toMatchObject([{ erreur: "Cette photo est illisible." }]);
    expect(affichees()).toMatchObject([{ erreur: "Cette photo est illisible." }]);
    await envoyer();
    expect(envoi).toHaveBeenCalledTimes(2);
  });

  it("supprimée pendant l'envoi : elle ne réapparaît pas", async () => {
    await prendre();
    const { id } = enBase()[0];
    envoi.mockImplementation(async (recu) => {
      await magasin.oublierPhotoLocale(id);
      return accepter(recu);
    });
    await envoyer();
    expect(supprimerCapture).toHaveBeenCalledWith(id);
    expect(affichees()).toEqual([]);
    expect(client.getQueryData(queryKeys.captures)).toEqual([]);
  });

  it("stockage du téléphone refusé : envoyée directement, ou signalée", async () => {
    base.enPanne = true;
    expect(await prendre()).toBeNull();
    expect(client.getQueryData<Capture[]>(queryKeys.captures)).toHaveLength(1);
    reseau(false);
    expect(await prendre()).toMatch(/Impossible de garder ta photo/);
  });

  it("fichier vide, trop lourd ou que le navigateur ne sait pas ouvrir : dit tout de suite", async () => {
    expect(await magasin.capturerPhoto(client, fichier(""))).toMatch(/illisible/);
    expect(await magasin.capturerPhoto(client, fichier(new Uint8Array(4 * 1024 * 1024)))).toMatch(/trop lourde/);
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("HEIC")));
    expect(await magasin.capturerPhoto(client, fichier())).toMatch(/illisible/);
    expect(enBase()).toEqual([]);
  });
});
