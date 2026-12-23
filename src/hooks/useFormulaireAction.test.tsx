import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ObjectifForm } from "@/app/(app)/nutrition/journal/ObjectifForm";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/app/actions/objectifs-nutritionnels", () => ({ upsertObjectif: vi.fn() }));
import { upsertObjectif } from "@/app/actions/objectifs-nutritionnels";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function saisirEtEnvoyer(fois = 1) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ObjectifForm repos={null} entrainement={null} />
    </QueryClientProvider>,
  );
  const champ = screen.getAllByLabelText("Kcal cible")[0] as HTMLInputElement;
  fireEvent.change(champ, { target: { value: "2150" } });
  await act(async () => {
    for (let i = 0; i < fois; i += 1) fireEvent.submit(champ.form!);
  });
  return champ;
}

it("garde la saisie quand le serveur refuse", async () => {
  vi.mocked(upsertObjectif).mockResolvedValue({ error: "Refusé." });
  const champ = await saisirEtEnvoyer();
  expect(screen.getByRole("alert").textContent).toBe("Refusé.");
  expect(champ.value).toBe("2150");
});

it("réseau coupé : message sous le formulaire, saisie gardée, pas d'écran d'erreur", async () => {
  vi.mocked(upsertObjectif).mockRejectedValue(new TypeError("Failed to fetch"));
  const champ = await saisirEtEnvoyer();
  expect(screen.getByRole("alert").textContent).toMatch(/Pas de connexion/);
  expect(champ.value).toBe("2150");
});

it("un double envoi n'enregistre qu'une fois", async () => {
  vi.mocked(upsertObjectif).mockResolvedValue({ error: null });
  await saisirEtEnvoyer(2);
  expect(upsertObjectif).toHaveBeenCalledTimes(1);
});
