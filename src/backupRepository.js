import { collection, doc, getDocs, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";

const restoreCollections = ["financeAccounts", "financeTransactions", "financeSchedules", "financeImports"];
const restoreKeys = {
  financeAccounts: "accounts",
  financeTransactions: "transactions",
  financeSchedules: "schedules",
  financeImports: "imports"
};
const RESTORE_BATCH_SIZE = 250;
const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

const pathFor = (database, uid, name) => collection(database, "users", uid, name);
const restoredTimestamp = (value) => value && typeof value.seconds === "number"
  ? new Timestamp(value.seconds, Number(value.nanoseconds) || 0)
  : serverTimestamp();

function transactionGroups(items) {
  const linked = new Map(), groups = [];
  items.forEach((item) => {
    if (!item.transferId) groups.push([item]);
    else linked.set(item.transferId, [...(linked.get(item.transferId) || []), item]);
  });
  return [...groups, ...linked.values()];
}

const dataForRestore = (collectionName, item) => {
  const { id: _id, createdAt, updatedAt, ...data } = item;
  const timestamps = { createdAt: restoredTimestamp(createdAt) };
  if (collectionName !== "financeImports") timestamps.updatedAt = restoredTimestamp(updatedAt);
  return { ...data, ...timestamps };
};

async function commitRestoreGroups(database, groups, phase, progress, state) {
  let batch = writeBatch(database), size = 0;
  const commit = async () => {
    if (!size) return;
    const committed = size;
    await batch.commit();
    state.completed += committed;
    state.batch += 1;
    progress?.({ phase, completed: state.completed, total: state.total, batch: state.batch, batches: state.batches });
    batch = writeBatch(database);
    size = 0;
    await yieldToBrowser();
  };
  for (const group of groups) {
    if (group.length > RESTORE_BATCH_SIZE) throw new Error("Un gruppo collegato supera il limite consentito per il ripristino.");
    if (size && size + group.length > RESTORE_BATCH_SIZE) await commit();
    group.forEach((operation) => operation(batch));
    size += group.length;
  }
  await commit();
}

function selectTransactionGroups(items, existingIds, mode) {
  let restored = 0, skipped = 0;
  const selected = [];
  for (const group of transactionGroups(items)) {
    if (mode === "replace") {
      selected.push(group);
      restored += group.length;
      continue;
    }
    const existing = group.filter((item) => existingIds.has(item.id)).length;
    if (existing === 0) {
      selected.push(group);
      restored += group.length;
    } else if (existing === group.length) skipped += group.length;
    else {
      const error = new Error(`Il trasferimento “${group[0].transferId}” è presente solo in parte nell’archivio corrente.`);
      error.code = "backup/partial-transfer";
      throw error;
    }
  }
  return { selected, restored, skipped };
}

export async function restoreFinanceBackup(database, uid, backup, mode = "merge", progress) {
  if (!new Set(["merge", "replace"]).has(mode)) throw new Error("Modalità di ripristino non valida.");
  progress?.({ phase: "reading", completed: 0, total: 0 });
  const snapshots = await Promise.all(restoreCollections.map((name) => getDocs(pathFor(database, uid, name))));
  const currentByCollection = new Map(restoreCollections.map((name, index) => [name, snapshots[index].docs]));
  const writeGroups = [], deletionGroups = [];
  let restored = 0, skipped = 0;

  for (const collectionName of restoreCollections) {
    const key = restoreKeys[collectionName];
    const existingIds = new Set(currentByCollection.get(collectionName).map((item) => item.id));
    if (collectionName === "financeTransactions") {
      const selection = selectTransactionGroups(backup[key], existingIds, mode);
      selection.selected.forEach((group) => writeGroups.push(group.map((item) => (batch) => batch.set(doc(database, "users", uid, collectionName, item.id), dataForRestore(collectionName, item)))));
      restored += selection.restored;
      skipped += selection.skipped;
      continue;
    }
    backup[key].forEach((item) => {
      if (mode === "merge" && existingIds.has(item.id)) { skipped += 1; return; }
      writeGroups.push([(batch) => batch.set(doc(database, "users", uid, collectionName, item.id), dataForRestore(collectionName, item))]);
      restored += 1;
    });
  }

  if (mode === "replace") {
    for (const collectionName of ["financeTransactions", "financeSchedules", "financeImports", "financeAccounts"]) {
      const backupIds = new Set(backup[restoreKeys[collectionName]].map((item) => item.id));
      const staleItems = currentByCollection.get(collectionName)
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((item) => !backupIds.has(item.id));
      const groups = collectionName === "financeTransactions" ? transactionGroups(staleItems) : staleItems.map((item) => [item]);
      groups.forEach((group) => deletionGroups.push(group.map((item) => (batch) => batch.delete(doc(database, "users", uid, collectionName, item.id)))));
    }
  }

  const state = {
    completed: 0,
    total: writeGroups.reduce((sum, group) => sum + group.length, 0) + deletionGroups.reduce((sum, group) => sum + group.length, 0),
    batch: 0,
    batches: 0
  };
  state.batches = Math.ceil(state.total / RESTORE_BATCH_SIZE);
  progress?.({ phase: "writing", completed: 0, total: state.total });
  await commitRestoreGroups(database, writeGroups, "writing", progress, state);
  await commitRestoreGroups(database, deletionGroups, "deleting", progress, state);
  progress?.({ phase: "complete", completed: state.total, total: state.total });
  return { restored, skipped };
}
