import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { analyserSemaine, appliquerReplanification, proposerReplanification } from "@/app/actions/revue-assistant";
import { queryKeys } from "@/lib/query/keys";
// Fenêtre chargée à la demande par le menu : importée d'avance, elle s'ouvre sans délai.
import "./AssistantRevueModal";
import { MenuAssistantRevue } from "./MenuAssistantRevue";

const toasts = vi.hoisted(() => ({ showToast: vi.fn(), showErrorToast: vi.fn() }));

vi.mock("@/components/toast/toast-store", () => toasts);
vi.mock("@/app/actions/revue-assistant", () => ({
  analyserSemaine: vi.fn(),
  appliquerReplanification: vi.fn(),
  proposerReplanification: vi.fn(),
  synthetiserRevue: vi.fn(),
}));

const proposition = (id: string, titre: string) => ({
  id,
  titre,
  echeanceActuelle: "2026-10-07",
  nouvelle: "2026-10-13",
  raison: "",
});

let client: QueryClient;

beforeEach(() => {
  vi.mocked(proposerReplanification).mockResolvedValue({
    ok: true,
    data: { propositions: [proposition("a", "Facture"), proposition("b", "Garage")] },
  });
  vi.mocked(analyserSemaine).mockResolvedValue({
    ok: true,
    data: { resume: "Bonne semaine.", constats: [], pistes: [] },
  });
  client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MenuAssistantRevue peutReplanifier />
    </QueryClientProvider>
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

const declencheur = () => screen.getByRole("button", { name: /Assistant IA/, hidden: true });

function choisir(nom: RegExp) {
  fireEvent.click(declencheur());
  fireEvent.click(screen.getByRole("button", { name: nom }));
}

/** Bouton Retour du téléphone : entrée précédente, puis popstate. */
function retour() {
  act(() => {
    window.history.replaceState(null, "", window.location.href);
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  });
}

describe("MenuAssistantRevue", () => {
  it("après un échec, garde les propositions décochées et relit les tâches", async () => {
    const invalider = vi.spyOn(client, "invalidateQueries");
    vi.mocked(appliquerReplanification).mockResolvedValue({ ok: false, error: "Certaines tâches ont échoué." });
    choisir(/Replanifier les retards/);
    fireEvent.click(await screen.findByRole("checkbox", { name: /Garage/ }));
    fireEvent.click(screen.getByRole("button", { name: "Replanifier 1 tâche" }));

    expect(await screen.findByText("Certaines tâches ont échoué.")).toBeTruthy();
    expect(appliquerReplanification).toHaveBeenCalledWith([{ id: "a", echeance: "2026-10-13" }]);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Facture/ }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Garage/ }).checked).toBe(false);
    expect(invalider).toHaveBeenCalledWith({ queryKey: queryKeys.taches });
    // Le message est dans la fenêtre : pas de second message.
    expect(toasts.showErrorToast).not.toHaveBeenCalled();
  });

  it("une écriture finie après la fermeture ne ferme pas la fenêtre suivante", async () => {
    let finir!: (r: { ok: true; data: { nb: number } }) => void;
    vi.mocked(appliquerReplanification).mockReturnValue(new Promise((resolve) => (finir = resolve)));
    choisir(/Replanifier les retards/);
    fireEvent.click(await screen.findByRole("button", { name: "Replanifier 2 tâches" }));
    retour();

    choisir(/Analyser ma semaine/);
    expect(await screen.findByText("Bonne semaine.")).toBeTruthy();
    await act(async () => finir({ ok: true, data: { nb: 2 } }));

    expect(toasts.showToast).toHaveBeenCalledWith("2 tâches replanifiées");
    expect(screen.getByText("Bonne semaine.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Analyse de ma semaine" })).toBeTruthy();
  });

  it("un échec après la fermeture est quand même annoncé", async () => {
    let finir!: (r: { ok: false; error: string }) => void;
    vi.mocked(appliquerReplanification).mockReturnValue(new Promise((resolve) => (finir = resolve)));
    choisir(/Replanifier les retards/);
    fireEvent.click(await screen.findByRole("button", { name: "Replanifier 2 tâches" }));
    retour();
    await act(async () => finir({ ok: false, error: "Échec." }));
    expect(toasts.showErrorToast).toHaveBeenCalledWith("Échec.");
  });

  it("Retour ferme la fenêtre et rend le focus au bouton Assistant IA", async () => {
    choisir(/Analyser ma semaine/);
    await screen.findByText("Bonne semaine.");
    retour();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(declencheur());
  });

  it("garde le focus dans la fenêtre pendant « Régénérer »", async () => {
    choisir(/Analyser ma semaine/);
    const bouton = await screen.findByRole("button", { name: "Régénérer" });
    bouton.focus();
    fireEvent.click(bouton);
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    await screen.findByText("Bonne semaine.");
  });

  it("sans réseau, ne parle pas d'enregistrement pour une simple lecture", async () => {
    vi.mocked(analyserSemaine).mockRejectedValue(new TypeError("Failed to fetch"));
    choisir(/Analyser ma semaine/);
    expect(await screen.findByText(/l'assistant a besoin du réseau/)).toBeTruthy();
    expect(screen.queryByText(/rien n'a été enregistré/)).toBeNull();
  });
});
