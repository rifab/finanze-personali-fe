import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { TablePagination } from "./Ui.jsx";

function PaginationExample() {
  const [page, setPage] = useState(2);
  return <TablePagination className="test-pagination" currentPage={page} pageCount={5} onPageChange={setPage}/>;
}

describe("TablePagination", () => {
  it("raggiunge direttamente la prima e l'ultima pagina", () => {
    render(<PaginationExample/>);

    fireEvent.click(screen.getByRole("button", { name: "Ultima pagina" }));
    expect(screen.getByText("Pagina 5 di 5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pagina successiva" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Ultima pagina" }).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Prima pagina" }));
    expect(screen.getByText("Pagina 1 di 5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Prima pagina" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Pagina precedente" }).disabled).toBe(true);
  });
});
