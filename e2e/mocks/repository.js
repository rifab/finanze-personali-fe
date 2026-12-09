import { financeErrorDetails } from "../../src/financeErrors.js";

let accounts = [
  { id: "conto-principale", name: "Conto principale", type: "current", currency: "EUR", initialBalance: 1500, sortOrder: 0 },
  { id: "conto-riserva", name: "Conto riserva", type: "savings", currency: "EUR", initialBalance: 500, sortOrder: 1 }
];
let transactions = [], imports = [], schedules = [], failNextTransaction = false;
const observers = new Set();

const emit = () => observers.forEach((callbacks) => {
  callbacks.accounts([...accounts]);
  callbacks.transactions([...transactions], { loaded: transactions.length, ready: true, complete: true, fromCache: false });
  callbacks.imports([...imports]);
  callbacks.schedules([...schedules]);
});
const upsert = (items, rows) => {
  const map = new Map(items.map((item) => [item.id, item]));
  rows.forEach((item) => map.set(item.id, item));
  return [...map.values()];
};

window.__financeE2e = {
  failNextTransaction() { failNextTransaction = true; },
  snapshot() { return { accounts, transactions, imports, schedules }; }
};

export const financeErrorMessage = (error, fallback) => financeErrorDetails(error, fallback).message;
export function observeFinance(uid, onAccounts, onTransactions, onImports, onSchedules) {
  const callbacks = { accounts: onAccounts, transactions: onTransactions, imports: onImports, schedules: onSchedules };
  observers.add(callbacks);
  queueMicrotask(emit);
  return [() => observers.delete(callbacks)];
}
export async function saveAccount(uid, account) { accounts = upsert(accounts, [account]); emit(); }
export async function saveAccountOrder(uid, ordered) { accounts = ordered.map((item, sortOrder) => ({ ...item, sortOrder })); emit(); }
export async function setAccountArchived(uid, id, archivedAt) { accounts = accounts.map((item) => item.id === id ? { ...item, ...(archivedAt ? { archivedAt } : {}), ...(!archivedAt ? { archivedAt: undefined } : {}) } : item); emit(); }
export async function saveTransaction(uid, transaction) {
  if (failNextTransaction) { failNextTransaction = false; throw Object.assign(new Error("timeout"), { code: "deadline-exceeded" }); }
  transactions = upsert(transactions, [transaction]); emit();
}
export async function saveAccountTransfer(uid, pair) { transactions = upsert(transactions, pair); emit(); }
export async function removeTransactions(uid, ids) { const removed = new Set(ids); transactions = transactions.filter((item) => !removed.has(item.id)); emit(); }
export async function saveSchedule(uid, schedule) { schedules = upsert(schedules, [schedule]); emit(); }
export async function removeSchedule(uid, id) { schedules = schedules.filter((item) => item.id !== id); emit(); }
export async function saveScheduledTransaction(uid, transaction, schedule, dueDate) { transactions = upsert(transactions, [transaction]); schedules = upsert(schedules, [{ ...schedule, completedThrough: dueDate }]); emit(); }
export async function importWallet() { return { imported: 0, duplicates: 0, accounts: 0, transactions: [] }; }
export async function restoreFinanceBackup(uid, backup, mode, progress) {
  const total = backup.accounts.length + backup.transactions.length + backup.schedules.length + backup.imports.length;
  progress?.({ phase: "writing", completed: 0, total });
  if (mode === "replace") { accounts = []; transactions = []; schedules = []; imports = []; }
  accounts = upsert(accounts, backup.accounts); transactions = upsert(transactions, backup.transactions);
  schedules = upsert(schedules, backup.schedules); imports = upsert(imports, backup.imports);
  progress?.({ phase: "complete", completed: total, total }); emit();
  return { restored: total, skipped: 0 };
}
