import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { queryKeys } from "@/lib/query/keys";

vi.mock("./brouillon", () => ({
  EVENEMENT_SEANCE_EN_ATTENTE: "en-attente",
  rearmerSeancesEnErreurTechnique: vi.fn().mockResolvedValue(undefined),
  synchroniserSeances: vi.fn(),
}));

import { synchroniserSeances } from "./brouillon";
import { MusculationSync } from "./MusculationSync";

function monter(client = new QueryClient()) {
  render(
    <QueryClientProvider client={client}>
      <MusculationSync />
    </QueryClientProvider>,
  );
  return client;
}
const retourDansLApp = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));

afterEach(() => {
  cleanup();
  for (const t of [...getToasts()]) dismissToast(t.id);
});

it("une séance envoyée en arrière-plan rafraîchit aussi les statistiques", async () => {
  vi.mocked(synchroniserSeances).mockResolvedValue({ envoyees: 1, restantes: 0, refus: [] });
  const client = new QueryClient();
  client.setQueryData(queryKeys.musculationResume("semaine", 0), {});
  await act(async () => void monter(client));
  expect(client.getQueryState(queryKeys.musculationResume("semaine", 0))?.isInvalidated).toBe(true);
});

it("n'annonce le même refus qu'une fois, pas à chaque retour dans l'app", async () => {
  vi.mocked(synchroniserSeances).mockResolvedValue({ envoyees: 0, restantes: 1, refus: ["Durée de séance invalide."] });
  await act(async () => void monter());
  expect(getToasts()).toHaveLength(1);
  dismissToast(getToasts()[0].id);
  await retourDansLApp();
  expect(getToasts()).toHaveLength(0);
});
