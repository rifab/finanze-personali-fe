import test from "node:test";
import assert from "node:assert/strict";
import { financeErrorCode, financeErrorDetails, recordFinanceError } from "./financeErrors.js";

test("classifica gli errori Firestore e indica quelli ripetibili", () => {
  assert.equal(financeErrorCode({ code: "firestore/unavailable" }), "unavailable");
  assert.deepEqual(financeErrorDetails({ code: "permission-denied" }, "Fallback"), {
    code: "permission-denied",
    title: "Accesso negato",
    message: "Non hai i permessi necessari per modificare questo archivio.",
    kind: "permission",
    retryable: false
  });
  assert.equal(financeErrorDetails({ code: "aborted" }).retryable, true);
  assert.equal(financeErrorDetails({ code: "firestore/deadline-exceeded" }).kind, "network");
  assert.equal(financeErrorDetails({ code: "unavailable" }).retryable, true);
  assert.equal(financeErrorDetails({ code: "backup/partial-transfer" }).title, "Trasferimento incompleto");
});

test("usa il messaggio specifico dell’operazione per gli errori sconosciuti", () => {
  const details = financeErrorDetails(new Error("dettaglio da non mostrare"), "Impossibile salvare il conto.");
  assert.equal(details.code, "unknown");
  assert.equal(details.message, "Impossibile salvare il conto.");
  assert.equal(details.retryable, true);
});

test("il registro tecnico non conserva messaggi o dati finanziari dell'errore", () => {
  const values = new Map();
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
  try {
    recordFinanceError({ code: "unavailable", message: "Saldo 1234,56 €, conto segreto" }, "salvataggio movimento");
    const [row] = JSON.parse(values.get("finance-technical-errors"));
    assert.deepEqual(Object.keys(row).sort(), ["at", "code", "context"]);
    assert.equal(row.code, "unavailable");
    assert.equal(JSON.stringify(row).includes("1234"), false);
    assert.equal(JSON.stringify(row).includes("segreto"), false);
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});
