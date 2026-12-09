import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import useFinanceData from "./useFinanceData.js";
import useOnlineStatus from "./useOnlineStatus.js";
import useTransactions from "./useTransactions.js";

describe("useOnlineStatus", () => {
  it("segnala offline e richiama una sola volta la sincronizzazione al ritorno online", () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    const onBackOnline = vi.fn();
    const { result } = renderHook(() => useOnlineStatus(onBackOnline));

    act(() => window.dispatchEvent(new Event("offline")));
    expect(result.current).toBe(false);

    act(() => window.dispatchEvent(new Event("online")));
    act(() => window.dispatchEvent(new Event("online")));
    expect(result.current).toBe(true);
    expect(onBackOnline).toHaveBeenCalledTimes(1);
  });
});

describe("useTransactions", () => {
  it("non aggiorna lo stato locale dopo un timeout e riusa lo stesso ID al retry", async () => {
    const timeout = Object.assign(new Error("timeout"), { code: "deadline-exceeded" });
    const repository = {
      saveTransaction: vi.fn().mockRejectedValueOnce(timeout).mockResolvedValueOnce(undefined),
      saveScheduledTransaction: vi.fn(), saveAccountTransfer: vi.fn(), removeTransactions: vi.fn()
    };
    const upsert = vi.fn(), removeLocal = vi.fn();
    const transaction = { id: "transaction-stabile", amount: -12, date: "2026-12-09" };
    const { result } = renderHook(() => useTransactions("utente", upsert, removeLocal, repository));

    await expect(result.current.saveTransaction(transaction)).rejects.toBe(timeout);
    expect(upsert).not.toHaveBeenCalled();

    await act(() => result.current.saveTransaction(transaction));
    expect(repository.saveTransaction).toHaveBeenNthCalledWith(1, "utente", transaction);
    expect(repository.saveTransaction).toHaveBeenNthCalledWith(2, "utente", transaction);
    expect(upsert).toHaveBeenCalledOnce();
    expect(upsert).toHaveBeenCalledWith([transaction]);
  });

  it("aggiorna localmente una coppia di trasferimento soltanto dopo il batch riuscito", async () => {
    const repository = {
      saveTransaction: vi.fn(), saveScheduledTransaction: vi.fn(), saveAccountTransfer: vi.fn().mockResolvedValue(undefined), removeTransactions: vi.fn()
    };
    const upsert = vi.fn();
    const pair = [{ id: "uscita", transferId: "t1" }, { id: "entrata", transferId: "t1" }];
    const { result } = renderHook(() => useTransactions("utente", upsert, vi.fn(), repository));

    await act(() => result.current.saveTransfer(pair));
    expect(repository.saveAccountTransfer).toHaveBeenCalledWith("utente", pair);
    expect(upsert).toHaveBeenCalledWith(pair);
  });
});

describe("useFinanceData", () => {
  it("espone l'errore di sincronizzazione e permette di riavviare gli osservatori", () => {
    const unsubscribe = vi.fn(), onError = vi.fn();
    const user = { uid: "utente" };
    let callbacks;
    const observe = vi.fn((userId, accounts, transactions, imports, schedules, error) => {
      callbacks = { accounts, transactions, imports, schedules, error };
      return [unsubscribe];
    });
    const { result } = renderHook(() => useFinanceData(user, onError, observe));

    act(() => {
      callbacks.accounts([{ id: "c1" }]);
      callbacks.imports([]);
      callbacks.schedules([]);
      callbacks.transactions([{ id: "m1" }], { loaded: 1, ready: true, complete: false, fromCache: true });
    });
    expect(result.current.transactions).toEqual([{ id: "m1" }]);
    expect(result.current.financeReady).toBe(true);
    expect(result.current.transactionSync.complete).toBe(false);
    expect(result.current.transactionSync.fromCache).toBe(true);
    expect(result.current.archiveReady).toBe(false);

    act(() => callbacks.transactions([{ id: "m1" }, { id: "m0" }], { loaded: 2, ready: true, complete: true, fromCache: false }));
    expect(result.current.transactionSync.complete).toBe(true);
    expect(result.current.archiveReady).toBe(true);

    const timeout = { code: "firestore/deadline-exceeded" };
    act(() => callbacks.error(timeout));
    expect(result.current.syncError).toContain("troppo tempo");
    expect(onError).toHaveBeenCalledOnce();

    act(() => onError.mock.calls[0][2]());
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledTimes(2);
  });
});
