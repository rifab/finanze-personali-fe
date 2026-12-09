import { useCallback } from "react";
import { removeTransactions, saveAccountTransfer, saveScheduledTransaction, saveTransaction } from "../repository.js";

const defaultRepository = { removeTransactions, saveAccountTransfer, saveScheduledTransaction, saveTransaction };

export default function useTransactions(userId, upsertTransactions, removeLocalTransactions, repository = defaultRepository) {
  const save = useCallback(async (transaction, schedule = null) => {
    if (schedule) await repository.saveScheduledTransaction(userId, transaction, schedule.item, schedule.dueDate);
    else await repository.saveTransaction(userId, transaction);
    upsertTransactions([transaction]);
  }, [userId, upsertTransactions, repository]);

  const saveTransfer = useCallback(async (pair) => {
    await repository.saveAccountTransfer(userId, pair);
    upsertTransactions(pair);
  }, [userId, upsertTransactions, repository]);

  const remove = useCallback(async (pair) => {
    const ids = pair.map((item) => item.id);
    await repository.removeTransactions(userId, ids);
    removeLocalTransactions(ids);
  }, [userId, removeLocalTransactions, repository]);

  return { saveTransaction: save, saveTransfer, removeTransactions: remove };
}
