import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { CalendrierMois, LegendeStatuts } from "./BilanVues";
import type { JourBilan } from "@/lib/nutrition/bilan";

vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

afterEach(cleanup);

describe("LegendeStatuts", () => {
  it("nomme chaque statut que le calendrier peut afficher", () => {
    render(<LegendeStatuts />);
    const items = within(screen.getByRole("list", { name: "Légende" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items).toEqual([
      "Cibles atteintes",
      "Écart léger",
      "Écart net",
      "Journée en cours",
      "Jour libre",
      "Sans saisie",
    ]);
  });
});

describe("CalendrierMois", () => {
  it("donne à chaque statut un glyphe, pas seulement une couleur", () => {
    const jours = (["reussi", "rate", "libre", "vide"] as const).map(
      (statut, i) => ({ date: `2026-12-0${i + 1}`, statut, gravite: statut === "rate" ? "leger" : null }) as unknown as JourBilan
    );
    render(<CalendrierMois jours={jours} />);
    const glyphes = screen.getAllByRole("link").map((lien) => lien.querySelector("svg")?.innerHTML);
    expect(new Set(glyphes).size).toBe(4);
  });
});
