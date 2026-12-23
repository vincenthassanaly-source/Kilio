import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useDialogFocus } from "./useDialogFocus";

afterEach(cleanup);

function Dialogue({ nom }: { nom: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, () => {});
  return (
    <div ref={ref} role="dialog" tabIndex={-1} aria-label={nom}>
      <input aria-label={`Champ ${nom}`} />
    </div>
  );
}

function Ecran({ lecture, edition }: { lecture: boolean; edition: boolean }) {
  return (
    <>
      <button type="button">Ouvrir</button>
      {lecture && <Dialogue nom="lecture" />}
      {edition && <Dialogue nom="edition" />}
    </>
  );
}

describe("useDialogFocus", () => {
  it("rend le focus à l'élément qui a ouvert le dialogue", () => {
    const { rerender } = render(<Ecran lecture={false} edition={false} />);
    screen.getByRole("button").focus();
    rerender(<Ecran lecture edition={false} />);
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    rerender(<Ecran lecture={false} edition={false} />);
    expect(document.activeElement).toBe(screen.getByRole("button"));
  });

  it("ne reprend pas le focus à un dialogue ouvert entre-temps", () => {
    const { rerender } = render(<Ecran lecture={false} edition={false} />);
    screen.getByRole("button").focus();
    rerender(<Ecran lecture edition={false} />);
    rerender(<Ecran lecture edition />);
    const champ = screen.getByLabelText("Champ edition");
    champ.focus();
    rerender(<Ecran lecture={false} edition />);
    expect(document.activeElement).toBe(champ);
  });
});
