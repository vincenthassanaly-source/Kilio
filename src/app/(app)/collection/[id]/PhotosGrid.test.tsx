import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import type { Tables } from "@/lib/supabase/types";
import { PhotosGrid } from "./PhotosGrid";

vi.mock("@/app/actions/collections", () => ({ deleteCollectionItem: vi.fn(), rafraichirMiniatureVideo: vi.fn() }));
const fil = vi.hoisted(() => ({ props: null as null | { videos: { id: string }[]; indexDepart: number; onSupprimer: (v: unknown) => void } }));
vi.mock("@/components/VideoFeed", () => ({
  VideoFeed: (props: NonNullable<typeof fil.props>) => {
    fil.props = props;
    return <div role="dialog" />;
  },
}));

const element = (id: string, type: string, titre: string | null = null) =>
  ({ id, type, titre, url: `https://x.test/${id}.jpg`, thumbnail_url: null, collection_id: "c", ordre: 0 }) as unknown as Tables<"collection_items">;

function rendre(photos: Tables<"collection_items">[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PhotosGrid photos={photos} collectionId="c" />
    </QueryClientProvider>
  );
}

afterEach(() => {
  // « Annuler » : le store des éléments masqués est commun à tous les tests.
  act(() => {
    for (const t of [...getToasts()]) {
      t.action?.onAction();
      dismissToast(t.id);
    }
  });
  cleanup();
});

it("supprimer la vidéo ouverte ne ramène pas le fil à la première", async () => {
  const user = userEvent.setup();
  rendre([element("v1", "youtube", "Un"), element("v2", "youtube", "Deux"), element("v3", "youtube", "Trois")]);
  await user.click(screen.getByRole("button", { name: "Lire la vidéo YouTube : Deux" }));
  await waitFor(() => expect(fil.props?.indexDepart).toBe(1));

  act(() => fil.props!.onSupprimer(element("v2", "youtube")));
  expect(fil.props!.videos.map((v) => v.id)).toEqual(["v1", "v3"]);
  expect(fil.props!.indexDepart).toBe(1);
});

it("un élément supprimé reste caché quand on revient sur la collection pendant le délai", async () => {
  const user = userEvent.setup();
  const photos = [element("p1", "photo"), element("p2", "photo")];
  rendre(photos);
  await user.click(screen.getByRole("button", { name: "Supprimer la photo (1 sur 2)" }));
  cleanup();
  const { container } = rendre(photos);
  expect(within(container).getAllByRole("button", { name: /Supprimer la photo/ })).toHaveLength(1);
});

it("suppression au clavier : le focus passe à l'élément suivant", async () => {
  const user = userEvent.setup();
  rendre([element("k1", "photo", "Un"), element("k2", "photo", "Deux")]);
  screen.getByRole("button", { name: "Supprimer la photo : Un" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Supprimer la photo : Deux" })).toHaveFocus();
});
