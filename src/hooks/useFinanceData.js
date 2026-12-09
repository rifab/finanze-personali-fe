import { useCallback, useEffect, useRef, useState } from "react";
import { observeFinance } from "../repository.js";
import { financeErrorDetails } from "../financeErrors.js";

const emptySync = { loaded: 0, complete: false };

export default function useFinanceData(user, onError, observe = observeFinance) {
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [imports, setImports] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [schedulesLoaded, setSchedulesLoaded] = useState(false);
  const [transactionSync, setTransactionSync] = useState(emptySync);
  const [syncError, setSyncError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const upsertTransactions = useCallback((rows) => setTransactions((current) => {
    const items = new Map(current.map((item) => [item.id, item]));
    rows.forEach((item) => items.set(item.id, item));
    return [...items.values()];
  }), []);
  const removeLocalTransactions = useCallback((ids) => {
    const removed = new Set(ids);
    setTransactions((current) => current.filter((item) => !removed.has(item.id)));
  }, []);

  useEffect(() => {
    if (!user) {
      setAccounts([]); setTransactions([]); setImports([]); setSchedules([]);
      setSchedulesLoaded(false); setTransactionSync(emptySync); setSyncError("");
      return undefined;
    }
    setSchedulesLoaded(false); setTransactionSync(emptySync); setSyncError("");
    const unsubscribers = observe(
      user.uid,
      setAccounts,
      (rows, state) => { setTransactions(rows); setTransactionSync(state); },
      setImports,
      (rows) => { setSchedules(rows); setSchedulesLoaded(true); },
      (reason) => {
        setSyncError(financeErrorDetails(reason, "Sincronizzazione non riuscita.").message);
        onErrorRef.current?.(reason, "Sincronizzazione non riuscita.", reload, "sincronizzazione");
      }
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user, reloadKey, reload, observe]);

  return { accounts, transactions, imports, schedules, schedulesLoaded, transactionSync, syncError, reload, upsertTransactions, removeLocalTransactions };
}
