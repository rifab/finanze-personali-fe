import { useEffect, useRef, useState } from "react";
import { Database, Download, FileUp, TrendingUp, Upload } from "lucide-react";
import { backupPreview, createFinanceBackup, parseFinanceBackup } from "./backup.js";
import { csvFileError, parseTradeRepublicCsv, parseWalletCsv } from "./csv.js";
import { money, today } from "./model.js";
import { financeErrorMessage, importWallet, restoreFinanceBackup } from "./repository.js";
import { ArchiveSyncPlaceholder, Empty, Modal, PrivateValue } from "./Ui.jsx";

const operationError = (reason, fallback) => financeErrorMessage(reason, fallback);

export default function DataAndBackup({ uid: userId, accounts, transactions, imports, schedules, archiveComplete = true, notify, onUpdateBlockChange, onTransactionsImported, onRestored }) {
  const walletInput = useRef(null), tradeInput = useRef(null), backupInput = useRef(null);
  const [pending, setPending] = useState(null), [backupPending, setBackupPending] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [errorSource, setErrorSource] = useState("");
  const [restoreMode, setRestoreMode] = useState("merge"), [replaceConfirmation, setReplaceConfirmation] = useState(""), [restoreProgress, setRestoreProgress] = useState(null);
  const activeAccounts = accounts.filter((item) => !item.archivedAt);
  const tradeAccountDefault = activeAccounts.find((item) => String(item.name || "").toLocaleLowerCase("it").replace(/[^a-z0-9]/g, "") === "traderepublic")?.id || "__new__";
  const [tradeAccountId, setTradeAccountId] = useState(tradeAccountDefault);
  useEffect(() => { onUpdateBlockChange(Boolean(pending || backupPending || busy)); return () => onUpdateBlockChange(false); }, [pending, backupPending, busy, onUpdateBlockChange]);

  async function choose(event, source) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    const issue = csvFileError(file); if (issue) { setError(issue); setErrorSource(source); return; }
    try {
      setError(""); setErrorSource("");
      const target = activeAccounts.find((item) => item.id === tradeAccountId);
      const parsed = source === "trade-republic" ? parseTradeRepublicCsv(await file.text(), target?.name || "Trade Republic") : parseWalletCsv(await file.text());
      const ids = new Set(transactions.map((item) => item.id));
      setPending({ file, source, parsed, target, duplicates: parsed.transactions.filter((item) => ids.has(item.sourceId)).length });
    } catch (reason) { setError(reason.message || "Impossibile leggere il CSV."); setErrorSource(source); }
  }

  async function confirm() {
    setBusy(true); setError("");
    try {
      const result = await importWallet(userId, pending.file.name, pending.parsed, accounts, new Set(transactions.map((item) => item.id)));
      onTransactionsImported(result.transactions);
      notify(`Importati ${result.imported} movimenti e ${result.accounts} conti. ${result.duplicates} duplicati ignorati.`);
      setPending(null);
    } catch (reason) { setError(operationError(reason, "Importazione non riuscita.")); } finally { setBusy(false); }
  }

  async function chooseBackup(event) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    try {
      setError(""); setErrorSource("");
      if (file.size > 25 * 1024 * 1024) throw new Error("Il backup supera il limite di 25 MB.");
      const parsed = await parseFinanceBackup(await file.text());
      setRestoreMode("merge"); setReplaceConfirmation("");
      setBackupPending({ file, parsed, preview: backupPreview(parsed, { accounts, transactions, imports, schedules }) });
    } catch (reason) { setError(reason.message || "Impossibile leggere il backup."); setErrorSource("backup"); }
  }

  async function confirmBackup() {
    if (restoreMode === "replace" && replaceConfirmation !== "SOSTITUISCI") return;
    setBusy(true); setError("");
    try {
      if (restoreMode === "replace") {
        await download();
      }
      const result = await restoreFinanceBackup(userId, backupPending.parsed, restoreMode, setRestoreProgress);
      setBackupPending(null); setReplaceConfirmation("");
      notify(restoreMode === "replace" ? `Archivio sostituito: ripristinati ${result.restored} elementi.` : `Backup unito: ripristinati ${result.restored} elementi, ${result.skipped} duplicati ignorati.`);
      onRestored();
    } catch (reason) { setError(operationError(reason, "Ripristino non riuscito.")); setErrorSource("backup-modal"); } finally { setBusy(false); setRestoreProgress(null); }
  }

  async function download() {
    if (!archiveComplete) return;
    const data = await createFinanceBackup({ accounts, transactions, imports, schedules }, __APP_VERSION__);
    const clean = JSON.parse(JSON.stringify(data, (key, value) => ["ownerUid"].includes(key) ? undefined : value));
    const blob = new Blob([`${JSON.stringify(clean, null, 2)}\n`], { type: "application/json" }), url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = `finanze-personali-backup-${today()}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const restoreProgressLabel = restoreProgress?.phase === "reading" ? "Controllo dell’archivio online…" : restoreProgress?.phase === "deleting" ? "Rimozione dei dati sostituiti…" : "Scrittura del backup…";
  const restorePercentage = restoreProgress?.total ? Math.round(restoreProgress.completed / restoreProgress.total * 100) : null;

  return <><header className="page-heading"><div><p className="eyebrow">GESTIONE ARCHIVIO</p><h1>Dati e backup</h1><p>Importa i movimenti da Wallet o Trade Republic e conserva una copia del tuo archivio.</p></div></header>{!archiveComplete && <section className="panel"><ArchiveSyncPlaceholder>Importazione e backup saranno disponibili appena lo storico sarà completo.</ArchiveSyncPlaceholder></section>}<div className="data-section-heading"><div><p className="eyebrow">IMPORTAZIONE CSV</p><h2>Scegli la provenienza</h2><p>Controlla il contenuto prima di scrivere nel tuo archivio.</p></div></div><section className="import-layout"><article className="panel drop-card"><div className="upload-icon"><Upload/></div><h2>Wallet by BudgetBakers</h2><p>CSV con separatore punto e virgola, massimo 10 MB. I conti mancanti vengono creati automaticamente.</p><button className="primary" disabled={!archiveComplete} onClick={() => walletInput.current?.click()}><FileUp size={18}/>Scegli CSV Wallet</button><input ref={walletInput} aria-label="File CSV Wallet" hidden type="file" accept=".csv,text/csv" onChange={(event) => choose(event, "wallet")}/>{error && errorSource === "wallet" && <div className="notice error" role="alert">{error}</div>}</article><article className="panel drop-card"><div className="upload-icon trade"><TrendingUp/></div><h2>Trade Republic</h2><p>Ricostruisce la liquidità da versamenti, operazioni, commissioni, imposte e rendimenti realizzati.</p><label className="import-account">Conto di destinazione<select value={tradeAccountId} onChange={(event) => setTradeAccountId(event.target.value)}><option value="__new__">Crea “Trade Republic” da 0 €</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="primary" disabled={!archiveComplete} onClick={() => tradeInput.current?.click()}><FileUp size={18}/>Scegli CSV Trade</button><input ref={tradeInput} aria-label="File CSV Trade Republic" hidden type="file" accept=".csv,text/csv" onChange={(event) => choose(event, "trade-republic")}/>{error && errorSource === "trade-republic" && <div className="notice error" role="alert">{error}</div>}</article></section><section className="panel import-history"><header><div><h2>Importazioni</h2><p>Storico delle operazioni completate</p></div></header>{imports.length ? <ul>{[...imports].sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)).map((item) => <li key={item.id}><FileUp/><span><strong>{item.fileName}</strong><small>{item.source === "trade-republic-csv" ? "Trade Republic" : "Wallet"} · {item.newCount} nuovi · {item.duplicateCount} duplicati</small></span></li>)}</ul> : <Empty>Nessuna importazione effettuata.</Empty>}</section><div className="data-section-heading"><div><p className="eyebrow">SICUREZZA DEI DATI</p><h2>Backup</h2><p>Esporta o ripristina una copia completa del tuo archivio.</p></div></div><section className="backup-grid"><article className="panel backup-card"><Database/><div><h2>Archivio corrente</h2><p>{archiveComplete ? `${accounts.length} conti, ${transactions.length} movimenti, ${schedules.length} pianificazioni e ${imports.length} importazioni registrate.` : "Conteggio dell’archivio in sincronizzazione…"}</p></div></article><article className="panel backup-card"><Download/><div><h2>Esporta backup</h2><p>Scarica i dati con checksum SHA-256 senza modificare l’archivio online.</p><button className="primary" disabled={!archiveComplete} onClick={download}><Download size={18}/>Scarica backup</button></div></article><article className="panel backup-card"><Upload/><div><h2>Ripristina backup</h2><p>Valida integrità e contenuto del JSON prima di unirlo o sostituirlo all’archivio.</p><button className="ghost" disabled={!archiveComplete} onClick={() => backupInput.current?.click()}><Upload size={18}/>Scegli backup</button><input ref={backupInput} aria-label="File backup JSON" hidden type="file" accept=".json,application/json" onChange={chooseBackup}/>{error && errorSource === "backup" && <div className="notice error" role="alert">{error}</div>}</div></article></section>{pending && <Modal title="Anteprima importazione" onClose={() => !busy && setPending(null)}><div className="preview-grid"><div><strong>{pending.parsed.transactions.length}</strong><span>Movimenti</span></div><div><strong><PrivateValue>{pending.source === "trade-republic" ? money(pending.parsed.balance) : pending.parsed.accounts.length}</PrivateValue></strong><span>{pending.source === "trade-republic" ? "Saldo ricostruito" : "Conti"}</span></div><div><strong><PrivateValue>{pending.source === "trade-republic" ? money(pending.parsed.investment.netInvested) : pending.parsed.categories.length}</PrivateValue></strong><span>{pending.source === "trade-republic" ? "Capitale investito" : "Categorie"}</span></div><div><strong>{pending.duplicates}</strong><span>Già presenti</span></div></div><p className="muted">Saranno aggiunti soltanto i movimenti non ancora presenti. I dati esistenti non verranno modificati.</p>{pending.source === "trade-republic" && <p className="muted">Acquisti e vendite saranno movimenti patrimoniali, non entrate o spese. Il capitale storico sarà calcolato automaticamente dagli importi netti di acquisti e vendite.</p>}{pending.target && Number(pending.target.initialBalance) !== 0 && <div className="notice warning">Il conto selezionato ha un saldo iniziale diverso da zero: verrà sommato ai movimenti importati.</div>}{error && <div className="notice error">{error}</div>}<div className="modal-actions"><button className="ghost" disabled={busy} onClick={() => setPending(null)}>Annulla</button><button className="primary" disabled={busy} onClick={confirm}>{busy ? "Importazione…" : "Importa archivio"}</button></div></Modal>}{backupPending && <Modal title="Anteprima ripristino" onClose={() => !busy && setBackupPending(null)} wide><p className="muted"><strong>{backupPending.file.name}</strong> · schema {backupPending.parsed.schemaVersion}{backupPending.parsed.sourceSchemaVersion < backupPending.parsed.schemaVersion ? ` · migrato dallo schema ${backupPending.parsed.sourceSchemaVersion}` : " · checksum verificato"}{backupPending.parsed.appVersion ? ` · app ${backupPending.parsed.appVersion}` : ""}{backupPending.parsed.exportedAt ? ` · creato il ${new Date(backupPending.parsed.exportedAt).toLocaleString("it-IT")}` : ""}</p><div className="restore-preview">{backupPending.preview.rows.map((item) => <div key={item.key}><strong>{item.total}</strong><span>{item.label}</span><small>{item.newCount} nuovi · {item.duplicate} già presenti</small></div>)}</div><fieldset className="restore-mode"><legend>Modalità di ripristino</legend><label><input type="radio" name="restore-mode" value="merge" checked={restoreMode === "merge"} onChange={(event) => { setRestoreMode(event.target.value); setReplaceConfirmation(""); }}/><span><strong>Unisci</strong><small>Aggiunge solo gli elementi con ID non ancora presenti. L’archivio attuale resta invariato.</small></span></label><label><input type="radio" name="restore-mode" value="replace" checked={restoreMode === "replace"} onChange={(event) => setRestoreMode(event.target.value)}/><span><strong>Sostituisci tutto</strong><small>Scarica una copia di sicurezza, poi ricrea conti, movimenti, pianificazioni e storico importazioni dal backup.</small></span></label></fieldset>{restoreMode === "replace" && <div className="notice warning restore-confirm"><strong>Questa operazione elimina tutti i dati attualmente online.</strong><p>Prima di iniziare verrà scaricato automaticamente un backup dell’archivio corrente. Per confermare, scrivi <b>SOSTITUISCI</b>.</p><input value={replaceConfirmation} onChange={(event) => setReplaceConfirmation(event.target.value)} autoComplete="off" aria-label="Conferma sostituzione archivio"/></div>}{busy && restoreProgress && <div className="restore-progress" role="status" aria-live="polite"><div><strong>{restoreProgressLabel}</strong>{restorePercentage !== null && <span>{restorePercentage}%</span>}</div><progress aria-label="Avanzamento ripristino" max="100" value={restorePercentage ?? undefined}/></div>}{error && errorSource === "backup-modal" && <div className="notice error" role="alert">{error}</div>}<div className="modal-actions"><button className="ghost" disabled={busy} onClick={() => setBackupPending(null)}>Annulla</button><button className={restoreMode === "replace" ? "danger" : "primary"} disabled={busy || (restoreMode === "replace" && replaceConfirmation !== "SOSTITUISCI")} onClick={confirmBackup}>{busy ? "Ripristino…" : restoreMode === "replace" ? "Sostituisci archivio" : "Unisci backup"}</button></div></Modal>}</>;
}
