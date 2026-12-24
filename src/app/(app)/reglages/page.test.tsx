import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/TransitionLink", () => ({ TransitionLink: () => null }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("@/app/actions/briefing", () => ({ getReglagesBriefing: vi.fn() }));
vi.mock("@/app/actions/nettoyage", () => ({ getReglagesNettoyage: vi.fn() }));
vi.mock("@/app/actions/vidage", () => ({}));
import { getReglagesBriefing } from "@/app/actions/briefing";
import { getReglagesNettoyage } from "@/app/actions/nettoyage";
import ReglagesPage from "./page";

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ReglagesPage", () => {
  it("base injoignable : thème et notifications restent réglables, chaque bloc propose de réessayer", async () => {
    vi.mocked(getReglagesBriefing).mockRejectedValue(new Error("ko"));
    vi.mocked(getReglagesNettoyage).mockRejectedValue(new Error("ko"));
    render(await ReglagesPage());
    expect(screen.getByRole("group", { name: "Apparence" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Activer les notifications" })).toBeTruthy();
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual([
      expect.stringContaining("Tes rappels n'ont pas pu être chargés."),
      expect.stringContaining("Le nettoyage automatique n'a pas pu être chargé."),
    ]);
    expect(screen.getAllByRole("button", { name: "Réessayer" })).toHaveLength(2);
  });
});
