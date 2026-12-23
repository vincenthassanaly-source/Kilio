import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/nutrition" }));
vi.mock("@/lib/musculation/brouillon", () => ({
  EVENEMENT_BROUILLON: "a",
  EVENEMENT_BROUILLON_MAJ: "b",
  ecrireBrouillon: vi.fn(),
  lireBrouillon: vi.fn(),
}));

import { lireBrouillon } from "@/lib/musculation/brouillon";
import { SeanceFlottante } from "./SeanceFlottante";

const decalage = () => document.documentElement.style.getPropertyValue("--decalage-seance");
const SEANCE = { id: "s", nom: "Push A", debutA: "2026-12-22T10:00:00.000Z", routineId: null, typeSeance: null, exercices: [], repos: null };

afterEach(cleanup);

// Le bandeau recouvrait entièrement « Ajouter un repas » (Carnet) pendant une séance.
it("fait remonter les boutons flottants tant que le bandeau est affiché", async () => {
  vi.mocked(lireBrouillon).mockResolvedValue(SEANCE as never);
  const { unmount } = render(<SeanceFlottante />);
  await screen.findByText(/Retourner à la séance en cours/);
  expect(decalage()).toBe("4.75rem");
  unmount();
  expect(decalage()).toBe("");
});
