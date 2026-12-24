import type { ReactNode } from "react";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const { coupure, copie } = vi.hoisted(() => ({
  coupure: async () => {
    throw new TypeError("Failed to fetch");
  },
  copie: { genereLe: "2026-12-24T08:00:00Z" },
}));
vi.mock("@/app/actions/pharmacie", () => ({ getPharmacieSnapshot: vi.fn(coupure), getReferentielSnapshot: vi.fn(coupure) }));
vi.mock("@/app/actions/huiles", () => ({ getHuilesSnapshot: vi.fn(coupure) }));
vi.mock("./cache", () => ({
  lireSnapshotLocal: async () => copie,
  lireReferentielLocal: async () => copie,
  lireHuilesLocal: async () => copie,
  lireNotesEnFile: async () => [],
}));

import { useHuilesPharmacie } from "./useHuilesPharmacie";
import { useReferentielPharmacie } from "./useReferentielPharmacie";
import { useSnapshotPharmacie } from "./useSnapshotPharmacie";

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

// Après une coupure annoncée par le téléphone, TanStack Query suspendait la lecture :
// la copie locale n'était jamais lue et l'écran disait « Impossible de charger ».
it.each([
  ["cours", useSnapshotPharmacie],
  ["référentiel", useReferentielPharmacie],
  ["huiles", useHuilesPharmacie],
])("%s : hors ligne, rend la copie locale en le signalant", async (_nom, useLecture) => {
  onlineManager.setOnline(false);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useLecture(), { wrapper });
  await waitFor(() => expect(result.current.data).toEqual({ ...copie, copieLocale: true }));
});
