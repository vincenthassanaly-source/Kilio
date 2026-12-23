import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { TouchEvent } from "react";
import { NowLine } from "./TimeGrid";
import { TacheBlock, type TacheBlocInfo } from "./TacheBlock";
import { useAgendaZoom } from "./useAgendaZoom";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const tache: TacheBlocInfo = { id: "t", titre: "Banque", heure: "14:00:00", heure_fin: "15:00:00", priorite: "haute" };

describe("TacheBlock : nom accessible", () => {
  it("commence par le texte visible (WCAG 2.5.3), sans répéter une plage déjà écrite", () => {
    render(<TacheBlock tache={tache} zoom={1} onSelect={() => {}} />);
    expect(screen.getByRole("button").getAttribute("aria-label")).toBe("14:00 – 15:00 Banque, tâche, priorité haute");
  });

  it("bloc compact ou sans heure de fin : la plage est ajoutée après", () => {
    render(<TacheBlock tache={{ ...tache, priorite: "aucune" }} zoom={1} compact onSelect={() => {}} />);
    expect(screen.getByRole("button").getAttribute("aria-label")).toBe("14:00 Banque, tâche de 14:00 à 15:00");
  });
});

describe("NowLine", () => {
  it("n'est pas rendue côté serveur (il tourne en UTC : la ligne serait en retard)", () => {
    expect(renderToString(<NowLine zoom={1} />)).toBe("");
  });

  it("suit l'heure, et reste absente avant 06 h", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 5, 59) });
    const { container } = render(<NowLine zoom={1} />);
    expect(container.firstChild).toBeNull();
    act(() => void vi.advanceTimersByTime(60_000));
    const haut = () => parseFloat((container.firstChild as HTMLElement).style.top);
    const a6h = haut();
    act(() => void vi.advanceTimersByTime(60 * 60_000));
    expect(haut() - a6h).toBeCloseTo(56, 5);
  });
});

describe("useAgendaZoom", () => {
  const doigts = (...x: number[]) =>
    ({ touches: x.map((clientX) => ({ clientX, clientY: 0 })) }) as unknown as TouchEvent;

  function pincer(h: { onTouchStart: (e: TouchEvent) => void; onTouchMove: (e: TouchEvent) => void }) {
    return act(async () => {
      h.onTouchStart(doigts(0, 100));
      h.onTouchMove(doigts(0, 150));
      await new Promise((r) => requestAnimationFrame(r));
    });
  }

  it("garde le zoom à la fin du geste, même si le stockage est bloqué", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqué");
    });
    const { result } = renderHook(() => useAgendaZoom());
    await pincer(result.current.touchHandlers);
    act(() => result.current.touchHandlers.onTouchEnd(doigts(0)));
    expect(result.current.zoom).toBeCloseTo(1.5);
  });

  it("un geste interrompu par le système se conclut comme un geste fini", async () => {
    const { result } = renderHook(() => useAgendaZoom());
    await pincer(result.current.touchHandlers);
    act(() => result.current.touchHandlers.onTouchCancel(doigts()));
    expect(result.current.zoom).toBeCloseTo(1.5);
    expect(Number(window.localStorage.getItem("kilio-agenda-zoom"))).toBeCloseTo(1.5);
  });
});
