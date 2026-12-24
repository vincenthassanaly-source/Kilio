import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { queryKeys } from "@/lib/query/keys";
import { ReorganiserCollectionsModal } from "./ReorganiserCollectionsModal";

const actions = vi.hoisted(() => ({ proposer: vi.fn(), appliquer: vi.fn(), annuler: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/collection" }));
vi.mock("@/app/actions/collection-reorganisation", () => ({
  proposerReorganisationCollections: actions.proposer,
  appliquerReorganisationCollections: actions.appliquer,
  annulerReorganisationCollections: actions.annuler,
}));

afterEach(() => {
  cleanup();
  for (const t of [...getToasts()]) dismissToast(t.id);
  vi.clearAllMocks();
});

const coupure = () => new TypeError("Failed to fetch");

async function ouvrirApercu() {
  actions.proposer.mockResolvedValue({
    ok: true,
    data: {
      statut: "ok",
      suggestion: { deplacements: [], fusions: [], renommages: [{ id: "c1", de: "Deco", vers: "Déco" }] },
      analyses: 3,
      nonLus: 0,
      tronque: false,
      comptes: { c1: 3 },
      noms: { c1: "Deco" },
    },
  });
  const client = new QueryClient();
  client.setQueryData(queryKeys.collections, []);
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <ReorganiserCollectionsModal onClose={vi.fn()} />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole("button", { name: "Proposer" }));
  return { user, client, appliquer: await screen.findByRole("button", { name: /^Appliquer/ }) };
}

it("réponse perdue : l'erreur s'affiche et les listes sont relues", async () => {
  actions.appliquer.mockRejectedValueOnce(coupure());
  const { user, client, appliquer } = await ouvrirApercu();
  await user.click(appliquer);
  expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion");
  expect(client.getQueryState(queryKeys.collections)?.isInvalidated).toBe(true);
});

it("une annulation échouée peut être réessayée", async () => {
  actions.appliquer.mockResolvedValueOnce({
    ok: true,
    data: { deplaces: 0, fusionnees: 0, renommees: 1, echecs: 0, raison: null, anciens: [], creees: [], supprimees: [], anciensNoms: [{ id: "c1", nom: "Deco" }] },
  });
  actions.annuler.mockRejectedValueOnce(coupure()).mockResolvedValueOnce({ ok: true, data: undefined });
  const { user, appliquer } = await ouvrirApercu();
  await user.click(appliquer);
  await waitFor(() => expect(getToasts().some((t) => t.action)).toBe(true));
  getToasts().find((t) => t.action)!.action!.onAction();
  await waitFor(() => expect(getToasts().some((t) => t.action?.label === "Réessayer")).toBe(true));
  getToasts().find((t) => t.action?.label === "Réessayer")!.action!.onAction();
  await waitFor(() => expect(getToasts().some((t) => t.text === "Réorganisation annulée")).toBe(true));
  expect(actions.annuler).toHaveBeenCalledTimes(2);
});
