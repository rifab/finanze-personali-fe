import { useCallback } from "react";
import { removeTransactions, saveAccountTransfer, saveScheduledTransaction, saveTransaction } from "../repository.js";

export default function useTransactions(userId, upsertTransactions, removeLocalTransactions) {
  const save = useCallback(async (transaction, schedule = null) => {
    if (schedule) await saveScheduledTransaction(userId, transaction, schedule.item, schedule.dueDate);
    else await saveTransaction(userId, transaction);
    upsertTransactions([transaction]);
  }, [userId, upsertTransactions]);

  const saveTransfer = useCallback(async (pair) => {
    await saveAccountTransfer(userId, pair);
    upsertTransactions(pair);
  }, [userId, upsertTransactions]);

  const remove = useCallback(async (pair) => {
    const ids = pair.map((item) => item.id);
    await removeTransactions(userId, ids);
    removeLocalTransactions(ids);
  }, [userId, removeLocalTransactions]);

  return { saveTransaction: save, saveTransfer, removeTransactions: remove };
}
