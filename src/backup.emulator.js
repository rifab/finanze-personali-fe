import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { restoreFinanceBackup } from "./backupRepository.js";

const projectId = "finanze-personali-backup-test";
const userId = "backup-test-user";
let environment;

const account = (id, name = id) => ({ id, name, type: "current", currency: "EUR", initialBalance: 0 });
const transaction = (id, accountId, overrides = {}) => ({
  id,
  accountId,
  date: "2026-12-07",
  kind: "expense",
  amount: -10,
  currency: "EUR",
  category: "Test",
  note: "",
  payee: "",
  labels: [],
  isTransfer: false,
  source: "manual",
  ...overrides
});
const backup = (overrides = {}) => ({
  schemaVersion: 1,
  accounts: [],
  transactions: [],
  schedules: [],
  imports: [],
  ...overrides
});
const documentRef = (database, collectionName, id) => doc(database, "users", userId, collectionName, id);
const storedAccount = (name) => ({ name, type: "current", currency: "EUR", initialBalance: 0, createdAt: new Date(), updatedAt: new Date() });
const storedTransaction = (value) => {
  const { id: _id, ...data } = value;
  return { ...data, createdAt: new Date(), updatedAt: new Date() };
};

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8") }
  });
});

beforeEach(async () => environment.clearFirestore());
after(async () => environment?.cleanup());

test("unisce il backup senza sovrascrivere i documenti duplicati", async () => {
  const database = environment.authenticatedContext(userId).firestore();
  await setDoc(documentRef(database, "financeAccounts", "existing"), storedAccount("Nome originale"));
  const progress = [];
  const result = await restoreFinanceBackup(database, userId, backup({
    accounts: [account("existing", "Nome nel backup"), account("new-account", "Nuovo conto")],
    transactions: [transaction("new-transaction", "new-account")]
  }), "merge", (state) => progress.push(state));

  assert.deepEqual(result, { restored: 2, skipped: 1 });
  assert.equal((await getDoc(documentRef(database, "financeAccounts", "existing"))).data().name, "Nome originale");
  assert.equal((await getDoc(documentRef(database, "financeAccounts", "new-account"))).exists(), true);
  assert.equal((await getDoc(documentRef(database, "financeTransactions", "new-transaction"))).exists(), true);
  assert.equal(progress.at(-1).phase, "complete");
  assert.equal(progress.at(-1).completed, progress.at(-1).total);
});

test("sostituisce l’archivio eliminando i documenti non presenti nel backup", async () => {
  const database = environment.authenticatedContext(userId).firestore();
  await setDoc(documentRef(database, "financeAccounts", "stale-account"), storedAccount("Da eliminare"));
  await setDoc(documentRef(database, "financeTransactions", "stale-transaction"), storedTransaction(transaction("stale-transaction", "stale-account")));

  const result = await restoreFinanceBackup(database, userId, backup({ accounts: [account("kept-account", "Conto ripristinato")] }), "replace");

  assert.deepEqual(result, { restored: 1, skipped: 0 });
  assert.equal((await getDoc(documentRef(database, "financeAccounts", "kept-account"))).exists(), true);
  assert.equal((await getDoc(documentRef(database, "financeAccounts", "stale-account"))).exists(), false);
  assert.equal((await getDoc(documentRef(database, "financeTransactions", "stale-transaction"))).exists(), false);
});

test("mantiene atomica la scrittura di una coppia di trasferimento", async () => {
  const database = environment.authenticatedContext(userId).firestore();
  const transferId = "transfer-atomic";
  const outgoing = transaction("transfer-out", "source", { isTransfer: true, transferId, transferSide: "outgoing", amount: -25 });
  const invalidIncoming = transaction("transfer-in", "destination", { isTransfer: true, transferId, transferSide: "incoming", kind: "income", amount: 25, category: "" });

  await assert.rejects(() => restoreFinanceBackup(database, userId, backup({
    accounts: [account("source"), account("destination")],
    transactions: [outgoing, invalidIncoming]
  }), "merge"));
  assert.equal((await getDoc(documentRef(database, "financeTransactions", outgoing.id))).exists(), false);
  assert.equal((await getDoc(documentRef(database, "financeTransactions", invalidIncoming.id))).exists(), false);
});

test("rifiuta un trasferimento presente solo in parte durante l’unione", async () => {
  const database = environment.authenticatedContext(userId).firestore();
  const transferId = "transfer-partial";
  const outgoing = transaction("partial-out", "source", { isTransfer: true, transferId, transferSide: "outgoing", amount: -12 });
  const incoming = transaction("partial-in", "destination", { isTransfer: true, transferId, transferSide: "incoming", kind: "income", amount: 12 });
  await setDoc(documentRef(database, "financeAccounts", "source"), storedAccount("Origine"));
  await setDoc(documentRef(database, "financeTransactions", outgoing.id), storedTransaction(outgoing));

  await assert.rejects(() => restoreFinanceBackup(database, userId, backup({
    accounts: [account("source"), account("destination")],
    transactions: [outgoing, incoming]
  }), "merge"), /presente solo in parte/);
  assert.equal((await getDoc(documentRef(database, "financeTransactions", incoming.id))).exists(), false);
});

test("scrive progressivamente un archivio grande in più batch", async () => {
  const database = environment.authenticatedContext(userId).firestore();
  const accounts = Array.from({ length: 620 }, (_, index) => account(`large-account-${index}`));
  const progress = [];

  const result = await restoreFinanceBackup(database, userId, backup({ accounts }), "merge", (state) => progress.push(state));

  assert.deepEqual(result, { restored: 620, skipped: 0 });
  assert.equal(progress.filter((item) => item.phase === "writing" && item.completed > 0).length, 3);
  assert.equal(progress.at(-1).completed, 620);
  assert.equal((await getDoc(documentRef(database, "financeAccounts", "large-account-619"))).exists(), true);
});
