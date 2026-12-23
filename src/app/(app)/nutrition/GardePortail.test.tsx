import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { afterEach, expect, it, vi } from "vitest";
import { GardePortail } from "./GardePortail";

afterEach(cleanup);

it("laisse passer un toucher de la page, arrête celui d'une feuille en portail", () => {
  const glisser = vi.fn();
  render(
    <div onTouchStart={glisser}>
      <GardePortail>
        <p>page</p>
        {createPortal(<p>voile</p>, document.body)}
      </GardePortail>
    </div>
  );
  fireEvent.touchStart(screen.getByText("voile"));
  expect(glisser).not.toHaveBeenCalled();
  fireEvent.touchStart(screen.getByText("page"));
  expect(glisser).toHaveBeenCalledTimes(1);
});
