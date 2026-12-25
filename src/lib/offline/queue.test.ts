import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = { id?: number; module: string; action_name: string; payload: unknown[]; created_at: string; tentatives?: number; premier_echec_le?: string };

// Faux Dexie en mémoire : seule la surface utilisée par queue.ts.
const etat = vi.hoisted(() => ({ lignes: [] as Ligne[], prochainId: 1 }));

vi.mock("./db", () => {
  const table = {
    toArray: async () => [...etat.lignes],
    orderBy: (champ: "id" | "created_at") => ({
      toArray: async () =>
        [...etat.lignes].sort((a, b) => (a[champ]! < b[champ]! ? -1 : a[champ]! > b[champ]! ? 1 : a.id! - b.id!)),
    }),
    get: async (id: number) => etat.lignes.find((l) => l.id === id),
    add: async (l: Ligne) => {
      etat.lignes.push({ ...l, id: etat.prochainId++ });
    },
    bulkDelete: async (ids: number[]) => {
      etat.lignes = etat.lignes.filter((l) => !ids.includes(l.id!));
    },
    delete: async (id: number) => {
      etat.lignes = etat.lignes.filter((l) => l.id !== id);
    },
    update: async (id: number, patch: Partial<Ligne>) => {
      etat.lignes = etat.lignes.map((l) => (l.id === id ? { ...l, ...patch } : l));
    },
    count: async () => etat.lignes.length,
  };
  return { db: { pending_actions: table, transaction: async (_m: string, _t: unknown, fn: () => Promise<void>) => fn() } };
});

vi.mock("@/components/toast/toast-store", () => ({ showToast: vi.fn() }));
vi.mock("@/app/actions/taches", () => ({ setTacheFait: vi.fn(), deleteTache: vi.fn() }));
vi.mock("@/app/actions/notes", () => ({ toggleNoteItem: vi.fn(), deleteNote: vi.fn(), toggleEpingle: vi.fn() }));
vi.mock("@/app/actions/courses", () => ({
  createCourseItem: vi.fn(),
  toggleCourseItem: vi.fn(),
  deleteCourseItem: vi.fn(),
  updateCourseItem: vi.fn(),
  deleteCourseItems: vi.fn(),
  restoreCourseItems: vi.fn(),
  ajouterArticlesCourses: vi.fn(),
}));
vi.mock("@/app/actions/habitudes", () => ({ enregistrerEntreeHabitude: vi.fn(), supprimerHabitude: vi.fn() }));
vi.mock("@/app/actions/pharmacie", () => ({ noterCarte: vi.fn() }));
vi.mock("@/app/actions/captures", () => ({ creerCapture: vi.fn() }));

import { showToast } from "@/components/toast/toast-store";
import { setTacheFait, deleteTache } from "@/app/actions/taches";
import { toggleNoteItem, toggleEpingle } from "@/app/actions/notes";
import { toggleCourseItem } from "@/app/actions/courses";
import { deposer, deposerAvantDepart, enqueueAction, EVENEMENT_FILE_AJOUT, flushQueue, lireEnAttente, recupererDepots, retirerDepots } from "./queue";
import { db } from "./db";
import { creerCapture } from "@/app/actions/captures";
import { noterCarte } from "@/app/actions/pharmacie";
import { oublierActionsPerimees } from "./perimees";

let horloge = 0;
// Premier échec ancien : l'abandon exige aussi 24 h écoulées (flush-policy.ts).
const PREMIER_ECHEC_ANCIEN = "2020-01-01T00:00:00.000Z";

function ajouter(module: string, action_name: string, payload: unknown[], tentatives?: number) {
  // created_at croissant et déterministe pour fixer l'ordre de rejeu.
  etat.lignes.push({
    id: etat.prochainId++,
    module,
    action_name,
    payload,
    created_at: new Date(1_700_000_000_000 + horloge++ * 1000).toISOString(),
    ...(tentatives === undefined ? {} : { tentatives, premier_echec_le: PREMIER_ECHEC_ANCIEN }),
  });
}

beforeEach(() => {
  etat.lignes = [];
  etat.prochainId = 1;
  horloge = 0;
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("enqueueAction", () => {
  it("ajoute l'action avec created_at et émet l'évènement de mise en file", async () => {
    const ecoute = vi.fn();
    window.addEventListener(EVENEMENT_FILE_AJOUT, ecoute);
    await enqueueAction("notes", "toggleNoteItem", ["n1", true]);
    window.removeEventListener(EVENEMENT_FILE_AJOUT, ecoute);

    expect(etat.lignes).toHaveLength(1);
    expect(etat.lignes[0]).toMatchObject({ module: "notes", action_name: "toggleNoteItem", payload: ["n1", true] });
    expect(typeof etat.lignes[0].created_at).toBe("string");
    expect(ecoute).toHaveBeenCalledTimes(1);
  });

  it("ne garde que la dernière coche d'une même tâche", async () => {
    await enqueueAction("taches", "setTacheFait", ["t1", true]);
    await enqueueAction("taches", "setTacheFait", ["t2", true]);
    await enqueueAction("taches", "setTacheFait", ["t1", false]);

    expect(etat.lignes.map((l) => l.payload)).toEqual([["t2", true], ["t1", false]]);
  });

  it("n'écrase pas les actions qui ne sont pas des états absolus", async () => {
    await enqueueAction("taches", "deleteTache", ["t1"]);
    await enqueueAction("taches", "deleteTache", ["t1"]);
    expect(etat.lignes).toHaveLength(2);
  });
});

describe("flushQueue", () => {
  it("ne fait rien sur une file vide", async () => {
    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 0 });
    expect(showToast).not.toHaveBeenCalled();
  });

  it("rejoue dans l'ordre, vide la file et annonce le nombre d'actions", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    ajouter("taches", "deleteTache", ["t2"]);
    const ordre: string[] = [];
    vi.mocked(setTacheFait).mockImplementation(async () => void ordre.push("fait"));
    vi.mocked(deleteTache).mockImplementation(async () => void ordre.push("delete"));

    expect(await flushQueue()).toEqual({ synced: 2, abandoned: 0, restantes: 0 });
    expect(ordre).toEqual(["fait", "delete"]);
    expect(setTacheFait).toHaveBeenCalledWith("t1", true);
    expect(showToast).toHaveBeenCalledWith("2 actions synchronisées");
  });

  it("accorde le singulier pour une seule action", async () => {
    ajouter("taches", "deleteTache", ["t2"]);
    await flushQueue();
    expect(showToast).toHaveBeenCalledWith("1 action synchronisée");
  });

  it("s'arrête sur une erreur réseau sans compter de tentative", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    ajouter("taches", "deleteTache", ["t2"]);
    vi.mocked(setTacheFait).mockRejectedValue(new Error("Failed to fetch"));

    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 2 });
    expect(deleteTache).not.toHaveBeenCalled();
    expect(etat.lignes[0].tentatives).toBeUndefined();
  });

  it("compte une tentative sur une erreur serveur puis s'arrête", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    ajouter("taches", "deleteTache", ["t2"]);
    vi.mocked(setTacheFait).mockRejectedValue(new Error("Erreur serveur"));

    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 2 });
    expect(etat.lignes[0].tentatives).toBe(1);
    expect(deleteTache).not.toHaveBeenCalled();
  });

  it("rejoue notes.toggleEpingle et ne garde que la dernière intention par note", async () => {
    await enqueueAction("notes", "toggleEpingle", ["n1", true]);
    await enqueueAction("notes", "toggleEpingle", ["n1", false]);
    await enqueueAction("notes", "toggleEpingle", ["n2", true]);
    expect(etat.lignes.map((l) => l.payload)).toEqual([["n1", false], ["n2", true]]);

    expect(await flushQueue()).toEqual({ synced: 2, abandoned: 0, restantes: 0 });
    expect(toggleEpingle).toHaveBeenCalledWith("n1", false);
    expect(toggleEpingle).toHaveBeenCalledWith("n2", true);
    expect(toggleEpingle).toHaveBeenCalledTimes(2);
  });

  it("abandonne l'action au 3e échec non réseau et continue avec les suivantes", async () => {
    ajouter("taches", "setTacheFait", ["t1", true], 2);
    ajouter("notes", "toggleNoteItem", ["n1", true]);
    vi.mocked(setTacheFait).mockRejectedValue(new Error("Erreur serveur"));

    expect(await flushQueue()).toEqual({ synced: 1, abandoned: 1, restantes: 0 });
    expect(toggleNoteItem).toHaveBeenCalledWith("n1", true);
    expect(showToast).toHaveBeenCalledWith("1 action synchronisée");
    expect(showToast).toHaveBeenCalledWith("1 action hors ligne n'a pas pu être synchronisée et a été abandonnée.", 5000);
  });

  it("purge sans appel serveur une action courses visant un id temporaire", async () => {
    ajouter("courses", "toggleCourseItem", ["temp-123", true]);
    ajouter("notes", "toggleNoteItem", ["n1", true]);

    expect(await flushQueue()).toEqual({ synced: 1, abandoned: 1, restantes: 0 });
    expect(toggleCourseItem).not.toHaveBeenCalled();
  });

  it("conserve en file une action dont le module ou le nom est inconnu et continue", async () => {
    ajouter("inconnu", "nimporte", []);
    ajouter("taches", "actionDisparue", []);
    ajouter("notes", "toggleNoteItem", ["n1", true]);

    expect(await flushQueue()).toEqual({ synced: 1, abandoned: 0, restantes: 2 });
    expect(toggleNoteItem).toHaveBeenCalledWith("n1", true);
    expect(etat.lignes.map((l) => l.action_name)).toEqual(["nimporte", "actionDisparue"]);
  });

  it("n'abandonne pas au 3e échec non réseau tant que le délai minimal n'est pas écoulé", async () => {
    ajouter("taches", "setTacheFait", ["t1", true], 2);
    etat.lignes[0].premier_echec_le = new Date().toISOString();
    vi.mocked(setTacheFait).mockRejectedValue(new Error("Erreur serveur"));

    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 1 });
    expect(etat.lignes[0].tentatives).toBe(3);
  });

  it("pluralise le message d'abandon", async () => {
    ajouter("taches", "setTacheFait", ["t1", true], 2);
    ajouter("taches", "deleteTache", ["t2"], 2);
    vi.mocked(setTacheFait).mockRejectedValue(new Error("ko"));
    vi.mocked(deleteTache).mockRejectedValue(new Error("ko"));

    expect(await flushQueue()).toMatchObject({ abandoned: 2 });
    expect(showToast).toHaveBeenCalledWith("2 actions hors ligne n'ont pas pu être synchronisées et ont été abandonnées.", 5000);
  });

  it("signale qu'il reste des actions quand un rejeu est déjà en cours", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    let liberer: () => void = () => {};
    vi.mocked(setTacheFait).mockImplementation(() => new Promise<void>((r) => (liberer = r)));

    const premier = flushQueue();
    await vi.waitFor(() => expect(setTacheFait).toHaveBeenCalled());
    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 1 });

    liberer();
    expect(await premier).toMatchObject({ synced: 1 });
  });
});

describe("flushQueue : fiabilité (lot D)", () => {
  beforeEach(() => {
    vi.mocked(setTacheFait).mockReset().mockResolvedValue(undefined);
    vi.mocked(deleteTache).mockReset().mockResolvedValue(undefined);
    vi.mocked(toggleNoteItem).mockReset().mockResolvedValue(undefined);
    vi.mocked(toggleCourseItem).mockReset().mockResolvedValue(undefined);
  });

  it("n'exécute pas une coche annulée pendant le rejeu (décoche mise en file entre-temps)", async () => {
    ajouter("taches", "deleteTache", ["t0"]);
    ajouter("taches", "setTacheFait", ["t1", true, "2026-12-22"]);
    // Pendant l'envoi de la première action, l'utilisateur décoche t1 : la coche
    // en attente est retirée de la base, mais figurait déjà dans l'instantané.
    vi.mocked(deleteTache).mockImplementation(async () => {
      await enqueueAction("taches", "setTacheFait", ["t1", false, "2026-12-22"]);
    });

    await flushQueue();
    expect(setTacheFait).not.toHaveBeenCalledWith("t1", true, "2026-12-22");
    await flushQueue();
    expect(vi.mocked(setTacheFait).mock.calls).toEqual([["t1", false, "2026-12-22"]]);
  });

  it("rejoue dans l'ordre des gestes même si l'horloge du téléphone a reculé", async () => {
    ajouter("courses", "toggleCourseItem", ["c1", true]);
    ajouter("courses", "toggleCourseItem", ["c1", false]);
    etat.lignes[1].created_at = "2020-01-01T00:00:00.000Z";

    await flushQueue();
    expect(vi.mocked(toggleCourseItem).mock.calls).toEqual([["c1", true], ["c1", false]]);
  });

  it.each([
    ["action inconnue du serveur (déploiement)", Object.assign(new Error('Server Action "x" was not found on the server.'), { name: "UnrecognizedActionError" })],
    ["réponse illisible (portail captif, 502)", new Error("An unexpected response was received from the server.")],
    ["réponse coupée", new Error("Connection closed.")],
  ])("n'abandonne jamais sur une panne passagère : %s", async (_nom, erreur) => {
    ajouter("taches", "setTacheFait", ["t1", true], 5);
    vi.mocked(setTacheFait).mockRejectedValue(erreur);

    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 1 });
    expect(etat.lignes[0].tentatives).toBe(5);
  });

  it("un échec serveur ne bloque que son module : les autres modules passent", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    ajouter("taches", "deleteTache", ["t2"]);
    ajouter("notes", "toggleNoteItem", ["n1", true]);
    vi.mocked(setTacheFait).mockRejectedValue(new Error("Erreur serveur"));

    expect(await flushQueue()).toEqual({ synced: 1, abandoned: 0, restantes: 2 });
    expect(deleteTache).not.toHaveBeenCalled();
    expect(toggleNoteItem).toHaveBeenCalledWith("n1", true);
  });
});

describe("oublierActionsPerimees : écriture directe réussie alors qu'une ancienne attend", () => {
  it("retire les états plus anciens de la même cible, garde le reste", async () => {
    ajouter("courses", "toggleCourseItem", ["c1", true]);
    ajouter("courses", "toggleCourseItem", ["c2", true]);
    ajouter("courses", "updateCourseItem", ["c1", "Lait"]);
    ajouter("habitudes", "enregistrerEntreeHabitude", ["h1", "2026-12-21", 1]);
    ajouter("habitudes", "enregistrerEntreeHabitude", ["h1", "2026-12-22", 1]);

    await oublierActionsPerimees("courses", "toggleCourseItem", ["c1", false]);
    await oublierActionsPerimees("habitudes", "enregistrerEntreeHabitude", ["h1", "2026-12-22", null]);

    expect(etat.lignes.map((l) => l.payload)).toEqual([["c2", true], ["c1", "Lait"], ["h1", "2026-12-21", 1]]);
  });

  it("« Annuler » direct d'une suppression encore en file : la suppression ne part plus", async () => {
    ajouter("courses", "deleteCourseItem", ["c1"]);
    ajouter("courses", "deleteCourseItems", [["c2", "c3"]]);
    ajouter("courses", "deleteCourseItems", [["c2", "c9"]]);

    await oublierActionsPerimees("courses", "restoreCourseItems", [[{ id: "c1" }, { id: "c2" }, { id: "c3" }]]);
    expect(etat.lignes.map((l) => l.payload)).toEqual([[["c2", "c9"]]]);
  });

  it("ne touche à rien pour une action qui n'a pas d'état plus ancien possible", async () => {
    ajouter("courses", "ajouterArticlesCourses", [["Lait"]]);
    await oublierActionsPerimees("courses", "ajouterArticlesCourses", [["Lait"]]);
    expect(etat.lignes).toHaveLength(1);
  });
});

describe("flushQueue : verrou inter-onglets (Web Locks)", () => {
  afterEach(() => {
    // @ts-expect-error retrait du stub
    delete navigator.locks;
  });

  beforeEach(() => {
    // clearAllMocks ne réinitialise pas l'implémentation laissée par un test précédent.
    vi.mocked(setTacheFait).mockReset().mockResolvedValue(undefined);
  });

  function poserVerrou(request: unknown) {
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
  }

  it("rejoue la file sous le verrou nommé, en mode ifAvailable", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    const request = vi.fn(async (_nom: string, _opts: unknown, cb: (v: unknown) => Promise<unknown>) => cb({ name: "v" }));
    poserVerrou(request);

    expect(await flushQueue()).toMatchObject({ synced: 1, restantes: 0 });
    expect(request).toHaveBeenCalledWith("kilio-offline-flush", { ifAvailable: true }, expect.any(Function));
  });

  it("ne rejoue rien si un autre onglet détient le verrou", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    poserVerrou(async (_n: string, _o: unknown, cb: (v: unknown) => Promise<unknown>) => cb(null));

    expect(await flushQueue()).toEqual({ synced: 0, abandoned: 0, restantes: 1 });
    expect(setTacheFait).not.toHaveBeenCalled();
    expect(etat.lignes).toHaveLength(1);
  });

  it("libère le drapeau local même si le verrou est refusé : un rejeu ultérieur passe", async () => {
    ajouter("taches", "setTacheFait", ["t1", true]);
    poserVerrou(async (_n: string, _o: unknown, cb: (v: unknown) => Promise<unknown>) => cb(null));
    await flushQueue();
    poserVerrou(async (_n: string, _o: unknown, cb: (v: unknown) => Promise<unknown>) => cb({}));
    expect(await flushQueue()).toMatchObject({ synced: 1 });
  });
});

describe("dépôt avant départ (page rechargée ou fermée)", () => {
  it("est versé dans la file puis envoyé une seule fois à l'ouverture suivante", async () => {
    deposerAvantDepart("pharmacie", "noterCarte", ["k1", "bien", "2026-10-01T10:00:00.000Z"]);
    expect(etat.lignes).toHaveLength(0);
    await Promise.all([recupererDepots(), recupererDepots()]);
    expect(etat.lignes).toHaveLength(1);
    expect(await flushQueue()).toMatchObject({ synced: 1, restantes: 0 });
    expect(noterCarte).toHaveBeenCalledTimes(1);
    expect(noterCarte).toHaveBeenCalledWith("k1", "bien", "2026-10-01T10:00:00.000Z");
  });
});

describe("captures en attente", () => {
  const capture = (id: string) => ({ id, texte: `texte ${id}`, creeLe: "2026-12-25T10:00:00.000Z" });

  it("une capture refusée depuis des jours reste en file, et les autres modules passent", async () => {
    vi.mocked(creerCapture).mockRejectedValue(new Error("table absente"));
    vi.mocked(noterCarte).mockResolvedValue(undefined as never);
    ajouter("captures", "creerCapture", [capture("c1")], 50);
    etat.lignes[0].premier_echec_le = PREMIER_ECHEC_ANCIEN;
    ajouter("pharmacie", "noterCarte", ["k1"]);
    expect(await flushQueue()).toMatchObject({ synced: 1, abandoned: 0, restantes: 1 });
    expect(etat.lignes[0].module).toBe("captures");
  });

  it("envoyée directement ou supprimée : elle sort de la file, pas les autres", async () => {
    ajouter("captures", "creerCapture", [capture("c1")]);
    ajouter("captures", "creerCapture", [capture("c2")]);
    await oublierActionsPerimees("captures", "creerCapture", [{ id: "c1" }]);
    expect(etat.lignes.map((l) => (l.payload[0] as { id: string }).id)).toEqual(["c2"]);
  });

  it("lit ensemble la file et les dépôts, et retire un dépôt précis", async () => {
    ajouter("captures", "creerCapture", [capture("c1")]);
    deposer("captures", "creerCapture", [capture("c2")]);
    deposer("captures", "creerCapture", [capture("c3")]);
    deposer("taches", "deleteTache", ["t1"]);
    retirerDepots((d) => (d.payload[0] as { id?: string }).id === "c3");
    expect((await lireEnAttente("captures", "creerCapture")).map(([c]) => (c as { id: string }).id)).toEqual(["c1", "c2"]);
    localStorage.clear();
  });

  it("écriture locale refusée pendant le versement : les dépôts ne sont pas perdus", async () => {
    deposer("captures", "creerCapture", [capture("c1")]);
    const ajout = vi.spyOn(db.pending_actions, "add").mockRejectedValueOnce(new Error("quota"));
    await expect(recupererDepots()).rejects.toThrow("quota");
    ajout.mockRestore();
    await recupererDepots();
    expect(etat.lignes).toHaveLength(1);
    expect(localStorage.length).toBe(0);
  });
});
