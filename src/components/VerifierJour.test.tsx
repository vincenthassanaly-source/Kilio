import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const { refresh, router } = vi.hoisted(() => {
  const refresh = vi.fn();
  return { refresh, router: { refresh } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { VerifierJour } from "./VerifierJour";

const fetchFictif = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  // 0 h 30 à Paris le 1er janvier : encore 2026 en UTC.
  vi.setSystemTime(new Date("2026-12-31T23:30:00Z"));
  refresh.mockClear();
  fetchFictif.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchFictif);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("VerifierJour", () => {
  it("écran du jour : ne fait rien", async () => {
    render(<VerifierJour today="2027-01-01" />);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchFictif).not.toHaveBeenCalled();
  });

  it("copie de la veille : redemande l'écran une fois", async () => {
    render(<VerifierJour today="2026-12-31" />);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("« en ligne » mais serveur injoignable : aucun rafraîchissement tant qu'il ne répond pas", async () => {
    fetchFictif.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<VerifierJour today="2026-12-31" />);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).not.toHaveBeenCalled();
    fetchFictif.mockResolvedValue({ ok: true });
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
