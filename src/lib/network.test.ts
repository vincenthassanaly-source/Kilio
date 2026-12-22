import { describe, expect, it } from "vitest";
import { estPannePassagere, isNetworkError } from "./network";

describe("isNetworkError", () => {
  it.each(["Failed to fetch", "Load failed", "The network connection was lost.", "The Internet connection appears to be offline.", "The request timed out."])(
    "reconnaît « %s »",
    (message) => expect(isNetworkError(new TypeError(message))).toBe(true)
  );

  it("laisse passer une erreur du serveur", () => {
    expect(isNetworkError(new Error("Le libellé est requis."))).toBe(false);
  });
});

describe("estPannePassagere", () => {
  it("ne confond pas une erreur de l'action avec une panne", () => {
    expect(estPannePassagere(new Error("An error occurred in the Server Components render."))).toBe(false);
    expect(estPannePassagere(new Error("An unexpected response was received from the server."))).toBe(true);
  });
});
