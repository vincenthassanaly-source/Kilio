import { cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import { queryKeys } from "@/lib/query/keys";
import { SynchroCatalogue } from "./SynchroCatalogue";

const macros = { kcal: 500, proteines: 30, glucides: 50, lipides: 20 };
const curry = { type: "recette", id: "r1", nom: "Curry", parPortion: macros };

afterEach(cleanup);

function perime(items: unknown[], props = { id: "r1", nom: "Curry", parPortion: macros }) {
  const client = new QueryClient();
  client.setQueryData(queryKeys.catalogueJournal, { items, recents: [] });
  render(
    <QueryClientProvider client={client}>
      <SynchroCatalogue {...props} />
    </QueryClientProvider>
  );
  return client.getQueryState(queryKeys.catalogueJournal)?.isInvalidated;
}

describe("SynchroCatalogue", () => {
  it("garde le catalogue quand la recette y est à jour", () => {
    expect(perime([curry])).toBe(false);
  });

  it("le périme pour une recette nouvelle, renommée ou aux kcal corrigées", () => {
    expect(perime([])).toBe(true);
    expect(perime([{ ...curry, nom: "Curry rouge" }])).toBe(true);
    expect(perime([{ ...curry, parPortion: { ...macros, kcal: 420 } }])).toBe(true);
  });
});
