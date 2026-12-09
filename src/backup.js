import { normalizePaymentSchedule } from "./model.js";

const accountTypes = new Set(["current", "cash", "savings", "card", "other"]);
const investmentTypes = new Set(["brokerage", "pension", "crypto", "managed", "crowdfunding", "other"]);
const transactionSources = new Set(["manual", "wallet-csv", "trade-republic-csv"]);
const frequencies = new Set(["none", "daily", "weekly", "monthly", "annual"]);
const endModes = new Set(["never", "date", "count"]);
const paymentTypes = new Set(["", "cash", "debit_card", "credit_card", "bank_transfer", "voucher", "mobile_payment", "web_payment"]);
const importSources = new Set(["wallet-csv", "trade-republic-csv"]);
export const BACKUP_SCHEMA_VERSION = 2;

const allowedRootKeys = new Set(["schemaVersion", "version", "appVersion", "exportedAt", "checksum", "accounts", "transactions", "imports", "schedules"]);
const allowedAccountKeys = new Set(["id", "name", "type", "currency", "initialBalance", "sortOrder", "isInvestment", "investmentType", "investmentValue", "investmentValueDate", "archivedAt", "createdAt", "updatedAt"]);
const allowedTransactionKeys = new Set(["id", "accountId", "date", "kind", "amount", "currency", "category", "note", "payee", "labels", "isTransfer", "paymentType", "isPosted", "source", "sourceId", "importId", "transferId", "transferSide", "createdAt", "updatedAt"]);
const allowedScheduleKeys = new Set(["id", "name", "accountId", "scheduleType", "kind", "amount", "currency", "category", "note", "paymentType", "product", "monthDays", "startDate", "frequency", "recurrenceInterval", "endMode", "endDate", "occurrenceCount", "completedThrough", "createdAt", "updatedAt"]);
const allowedImportKeys = new Set(["id", "fileName", "source", "rowCount", "newCount", "duplicateCount", "createdAt"]);

const fail = (message) => { throw new Error(message); };
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validId = (value) => typeof value === "string" && value.length > 0 && value.length <= 500 && !value.includes("/");
const validText = (value, maximum, { empty = true } = {}) => typeof value === "string" && value.length <= maximum && (empty || value.length > 0);
const validNumber = (value) => typeof value === "number" && Number.isFinite(value);
const validInteger = (value, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= minimum && value <= maximum;
const validTimestamp = (value) => value === undefined || value === null || (isObject(value) && validInteger(value.seconds, 0) && validInteger(value.nanoseconds || 0, 0, 999999999));
const assertKeys = (value, allowed, where) => {
  const unexpected = Object.keys(value).find((key) => !allowed.has(key));
  if (unexpected) fail(`${where}: il campo “${unexpected}” non è supportato.`);
};
const assertTimestamps = (value, where, includeUpdatedAt = true) => {
  if (!validTimestamp(value.createdAt) || (includeUpdatedAt && !validTimestamp(value.updatedAt))) fail(`${where}: metadati temporali non validi.`);
};
const validDate = (value, { empty = false } = {}) => {
  if (empty && value === "") return true;
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(year, month, 0).getDate();
};

const canonicalValue = (value) => {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])]));
};

export async function financeBackupChecksum(backup) {
  const { checksum: _checksum, ...content } = backup;
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalValue(content)));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return `sha256:${[...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

const migrations = {
  1: (source) => {
    const { version: _version, schemaVersion: _schemaVersion, ...content } = source;
    return { ...content, schemaVersion: 2 };
  }
};

function migrateBackup(source, sourceVersion) {
  let current = source, version = sourceVersion;
  while (version < BACKUP_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) fail(`Non esiste una migrazione per lo schema ${version}.`);
    current = migrate(current);
    version += 1;
  }
  return current;
}

function uniqueIds(items, label) {
  const ids = new Set();
  items.forEach((item, index) => {
    if (!isObject(item) || !validId(item.id)) fail(`${label}: identificatore non valido alla voce ${index + 1}.`);
    if (ids.has(item.id)) fail(`${label}: l’identificatore “${item.id}” è duplicato nel file.`);
    ids.add(item.id);
  });
  return ids;
}

function validateAccount(account, index) {
  const where = `Conti, voce ${index + 1}`;
  assertKeys(account, allowedAccountKeys, where);
  assertTimestamps(account, where);
  if (!validText(account.name, 200, { empty: false })) fail(`${where}: nome non valido.`);
  if (!accountTypes.has(account.type) || account.currency !== "EUR" || !validNumber(account.initialBalance)) fail(`${where}: tipo, valuta o saldo iniziale non validi.`);
  if (account.sortOrder !== undefined && !validInteger(account.sortOrder)) fail(`${where}: ordine non valido.`);
  if (account.archivedAt !== undefined && !validDate(account.archivedAt)) fail(`${where}: data di chiusura non valida.`);
  const investmentFields = ["isInvestment", "investmentType", "investmentValue", "investmentValueDate"];
  if (investmentFields.some((key) => account[key] !== undefined)) {
    if (!investmentFields.every((key) => account[key] !== undefined)) fail(`${where}: dati di investimento incompleti.`);
    if (typeof account.isInvestment !== "boolean") fail(`${where}: indicatore investimento non valido.`);
    if (account.isInvestment && (!investmentTypes.has(account.investmentType) || !validNumber(account.investmentValue) || account.investmentValue < 0 || !validDate(account.investmentValueDate))) fail(`${where}: dati di investimento non validi.`);
    if (!account.isInvestment && (account.investmentType !== "" || account.investmentValue !== 0 || account.investmentValueDate !== "")) fail(`${where}: dati di investimento incoerenti.`);
  }
}

function validateTransaction(transaction, index, accountIds) {
  const where = `Movimenti, voce ${index + 1}`;
  assertKeys(transaction, allowedTransactionKeys, where);
  assertTimestamps(transaction, where);
  if (!accountIds.has(transaction.accountId)) fail(`${where}: il conto collegato non è presente nel backup.`);
  if (!validDate(transaction.date) || !["expense", "income"].includes(transaction.kind) || !validNumber(transaction.amount)) fail(`${where}: data, tipo o importo non validi.`);
  if ((transaction.kind === "expense" && transaction.amount > 0) || (transaction.kind === "income" && transaction.amount < 0)) fail(`${where}: il segno dell’importo non corrisponde al tipo.`);
  if (transaction.currency !== "EUR" || !validText(transaction.category, 200, { empty: false }) || !validText(transaction.note, 5000) || !validText(transaction.payee, 500)) fail(`${where}: valuta o testi non validi.`);
  if (!Array.isArray(transaction.labels) || transaction.labels.length > 50 || transaction.labels.some((label) => typeof label !== "string")) fail(`${where}: etichette non valide.`);
  if (typeof transaction.isTransfer !== "boolean" || !transactionSources.has(transaction.source)) fail(`${where}: origine o indicatore trasferimento non validi.`);
  if (transaction.isPosted !== undefined && typeof transaction.isPosted !== "boolean") fail(`${where}: stato di contabilizzazione non valido.`);
  if (transaction.transferId !== undefined || transaction.transferSide !== undefined) {
    if (!transaction.isTransfer || !validId(transaction.transferId) || !["outgoing", "incoming"].includes(transaction.transferSide)) fail(`${where}: collegamento del trasferimento non valido.`);
  }
}

function validateTransferPairs(transactions) {
  const groups = new Map();
  transactions.filter((item) => item.transferId).forEach((item) => groups.set(item.transferId, [...(groups.get(item.transferId) || []), item]));
  groups.forEach((pair, transferId) => {
    const outgoing = pair.find((item) => item.transferSide === "outgoing");
    const incoming = pair.find((item) => item.transferSide === "incoming");
    if (pair.length !== 2 || !outgoing || !incoming || outgoing.accountId === incoming.accountId || Math.abs(outgoing.amount + incoming.amount) > 0.000001) fail(`Trasferimento “${transferId}”: la coppia collegata non è completa o coerente.`);
  });
}

function validateSchedule(source, index, accountIds) {
  const schedule = normalizePaymentSchedule(source);
  const where = `Pianificazioni, voce ${index + 1}`;
  assertKeys(schedule, allowedScheduleKeys, where);
  assertTimestamps(schedule, where);
  if (!validNumber(source.amount) || source.currency !== "EUR") fail(`${where}: importo o valuta non validi.`);
  if (!accountIds.has(schedule.accountId)) fail(`${where}: il conto collegato non è presente nel backup.`);
  if (!validText(schedule.name, 200, { empty: false }) || !["payment", "investment"].includes(schedule.scheduleType)) fail(`${where}: nome o tipo non validi.`);
  if (!["expense", "income"].includes(schedule.kind) || !validNumber(schedule.amount) || (schedule.kind === "expense" ? schedule.amount > 0 : schedule.amount < 0)) fail(`${where}: importo non valido.`);
  if (schedule.currency !== "EUR" || !validText(schedule.category, 200, { empty: false }) || !validText(schedule.note, 5000) || !validText(schedule.product, 500)) fail(`${where}: valuta o testi non validi.`);
  if (!paymentTypes.has(schedule.paymentType) || !validDate(schedule.startDate) || !frequencies.has(schedule.frequency) || !validInteger(schedule.recurrenceInterval, 1, 1000)) fail(`${where}: ricorrenza non valida.`);
  if (!endModes.has(schedule.endMode) || !validDate(schedule.endDate, { empty: true }) || !validInteger(schedule.occurrenceCount, 0, 100000) || !validDate(schedule.completedThrough, { empty: true })) fail(`${where}: termine o avanzamento non validi.`);
  if (schedule.endMode === "date" && (!schedule.endDate || schedule.endDate < schedule.startDate)) fail(`${where}: data finale non valida.`);
  if (schedule.endMode !== "date" && schedule.endDate !== "") fail(`${where}: data finale incoerente.`);
  if ((schedule.endMode === "count") !== (schedule.occurrenceCount > 0)) fail(`${where}: numero di eventi incoerente.`);
  if (schedule.scheduleType === "investment" && (schedule.kind !== "expense" || schedule.category !== "Investimenti · Acquisto" || !schedule.product || schedule.frequency !== "monthly" || schedule.monthDays.length === 0)) fail(`${where}: PAC non valido.`);
  if (schedule.scheduleType === "payment" && (schedule.product !== "" || schedule.monthDays.length !== 0)) fail(`${where}: dati PAC presenti in una pianificazione ordinaria.`);
  return schedule;
}

function validateImport(item, index) {
  const where = `Importazioni, voce ${index + 1}`;
  assertKeys(item, allowedImportKeys, where);
  assertTimestamps(item, where, false);
  if (!validText(item.fileName, 300, { empty: false }) || !importSources.has(item.source)) fail(`${where}: file o origine non validi.`);
  if (![item.rowCount, item.newCount, item.duplicateCount].every((value) => validInteger(value))) fail(`${where}: conteggi non validi.`);
  if (item.newCount + item.duplicateCount !== item.rowCount) fail(`${where}: conteggi incoerenti.`);
}

export async function parseFinanceBackup(text, maximumBytes = 25 * 1024 * 1024) {
  if (typeof text !== "string" || new Blob([text]).size > maximumBytes) fail("Il backup supera il limite di 25 MB.");
  let root;
  try { root = JSON.parse(text); } catch { fail("Il file non contiene JSON valido."); }
  if (!isObject(root)) fail("Il backup non ha una struttura valida.");
  const sourceSchemaVersion = root.schemaVersion ?? root.version;
  if (!validInteger(sourceSchemaVersion, 1, BACKUP_SCHEMA_VERSION) || (root.schemaVersion !== undefined && root.version !== undefined && root.schemaVersion !== root.version)) fail("Versione dello schema del backup non supportata.");
  if (sourceSchemaVersion === BACKUP_SCHEMA_VERSION) {
    if (!/^sha256:[a-f0-9]{64}$/.test(root.checksum || "")) fail("Checksum del backup assente o non valido.");
    if (await financeBackupChecksum(root) !== root.checksum) fail("Il checksum del backup non corrisponde: il file potrebbe essere stato modificato o danneggiato.");
  }
  root = migrateBackup(root, sourceSchemaVersion);
  assertKeys(root, allowedRootKeys, "Backup");
  if (root.appVersion !== undefined && !validText(root.appVersion, 50, { empty: false })) fail("Versione dell’app del backup non valida.");
  if (root.exportedAt !== undefined && (typeof root.exportedAt !== "string" || Number.isNaN(Date.parse(root.exportedAt)))) fail("Data di esportazione del backup non valida.");
  for (const key of ["accounts", "transactions", "imports", "schedules"]) if (!Array.isArray(root[key])) fail(`La sezione “${key}” manca o non è valida.`);
  const accountIds = uniqueIds(root.accounts, "Conti");
  uniqueIds(root.transactions, "Movimenti");
  uniqueIds(root.imports, "Importazioni");
  uniqueIds(root.schedules, "Pianificazioni");
  root.accounts.forEach(validateAccount);
  root.transactions.forEach((item, index) => validateTransaction(item, index, accountIds));
  validateTransferPairs(root.transactions);
  root.imports.forEach(validateImport);
  const schedules = root.schedules.map((item, index) => validateSchedule(item, index, accountIds));
  return { schemaVersion: BACKUP_SCHEMA_VERSION, sourceSchemaVersion, checksum: root.checksum || "", checksumVerified: sourceSchemaVersion === BACKUP_SCHEMA_VERSION, appVersion: typeof root.appVersion === "string" ? root.appVersion : "", exportedAt: typeof root.exportedAt === "string" ? root.exportedAt : "", accounts: root.accounts, transactions: root.transactions, imports: root.imports, schedules };
}

export async function createFinanceBackup({ accounts, transactions, imports, schedules }, appVersion = "") {
  const backup = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    ...(appVersion ? { appVersion } : {}),
    exportedAt: new Date().toISOString(),
    accounts,
    transactions,
    imports,
    schedules
  };
  return { ...backup, checksum: await financeBackupChecksum(backup) };
}

export function backupPreview(backup, current) {
  const sections = [
    ["accounts", "Conti"],
    ["transactions", "Movimenti"],
    ["schedules", "Pianificazioni"],
    ["imports", "Importazioni"]
  ];
  const rows = sections.map(([key, label]) => {
    const existing = new Set(current[key].map((item) => item.id));
    const duplicate = backup[key].filter((item) => existing.has(item.id)).length;
    return { key, label, total: backup[key].length, duplicate, newCount: backup[key].length - duplicate };
  });
  return { rows, total: rows.reduce((sum, item) => sum + item.total, 0), duplicates: rows.reduce((sum, item) => sum + item.duplicate, 0) };
}
