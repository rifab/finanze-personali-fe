import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_SCHEMA_VERSION, backupPreview, createFinanceBackup, parseFinanceBackup } from "./backup.js";

const sample = () => ({
  schemaVersion: 1,
  appVersion: "0.1.2",
  exportedAt: "2026-12-07T10:00:00.000Z",
  accounts: [{ id: "account-1", name: "Conto", type: "current", currency: "EUR", initialBalance: 100 }],
  transactions: [{ id: "transaction-1", accountId: "account-1", date: "2026-12-01", kind: "expense", amount: -20, currency: "EUR", category: "Spesa", note: "", payee: "", labels: [], isTransfer: false, source: "manual" }],
  schedules: [{ id: "schedule-1", name: "Affitto", accountId: "account-1", scheduleType: "payment", kind: "expense", amount: -50, currency: "EUR", category: "Casa", note: "", paymentType: "bank_transfer", product: "", monthDays: [], startDate: "2026-12-05", frequency: "monthly", recurrenceInterval: 1, endMode: "never", endDate: "", occurrenceCount: 0, completedThrough: "" }],
  imports: [{ id: "import-1", fileName: "archivio.csv", source: "wallet-csv", rowCount: 2, newCount: 1, duplicateCount: 1 }]
});

test("valida, migra e normalizza un backup completo", async () => {
  const parsed = await parseFinanceBackup(JSON.stringify(sample()));
  assert.equal(parsed.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(parsed.sourceSchemaVersion, 1);
  assert.equal(parsed.appVersion, "0.1.2");
  assert.equal(parsed.accounts.length, 1);
  assert.equal(parsed.schedules[0].recurrenceInterval, 1);
});

test("esporta checksum e schema separatamente dalla versione dell’app", async () => {
  const exported = await createFinanceBackup(sample(), "0.1.2");
  assert.equal(exported.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(exported.appVersion, "0.1.2");
  assert.match(exported.checksum, /^sha256:[a-f0-9]{64}$/);
  assert.equal("version" in exported, false);

  const verified = await parseFinanceBackup(JSON.stringify(exported));
  assert.equal(verified.checksumVerified, true);

  const legacy = sample();
  delete legacy.schemaVersion;
  delete legacy.appVersion;
  legacy.version = 1;
  const parsed = await parseFinanceBackup(JSON.stringify(legacy));
  assert.equal(parsed.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(parsed.appVersion, "");

  const unsupported = sample();
  unsupported.schemaVersion = BACKUP_SCHEMA_VERSION + 1;
  await assert.rejects(() => parseFinanceBackup(JSON.stringify(unsupported)), /schema/);
});

test("rifiuta un backup corrente modificato dopo l'esportazione", async () => {
  const exported = await createFinanceBackup(sample(), "0.1.2");
  exported.accounts[0].name = "Contenuto alterato";
  await assert.rejects(() => parseFinanceBackup(JSON.stringify(exported)), /checksum/);
});

test("normalizza pianificazioni storiche senza i campi più recenti", async () => {
  const historical = sample();
  delete historical.schedules[0].scheduleType;
  delete historical.schedules[0].kind;
  delete historical.schedules[0].paymentType;
  delete historical.schedules[0].product;
  delete historical.schedules[0].monthDays;
  delete historical.schedules[0].recurrenceInterval;
  const parsed = await parseFinanceBackup(JSON.stringify(historical));
  assert.equal(parsed.schedules[0].scheduleType, "payment");
  assert.equal(parsed.schedules[0].kind, "expense");
  assert.equal(parsed.schedules[0].recurrenceInterval, 1);
  assert.deepEqual(parsed.schedules[0].monthDays, []);
});

test("valida un archivio grande senza perdere elementi", async () => {
  const large = sample();
  large.transactions = Array.from({ length: 1_200 }, (_, index) => ({
    ...large.transactions[0],
    id: `transaction-${index}`,
    date: `2026-${String(index % 12 + 1).padStart(2, "0")}-${String(index % 28 + 1).padStart(2, "0")}`
  }));
  const parsed = await parseFinanceBackup(JSON.stringify(large));
  assert.equal(parsed.transactions.length, 1_200);
  assert.equal(new Set(parsed.transactions.map((item) => item.id)).size, 1_200);
});

test("rifiuta riferimenti a conti assenti e trasferimenti incompleti", async () => {
  const missingAccount = sample();
  missingAccount.transactions[0].accountId = "missing";
  await assert.rejects(() => parseFinanceBackup(JSON.stringify(missingAccount)), /conto collegato/);
  const incompleteTransfer = sample();
  Object.assign(incompleteTransfer.transactions[0], { isTransfer: true, transferId: "transfer-1", transferSide: "outgoing" });
  await assert.rejects(() => parseFinanceBackup(JSON.stringify(incompleteTransfer)), /coppia collegata/);
});

test("calcola nuovi elementi e duplicati per ogni sezione", async () => {
  const backup = await parseFinanceBackup(JSON.stringify(sample()));
  const preview = backupPreview(backup, { accounts: [{ id: "account-1" }], transactions: [], schedules: [{ id: "schedule-1" }], imports: [] });
  assert.equal(preview.total, 4);
  assert.equal(preview.duplicates, 2);
  assert.deepEqual(preview.rows.map((item) => item.newCount), [0, 1, 0, 1]);
});
