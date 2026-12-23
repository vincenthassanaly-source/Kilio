import { describe, expect, it } from "vitest";
import { epinglerModule } from "./epingler";

const BARRE = ["/", "/agenda", "/taches", "/notes"];

describe("epinglerModule", () => {
  it("remplace l'emplacement visé", () => {
    expect(epinglerModule(BARRE, 1, "/courses")).toEqual(["/", "/courses", "/taches", "/notes"]);
  });
  it("module déjà dans la barre : échange les deux places, jamais de doublon", () => {
    expect(epinglerModule(BARRE, 1, "/taches")).toEqual(["/", "/taches", "/agenda", "/notes"]);
  });
});
