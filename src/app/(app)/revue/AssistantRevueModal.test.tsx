import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { appliquerReplanification } from "@/app/actions/revue-assistant";
import { AssistantRevueModal } from "./AssistantRevueModal";

const prop = (id: string) => ({ id, titre: `Tâche ${id}`, echeanceActuelle: "2026-10-01", nouvelle: "2026-10-12", raison: "" });
vi.mock("@/app/actions/revue-assistant", () => ({
  analyserSemaine: vi.fn(),
  synthetiserRevue: vi.fn(),
  proposerReplanification: vi.fn(async () => ({ ok: true, data: { propositions: [prop("a"), prop("b")] } })),
  appliquerReplanification: vi.fn(async () => ({ ok: false, error: "Base indisponible" })),
}));

afterEach(cleanup);

it("un échec d'application garde toutes les propositions, avec les cases décochées", async () => {
  render(<AssistantRevueModal mode="replanifier" onClose={() => {}} onApplied={() => {}} />);
  fireEvent.click(await screen.findByLabelText(/Tâche b/));
  fireEvent.click(screen.getByRole("button", { name: "Replanifier 1 tâche" }));
  await screen.findByText("Base indisponible");
  expect(appliquerReplanification).toHaveBeenCalledWith([{ id: "a", echeance: "2026-10-12" }]);
  expect((screen.getByLabelText(/Tâche a/) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText(/Tâche b/) as HTMLInputElement).checked).toBe(false);
});
