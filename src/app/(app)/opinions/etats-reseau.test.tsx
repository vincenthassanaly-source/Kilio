import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import type { ActionResult } from "@/lib/actions/result";
import type { PartiComplet } from "@/lib/opinions/partis";
import { scoresVides } from "@/lib/opinions/types";
import { queryKeys } from "@/lib/query/keys";

vi.mock("@/app/actions/opinions", () => ({
  creerIdee: vi.fn(), getIdee: vi.fn(), getIdees: vi.fn(), changerStatutIdee: vi.fn(), modifierIdee: vi.fn(), supprimerIdee: vi.fn(),
}));
vi.mock("@/app/actions/opinions-partis", () => ({
  definirPriorite: vi.fn(), definirSuiviProposition: vi.fn(), getPartis: vi.fn(), getPriorites: vi.fn(),
  creerParti: vi.fn(), creerProgramme: vi.fn(), creerProposition: vi.fn(), modifierParti: vi.fn(), modifierProgramme: vi.fn(),
  modifierProposition: vi.fn(), reprendreProposition: vi.fn(), supprimerParti: vi.fn(), supprimerProgramme: vi.fn(), supprimerProposition: vi.fn(),
}));
vi.mock("@/hooks/useViewTransitionNavigate", () => ({ useViewTransitionNavigate: () => vi.fn() }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("@/components/TransitionLink", () => ({ TransitionLink: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@/components/PullToRefresh", () => ({ PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/opinions", useSearchParams: () => new URLSearchParams() }));

import { creerIdee, getIdee, getIdees, type IdeeAvecVersions } from "@/app/actions/opinions";
import { definirPriorite, definirSuiviProposition, getPartis, getPriorites } from "@/app/actions/opinions-partis";
import { IdeeView } from "./[id]/IdeeView";
import { OpinionsView } from "./OpinionsView";
import { PartisView } from "./PartisView";
import { PrioritesEditor } from "./PrioritesEditor";

const IDEE = {
  id: "i1", statut: "brouillon", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", position: "Une position",
  theme: null, conviction: "plutot", arguments_pour: "", arguments_contre: "", source: "", scores: scoresVides(), versions: [], origine: null,
} as IdeeAvecVersions;
const PARTIS = [
  {
    id: "p1", nom: "Parti Test", sigle: "PT", couleur: "indigo",
    programmes: [{
      id: "pr1", echeance: "2027", date_programme: null, created_at: "2026-01-01T00:00:00Z",
      propositions: ["x1", "x2"].map((id) => ({
        id, position: `Proposition ${id}`, theme: "economie", scores: scoresVides(), termes: [], explication: null, lu: false, favori: false,
      })),
    }],
  },
] as PartiComplet[];

let client: QueryClient;
const rendre = (ui: ReactNode) => render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
// TanStack Query prévient l'écran au tour de boucle suivant.
const tourDeBoucle = () => act(() => new Promise<void>((r) => setTimeout(r, 5)));
const horsLigne = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  for (const t of [...getToasts()]) dismissToast(t.id);
  vi.resetAllMocks();
});

describe("hors ligne, sans rien en mémoire", () => {
  beforeEach(() => onlineManager.setOnline(false));

  it("une idée n'est pas dite « introuvable »", () => {
    rendre(<IdeeView id="i1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Pas de connexion. L'idée s'affichera dès ton retour en ligne.");
    expect(screen.queryByText("Idée introuvable")).toBeNull();
  });

  it("la liste et les partis le disent aussi", () => {
    rendre(<><OpinionsView /><PartisView idees={[]} /></>);
    expect(screen.getAllByText(/Pas de connexion/)).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

it("une relecture en échec garde l'éditeur et la saisie en cours", async () => {
  client.setQueryData(queryKeys.opinionsIdee("i1"), IDEE);
  vi.mocked(getIdee).mockImplementation(horsLigne);
  rendre(<IdeeView id="i1" />);
  fireEvent.change(screen.getByLabelText("Pour"), { target: { value: "ma saisie" } });
  await act(() => client.invalidateQueries({ queryKey: queryKeys.opinions }));
  expect(await screen.findByText(/Actualisation impossible/)).toBeInTheDocument();
  expect(screen.getByLabelText("Pour")).toHaveValue("ma saisie");
});

it("une relecture en échec garde la liste des idées", async () => {
  client.setQueryData(queryKeys.opinions, [IDEE]);
  vi.mocked(getIdees).mockImplementation(horsLigne);
  rendre(<OpinionsView />);
  await act(() => client.invalidateQueries({ queryKey: queryKeys.opinions }));
  expect(await screen.findByText(/Actualisation impossible/)).toBeInTheDocument();
  expect(screen.getByText("Une position")).toBeInTheDocument();
});

it("saisie rapide : ce qui est tapé pendant l'envoi n'est pas effacé", async () => {
  vi.mocked(getIdees).mockResolvedValue([]);
  let finir!: (r: ActionResult<{ id: string }>) => void;
  vi.mocked(creerIdee).mockReturnValue(new Promise((r) => (finir = r)));
  rendre(<OpinionsView />);
  const champ = await screen.findByLabelText("Nouvelle idée");
  fireEvent.change(champ, { target: { value: "Idée A" } });
  fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
  fireEvent.change(champ, { target: { value: "Idée B" } });
  await act(async () => finir({ ok: true, data: { id: "a" } }));
  expect(champ).toHaveValue("Idée B");
});

describe("priorités", () => {
  it("non lues : pas de « Normal » partout ni de « 0 définie »", async () => {
    vi.mocked(getPriorites).mockImplementation(horsLigne);
    rendre(<PrioritesEditor />);
    expect(await screen.findByText("Impossible de charger tes priorités.")).toBeInTheDocument();
    expect(screen.queryByText("0 définie")).toBeNull();
    expect(screen.queryByText("Normal")).toBeNull();
  });

  it("échec d'enregistrement : le choix revient à la valeur enregistrée, même hors ligne", async () => {
    client.setQueryData(queryKeys.opinionsPriorites, { economie: "prioritaire" });
    vi.mocked(definirPriorite).mockImplementation(horsLigne);
    rendre(<PrioritesEditor />);
    onlineManager.setOnline(false);
    const groupe = screen.getByRole("group", { name: "Importance du thème Économie", hidden: true });
    const bouton = (nom: string) => [...groupe.querySelectorAll("button")].find((b) => b.textContent === nom)!;
    await act(async () => fireEvent.click(bouton("Secondaire")));
    await waitFor(() => expect(bouton("Prioritaire")).toHaveAttribute("aria-pressed", "true"));
    expect(getToasts().some((t) => /rien n'a été enregistré/.test(t.text))).toBe(true);
  });
});

describe("suivi de lecture", () => {
  const ouvrir = () => {
    client.setQueryData(queryKeys.opinionsPartis, PARTIS);
    client.setQueryData(queryKeys.opinionsPriorites, {});
    rendre(<PartisView idees={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /^PT/ }));
  };
  const lu = () => screen.getAllByRole("checkbox", { name: "Lu" });

  it("échec hors ligne : la case revient, l'écran ne prétend pas l'avoir enregistrée", async () => {
    ouvrir();
    onlineManager.setOnline(false);
    vi.mocked(definirSuiviProposition).mockImplementation(horsLigne);
    await act(async () => fireEvent.click(lu()[0]));
    await waitFor(() => expect(lu()[0]).not.toBeChecked());
  });

  it("coche puis décoche, toutes deux en échec : retour à l'état du serveur", async () => {
    ouvrir();
    onlineManager.setOnline(false);
    const echecs: (() => void)[] = [];
    vi.mocked(definirSuiviProposition).mockImplementation(() => new Promise((_, non) => echecs.push(() => non(new TypeError("Failed to fetch")))));
    await act(async () => fireEvent.click(lu()[0]));
    await tourDeBoucle();
    expect(lu()[0]).toBeChecked();
    await act(async () => fireEvent.click(lu()[0]));
    await tourDeBoucle();
    await act(async () => echecs.forEach((e) => e()));
    await tourDeBoucle();
    expect(definirSuiviProposition).toHaveBeenNthCalledWith(2, "x1", "lu", false);
    expect(lu()[0]).not.toBeChecked();
  });

  it("une lecture déjà partie n'efface pas la coche", async () => {
    ouvrir();
    let finirLecture!: (p: PartiComplet[]) => void;
    vi.mocked(getPartis).mockReturnValueOnce(new Promise((r) => (finirLecture = r)));
    vi.mocked(definirSuiviProposition).mockReturnValue(new Promise(() => {}));
    act(() => void client.invalidateQueries({ queryKey: queryKeys.opinionsPartis }));
    await act(async () => fireEvent.click(lu()[0]));
    await act(async () => finirLecture(PARTIS));
    await tourDeBoucle();
    expect(lu()[0]).toBeChecked();
  });

  it("sous le filtre « Non lues », la coche se rattrape avec « Annuler »", async () => {
    ouvrir();
    vi.mocked(definirSuiviProposition).mockResolvedValue({ ok: true, data: undefined });
    fireEvent.click(screen.getByRole("button", { name: "Non lues" }));
    await act(async () => fireEvent.click(lu()[0]));
    await waitFor(() => expect(lu()).toHaveLength(1));
    await act(async () => getToasts().find((t) => t.action)!.action!.onAction());
    await waitFor(() => expect(lu()).toHaveLength(2));
    expect(definirSuiviProposition).toHaveBeenLastCalledWith("x1", "lu", false);
  });

  it("chaque case « Lu » est décrite par le texte de sa proposition", () => {
    ouvrir();
    expect(lu()[1]).toHaveAccessibleDescription("Proposition x2");
  });
});
