import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { elementManuel, type ElementSaisie } from "@/lib/saisie/compute";
import type { Capture, Classement, NouvelleCapture } from "@/lib/captures/compute";

type Ligne = { id: number; module: string; action_name: string; payload: unknown[] };
const file = vi.hoisted(() => ({ lignes: [] as Ligne[], prochain: 1 }));
vi.mock("@/lib/offline/db", () => {
  const table = {
    toArray: async () => [...file.lignes],
    add: async (l: Omit<Ligne, "id">) => void file.lignes.push({ ...l, id: file.prochain++ }),
    bulkDelete: async (ids: number[]) => void (file.lignes = file.lignes.filter((l) => !ids.includes(l.id))),
  };
  return { db: { pending_actions: table, transaction: async (_m: string, _t: unknown, fn: () => Promise<void>) => fn() } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/actions/recherche", () => ({ rechercheGlobale: vi.fn(async () => []) }));
vi.mock("@/app/actions/captures", () => ({
  getCaptures: vi.fn(),
  creerCapture: vi.fn(),
  classerCapture: vi.fn(),
  annulerClassement: vi.fn(),
  supprimerCapture: vi.fn(),
}));
vi.mock("@/app/actions/taches", () => ({
  setTacheFait: vi.fn(),
  deleteTache: vi.fn(),
  getListes: vi.fn(async () => [
    { id: "l-general", nom: "Général" },
    { id: "l-maison", nom: "Maison" },
  ]),
}));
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
vi.mock("@/components/toast/toast-store", () => ({ showToast: vi.fn(), showErrorToast: vi.fn(), showActionToast: vi.fn(() => 1), dismissToast: vi.fn() }));

import { annulerClassement, classerCapture, creerCapture, getCaptures, supprimerCapture } from "@/app/actions/captures";
import { showActionToast, showErrorToast } from "@/components/toast/toast-store";
import { ChampAccueil } from "./ChampAccueil";

const element = (patch: Partial<ElementSaisie> = {}): ElementSaisie => ({
  ...elementManuel("x"),
  type: "tache",
  titre: "Dentiste",
  notes: "",
  listeId: "l-general",
  ...patch,
});

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

function capture(texte: string, elements: ElementSaisie[], patch: Partial<Capture> = {}): Capture {
  return {
    id: uuid(),
    texte,
    creeLe: new Date(Date.now() + n).toISOString(),
    etat: "analysee",
    propositions: elements.map((e) => ({ id: uuid(), element: e, classement: null })),
    classee: false,
    ...patch,
  };
}

const classement = (destination: Classement["destination"], id: string): Classement => ({ destination, ids: [id], reactives: [] });

/** Réponse du serveur à « Valider » pour la proposition `id`. */
function classee(c: Capture, id: string, e: ElementSaisie) {
  const pose = classement(e.type, id);
  const propositions = c.propositions.map((p) => (p.id === id ? { ...p, element: e, classement: pose } : p));
  return { ok: true as const, data: { capture: { ...c, propositions, classee: propositions.every((p) => p.classement) }, classement: pose } };
}

let client: QueryClient;
function rendre(captures?: Capture[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  if (captures) client.setQueryData(queryKeys.captures, captures);
  vi.mocked(getCaptures).mockImplementation(async () => client.getQueryData<Capture[]>(queryKeys.captures) ?? []);
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <ChampAccueil />
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), unmount };
}

const bloc = () => screen.queryByRole("heading", { name: /À classer/ });
const bouton = (name: string | RegExp) => screen.getByRole("button", { name });
const dernierAnnuler = () => vi.mocked(showActionToast).mock.lastCall![1].onAction;
const reseau = (enLigne: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(enLigne);
const saisir = async (user: ReturnType<typeof userEvent.setup>, texte: string) => {
  await user.type(screen.getByPlaceholderText(/Ajoute…/), texte);
  await user.click(bouton("Ajouter"));
};

const repondreAnalyse = vi.fn<(id: string) => unknown>();

beforeEach(() => {
  vi.clearAllMocks();
  file.lignes = [];
  localStorage.clear();
  reseau(true);
  repondreAnalyse.mockReset().mockReturnValue({ code: "debit" });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => Response.json(repondreAnalyse(JSON.parse(String(init.body)).id))));
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saisie en ligne", () => {
  it("la capture s'affiche sous la barre avec sa suggestion ; rien n'est classé avant « Valider »", async () => {
    let recue!: Capture;
    vi.mocked(creerCapture).mockImplementation(async (c: NouvelleCapture) => (recue = { ...c, etat: "a_analyser", propositions: [], classee: false }));
    repondreAnalyse.mockImplementation(() => ({
      code: "ok",
      capture: { ...recue, etat: "analysee", propositions: [{ id: uuid(), element: element({ titre: "Appeler le dentiste" }), classement: null }] },
    }));
    const { user } = rendre([]);
    expect(bloc()).toBeNull();
    await saisir(user, "appeler le dentiste");
    expect(screen.getByPlaceholderText(/Ajoute…/)).toHaveValue("");
    expect(await screen.findByText("Appeler le dentiste")).toBeInTheDocument();
    expect(bloc()).toHaveTextContent("(1)");
    expect(bouton("Valider « Appeler le dentiste »")).toBeInTheDocument();
    expect(bouton("Changer « Appeler le dentiste »")).toBeInTheDocument();
    expect(repondreAnalyse).toHaveBeenCalledTimes(1);
    expect(classerCapture).not.toHaveBeenCalled();
    expect(localStorage.length + file.lignes.length).toBe(0);
  });
});

describe("hors ligne", () => {
  it("gardée sur le téléphone, retrouvée à la réouverture, puis remplacée par celle du serveur", async () => {
    reseau(false);
    const premiere = rendre([]);
    await saisir(premiere.user, "idée de cadeau");
    expect(await screen.findByText(/Gardée sur ce téléphone/)).toBeInTheDocument();
    expect(creerCapture).not.toHaveBeenCalled();
    await waitFor(() => expect(file.lignes).toHaveLength(1));
    premiere.unmount();

    rendre([]);
    expect(await screen.findByText("idée de cadeau")).toBeInTheDocument();
    // Retour du réseau : la file a envoyé la capture, l'accueil la relit.
    const envoyee = file.lignes[0].payload[0] as NouvelleCapture;
    file.lignes = [];
    act(() => {
      client.setQueryData(queryKeys.captures, [{ ...envoyee, etat: "analysee", classee: false, propositions: [{ id: uuid(), element: element({ type: "note", titre: "Idée de cadeau", notes: envoyee.texte }), classement: null }] }]);
    });
    await waitFor(() => expect(screen.queryByText(/Gardée sur ce téléphone/)).toBeNull());
    expect(bloc()).toHaveTextContent("(1)");
  });

  it("envoi refusé par le serveur : la file garde la capture, avec le même id", async () => {
    vi.mocked(creerCapture).mockRejectedValue(new Error("table absente"));
    const { user } = rendre([]);
    await saisir(user, "dentiste");
    expect(await screen.findByText(/Gardée sur ce téléphone/)).toBeInTheDocument();
    expect(file.lignes[0].payload[0]).toEqual(vi.mocked(creerCapture).mock.calls[0][0]);
  });

  it("supprimée avant l'envoi : la file ne la renverra pas", async () => {
    reseau(false);
    const { user } = rendre([]);
    await saisir(user, "à jeter");
    await screen.findByText(/Gardée sur ce téléphone/);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await user.click(bouton("Supprimer « à jeter »"));
    expect(bloc()).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(6100));
    vi.useRealTimers();
    await waitFor(() => expect(file.lignes).toHaveLength(0));
    expect(supprimerCapture).not.toHaveBeenCalled();
  });
});

describe("classer", () => {
  it("une phrase, deux suggestions : chacune se valide séparément", async () => {
    const c = capture("dentiste et idée", [element(), element({ type: "note", titre: "Idée", notes: "une idée" })]);
    vi.mocked(classerCapture).mockImplementation(async (_c, id, e) => classee(c, id, e));
    const { user } = rendre([c]);
    expect(bloc()).toHaveTextContent("(2)");
    expect(screen.getByText("« dentiste et idée »")).toBeInTheDocument();
    await user.click(bouton("Valider « Dentiste »"));
    await waitFor(() => expect(bloc()).toHaveTextContent("(1)"));
    expect(classerCapture).toHaveBeenCalledWith(c.id, c.propositions[0].id, c.propositions[0].element);
    expect(bouton("Valider « Idée »")).toBeInTheDocument();
    expect(showActionToast).toHaveBeenCalledWith("Tâche ajoutée : « Dentiste »", expect.anything());
  });

  it("« Annuler » fait revenir la capture dans « À classer »", async () => {
    const c = capture("dentiste", [element()]);
    vi.mocked(classerCapture).mockImplementation(async (_c, id, e) => classee(c, id, e));
    vi.mocked(annulerClassement).mockResolvedValue({ ok: true, data: c });
    const { user } = rendre([c]);
    await user.click(bouton("Valider « Dentiste »"));
    await waitFor(() => expect(bloc()).toBeNull());
    await waitFor(() => expect(showActionToast).toHaveBeenCalled());
    await act(async () => dernierAnnuler()());
    expect(await screen.findByRole("button", { name: "Changer « Dentiste »" })).toBeInTheDocument();
    expect(annulerClassement).toHaveBeenCalledWith(c.id, c.propositions[0].id);
  });

  it("échec : la suggestion revient, avec un message", async () => {
    vi.mocked(classerCapture).mockResolvedValue({ ok: false, error: "Base indisponible." });
    const { user } = rendre([capture("dentiste", [element()])]);
    await user.click(bouton("Valider « Dentiste »"));
    await waitFor(() => expect(showErrorToast).toHaveBeenCalledWith("Base indisponible."));
    expect(await screen.findByRole("button", { name: "Valider « Dentiste »" })).toBeInTheDocument();
  });

  it("événement sans date : « Valider » ouvre la feuille avec ce qui manque", async () => {
    const { user } = rendre([capture("réunion", [element({ type: "evenement", titre: "Réunion", heure: "10:00" })])]);
    await user.click(bouton("Valider « Réunion »"));
    expect(await screen.findByText("La date est requise pour un événement.")).toBeInTheDocument();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Valider" }));
    expect(classerCapture).not.toHaveBeenCalled();
  });
});

describe("« Changer »", () => {
  const envoye = () => vi.mocked(classerCapture).mock.calls[0][2];
  async function ouvrir(c: Capture) {
    vi.mocked(classerCapture).mockImplementation(async (_c, id, e) => classee(c, id, e));
    const { user } = rendre([c]);
    await user.click(bouton(/^Changer/));
    const feuille = within(await screen.findByRole("dialog"));
    await feuille.findByRole("group", { name: "Destination" });
    return { user, feuille, valider: () => user.click(feuille.getByRole("button", { name: "Valider" })) };
  }

  it("événement changé en tâche : créée dans la liste affichée par défaut", async () => {
    const c = capture("dentiste", [element({ type: "evenement", listeId: "", date: "2026-11-06", heure: "14:30" })]);
    const { user, feuille, valider } = await ouvrir(c);
    await user.click(feuille.getByRole("button", { name: "Tâche" }));
    await waitFor(() => expect(feuille.getByLabelText(/^Liste/)).toHaveValue("l-general"));
    await valider();
    await waitFor(() => expect(classerCapture).toHaveBeenCalledTimes(1));
    expect(envoye()).toMatchObject({ type: "tache", listeId: "l-general", date: "2026-11-06" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("garde et laisse corriger rappel, répétition, notes, tags et sous-tâches", async () => {
    const e = element({ date: "2026-11-06", heure: "14:30", rappelMinutes: 0, rappelOrigine: "defaut", listeDeduite: true, frequence: "hebdomadaire", finRecurrence: "2027-06-30", notes: "Ordonnance", nouveauxTags: ["Santé"], sousTaches: ["carte", "radio"] });
    const { user, feuille, valider } = await ouvrir(capture("kiné", [e]));
    expect(feuille.getByText("par défaut")).toBeInTheDocument();
    expect(feuille.getByText("déduite")).toBeInTheDocument();
    expect(feuille.getByText(/Santé \(nouveau\)/)).toBeInTheDocument();
    expect(feuille.getByLabelText(/Répéter jusqu/)).toHaveValue("2027-06-30");
    await user.clear(feuille.getByLabelText(/^Notes/));
    await user.type(feuille.getByLabelText(/^Notes/), "Carte vitale");
    await user.click(feuille.getByRole("button", { name: "Retirer la sous-tâche « radio »" }));
    await valider();
    await waitFor(() => expect(classerCapture).toHaveBeenCalled());
    expect(envoye()).toMatchObject({ notes: "Carte vitale", sousTaches: ["carte"], frequence: "hebdomadaire", finRecurrence: "2027-06-30", rappelMinutes: 0, nouveauxTags: ["Santé"] });
  });

  it("vers Courses : un article par ligne", async () => {
    const { user, feuille, valider } = await ouvrir(capture("pain", [element({ titre: "Pain" })]));
    await user.click(feuille.getByRole("button", { name: "Courses" }));
    await user.type(feuille.getByLabelText(/^Articles/), "\nlait");
    await valider();
    await waitFor(() => expect(classerCapture).toHaveBeenCalled());
    expect(envoye()).toMatchObject({ type: "courses", articles: ["Pain", "lait"] });
  });

  it("échec : la feuille reste ouverte avec la correction et le message", async () => {
    const { user, feuille, valider } = await ouvrir(capture("a", [element({ titre: "A" })]));
    vi.mocked(classerCapture).mockResolvedValue({ ok: false, error: "Base indisponible." });
    await user.type(feuille.getByLabelText("Titre"), "bc");
    await valider();
    expect(await feuille.findByText("Base indisponible.")).toBeInTheDocument();
    expect(feuille.getByLabelText("Titre")).toHaveValue("Abc");
  });

  it.each([["Annuler", (u: ReturnType<typeof userEvent.setup>) => u.click(bouton("Annuler"))], ["le bouton retour", async () => act(() => window.history.back())]])(
    "%s ferme la feuille et garde la capture",
    async (_nom, fermer) => {
      const { user } = await ouvrir(capture("a", [element({ titre: "A" })]));
      await fermer(user);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(bouton("Valider « A »")).toBeInTheDocument();
      expect(classerCapture).not.toHaveBeenCalled();
    }
  );

  it("fermée pendant l'ajout : un échec est signalé au lieu d'être perdu", async () => {
    const { user, valider } = await ouvrir(capture("a", [element({ titre: "A" })]));
    let repondre!: (r: { ok: false; error: string }) => void;
    vi.mocked(classerCapture).mockReturnValue(new Promise((r) => (repondre = r)));
    await valider();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => repondre({ ok: false, error: "Base indisponible." }));
    await waitFor(() => expect(showErrorToast).toHaveBeenCalledWith("Base indisponible."));
  });
});

describe("sans suggestion", () => {
  it("quota épuisé : la phrase reste et se classe à la main, en note par défaut", async () => {
    const c = capture("une idée", [], { etat: "quota" });
    vi.mocked(classerCapture).mockResolvedValue({ ok: true, data: { capture: { ...c, classee: true }, classement: classement("note", c.id) } });
    const { user } = rendre([c]);
    expect(screen.getByText(/quota gratuit/)).toBeInTheDocument();
    expect(repondreAnalyse).not.toHaveBeenCalled();
    await user.click(bouton("Classer « une idée »"));
    const feuille = within(await screen.findByRole("dialog"));
    expect(await feuille.findByLabelText("Contenu")).toHaveValue("une idée");
    await user.click(feuille.getByRole("button", { name: "Valider" }));
    await waitFor(() => expect(classerCapture).toHaveBeenCalledWith(c.id, c.id, expect.objectContaining({ type: "note", notes: "une idée" })));
    await waitFor(() => expect(bloc()).toBeNull());
  });

  it("« Demander une suggestion » relance Gemini à la demande", async () => {
    const c = capture("dentiste", [], { etat: "echec" });
    repondreAnalyse.mockReturnValue({ code: "ok", capture: { ...c, etat: "analysee", propositions: [{ id: uuid(), element: element(), classement: null }] } });
    const { user } = rendre([c]);
    await user.click(bouton("Demander une suggestion"));
    expect(await screen.findByRole("button", { name: "Valider « Dentiste »" })).toBeInTheDocument();
  });
});

describe("liste", () => {
  it("n'affiche que les plus récentes, puis toutes à la demande", async () => {
    const { user } = rendre([1, 2, 3, 4, 5].map((i) => capture(`t${i}`, [element({ titre: `T${i}` })])));
    expect(bloc()).toHaveTextContent("(5)");
    expect(screen.getAllByRole("button", { name: /^Valider/ })).toHaveLength(3);
    await user.click(bouton("Voir tout (5)"));
    expect(screen.getAllByRole("button", { name: /^Valider/ })).toHaveLength(5);
  });

  it("supprimer une partie : « Annuler » la fait revenir sans appel, sinon elle part après 6 secondes", async () => {
    const c = capture("a et b", [element({ titre: "A" }), element({ titre: "B" })]);
    vi.mocked(supprimerCapture).mockResolvedValue({ ok: true, data: { ...c, propositions: [c.propositions[1]] } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { user } = rendre([c]);
    await user.click(bouton("Supprimer « A »"));
    expect(bloc()).toHaveTextContent("(1)");
    act(() => dernierAnnuler()());
    expect(bloc()).toHaveTextContent("(2)");
    await user.click(bouton("Supprimer « A »"));
    await act(() => vi.advanceTimersByTimeAsync(6100));
    vi.useRealTimers();
    expect(supprimerCapture).toHaveBeenCalledTimes(1);
    expect(supprimerCapture).toHaveBeenCalledWith(c.id, c.propositions[0].id);
  });
});
