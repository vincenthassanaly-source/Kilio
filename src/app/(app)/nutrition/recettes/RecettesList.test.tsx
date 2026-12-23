import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecettesList, type RecetteView } from "./RecettesList";
import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";

vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

const recette = { id: "r1", nom: "Soupe", source: "manuel", temps_prepa_min: 10, portions: 2, kcalParPortion: 250, ingredientsText: "" } as unknown as RecetteView;

describe("RecettesList", () => {
  afterEach(cleanup);

  it("expose l'état des filtres avec aria-pressed, dans des groupes nommés", async () => {
    render(<RecettesList recettes={[recette]} />);
    expect(screen.getByRole("group", { name: "Temps de préparation" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Calories par portion" })).toBeInTheDocument();

    const chip = screen.getByRole("button", { name: "< 15 min" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
  });

  it("cache une recette dont la suppression est en cours, et la réaffiche si on annule", () => {
    render(<RecettesList recettes={[recette]} />);
    expect(screen.getByText("Soupe")).toBeInTheDocument();
    act(() => masquerElement("recette", "r1"));
    expect(screen.queryByText("Soupe")).not.toBeInTheDocument();
    act(() => reafficherElement("recette", "r1"));
    expect(screen.getByText("Soupe")).toBeInTheDocument();
  });

  const curry = { ...recette, id: "r2", nom: "Curry", kcalParPortion: 1250, ingredientsText: "riz basmati poulet" } as RecetteView;
  const vide = { ...recette, id: "r3", nom: "Brouillon", kcalParPortion: null } as RecetteView;
  const chercher = (texte: string) => userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une recette" }), texte);

  it("trouve plusieurs mots dans n'importe quel ordre, entre le nom et les ingrédients", async () => {
    render(<RecettesList recettes={[recette, curry]} />);
    await chercher("poulet curry");
    expect(screen.getByText("Curry")).toBeInTheDocument();
    expect(screen.queryByText("Soupe")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 recette");
  });

  it("aucun résultat : un bouton remet la liste entière", async () => {
    render(<RecettesList recettes={[recette, curry]} />);
    await userEvent.click(screen.getByRole("button", { name: "< 15 min" }));
    await chercher("zzz");
    await userEvent.click(screen.getByRole("button", { name: "Effacer la recherche et les filtres" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "< 15 min" })).toHaveAttribute("aria-pressed", "false");
  });

  it("kcal inconnues : ni « 0 kcal », ni place dans le filtre « < 300 kcal »", async () => {
    render(<RecettesList recettes={[vide, curry]} />);
    expect(screen.queryByText(/^0 kcal/)).not.toBeInTheDocument();
    expect(screen.getByText(/^1\s250 kcal\/portion$/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "< 300 kcal" }));
    expect(screen.queryByText("Brouillon")).not.toBeInTheDocument();
  });
});
