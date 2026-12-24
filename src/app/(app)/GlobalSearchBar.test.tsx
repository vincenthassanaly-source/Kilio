import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GlobalSearchBar } from "./GlobalSearchBar";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/recherche", () => ({ rechercheGlobale: vi.fn() }));
import { rechercheGlobale, type ResultatRecherche } from "@/app/actions/recherche";

const PAIN: ResultatRecherche = { id: "c1", module: "courses", titre: "Pain", href: "/courses" };

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("GlobalSearchBar", () => {
  it("Entrée ouvre le premier résultat", async () => {
    vi.mocked(rechercheGlobale).mockResolvedValue([PAIN]);
    render(<GlobalSearchBar />);
    await userEvent.type(screen.getByRole("combobox"), "pain");
    await screen.findByRole("option", { name: "Pain" });
    await userEvent.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/courses");
  });

  it("après Échap, retaper rouvre les résultats", async () => {
    vi.mocked(rechercheGlobale).mockResolvedValue([PAIN]);
    render(<GlobalSearchBar />);
    await userEvent.type(screen.getByRole("combobox"), "pai");
    await screen.findByRole("option");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("option")).toBeNull();
    await userEvent.type(screen.getByRole("combobox"), "n");
    expect(await screen.findByRole("option")).toBeTruthy();
  });

  it("n'affiche pas « Aucun résultat » pour une recherche encore en cours", async () => {
    vi.mocked(rechercheGlobale).mockResolvedValueOnce([]).mockReturnValue(new Promise(() => {}));
    render(<GlobalSearchBar />);
    await userEvent.type(screen.getByRole("combobox"), "pa");
    await screen.findByText("Aucun résultat.");
    await userEvent.type(screen.getByRole("combobox"), "in");
    expect(screen.queryByText("Aucun résultat.")).toBeNull();
    expect(screen.getByText("Recherche…")).toBeTruthy();
  });

  it("hors ligne : message de recherche, relancée au retour du réseau", async () => {
    vi.mocked(rechercheGlobale).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue([PAIN]);
    render(<GlobalSearchBar />);
    await userEvent.type(screen.getByRole("combobox"), "pain");
    expect(await screen.findByRole("alert")).toHaveTextContent("la recherche reprendra une fois en ligne");
    window.dispatchEvent(new Event("online"));
    expect(await screen.findByRole("option", { name: "Pain" })).toBeTruthy();
  });

  it("quitter le champ au clavier referme la liste, y entrer non", async () => {
    vi.mocked(rechercheGlobale).mockResolvedValue([PAIN]);
    render(
      <>
        <GlobalSearchBar />
        <button type="button">Suivant</button>
      </>
    );
    await userEvent.type(screen.getByRole("combobox"), "pain");
    await screen.findByRole("option", { name: "Pain" });
    await userEvent.tab();
    expect(screen.getByRole("option", { name: "Pain" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.queryByRole("option")).toBeNull();
  });
});
