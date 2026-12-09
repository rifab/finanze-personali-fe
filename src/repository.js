import { collection, deleteDoc, deleteField, doc, documentId, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase.js";
import { normalizePaymentSchedule } from "./model.js";
import { restoreFinanceBackup as restoreFinanceBackupTo } from "./backupRepository.js";
import { financeErrorDetails } from "./financeErrors.js";

const pathFor = (uid, name) => collection(db, "users", uid, name);
const withId = (snapshot) => snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
const accountIdFor = (name) => {
  let hash = 14695981039346656037n;
  for (const character of name.normalize("NFC").toLocaleLowerCase("it")) {
    hash ^= BigInt(character.charCodeAt(0));
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return `wallet-account-${hash.toString(36)}`;
};

export function financeErrorMessage(error, fallback = "Operazione non riuscita.") {
  return financeErrorDetails(error, fallback).message;
}

export function observeFinance(uid, onAccounts, onTransactions, onImports, onSchedules, onError) {
  const transactionRows = new Map();
  let stopped = false, historyStarted = false, historyReady = false, historyComplete = false, historyFromCache = false;
  const transactionCollection = pathFor(uid, "financeTransactions");
  const transactionOrder = [orderBy("date", "desc"), orderBy(documentId(), "desc")];
  const emitTransactions = () => onTransactions([...transactionRows.values()], {
    loaded: transactionRows.size,
    ready: historyReady,
    complete: historyComplete,
    fromCache: historyFromCache
  });
  const fail = (error) => { if (!stopped) onError(error); };

  const loadHistory = async (cursor) => {
    try {
      let nextCursor = cursor;
      while (!stopped && nextCursor) {
        const page = await getDocs(query(transactionCollection, ...transactionOrder, startAfter(nextCursor), limit(400)));
        page.docs.forEach((item) => transactionRows.set(item.id, { id: item.id, ...item.data() }));
        if (page.size < 400) {
          historyComplete = true;
          emitTransactions();
          return;
        }
        nextCursor = page.docs.at(-1);
        emitTransactions();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (!nextCursor && !stopped) { historyComplete = true; emitTransactions(); }
    } catch (error) { fail(error); }
  };

  const liveTransactions = query(transactionCollection, ...transactionOrder, limit(250));
  const unsubscribeTransactions = onSnapshot(liveTransactions, { includeMetadataChanges: true }, async (snapshot) => {
    historyReady = true;
    historyFromCache = snapshot.metadata.fromCache;
    for (const change of snapshot.docChanges()) {
      const item = change.doc;
      if (change.type !== "removed") transactionRows.set(item.id, { id: item.id, ...item.data() });
      else {
        try {
          const current = await getDoc(item.ref);
          if (current.exists()) transactionRows.set(current.id, { id: current.id, ...current.data() });
          else transactionRows.delete(item.id);
        } catch (error) { fail(error); }
      }
    }
    emitTransactions();
    if (!historyStarted && !snapshot.metadata.fromCache) {
      historyStarted = true;
      const cursor = snapshot.docs.at(-1);
      if (snapshot.size < 250) { historyComplete = true; emitTransactions(); }
      else loadHistory(cursor);
    }
  }, fail);

  const unsubscribers = [
    onSnapshot(pathFor(uid, "financeAccounts"), (snapshot) => onAccounts(withId(snapshot)), fail),
    unsubscribeTransactions,
    onSnapshot(pathFor(uid, "financeImports"), (snapshot) => onImports(withId(snapshot)), fail),
    onSnapshot(pathFor(uid, "financeSchedules"), (snapshot) => onSchedules(withId(snapshot).map(normalizePaymentSchedule)), fail)
  ];
  return unsubscribers.map((unsubscribe) => () => { stopped = true; unsubscribe(); });
}

export function saveAccount(uid, account) {
  const id = account.id;
  const { id: _id, ...data } = account;
  return setDoc(doc(db, "users", uid, "financeAccounts", id), { ...data, updatedAt: serverTimestamp(), createdAt: data.createdAt || serverTimestamp() }, { merge: true });
}

export function saveAccountOrder(uid, accounts) {
  const batch = writeBatch(db);
  accounts.forEach((account, sortOrder) => {
    batch.update(doc(db, "users", uid, "financeAccounts", account.id), { sortOrder, updatedAt: serverTimestamp() });
  });
  return batch.commit();
}

export function setAccountArchived(uid, id, archivedAt) {
  const archivedField = archivedAt ? { archivedAt } : { archivedAt: deleteField() };
  return updateDoc(doc(db, "users", uid, "financeAccounts", id), { ...archivedField, updatedAt: serverTimestamp() });
}

export function saveTransaction(uid, transaction) {
  const id = transaction.id;
  const { id: _id, ...data } = transaction;
  return setDoc(doc(db, "users", uid, "financeTransactions", id), { ...data, updatedAt: serverTimestamp(), createdAt: data.createdAt || serverTimestamp() }, { merge: true });
}

export function saveAccountTransfer(uid, transactions) {
  const batch = writeBatch(db);
  for (const transaction of transactions) {
    const { id, ...data } = transaction;
    batch.set(doc(db, "users", uid, "financeTransactions", id), {
      ...data,
      updatedAt: serverTimestamp(),
      createdAt: data.createdAt || serverTimestamp()
    }, { merge: true });
  }
  return batch.commit();
}

export const removeAccount = (uid, id) => deleteDoc(doc(db, "users", uid, "financeAccounts", id));
export const removeTransaction = (uid, id) => deleteDoc(doc(db, "users", uid, "financeTransactions", id));
export function removeTransactions(uid, ids) {
  const batch = writeBatch(db);
  ids.forEach((id) => batch.delete(doc(db, "users", uid, "financeTransactions", id)));
  return batch.commit();
}

export function saveSchedule(uid, schedule) {
  const id = schedule.id;
  const { id: _id, ...data } = schedule;
  return setDoc(doc(db, "users", uid, "financeSchedules", id), { ...data, updatedAt: serverTimestamp(), createdAt: data.createdAt || serverTimestamp() }, { merge: true });
}

export function saveScheduledTransaction(uid, transaction, schedule, dueDate) {
  const batch = writeBatch(db);
  const { id: transactionId, ...transactionData } = transaction;
  const { id: scheduleId, ...scheduleData } = normalizePaymentSchedule(schedule);
  batch.set(doc(db, "users", uid, "financeTransactions", transactionId), {
    ...transactionData,
    createdAt: transactionData.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "users", uid, "financeSchedules", scheduleId), {
    ...scheduleData,
    completedThrough: dueDate,
    createdAt: scheduleData.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });
  return batch.commit();
}

export const removeSchedule = (uid, id) => deleteDoc(doc(db, "users", uid, "financeSchedules", id));

export async function importFinanceCsv(uid, fileName, parsed, existingAccounts, existingIds) {
  const source = parsed.source || "wallet-csv";
  const importId = `${source.replace(/[^a-z0-9-]/g, "")}-import-${Date.now()}`;
  const normalizeAccountName = (name) => String(name || "").trim().toLocaleLowerCase("it");
  const archivedAccountNames = new Set(existingAccounts.filter((item) => item.archivedAt).map((item) => normalizeAccountName(item.name)));
  const importedAccountNames = new Set([...(parsed.accounts || []), ...parsed.transactions.map((item) => item.accountName)].map(normalizeAccountName));
  const archivedImportName = [...importedAccountNames].find((name) => archivedAccountNames.has(name));
  if (archivedImportName) throw new Error("Il CSV contiene un conto chiuso. Riattivalo prima di importare nuovi movimenti.");
  const accountByName = new Map(existingAccounts.map((item) => [normalizeAccountName(item.name), item]));
  const newAccounts = [];
  for (const name of parsed.accounts) {
    const key = normalizeAccountName(name);
    if (accountByName.has(key)) continue;
    const account = { id: accountIdFor(name), name, type: "current", currency: "EUR", initialBalance: 0, sortOrder: existingAccounts.length + newAccounts.length, ...(parsed.accountDefaults || {}) };
    accountByName.set(key, account); newAccounts.push(account);
  }
  const rows = parsed.transactions.map((item) => ({ ...item, id: item.sourceId, accountId: accountByName.get(normalizeAccountName(item.accountName)).id, importId }))
    .filter((item) => !existingIds.has(item.id));
  const operations = [
    ...newAccounts.map((item) => ({ kind: "account", item })),
    ...rows.map((item) => ({ kind: "transaction", item }))
  ];
  for (let offset = 0; offset < operations.length; offset += 400) {
    const batch = writeBatch(db);
    for (const operation of operations.slice(offset, offset + 400)) {
      if (operation.kind === "account") {
        const { id, ...data } = operation.item;
        batch.set(doc(db, "users", uid, "financeAccounts", id), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      } else {
        const { id, accountName: _accountName, ...data } = operation.item;
        batch.set(doc(db, "users", uid, "financeTransactions", id), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
    }
    await batch.commit();
  }
  await setDoc(doc(db, "users", uid, "financeImports", importId), {
    fileName: fileName.slice(0, 300), source, rowCount: parsed.transactions.length,
    newCount: rows.length, duplicateCount: parsed.transactions.length - rows.length, createdAt: serverTimestamp()
  });
  return {
    imported: rows.length,
    duplicates: parsed.transactions.length - rows.length,
    accounts: newAccounts.length,
    transactions: rows.map(({ accountName: _accountName, ...item }) => item)
  };
}

export const importWallet = importFinanceCsv;

export const restoreFinanceBackup = (uid, backup, mode = "merge", progress) => restoreFinanceBackupTo(db, uid, backup, mode, progress);

