import { afterEach, describe, expect, it } from "vitest";
import { placerMenu } from "./placerMenu";

function monter({ hautBouton, hauteurMenu }: { hautBouton: number; hauteurMenu: number }) {
  const ancre = document.createElement("div");
  const menu = document.createElement("div");
  ancre.append(menu);
  document.body.append(ancre);
  ancre.getBoundingClientRect = () => new DOMRect(0, hautBouton, 44, 44);
  menu.getBoundingClientRect = () => new DOMRect(0, hautBouton + 52, 200, hauteurMenu);
  return menu;
}

describe("placerMenu (fenêtre jsdom de 768 px)", () => {
  afterEach(() => document.body.replaceChildren());

  it("laisse le menu vers le bas quand il tient au-dessus de la barre de navigation", () => {
    const menu = monter({ hautBouton: 100, hauteurMenu: 140 });
    placerMenu(menu);
    expect(menu.style.bottom).toBe("");
  });

  it("déplie vers le haut quand la barre cacherait ses derniers choix", () => {
    const menu = monter({ hautBouton: 520, hauteurMenu: 140 });
    placerMenu(menu);
    expect(menu.style.top).toBe("auto");
    expect(menu.style.bottom).toBe("calc(100% + 8px)");
  });

  it("reste vers le bas s'il ne tient pas non plus au-dessus", () => {
    const menu = monter({ hautBouton: 520, hauteurMenu: 600 });
    placerMenu(menu);
    expect(menu.style.bottom).toBe("");
  });
});
