import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Investments from "./Investments.jsx";

describe("Investimenti", () => {
  it("mostra le schede dei conti quando lo storico è completo", () => {
    render(<Investments
      accounts={[{
        id: "conto-investimenti",
        name: "Conto investimenti",
        initialBalance: 0,
        isInvestment: true,
        investmentType: "brokerage"
      }]}
      transactions={[]}
      valuesHidden={false}
      historyComplete
      onNew={vi.fn()}
      onEdit={vi.fn()}
      onNewTransaction={vi.fn()}
      onEditTransaction={vi.fn()}
      onDuplicateTransaction={vi.fn()}
      onDeleteTransaction={vi.fn()}
      onManageSchedules={vi.fn()}
    />);

    expect(screen.getByRole("button", { name: "Apri il dettaglio di Conto investimenti" })).toBeTruthy();
    expect(screen.getByText("Conto investimenti")).toBeTruthy();
  });
});
