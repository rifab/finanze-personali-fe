import test from "node:test";
import assert from "node:assert/strict";
import { financeErrorCode, financeErrorDetails } from "./financeErrors.js";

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
  assert.equal(financeErrorDetails({ code: "backup/partial-transfer" }).title, "Trasferimento incompleto");
});

test("usa il messaggio specifico dell’operazione per gli errori sconosciuti", () => {
  const details = financeErrorDetails(new Error("dettaglio da non mostrare"), "Impossibile salvare il conto.");
  assert.equal(details.code, "unknown");
  assert.equal(details.message, "Impossibile salvare il conto.");
  assert.equal(details.retryable, true);
});
