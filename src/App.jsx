import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, CalendarClock, CircleDollarSign, Coins, Database, Eye, EyeOff, Landmark, LogOut, Menu, Moon, ReceiptText, Sun, TrendingUp, WalletCards, X } from "lucide-react";
import { login, logout, observeSession } from "./auth.js";
import { firebaseConfigured } from "./firebase.js";
import { createAccountTransfer, dateLabel, duplicateTransaction, duePaymentCount, investmentTransactionDraft, isInvestmentTransaction, scheduledTransactionDraft, sortAccountsByImportance, today, uid } from "./model.js";
import { saveAccount, saveAccountOrder, setAccountArchived } from "./repository.js";
import Accounts from "./Accounts.jsx";
import AppModals from "./AppModals.jsx";
import Dashboard from "./Dashboard.jsx";
import DataAndBackup from "./DataAndBackup.jsx";
import Investments from "./Investments.jsx";
import PaymentSchedules from "./PaymentSchedules.jsx";
import PwaUpdatePrompt from "./PwaUpdatePrompt.jsx";
import Transactions from "./Transactions.jsx";
import { ArchiveSyncStatus, ConnectionStatus, OperationIssue, PrivacyContext } from "./Ui.jsx";
import { financeErrorDetails, recordFinanceError } from "./financeErrors.js";
import useFinanceData from "./hooks/useFinanceData.js";
import useOnlineStatus from "./hooks/useOnlineStatus.js";
import useSchedules from "./hooks/useSchedules.js";
import useTransactions from "./hooks/useTransactions.js";

const nav = [
  ["dashboard", "Panoramica", BarChart3], ["transactions", "Movimenti", ReceiptText], ["investments", "Investimenti", TrendingUp],
  ["schedules", "Pianificazioni", CalendarClock], ["accounts", "Conti", Landmark], ["data", "Dati e backup", Database]
];

function Login() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); } catch { setError("Credenziali non valide o accesso non disponibile."); } finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-card"><div className="brand-icon"><WalletCards/></div><p className="eyebrow">ARCHIVIO PRIVATO</p><h1>Finanze personali</h1><p>Conti, entrate e spese in un unico spazio.</p>{!firebaseConfigured ? <div className="notice error">Configura le variabili Firebase nel file <code>.env</code>.</div> : <form onSubmit={submit}><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required/></label>{error && <div className="notice error" role="alert">{error}</div>}<button className="primary wide" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button></form>}<small>v{__APP_VERSION__}</small></section></main>;
}

export default function App() {
  const [user, setUser] = useState(undefined), [view, setView] = useState("dashboard"), [menu, setMenu] = useState(false), [theme, setTheme] = useState(() => localStorage.getItem("finance-theme") || "dark"), [modal, setModal] = useState(null), [toast, setToast] = useState("");
  const [valuesHidden, setValuesHidden] = useState(() => localStorage.getItem("finance-values-hidden") === "true");
  const [accountsOrdering, setAccountsOrdering] = useState(false), [pwaUpdateBlocked, setPwaUpdateBlocked] = useState(false), [operationIssue, setOperationIssue] = useState(null);
  const reportOperationError = useCallback((reason, fallback, retry, context = fallback) => {
    const details = financeErrorDetails(reason, fallback);
    recordFinanceError(reason, context);
    setOperationIssue({ ...details, retry: details.retryable ? retry : null });
  }, []);
  const finance = useFinanceData(user, reportOperationError);
  const { accounts, transactions, imports, schedules, schedulesLoaded, transactionSync, financeReady, archiveReady, syncError, reload: reloadFinance, upsertTransactions, removeLocalTransactions } = finance;
  const transactionOperations = useTransactions(user?.uid, upsertTransactions, removeLocalTransactions);
  const online = useOnlineStatus(() => { setOperationIssue((current) => current?.kind === "network" ? null : current); setToast("Connessione ripristinata. Sincronizzazione in corso."); reloadFinance(); });
  const menuRef = useRef(null);
  const orderedAccounts = useMemo(() => sortAccountsByImportance(accounts), [accounts]);
  const activeAccounts = orderedAccounts.filter((account) => !account.archivedAt), archivedAccounts = orderedAccounts.filter((account) => Boolean(account.archivedAt));
  const activeAccountIds = new Set(activeAccounts.map((account) => account.id));
  const activeSchedules = schedules.filter((schedule) => activeAccountIds.has(schedule.accountId));
  const scheduledDue = useMemo(() => duePaymentCount(activeSchedules, today()), [activeSchedules]);
  const scheduleOperations = useSchedules(user?.uid, { schedulesLoaded, scheduledDue, onNotice: setToast });

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("finance-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("finance-values-hidden", String(valuesHidden)); }, [valuesHidden]);
  useEffect(() => { if (!firebaseConfigured) { setUser(null); return; } return observeSession((next) => { setUser(next); setOperationIssue(null); if (!next) setModal(null); }); }, []);
  useEffect(() => {
    if (!menu) return;
    const previousFocus = document.activeElement, menuElement = menuRef.current, workspace = document.querySelector(".workspace"), bottomNav = document.querySelector(".mobile-bottom-nav");
    workspace?.setAttribute("inert", ""); bottomNav?.setAttribute("inert", "");
    const focusable = () => Array.from(menuElement?.querySelectorAll('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])') || []);
    (focusable()[0] || menuElement)?.focus();
    const handleMenuKeyDown = (event) => {
      if (event.key === "Escape") { setMenu(false); return; }
      if (event.key !== "Tab") return;
      const elements = focusable();
      if (!elements.length) { event.preventDefault(); menuElement?.focus(); return; }
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !menuElement?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !menuElement?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", handleMenuKeyDown);
    return () => { document.removeEventListener("keydown", handleMenuKeyDown); workspace?.removeAttribute("inert"); bottomNav?.removeAttribute("inert"); if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus(); };
  }, [menu]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 5000); return () => clearTimeout(timer); }, [toast]);

  if (user === undefined) return <><div className="loading">Caricamento…</div><PwaUpdatePrompt/></>;
  if (!user) return <><Login/><PwaUpdatePrompt/></>;
  if (!financeReady) return <><main className="loading history-loading"><div><div className="money-loader" aria-hidden="true"><Coins/><span>€</span><span>€</span><span>€</span></div><h1>Caricamento archivio</h1><p>Preparazione dei dati più recenti…</p>{syncError && <><div className="notice error" role="alert">{syncError}</div><button className="primary" onClick={reloadFinance}>Riprova</button></>}</div></main><ConnectionStatus online={online}/><PwaUpdatePrompt/></>;

  const showSuccess = (message) => { setOperationIssue(null); setToast(message); };
  async function accountSave(item) {
    const account = { ...item, id: item.id || uid("account") };
    if (!Number.isSafeInteger(account.sortOrder) && orderedAccounts.every((row) => Number.isSafeInteger(row.sortOrder))) account.sortOrder = orderedAccounts.length;
    try { await saveAccount(user.uid, account); setModal(null); showSuccess("Conto salvato."); }
    catch (reason) { reportOperationError(reason, "Impossibile salvare il conto.", () => accountSave(account), "salvataggio conto"); }
  }
  async function moveAccount(accountId, offset) {
    if (accountsOrdering) return;
    const from = activeAccounts.findIndex((item) => item.id === accountId), to = from + offset;
    if (from < 0 || to < 0 || to >= activeAccounts.length) return;
    const reorderedActive = [...activeAccounts];
    [reorderedActive[from], reorderedActive[to]] = [reorderedActive[to], reorderedActive[from]];
    let activeIndex = 0;
    const reorderedAccounts = orderedAccounts.map((item) => item.archivedAt ? item : reorderedActive[activeIndex++]);
    setAccountsOrdering(true);
    try { await saveAccountOrder(user.uid, reorderedAccounts); showSuccess("Ordine dei conti aggiornato."); }
    catch (reason) { reportOperationError(reason, "Impossibile salvare l’ordine dei conti.", () => moveAccount(accountId, offset), "ordinamento conti"); }
    finally { setAccountsOrdering(false); }
  }
  async function archiveAccount(item) {
    try { await setAccountArchived(user.uid, item.id, today()); setModal(null); showSuccess("Conto disabilitato."); }
    catch (reason) { reportOperationError(reason, "Impossibile disabilitare il conto.", () => archiveAccount(item), "disabilitazione conto"); }
  }
  async function restoreAccount(item) {
    try { await setAccountArchived(user.uid, item.id, null); showSuccess("Conto riattivato."); }
    catch (reason) { reportOperationError(reason, "Impossibile riattivare il conto.", () => restoreAccount(item), "riattivazione conto"); }
  }
  function openNewTransaction() { if (!activeAccounts.length) { setToast("Riattiva un conto per registrare nuovi movimenti."); return; } setModal({ type: "transaction" }); }
  function openNewSchedule() { if (!activeAccounts.length) { setToast("Riattiva un conto per creare nuove pianificazioni."); return; } setModal({ type: "schedule" }); }
  const plansModal = (account) => account ? { type: "investmentPlans", account } : null;
  function closeModal() { setModal(plansModal(modal?.returnToPlans)); }
  const transactionFormAccounts = modal?.type === "transaction" && modal.item?.accountId ? orderedAccounts.filter((account) => !account.archivedAt || account.id === modal.item.accountId) : activeAccounts;
  async function transactionSave(item) {
    const account = orderedAccounts.find((row) => row.id === item.accountId);
    if (account?.archivedAt && (!modal?.item?.id || modal?.duplicate)) { setToast("Riattiva il conto per creare nuovi movimenti."); return; }
    const transaction = { ...item, id: item.id || uid("transaction") }, schedule = modal?.schedule || null, returnToPlans = modal?.returnToPlans;
    try { await transactionOperations.saveTransaction(transaction, schedule); setModal(plansModal(returnToPlans)); showSuccess(schedule ? `Movimento registrato e scadenza del ${dateLabel(schedule.dueDate)} completata.` : "Movimento salvato."); }
    catch (reason) { reportOperationError(reason, "Impossibile salvare il movimento.", () => transactionSave(transaction), "salvataggio movimento"); }
  }
  const transferPair = (item) => item?.transferId ? transactions.filter((row) => row.transferId === item.transferId) : [item].filter(Boolean);
  function openTransfer(item = null, duplicate = false) {
    if (activeAccounts.length < 2) { setToast("Riattiva almeno due conti per spostare fondi."); return; }
    const pair = transferPair(item), outgoing = pair.find((row) => row.transferSide === "outgoing"), incoming = pair.find((row) => row.transferSide === "incoming");
    if (pair.some((row) => orderedAccounts.some((account) => account.id === row.accountId && account.archivedAt))) { setToast("Riattiva i conti coinvolti per modificare o ripetere lo spostamento."); return; }
    const sourceAccountId = outgoing?.accountId || activeAccounts[0]?.id || "";
    setModal({ type: "transfer", duplicate, pair: duplicate ? [] : pair, initial: { transferId: duplicate ? "" : item?.transferId || "", sourceAccountId, destinationAccountId: incoming?.accountId || activeAccounts.find((row) => row.id !== sourceAccountId)?.id || "", date: duplicate ? today() : outgoing?.date || today(), amount: Math.abs(Number(outgoing?.amount) || 0), paymentType: outgoing?.paymentType || "", isPosted: outgoing?.isPosted !== false, note: outgoing?.note || "" } });
  }
  function editTransaction(item, duplicate = false) {
    if (item.transferId) { openTransfer(item, duplicate); return; }
    if (isInvestmentTransaction(item)) {
      const account = orderedAccounts.find((row) => row.id === item.accountId);
      if (!account) { setToast("Il conto di investimento non è più disponibile."); return; }
      editInvestmentTransaction(account, item, duplicate); return;
    }
    const account = orderedAccounts.find((row) => row.id === item.accountId);
    if (duplicate && account?.archivedAt) { setToast("Riattiva il conto per duplicare il movimento."); return; }
    setModal({ type: "transaction", item: duplicate ? duplicateTransaction(item) : item, duplicate });
  }
  async function transferSave(item) {
    const existingPair = modal?.pair || [], transferId = item.transferId || uid("transfer");
    try { const pair = createAccountTransfer(activeAccounts, { ...item, transferId }, existingPair); await transactionOperations.saveTransfer(pair); setModal(null); showSuccess("Fondi spostati."); }
    catch (reason) { reportOperationError(reason, "Impossibile spostare i fondi.", () => transferSave({ ...item, transferId }), "salvataggio spostamento"); }
  }
  async function deleteTransaction(item) {
    const pair = transferPair(item);
    try { await transactionOperations.removeTransactions(pair); setModal(null); showSuccess(pair.length > 1 ? "Spostamento eliminato." : "Movimento eliminato."); }
    catch (reason) { reportOperationError(reason, "Impossibile eliminare il movimento.", () => deleteTransaction(item), "eliminazione movimento"); }
  }
  async function scheduleSave(item) {
    const schedule = { ...item, id: item.id || uid("schedule") }, returnToPlans = modal?.returnToPlans;
    try { await scheduleOperations.saveSchedule(schedule); setModal(plansModal(returnToPlans)); showSuccess("Pianificazione salvata."); }
    catch (reason) { reportOperationError(reason, "Impossibile salvare la pianificazione.", () => scheduleSave(schedule), "salvataggio pianificazione"); }
  }
  async function completeSchedule(item, dueDate) {
    try { await scheduleOperations.saveSchedule({ ...item, completedThrough: dueDate }); setModal(null); showSuccess(`Scadenza del ${dateLabel(dueDate)} completata senza creare un movimento.`); }
    catch (reason) { reportOperationError(reason, "Impossibile completare la scadenza.", () => completeSchedule(item, dueDate), "completamento scadenza"); }
  }
  async function deleteSchedule(item, returnToPlans = null) {
    try { await scheduleOperations.removeSchedule(item.id); setModal(plansModal(returnToPlans)); showSuccess("Pianificazione eliminata."); }
    catch (reason) { reportOperationError(reason, "Impossibile eliminare la pianificazione.", () => deleteSchedule(item, returnToPlans), "eliminazione pianificazione"); }
  }
  function recordSchedule(item, dueDate, returnToPlans = null) {
    const account = orderedAccounts.find((row) => row.id === item.accountId);
    if (!account) { setToast("Il conto della pianificazione non è più disponibile."); return; }
    if (account.archivedAt) { setToast("Riattiva il conto per registrare la scadenza."); return; }
    if (item.scheduleType === "investment") { setModal({ type: "investmentTransaction", account, schedule: { item, dueDate }, initial: { type: "buy", date: dueDate, amount: Math.abs(Number(item.amount) || 0), product: item.product, note: item.note }, returnToPlans }); return; }
    setModal({ type: "transaction", schedule: { item, dueDate }, item: scheduledTransactionDraft(item, dueDate) });
  }
  function editSchedule(item, returnToPlans = null) {
    const account = orderedAccounts.find((row) => row.id === item.accountId);
    if (account?.archivedAt) { setToast("Riattiva il conto per modificare la pianificazione."); return; }
    if (item.scheduleType === "investment") { if (!account) { setToast("Il conto di investimento non è più disponibile."); return; } setModal({ type: "investmentSchedule", account, item, returnToPlans }); return; }
    setModal({ type: "schedule", item });
  }
  function editInvestmentTransaction(account, item, duplicate = false) {
    if (account.archivedAt && (duplicate || !item)) { setToast("Riattiva il conto per creare nuove operazioni."); return; }
    setModal({ type: "investmentTransaction", account, item: duplicate ? null : item, duplicate, initial: investmentTransactionDraft(item, { duplicate }) });
  }
  function navigate(next, create = false) { setView(next); setMenu(false); if (create) openNewTransaction(); }

  const content = view === "dashboard"
    ? <Dashboard accounts={orderedAccounts} transactions={transactions} schedules={activeSchedules} historyComplete={transactionSync.complete} onNavigate={navigate} onTransfer={() => openTransfer()} onNewSchedule={openNewSchedule} onOpenTransaction={editTransaction}/>
    : view === "transactions"
      ? <Transactions accounts={orderedAccounts} transactions={transactions} historyComplete={transactionSync.complete} openNew={openNewTransaction} openTransfer={() => openTransfer()} onEdit={editTransaction} onRemove={(item) => setModal({ type: "confirmTransaction", item })}/>
      : view === "accounts"
        ? <Accounts accounts={activeAccounts} archivedAccounts={archivedAccounts} transactions={transactions} schedules={schedules} historyComplete={transactionSync.complete} onNew={() => setModal({ type: "account" })} onEdit={(item) => setModal({ type: "account", item })} onArchive={(item) => setModal({ type: "confirmAccount", item })} onRestore={restoreAccount} onMove={moveAccount} reordering={accountsOrdering}/>
        : view === "investments"
          ? <Investments accounts={orderedAccounts} transactions={transactions} valuesHidden={valuesHidden} historyComplete={transactionSync.complete} onNew={() => setModal({ type: "account" })} onNewTransaction={(account) => editInvestmentTransaction(account, null)} onEditTransaction={editInvestmentTransaction} onDuplicateTransaction={(account, item) => editInvestmentTransaction(account, item, true)} onDeleteTransaction={(item) => setModal({ type: "confirmTransaction", item, investment: true })} onManageSchedules={(account) => account.archivedAt ? setToast("Riattiva il conto per gestire i PAC.") : setModal(plansModal(account))} onEdit={(item) => setModal({ type: "account", item })}/>
          : view === "schedules"
            ? <PaymentSchedules accounts={orderedAccounts} activeAccounts={activeAccounts} transactions={transactions} schedules={activeSchedules} valuesHidden={valuesHidden} notificationPermission={scheduleOperations.notificationPermission} onEnableNotifications={scheduleOperations.enableNotifications} onNew={openNewSchedule} onEdit={editSchedule} onDelete={(item) => setModal({ type: "confirmSchedule", item })} onComplete={(item, dueDate) => setModal({ type: "confirmScheduleCompletion", item, dueDate })} onRecord={recordSchedule}/>
            : <DataAndBackup uid={user.uid} accounts={orderedAccounts} transactions={transactions} imports={imports} schedules={schedules} archiveComplete={archiveReady} notify={setToast} onUpdateBlockChange={setPwaUpdateBlocked} onTransactionsImported={upsertTransactions} onRestored={reloadFinance}/>;

  return <PrivacyContext.Provider value={valuesHidden}>
    <div className="app-shell">
      <a className="skip-link" href="#contenuto-principale">Vai al contenuto principale</a>
      <aside ref={menuRef} className={menu ? "open" : ""} aria-label="Menu principale">
        <div className="sidebar-brand"><div className="brand-icon"><WalletCards/></div><div><strong>Finanze</strong><span>Finanze personali</span></div><button className="icon-button mobile-only" onClick={() => setMenu(false)} aria-label="Chiudi menu"><X/></button></div>
        <nav>{nav.map(([id, label, Icon], index) => <button key={id} className={`${view === id ? "active " : ""}${index < 4 ? "mobile-nav-duplicate" : ""}`.trim()} aria-current={view === id ? "page" : undefined} onClick={() => navigate(id)}><Icon size={19} aria-hidden="true"/>{label}{id === "schedules" && scheduledDue > 0 && <span className="nav-badge" aria-label={`${scheduledDue} scadenze`}>{Math.min(scheduledDue, 99)}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun/> : <Moon/>}Tema {theme === "dark" ? "chiaro" : "scuro"}</button><div className="profile"><span>{user.email?.[0]?.toUpperCase()}</span><div><strong>{user.email?.split("@")[0]}</strong><small>{user.email}</small></div><button type="button" title="Esci" aria-label="Esci dall'account" onClick={logout}><LogOut/></button></div><small>Finanze personali · v{__APP_VERSION__}</small></div>
      </aside>
      {menu && <div className="mobile-overlay" onClick={() => setMenu(false)}/>}
      <div className="workspace"><header className="topbar"><strong>{nav.find(([id]) => id === view)?.[1]}</strong><div className="topbar-actions"><button className="privacy-button" onClick={() => setValuesHidden((current) => !current)} aria-label={valuesHidden ? "Mostra valori" : "Oscura valori"} aria-pressed={valuesHidden}>{valuesHidden ? <Eye aria-hidden="true"/> : <EyeOff aria-hidden="true"/>}</button><CircleDollarSign aria-hidden="true"/></div></header>{!transactionSync.complete && <ArchiveSyncStatus fromCache={transactionSync.fromCache}/>}<main id="contenuto-principale" tabIndex={-1}>{content}</main></div>
      <nav className="mobile-bottom-nav" aria-label="Navigazione principale">{nav.slice(0, 4).map(([id, label, Icon]) => <button key={id} className={view === id ? "active" : ""} aria-label={label} aria-current={view === id ? "page" : undefined} onClick={() => navigate(id)}><Icon size={21}/><span>{label}</span>{id === "schedules" && scheduledDue > 0 && <b className="nav-badge">{Math.min(scheduledDue, 99)}</b>}</button>)}<button className={menu || !nav.slice(0, 4).some(([id]) => id === view) ? "active" : ""} aria-label="Apri altro" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={21}/><span>Altro</span></button></nav>
      <AppModals modal={modal} setModal={setModal} closeModal={closeModal} activeAccounts={activeAccounts} activeSchedules={activeSchedules} transactionFormAccounts={transactionFormAccounts} transactions={transactions} valuesHidden={valuesHidden} onSaveAccount={accountSave} onSaveTransaction={transactionSave} onSaveTransfer={transferSave} onSaveSchedule={scheduleSave} onArchiveAccount={archiveAccount} onDeleteTransaction={deleteTransaction} onDeleteSchedule={deleteSchedule} onCompleteSchedule={completeSchedule} onEditSchedule={editSchedule} onRecordSchedule={recordSchedule}/>
      <ConnectionStatus online={online}/>
      <OperationIssue issue={operationIssue} onDismiss={() => setOperationIssue(null)} onRetry={() => { const retry = operationIssue?.retry; setOperationIssue(null); retry?.(); }}/>
      {toast && <div className="toast" role="status">{toast}</div>}
      <PwaUpdatePrompt blocked={Boolean(modal) || pwaUpdateBlocked}/>
    </div>
  </PrivacyContext.Provider>;
}
