import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const { refresh, router, chemin } = vi.hoisted(() => {
  const refresh = vi.fn();
  return { refresh, router: { refresh }, chemin: { actuel: "/" } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => chemin.actuel }));

import { AppResumeRefresh } from "./AppResumeRefresh";

function changerVisibilite(etat: "hidden" | "visible") {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: etat });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("AppResumeRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-26T10:00:00Z"));
    refresh.mockClear();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("ne rafraîchit pas après une absence courte", () => {
    render(<AppResumeRefresh />);
    changerVisibilite("hidden");
    vi.setSystemTime(new Date("2026-10-26T10:00:10Z"));
    changerVisibilite("visible");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rafraîchit après une absence longue", () => {
    render(<AppResumeRefresh />);
    changerVisibilite("hidden");
    vi.setSystemTime(new Date("2026-10-26T10:02:00Z"));
    changerVisibilite("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("rafraîchit quand l'app n'a pas été vue partir", () => {
    render(<AppResumeRefresh />);
    changerVisibilite("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("revenue hors ligne, l'app se rafraîchit au retour du réseau, une seule fois", async () => {
    const enLigne = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<AppResumeRefresh />);
    changerVisibilite("visible");
    expect(refresh).not.toHaveBeenCalled();
    enLigne.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalledTimes(1);
    enLigne.mockRestore();
  });

  it("rafraîchissement sauté pendant une séance : rattrapé en la quittant", async () => {
    window.history.replaceState(null, "", "/musculation/seance");
    chemin.actuel = "/musculation/seance";
    const { rerender } = render(<AppResumeRefresh />);
    changerVisibilite("visible");
    expect(refresh).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
    chemin.actuel = "/";
    rerender(<AppResumeRefresh />);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
});
