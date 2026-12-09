import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard.jsx";

describe("Dashboard", () => {
  it("mostra al massimo i cinque movimenti più recenti", () => {
    const transactions = Array.from({ length: 6 }, (_, index) => ({
      id: `m${index + 1}`,
      accountId: "conto",
      date: `2026-12-${String(index + 1).padStart(2, "0")}`,
      kind: "expense",
      amount: -(index + 1),
      category: "Test",
      payee: `Movimento ${index + 1}`
    }));

    const { container } = render(<Dashboard
      accounts={[{ id: "conto", name: "Conto", initialBalance: 0 }]}
      transactions={transactions}
      schedules={[]}
      historyComplete={false}
      onNavigate={vi.fn()}
      onTransfer={vi.fn()}
      onNewSchedule={vi.fn()}
      onOpenTransaction={vi.fn()}
    />);

    expect(container.querySelectorAll(".dashboard-recent .transaction-row")).toHaveLength(5);
    expect(screen.getByText("Movimento 6")).toBeTruthy();
    expect(screen.queryByText("Movimento 1")).toBeNull();
  });
});
