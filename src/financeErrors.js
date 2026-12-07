const errorCatalog = {
  "permission-denied": { title: "Accesso negato", message: "Non hai i permessi necessari per modificare questo archivio.", kind: "permission", retryable: false },
  unauthenticated: { title: "Sessione scaduta", message: "Accedi nuovamente prima di riprovare.", kind: "session", retryable: false },
  unavailable: { title: "Connessione non disponibile", message: "Firestore non è raggiungibile. Controlla la rete e riprova.", kind: "network", retryable: true },
  "deadline-exceeded": { title: "Richiesta scaduta", message: "La richiesta ha impiegato troppo tempo. Riprova tra poco.", kind: "network", retryable: true },
  "resource-exhausted": { title: "Servizio temporaneamente occupato", message: "È stato raggiunto un limite temporaneo di Firestore. Attendi e riprova.", kind: "service", retryable: true },
  "failed-precondition": { title: "Operazione non consentita", message: "Lo stato attuale dell’archivio non consente questa operazione.", kind: "data", retryable: false },
  "invalid-argument": { title: "Dati non validi", message: "I dati inviati a Firestore non sono validi.", kind: "data", retryable: false },
  "already-exists": { title: "Elemento già presente", message: "Esiste già un elemento con lo stesso identificatore.", kind: "conflict", retryable: false },
  "not-found": { title: "Elemento non trovato", message: "L’elemento non esiste più o è stato eliminato.", kind: "conflict", retryable: false },
  aborted: { title: "Modifica in conflitto", message: "Un altro aggiornamento ha modificato gli stessi dati. Riprova.", kind: "conflict", retryable: true },
  "backup/partial-transfer": { title: "Trasferimento incompleto", message: "Un trasferimento del backup è presente solo in parte nell’archivio corrente. Correggi l’archivio prima di unirlo.", kind: "data", retryable: false }
};

export const financeErrorCode = (error) => String(error?.code || "").replace(/^firestore\//, "") || "unknown";

export function financeErrorDetails(error, fallback = "Operazione non riuscita.") {
  const code = financeErrorCode(error);
  return { code, ...(errorCatalog[code] || { title: "Operazione non riuscita", message: fallback, kind: "unknown", retryable: true }) };
}

export function recordFinanceError(error, context = "operazione") {
  if (typeof localStorage === "undefined") return;
  try {
    const key = "finance-technical-errors";
    const previous = JSON.parse(localStorage.getItem(key) || "[]");
    const rows = Array.isArray(previous) ? previous : [];
    rows.push({ at: new Date().toISOString(), code: financeErrorCode(error), context: String(context).slice(0, 80) });
    localStorage.setItem(key, JSON.stringify(rows.slice(-20)));
  } catch {
    // Il log tecnico è facoltativo e non deve mai interrompere l'app.
  }
}
