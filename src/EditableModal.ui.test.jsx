import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditableModal } from "./Ui.jsx";

function Example({ onClose }) {
  return <EditableModal title="Modifica elemento" onClose={onClose}>{(requestClose) => <form>
    <label>Nome<input defaultValue="Valore iniziale" /></label>
    <div className="modal-actions"><button type="button" onClick={requestClose}>Annulla</button></div>
  </form>}</EditableModal>;
}

describe("EditableModal", () => {
  it("chiude direttamente un modulo invariato", () => {
    const onClose = vi.fn();
    render(<Example onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByText("Scartare le modifiche?")).toBeNull();
  });

  it("chiede conferma e conserva i dati modificati prima di chiudere", () => {
    const onClose = vi.fn();
    render(<Example onClose={onClose} />);
    const field = screen.getByRole("textbox", { name: "Nome" });
    fireEvent.input(field, { target: { value: "Valore modificato" } });

    fireEvent.click(screen.getByRole("button", { name: "Chiudi: Modifica elemento" }));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Scartare le modifiche?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continua a modificare" }));
    expect(screen.getByRole("textbox", { name: "Nome" }).value).toBe("Valore modificato");

    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    fireEvent.click(screen.getByRole("button", { name: "Scarta modifiche" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
