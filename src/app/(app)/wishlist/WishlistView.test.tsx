import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { creerEnvie, getEnvies } from "@/app/actions/wishlist";
import { queryKeys } from "@/lib/query/keys";
import type { Envie } from "@/lib/wishlist/envies";
import { WishlistView } from "./WishlistView";

vi.mock("@/app/actions/wishlist", () => ({ creerEnvie: vi.fn(), getEnvies: vi.fn(), modifierEnvie: vi.fn(), supprimerEnvie: vi.fn() }));

const envie = (id: string, nom: string, etiquettes: string[] = []) =>
  ({ id, nom, etiquettes, pour: null, prix_estime: null, image_url: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" }) as Envie;

let client: QueryClient;
function afficher() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <WishlistView />
    </QueryClientProvider>
  );
}
async function creer(nom: string) {
  fireEvent.click(screen.getByRole("button", { name: /Ajouter un article/ }));
  fireEvent.change(screen.getByLabelText("Nom"), { target: { value: nom } });
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("WishlistView", () => {
  it("un ajout avant la fin du chargement ne masque pas les autres articles", async () => {
    vi.mocked(getEnvies).mockImplementationOnce(() => new Promise(() => {})).mockResolvedValue({ ok: true, data: [envie("1", "Lampe"), envie("2", "Vélo")] });
    vi.mocked(creerEnvie).mockResolvedValue({ ok: true, data: envie("2", "Vélo") });
    afficher();
    await creer("Vélo");
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" , hidden: false}));
    expect(await screen.findByText("Lampe")).toBeTruthy();
  });

  it("garde la liste affichée quand une relecture échoue", async () => {
    vi.mocked(getEnvies).mockResolvedValueOnce({ ok: true, data: [envie("1", "Lampe")] }).mockResolvedValue({ ok: false, error: "Panne" });
    afficher();
    await screen.findByText("Lampe");
    await act(async () => {
      await client.invalidateQueries({ queryKey: queryKeys.wishlist });
      // TanStack Query prévient les composants au tour suivant.
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(client.getQueryState(queryKeys.wishlist)?.status).toBe("error");
    expect(screen.getByText("Lampe")).toBeTruthy();
  });

  it("enregistre l'étiquette tapée sans « Ajouter », et montre le nouvel article malgré un filtre", async () => {
    vi.mocked(getEnvies).mockResolvedValue({ ok: true, data: [envie("1", "Lampe", ["Maison"]), envie("2", "Vélo", ["Sport"])] });
    vi.mocked(creerEnvie).mockResolvedValue({ ok: true, data: envie("2", "Vélo", ["Sport"]) });
    afficher();
    fireEvent.click(await screen.findByRole("button", { name: "Maison" }));
    expect(screen.queryByText("Vélo")).toBeNull();
    await creer("Vélo");
    // Pas de `blur` : comme un tap sur « Ajouter » depuis le clavier du téléphone.
    fireEvent.change(screen.getByLabelText("Nouvelle étiquette"), { target: { value: "Sport" } });
    fireEvent.submit(screen.getByLabelText("Nom").closest("form")!);
    await waitFor(() => expect(creerEnvie).toHaveBeenCalled());
    expect(vi.mocked(creerEnvie).mock.calls[0][0].getAll("etiquette")).toEqual(["Sport"]);
    expect(await screen.findByText("Vélo")).toBeTruthy();
  });
});
