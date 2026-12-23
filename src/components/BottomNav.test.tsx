import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BottomNav } from "./BottomNav";
import { TransitionLink } from "./TransitionLink";

const naviguer = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/hooks/useViewTransitionNavigate", () => ({ useViewTransitionNavigate: () => naviguer }));
vi.mock("@/lib/navigation/NavigationEditContext", () => ({
  BOTTOM_BAR_SLOT_PREFIX: "bottombar-slot-",
  useNavigationEdit: () => ({ modulesBarreBasse: ["/", "/agenda", "/taches", "/notes"], activeHref: null }),
}));
// Le vrai <Link> navigue au clic : hors sujet, seul notre gestionnaire est testé.
vi.mock("next/link", () => ({ default: (props: React.ComponentProps<"a">) => <a {...props} /> }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(document, "startViewTransition", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

describe("BottomNav", () => {
  it("toucher l'onglet déjà affiché remonte en haut sans naviguer", () => {
    const scrollTo = vi.fn();
    render(
      <>
        <main ref={(m) => void (m && (m.scrollTo = scrollTo as typeof m.scrollTo))} />
        <BottomNav />
      </>
    );
    fireEvent.click(screen.getByRole("link", { name: "Aujourd'hui" }));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(naviguer).not.toHaveBeenCalled();
  });

  it("clic simple : transition ; Ctrl ou Cmd + clic : laissé au navigateur (nouvel onglet)", () => {
    render(<BottomNav />);
    const agenda = screen.getByRole("link", { name: "Agenda" });
    // fireEvent renvoie false quand preventDefault a été appelé.
    expect(fireEvent.click(agenda, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(agenda, { metaKey: true })).toBe(true);
    expect(naviguer).not.toHaveBeenCalled();
    expect(fireEvent.click(agenda)).toBe(false);
    expect(naviguer).toHaveBeenCalledWith("/agenda", "avance");
  });
});

describe("TransitionLink", () => {
  it("Ctrl + clic est laissé au navigateur", () => {
    render(<TransitionLink href="/notes">Notes</TransitionLink>);
    expect(fireEvent.click(screen.getByRole("link"), { ctrlKey: true })).toBe(true);
    expect(naviguer).not.toHaveBeenCalled();
  });
});
