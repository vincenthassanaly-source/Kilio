import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { BackLink } from "./BackLink";

vi.mock("next/navigation", () => ({
  usePathname: () => "/memo",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
});

describe("BackLink", () => {
  it("pointe vers la destination et s'annonce « Retour vers … »", () => {
    render(<BackLink href="/collection">Collection</BackLink>);

    const lien = screen.getByRole("link", { name: "Retour vers Collection" });
    expect(lien).toHaveProperty("pathname", "/collection");
  });

  it("cache le chevron aux lecteurs d'écran", () => {
    render(<BackLink href="/courses">Courses</BackLink>);

    expect(screen.getByRole("link").querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("garde le libellé tel quel avec sansPrefixe", () => {
    render(
      <BackLink href="/memo" sansPrefixe>
        Retour
      </BackLink>,
    );

    expect(screen.getByRole("link", { name: "Retour" })).toBeTruthy();
  });
});
