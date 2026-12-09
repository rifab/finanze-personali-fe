import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TransactionForm } from "./FinanceForms.jsx";
import { financeErrorDetails } from "./financeErrors.js";
import { ConnectionStatus, OperationIssue } from "./Ui.jsx";

const accounts = [{ id: "conto-1", name: "Conto principale" }];

function FailedSaveHarness({ save }) {
  const [issue, setIssue] = useState(null);
  async function handleSave(transaction) {
    const stableTransaction = { ...transaction, id: transaction.id || "movimento-retry" };
    try { await save(stableTransaction); }
    catch (error) { setIssue({ ...financeErrorDetails(error), retry: () => handleSave(stableTransaction) }); }
  }
  return <>
    <TransactionForm accounts={accounts} transactions={[]} onSave={handleSave} onClose={vi.fn()}/>
    <OperationIssue issue={issue} onRetry={() => issue.retry()} onDismiss={() => setIssue(null)}/>
  </>;
}

describe("flussi di errore nell'interfaccia", () => {
  it("mantiene aperto e compilato il modulo dopo un timeout e riprova con lo stesso ID", async () => {
    const timeout = Object.assign(new Error("timeout"), { code: "deadline-exceeded" });
    const save = vi.fn().mockRejectedValueOnce(timeout).mockResolvedValueOnce(undefined);
    render(<FailedSaveHarness save={save}/>);

    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "Casa" } });
    fireEvent.change(screen.getByLabelText("Importo in euro"), { target: { value: "42.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Salva movimento" }));

    expect(await screen.findByText("Richiesta scaduta")).toBeTruthy();
    expect(screen.getByLabelText("Categoria").value).toBe("Casa");
    expect(screen.getByLabelText("Importo in euro").value).toBe("42.50");

    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[0][0].id).toBe("movimento-retry");
    expect(save.mock.calls[1][0].id).toBe("movimento-retry");
  });

  it("non propone il retry quando Firestore nega i permessi", () => {
    const issue = { ...financeErrorDetails({ code: "permission-denied" }), retry: vi.fn() };
    render(<OperationIssue issue={issue} onRetry={issue.retry} onDismiss={vi.fn()}/>);

    expect(screen.getByText("Accesso negato")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Riprova" })).toBeNull();
  });

  it("mostra lo stato offline e lo rimuove al ritorno online", () => {
    const { rerender } = render(<ConnectionStatus online={false}/>);
    expect(screen.getByText("Sei offline")).toBeTruthy();
    rerender(<ConnectionStatus online/>);
    expect(screen.queryByText("Sei offline")).toBeNull();
  });
});
