import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { CollectionsGrid } from "./CollectionsGrid";
import { CollectionDetailView } from "./[id]/CollectionDetailView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/collection" }));
vi.mock("@/app/actions/collections", () => ({ getCollectionsAvecApercu: vi.fn(), getCollectionAvecPhotos: vi.fn() }));
vi.mock("@/app/actions/collection-titrage", () => ({}));
vi.mock("@/app/actions/collection-reorganisation", () => ({}));

beforeEach(() => onlineManager.setOnline(false));
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

const rendre = (ecran: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ecran}</QueryClientProvider>);

it("sans réseau ni données, la liste ne se dit pas vide", () => {
  rendre(<CollectionsGrid />);
  expect(screen.getByText(/Pas de connexion/)).toBeInTheDocument();
  expect(screen.queryByText(/Aucune collection/)).not.toBeInTheDocument();
});

it("sans réseau ni données, une collection ne se dit pas introuvable", () => {
  rendre(<CollectionDetailView id="c" />);
  expect(screen.getByText(/Pas de connexion/)).toBeInTheDocument();
  expect(screen.queryByText(/introuvable/)).not.toBeInTheDocument();
});
