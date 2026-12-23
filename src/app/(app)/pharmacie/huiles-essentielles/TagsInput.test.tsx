import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TagsInput } from "./TagsInput";

function Banc({ initial = [] as string[] }) {
  const [tags, setTags] = useState(initial);
  return <TagsInput libelle="Indications" valeur={tags} onChange={setTags} suggestions={["toux", "stress"]} />;
}

describe("TagsInput", () => {
  afterEach(cleanup);

  it("rend le focus au champ quand le bouton « Retirer » focalisé disparaît", () => {
    render(<Banc initial={["sommeil"]} />);
    const retirer = screen.getByRole("button", { name: "Retirer sommeil" });
    retirer.focus();
    fireEvent.click(retirer);
    expect(screen.queryByRole("button", { name: "Retirer sommeil" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Indications")).toHaveFocus();
  });

  it("rend le focus au champ après une suggestion choisie au clavier", () => {
    render(<Banc />);
    const suggestion = screen.getByRole("button", { name: "toux" });
    suggestion.focus();
    fireEvent.click(suggestion);
    expect(screen.getByRole("button", { name: "Retirer toux" })).toBeInTheDocument();
    expect(screen.getByLabelText("Indications")).toHaveFocus();
  });

  it("ajoute les tags dès la virgule, même sans évènement clavier (Android) ou par collage", () => {
    render(<Banc />);
    const champ = screen.getByLabelText("Indications");
    fireEvent.change(champ, { target: { value: "nausées, migraine," } });
    expect(screen.getByRole("button", { name: "Retirer nausées" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retirer migraine" })).toBeInTheDocument();
    expect(champ).toHaveValue("");
  });

  it("ne donne pas le focus au champ après un tap (bouton non focalisé)", () => {
    render(<Banc initial={["sommeil"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Retirer sommeil" }));
    expect(screen.getByLabelText("Indications")).not.toHaveFocus();
  });

  it("ne déplace pas le focus après un tap même si le bouton l'a reçu (Android)", () => {
    render(<Banc initial={["sommeil"]} />);
    const retirer = screen.getByRole("button", { name: "Retirer sommeil" });
    retirer.focus();
    fireEvent.click(retirer, { detail: 1 });
    expect(screen.getByLabelText("Indications")).not.toHaveFocus();
  });
});
