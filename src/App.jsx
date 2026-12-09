import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownCircle, ArrowRightLeft, ArrowUpCircle, BarChart3, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Coins, Copy, Database, Eye, EyeOff, Landmark, LogOut, Menu, Moon, Pencil, ReceiptText, Search, Sun, TrendingUp, Trash2, WalletCards, X } from "lucide-react";
import { login, logout, observeSession } from "./auth.js";
import { firebaseConfigured } from "./firebase.js";
import { accountTypes, categoryExpensePeriods, compareTransactionsByRecency, createAccountTransfer, createInvestmentTransaction, dateLabel, duplicateTransaction, duePaymentCount, filterTransactionsByPeriod, filterTransactionsByPostingStatus, investmentTransactionDraft, investmentTypes, isInvestmentTransaction, money, paymentTypeLabel, paymentTypeLabels, scheduledTransactionDraft, sortAccountsByImportance, today, uid } from "./model.js";
import { saveAccount, saveAccountOrder, setAccountArchived } from "./repository.js";
import PaymentSchedules, { ScheduleForm } from "./PaymentSchedules.jsx";
import Investments, { InvestmentScheduleForm, InvestmentSchedules } from "./Investments.jsx";
import PwaUpdatePrompt from "./PwaUpdatePrompt.jsx";
import CashFlowChart from "./CashFlowChart.jsx";
import { CategoryExpenseTrendChart } from "./TrendCharts.jsx";
import Dashboard, { IncomeExpensePieChart } from "./Dashboard.jsx";
import Accounts from "./Accounts.jsx";
import DataAndBackup from "./DataAndBackup.jsx";
import { ConnectionStatus, Empty, Modal, OperationIssue, PrivacyContext, PrivateValue } from "./Ui.jsx";
import { financeErrorDetails, recordFinanceError } from "./financeErrors.js";
import useFinanceData from "./hooks/useFinanceData.js";
import useOnlineStatus from "./hooks/useOnlineStatus.js";
import useSchedules from "./hooks/useSchedules.js";
import useTransactions from "./hooks/useTransactions.js";

const nav = [
  ["dashboard", "Panoramica", BarChart3],
  ["transactions", "Movimenti", ReceiptText],
  ["investments", "Investimenti", TrendingUp],
  ["schedules", "Pianificazioni", CalendarClock],
  ["accounts", "Conti", Landmark],
  ["data", "Dati e backup", Database]
];

function Login() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); } catch { setError("Credenziali non valide o accesso non disponibile."); } finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-card"><div className="brand-icon"><WalletCards/></div><p className="eyebrow">ARCHIVIO PRIVATO</p><h1>Finanze personali</h1><p>Conti, entrate e spese in un unico spazio.</p>{!firebaseConfigured?<div className="notice error">Configura le variabili Firebase nel file <code>.env</code>.</div>:<form onSubmit={submit}><label>Email<input type="email" value={email} onChange={(event)=>setEmail(event.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={(event)=>setPassword(event.target.value)} autoComplete="current-password" required/></label>{error&&<div className="notice error" role="alert">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Accesso…":"Accedi"}</button></form>}<small>v{__APP_VERSION__}</small></section></main>;
}


function TransactionTable({ items, accounts, actions }) {
  const names = new Map(accounts.map((item) => [item.id, item.name]));
  const archivedAccountIds = new Set(accounts.filter((item) => item.archivedAt).map((item) => item.id));
  return <div className="movement-table" role="table" aria-label="Movimenti">
    <div role="rowgroup">
      <div className="movement-table-head" role="row">
        <span role="columnheader">Data</span>
        <span role="columnheader">Tipo</span>
        <span role="columnheader">Descrizione</span>
        <span role="columnheader">Importo</span>
        <span role="columnheader">Azioni</span>
      </div>
      {items.map((item) => <div className="movement-table-row" role="row" key={item.id}>
        <time role="cell" dateTime={item.date}>{dateLabel(item.date)}</time>
        <span role="cell" className={`movement-type ${item.kind}`}>
          {item.kind === "income" ? "Entrata" : "Uscita"}
        </span>
        <span role="cell" className="movement-table-description">
          <strong>{item.payee || item.category}</strong>
          <small className="movement-metadata">
            <span><b>Categoria:</b> {item.category}</span>
            <span><b>Conto:</b> {names.get(item.accountId) || "Conto rimosso"}</span>
            {item.paymentType && <span><b>Pagamento:</b> {paymentTypeLabel(item.paymentType)}</span>}
            {item.isTransfer && <span><b>Operazione:</b> Trasferimento</span>}
            {item.isPosted === false && <span><b>Stato:</b> Da contabilizzare</span>}
          </small>
          {item.note && <small className="movement-note">{item.note}</small>}
        </span>
        <strong role="cell" className={item.kind}><PrivateValue>{money(item.amount)}</PrivateValue></strong>
        <span role="cell" className="movement-table-actions">
          <button type="button" className="icon-button" title="Modifica" aria-label="Modifica movimento" onClick={() => actions.edit(item)}><Pencil size={17} /></button>
          {!archivedAccountIds.has(item.accountId) && <button type="button" className="icon-button" title="Duplica" aria-label="Duplica movimento" onClick={() => actions.duplicate(item)}><Copy size={17} /></button>}
          <button type="button" className="icon-button" title="Elimina" aria-label="Elimina movimento" onClick={() => actions.remove(item)}><Trash2 size={17} /></button>
        </span>
      </div>)}
    </div>
  </div>;
}

function Transactions({ accounts, transactions, openNew, openTransfer, onEdit, onRemove }) {
  const [query, setQuery] = useState(""), [account, setAccount] = useState("all"), [kind, setKind] = useState("all"), [postingStatus, setPostingStatus] = useState("all"), [scope, setScope] = useState("ordinary"), [periodMode, setPeriodMode] = useState("month"), [month, setMonth] = useState(""), [dateFrom, setDateFrom] = useState(""), [dateTo, setDateTo] = useState("");
  const [pageSize, setPageSize] = useState(10), [page, setPage] = useState(1);
  const valuesHidden = useContext(PrivacyContext);
  const syncNativeDateValue = (setter) => (event) => setter(event.currentTarget.value);
  const filteredTransactions = useMemo(() => filterTransactionsByPostingStatus(transactions, postingStatus)
    .filter((item) => (account === "all" || item.accountId === account) && (kind === "all" || item.kind === kind) && (scope === "all" || (scope === "investment") === isInvestmentTransaction(item)) && (!query || `${item.category} ${item.note} ${item.payee}`.toLocaleLowerCase("it").includes(query.toLocaleLowerCase("it")))), [transactions, account, kind, postingStatus, scope, query]);
  const rows = useMemo(() => filterTransactionsByPeriod(filteredTransactions, periodMode === "month" ? { month } : { from: dateFrom, to: dateTo })
    .sort(compareTransactionsByRecency), [filteredTransactions, periodMode, month, dateFrom, dateTo]);
  useEffect(() => setPage(1), [query, account, kind, postingStatus, scope, periodMode, month, dateFrom, dateTo, pageSize]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize)), currentPage = Math.min(page, pageCount);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const visibleRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pieTotals = useMemo(() => {
    const included = rows.filter((item) => scope === "investment" || !item.isTransfer);
    return {
      income: included.filter((item) => item.kind === "income").reduce((total, item) => total + Math.abs(Number(item.amount) || 0), 0),
      expenses: included.filter((item) => item.kind === "expense").reduce((total, item) => total + Math.abs(Number(item.amount) || 0), 0)
    };
  }, [rows, scope]);
  const chartReferenceMonth = (periodMode === "month" ? month : (dateFrom || dateTo).slice(0, 7)) || today().slice(0, 7);
  const categoryTrend = useMemo(() => categoryExpensePeriods(filteredTransactions, chartReferenceMonth, 6, 5, { includeTransfers: scope === "investment" }), [filteredTransactions, chartReferenceMonth, scope]);
  const activeAccounts=accounts.filter((item)=>!item.archivedAt);
  return <><header className="page-heading"><div><p className="eyebrow">ARCHIVIO</p><h1>Movimenti</h1><p>Entrate, uscite e trasferimenti di tutti i conti.</p></div><div className="page-heading-actions"><button className="ghost" disabled={activeAccounts.length<2} onClick={openTransfer}><ArrowRightLeft size={18}/>Sposta fondi</button><button className="primary" disabled={!activeAccounts.length} onClick={openNew}><ReceiptText size={18} />Nuovo movimento</button></div></header>
    <div className="toolbar">
      <label className="search" aria-label="Cerca movimenti"><Search size={17} /><input aria-label="Cerca descrizione o categoria" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cerca descrizione, categoria…" /></label>
      <label>Conto<select value={account} onChange={(event) => setAccount(event.target.value)}><option value="all">Tutti</option>{accounts.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown /></label>
      <label>Tipo<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Tutti</option><option value="expense">Uscite</option><option value="income">Entrate</option></select><ChevronDown /></label>
      <label>Contabilizzazione<select value={postingStatus} onChange={(event) => setPostingStatus(event.target.value)}><option value="all">Tutti</option><option value="posted">Contabilizzati</option><option value="pending">Da contabilizzare</option></select><ChevronDown /></label>
      <label>Ambito<select value={scope} onChange={(event) => setScope(event.target.value)}><option value="all">Tutti</option><option value="ordinary">Classici</option><option value="investment">Investimenti</option></select><ChevronDown /></label>
      <label>Periodo<select value={periodMode} onChange={(event) => setPeriodMode(event.target.value)}><option value="month">Mese</option><option value="range">Intervallo date</option></select><ChevronDown /></label>
      {periodMode === "month" ? <div className="month-filter"><label>Mese<input type="month" value={month} onInput={syncNativeDateValue(setMonth)} onChange={syncNativeDateValue(setMonth)} /></label><button type="button" className="ghost" onClick={() => setMonth("")} disabled={!month}>Ripristina</button></div> : <>
        <label className="date-filter">Dal<input type="date" value={dateFrom} onInput={syncNativeDateValue(setDateFrom)} onChange={syncNativeDateValue(setDateFrom)} /></label>
        <label className="date-filter">Al<input type="date" value={dateTo} onInput={syncNativeDateValue(setDateTo)} onChange={syncNativeDateValue(setDateTo)} /></label>
      </>}
    </div>
    <section className="panel movement-history"><header><div><h3>Movimenti</h3><span>{rows.length} risultati · Saldo movimenti <PrivateValue>{money(rows.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</PrivateValue></span></div><label>Elementi per pagina<div><select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{[10, 15, 25].map((size) => <option key={size} value={size}>{size}</option>)}</select><ChevronDown size={15} /></div></label></header>{rows.length ? <>
      <TransactionTable items={visibleRows} accounts={accounts} actions={{ edit: onEdit, duplicate: (item) => onEdit(item, true), remove: onRemove }} />
      <footer className="movement-pagination"><span>Pagina {currentPage} di {pageCount}</span><div><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Pagina precedente"><ChevronLeft size={18} /></button><button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="Pagina successiva"><ChevronRight size={18} /></button></div></footer>
    </> : <Empty>Nessun movimento corrisponde ai filtri.</Empty>}</section>
    <section className="panel movement-pie-card"><header><div><h2>Entrate e uscite</h2><p>Periodo e filtri selezionati{scope === "investment" ? "" : " · trasferimenti esclusi"}</p></div></header><IncomeExpensePieChart income={pieTotals.income} expenses={pieTotals.expenses} emptyMessage="Nessuna entrata o uscita corrisponde ai filtri."/></section>
    <CashFlowChart transactions={filteredTransactions} referenceMonth={chartReferenceMonth} valuesHidden={valuesHidden} includeTransfers={scope === "investment"} />
    <CategoryExpenseTrendChart data={categoryTrend} valuesHidden={valuesHidden} includeTransfers={scope === "investment"}/>
  </>;
}

function AccountForm({initial,onSave,onClose}) {
  const [pendingSave,setPendingSave]=useState(null);
  const [form,setForm]=useState(()=>({name:initial?.name||"",type:initial?.type||"current",currency:"EUR",initialBalance:initial?.initialBalance??0,isInvestment:Boolean(initial?.isInvestment),investmentType:initial?.investmentType||"brokerage"}));
  const change=(key)=>(event)=>{setPendingSave(null);setForm({...form,[key]:event.target.type==="checkbox"?event.target.checked:event.target.value});};
  function submit(event){
    event.preventDefault();
    const account={...initial,...form,initialBalance:Number(form.initialBalance),isInvestment:Boolean(form.isInvestment),investmentType:form.isInvestment?form.investmentType:"",investmentValue:form.isInvestment?Number(initial?.investmentValue||0):0,investmentValueDate:form.isInvestment?(initial?.investmentValueDate||today()):""};
    const balanceChanged=Boolean(initial)&&Number(initial.initialBalance||0)!==account.initialBalance;
    const investmentDisabled=Boolean(initial?.isInvestment)&&!account.isInvestment;
    if(balanceChanged||investmentDisabled){setPendingSave({account,balanceChanged,investmentDisabled});return;}
    onSave(account);
  }
  return <form onSubmit={submit}>
    <label>Nome<input autoFocus value={form.name} onChange={change("name")} maxLength="200" required/></label>
    <label>Tipo<select value={form.type} onChange={change("type")}>{Object.entries(accountTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Saldo iniziale<div className="currency-input"><span aria-hidden="true">€</span><input type="number" step="0.01" value={form.initialBalance} onChange={change("initialBalance")} aria-label="Saldo iniziale in euro" required/></div></label>
    <label className="checkbox investment-toggle"><input type="checkbox" checked={form.isInvestment} onChange={change("isInvestment")}/><span><strong>Contiene anche investimenti</strong><small>Acquisti e vendite formeranno automaticamente lo storico investito.</small></span></label>
    {form.isInvestment&&<div className="form-grid investment-fields"><label>Categoria investimento<select value={form.investmentType} onChange={change("investmentType")}>{Object.entries(investmentTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>}
    {pendingSave&&<div className="notice warning" role="alert"><strong>Conferma le modifiche al conto.</strong>{pendingSave.balanceChanged&&<p>Il nuovo saldo iniziale cambierà i saldi attuali e storici calcolati per questo conto.</p>}{pendingSave.investmentDisabled&&<p>Il conto non sarà più mostrato nella pagina Investimenti. Le operazioni e i PAC esistenti non verranno eliminati.</p>}</div>}
    <div className="modal-actions">
      <button type="button" className="ghost" onClick={pendingSave?()=>setPendingSave(null):onClose}>{pendingSave?"Torna alle modifiche":"Annulla"}</button>
      {pendingSave?<button type="button" className="primary" onClick={()=>onSave(pendingSave.account)}>Conferma e salva</button>:<button className="primary">Salva conto</button>}
    </div>
  </form>;
}

function TransactionForm({accounts,transactions,initial,onSave,onClose}) {
  const [form,setForm]=useState(()=>({accountId:initial?.accountId||accounts[0]?.id||"",date:initial?.date||today(),kind:initial?.kind||"expense",amount:Math.abs(initial?.amount||0),category:initial?.category||"",note:initial?.note||"",payee:initial?.payee||"",paymentType:initial?.paymentType||"",isPosted:initial?.isPosted!==false}));
  const categories=useMemo(()=>[...new Set(transactions.map((item)=>item.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"it")),[transactions]);
  const change=(key)=>(event)=>setForm({...form,[key]:event.target.value});
  return <form onSubmit={(event)=>{event.preventDefault();const absolute=Math.abs(Number(form.amount));onSave({...initial,...form,amount:form.kind==="expense"?-absolute:absolute,currency:"EUR",labels:initial?.labels||[],isTransfer:Boolean(initial?.isTransfer),isPosted:Boolean(form.isPosted),paymentType:form.paymentType,source:initial?.source||"manual",sourceId:initial?.sourceId||""});}}>
    <div className="form-grid">
      <label>Conto<select value={form.accountId} onChange={change("accountId")} required>{accounts.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Data<input type="date" value={form.date} onChange={change("date")} required/></label>
      <label>Tipo<div className="movement-kind-toggle" role="group" aria-label="Tipo di movimento"><button type="button" className={`income${form.kind==="income"?" selected":""}`} aria-label="Entrata" aria-pressed={form.kind==="income"} title="Entrata" onClick={()=>setForm({...form,kind:"income"})}><ArrowUpCircle size={25}/></button><button type="button" className={`expense${form.kind==="expense"?" selected":""}`} aria-label="Uscita" aria-pressed={form.kind==="expense"} title="Uscita" onClick={()=>setForm({...form,kind:"expense"})}><ArrowDownCircle size={25}/></button></div></label>
      <label>Pagamento<select value={form.paymentType} onChange={change("paymentType")}><option value="">Non specificato</option>{form.paymentType&&!paymentTypeLabels[form.paymentType]&&<option value={form.paymentType}>{paymentTypeLabel(form.paymentType)}</option>}{Object.entries(paymentTypeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Importo<div className="currency-input"><span aria-hidden="true">€</span><input type="number" min="0" step="0.01" value={form.amount} onChange={change("amount")} aria-label="Importo in euro" required/></div></label>
      <label>Categoria<input list="transaction-categories" value={form.category} onChange={change("category")} maxLength="200" required/><datalist id="transaction-categories">{categories.map((category)=><option key={category} value={category}/>)}</datalist></label>
      <label>Beneficiario<input value={form.payee} onChange={change("payee")} maxLength="500"/></label>
      <label className="checkbox accounting-toggle"><input type="checkbox" checked={!form.isPosted} onChange={(event)=>setForm({...form,isPosted:!event.target.checked})}/>Da contabilizzare</label>
    </div>
    {!form.isPosted&&<p className="notice warning">Il movimento resterà separato dal saldo contabilizzato del conto fino alla conferma.</p>}
    <label>Note<textarea value={form.note} onChange={change("note")} maxLength="5000" rows="3"/></label>
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Annulla</button><button className="primary">Salva movimento</button></div>
  </form>;
}

function TransferForm({accounts,initial,onSave,onClose}) {
  const defaultSource=initial?.sourceAccountId||accounts[0]?.id||"";
  const [form,setForm]=useState(()=>({sourceAccountId:defaultSource,destinationAccountId:initial?.destinationAccountId||accounts.find((item)=>item.id!==defaultSource)?.id||"",date:initial?.date||today(),amount:initial?.amount??"",paymentType:initial?.paymentType||"",isPosted:initial?.isPosted!==false,note:initial?.note||""}));
  const [error,setError]=useState("");
  const change=(key)=>(event)=>{setError("");setForm({...form,[key]:event.target.value});};
  return <form onSubmit={(event)=>{event.preventDefault();if(form.sourceAccountId===form.destinationAccountId){setError("Il conto di origine e quello di destinazione devono essere diversi.");return;}if(Number(form.amount)<=0){setError("Inserisci un importo maggiore di zero.");return;}onSave({...initial,...form,amount:Number(form.amount)});}}>
    <p className="muted">Verranno creati due movimenti collegati e salvati insieme: un’uscita dal conto di origine e un’entrata nel conto di destinazione.</p>
    <div className="form-grid">
      <label>Dal conto<select value={form.sourceAccountId} onChange={change("sourceAccountId")} required>{accounts.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Al conto<select value={form.destinationAccountId} onChange={change("destinationAccountId")} required>{accounts.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Data<input type="date" value={form.date} onChange={change("date")} required/></label>
      <label>Importo<div className="currency-input"><span aria-hidden="true">€</span><input type="number" min="0.01" step="0.01" value={form.amount} onChange={change("amount")} aria-label="Importo da spostare in euro" required/></div></label>
      <label>Pagamento<select value={form.paymentType} onChange={change("paymentType")}><option value="">Non specificato</option>{Object.entries(paymentTypeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label className="checkbox accounting-toggle"><input type="checkbox" checked={!form.isPosted} onChange={(event)=>{setError("");setForm({...form,isPosted:!event.target.checked});}}/>Da contabilizzare</label>
    </div>
    {!form.isPosted&&<p className="notice warning">L’entrata aggiorna subito il conto di destinazione; l’uscita resterà separata dal saldo del conto di origine fino alla contabilizzazione.</p>}
    <label>Note<textarea value={form.note} onChange={change("note")} maxLength="5000" rows="3"/></label>
    {error&&<div className="notice error" role="alert">{error}</div>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Annulla</button><button className="primary">Salva spostamento</button></div>
  </form>;
}

function InvestmentOperationForm({account,initial,lockType=false,onSave,onClose}) {
  const [form,setForm]=useState({type:initial?.type||"buy",date:initial?.date||today(),amount:initial?.amount??"",product:initial?.product||"",note:initial?.note||""});
  const change=(key)=>(event)=>setForm({...form,[key]:event.target.value});
  return <form onSubmit={(event)=>{event.preventDefault();const {type:_type,product:_product,amount:_amount,...existing}=initial||{};const created=createInvestmentTransaction(account.id,{...form,amount:Number(form.amount)});onSave({...existing,...created,source:existing.source||created.source,sourceId:existing.sourceId||created.sourceId,labels:existing.labels||created.labels});}}>
    <p className="muted">Conto: <strong>{account.name}</strong></p>
    <div className="form-grid">
      <label>Operazione<select value={form.type} onChange={change("type")} disabled={lockType}><option value="buy">Acquisto</option><option value="sell">Vendita</option></select></label>
      <label>Data<input type="date" value={form.date} onChange={change("date")} required/></label>
      <label>Prodotto<input value={form.product} onChange={change("product")} maxLength="500" required/></label>
      <label>Importo<div className="currency-input"><span aria-hidden="true">€</span><input type="number" min="0" step="0.01" value={form.amount} onChange={change("amount")} aria-label="Importo in euro" required/></div></label>
    </div>
    <label>Note<textarea value={form.note} onChange={change("note")} maxLength="5000" rows="3"/></label>
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Annulla</button><button className="primary">Salva operazione</button></div>
  </form>;
}

export default function App() {
  const [user,setUser]=useState(undefined),[view,setView]=useState("dashboard"),[menu,setMenu]=useState(false),[theme,setTheme]=useState(()=>localStorage.getItem("finance-theme")||"dark"),[modal,setModal]=useState(null),[toast,setToast]=useState("");
  const [valuesHidden,setValuesHidden]=useState(()=>localStorage.getItem("finance-values-hidden")==="true");
  const [accountsOrdering,setAccountsOrdering]=useState(false);
  const [pwaUpdateBlocked,setPwaUpdateBlocked]=useState(false);
  const [operationIssue,setOperationIssue]=useState(null);
  const reportOperationError=useCallback((reason,fallback,retry,context=fallback)=>{
    const details=financeErrorDetails(reason,fallback);
    recordFinanceError(reason,context);
    setOperationIssue({...details,retry:details.retryable?retry:null});
  },[]);
  const finance=useFinanceData(user,reportOperationError);
  const {accounts,transactions,imports,schedules,schedulesLoaded,transactionSync,syncError,reload:reloadFinance,upsertTransactions,removeLocalTransactions}=finance;
  const transactionOperations=useTransactions(user?.uid,upsertTransactions,removeLocalTransactions);
  const online=useOnlineStatus(()=>{setOperationIssue((current)=>current?.kind==="network"?null:current);setToast("Connessione ripristinata. Sincronizzazione in corso.");reloadFinance();});
  const menuRef=useRef(null);
  const orderedAccounts=useMemo(()=>sortAccountsByImportance(accounts),[accounts]);
  const activeAccounts=orderedAccounts.filter((account)=>!account.archivedAt);
  const archivedAccounts=orderedAccounts.filter((account)=>Boolean(account.archivedAt));
  const activeAccountIds=new Set(activeAccounts.map((account)=>account.id));
  const activeSchedules=schedules.filter((schedule)=>activeAccountIds.has(schedule.accountId));
  const scheduledDue=useMemo(()=>duePaymentCount(activeSchedules,today()),[activeSchedules]);
  const scheduleOperations=useSchedules(user?.uid,{schedulesLoaded,scheduledDue,onNotice:setToast});
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("finance-theme",theme);},[theme]);
  useEffect(()=>{localStorage.setItem("finance-values-hidden",String(valuesHidden));},[valuesHidden]);
  useEffect(()=>{if(!firebaseConfigured){setUser(null);return;}return observeSession((next)=>{setUser(next);setOperationIssue(null);if(!next)setModal(null);});},[]);
  useEffect(()=>{
    if(!menu)return;
    const previousFocus=document.activeElement;
    const menuElement=menuRef.current;
    const workspace=document.querySelector(".workspace");
    const bottomNav=document.querySelector(".mobile-bottom-nav");
    workspace?.setAttribute("inert","");
    bottomNav?.setAttribute("inert","");
    const focusable=()=>Array.from(menuElement?.querySelectorAll('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')||[]);
    (focusable()[0]||menuElement)?.focus();
    const handleMenuKeyDown=(event)=>{
      if(event.key==="Escape"){setMenu(false);return;}
      if(event.key!=="Tab")return;
      const elements=focusable();
      if(!elements.length){event.preventDefault();menuElement?.focus();return;}
      const first=elements[0],last=elements[elements.length-1];
      if(event.shiftKey&&(document.activeElement===first||!menuElement?.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!menuElement?.contains(document.activeElement))){event.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",handleMenuKeyDown);
    return()=>{
      document.removeEventListener("keydown",handleMenuKeyDown);
      workspace?.removeAttribute("inert");
      bottomNav?.removeAttribute("inert");
      if(previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus();
    };
  },[menu]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(""),5000);return()=>clearTimeout(timer);},[toast]);
  if(user===undefined)return <><div className="loading">Caricamento…</div><PwaUpdatePrompt/></>;
  if(!user)return <><Login/><PwaUpdatePrompt/></>;
  if(!transactionSync.complete)return <><main className="loading history-loading"><div><div className="money-loader" aria-hidden="true"><Coins/><span>€</span><span>€</span><span>€</span></div><h1>Caricamento archivio</h1><p>Preparazione del patrimonio…</p>{syncError&&<><div className="notice error" role="alert">{syncError}</div><button className="primary" onClick={reloadFinance}>Riprova</button></>}</div></main><ConnectionStatus online={online}/><PwaUpdatePrompt/></>;
  const showSuccess=(message)=>{setOperationIssue(null);setToast(message);};
  async function accountSave(item){const account={...item,id:item.id||uid("account")};if(!Number.isSafeInteger(account.sortOrder)&&orderedAccounts.every((row)=>Number.isSafeInteger(row.sortOrder)))account.sortOrder=orderedAccounts.length;try{await saveAccount(user.uid,account);setModal(null);showSuccess("Conto salvato.");}catch(reason){reportOperationError(reason,"Impossibile salvare il conto.",()=>accountSave(account),"salvataggio conto");}}
  async function moveAccount(accountId,offset){if(accountsOrdering)return;const from=activeAccounts.findIndex((item)=>item.id===accountId),to=from+offset;if(from<0||to<0||to>=activeAccounts.length)return;const reorderedActive=[...activeAccounts];[reorderedActive[from],reorderedActive[to]]=[reorderedActive[to],reorderedActive[from]];let activeIndex=0;const reorderedAccounts=orderedAccounts.map((item)=>item.archivedAt?item:reorderedActive[activeIndex++]);setAccountsOrdering(true);try{await saveAccountOrder(user.uid,reorderedAccounts);showSuccess("Ordine dei conti aggiornato.");}catch(reason){reportOperationError(reason,"Impossibile salvare l’ordine dei conti.",()=>moveAccount(accountId,offset),"ordinamento conti");}finally{setAccountsOrdering(false);}}
  async function archiveAccount(item){try{await setAccountArchived(user.uid,item.id,today());setModal(null);showSuccess("Conto disabilitato.");}catch(reason){reportOperationError(reason,"Impossibile disabilitare il conto.",()=>archiveAccount(item),"disabilitazione conto");}}
  async function restoreAccount(item){try{await setAccountArchived(user.uid,item.id,null);showSuccess("Conto riattivato.");}catch(reason){reportOperationError(reason,"Impossibile riattivare il conto.",()=>restoreAccount(item),"riattivazione conto");}}
  function openNewTransaction(){if(!activeAccounts.length){setToast("Riattiva un conto per registrare nuovi movimenti.");return;}setModal({type:"transaction"});}
  function openNewSchedule(){if(!activeAccounts.length){setToast("Riattiva un conto per creare nuove pianificazioni.");return;}setModal({type:"schedule"});}
  const plansModal = (account) => account ? {type:"investmentPlans",account} : null;
  function closeModal(){setModal(plansModal(modal?.returnToPlans));}
  const transactionFormAccounts=modal?.type==="transaction"&&modal.item?.accountId
    ? orderedAccounts.filter((account)=>!account.archivedAt||account.id===modal.item.accountId)
    : activeAccounts;
  async function transactionSave(item){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(account?.archivedAt&&(!modal?.item?.id||modal?.duplicate)){setToast("Riattiva il conto per creare nuovi movimenti.");return;}const transaction={...item,id:item.id||uid("transaction")},schedule=modal?.schedule||null,returnToPlans=modal?.returnToPlans;try{await transactionOperations.saveTransaction(transaction,schedule);setModal(plansModal(returnToPlans));showSuccess(schedule?`Movimento registrato e scadenza del ${dateLabel(schedule.dueDate)} completata.`:"Movimento salvato.");}catch(reason){reportOperationError(reason,"Impossibile salvare il movimento.",()=>transactionSave(transaction),"salvataggio movimento");}}
  const transferPair=(item)=>item?.transferId?transactions.filter((row)=>row.transferId===item.transferId):[item].filter(Boolean);
  function openTransfer(item=null,duplicate=false){if(activeAccounts.length<2){setToast("Riattiva almeno due conti per spostare fondi.");return;}const pair=transferPair(item),outgoing=pair.find((row)=>row.transferSide==="outgoing"),incoming=pair.find((row)=>row.transferSide==="incoming");if(pair.some((row)=>orderedAccounts.some((account)=>account.id===row.accountId&&account.archivedAt))){setToast("Riattiva i conti coinvolti per modificare o ripetere lo spostamento.");return;}setModal({type:"transfer",duplicate,pair:duplicate?[]:pair,initial:{transferId:duplicate?"":item?.transferId||"",sourceAccountId:outgoing?.accountId||activeAccounts[0]?.id||"",destinationAccountId:incoming?.accountId||activeAccounts.find((row)=>row.id!==(outgoing?.accountId||activeAccounts[0]?.id))?.id||"",date:duplicate?today():outgoing?.date||today(),amount:Math.abs(Number(outgoing?.amount)||0),paymentType:outgoing?.paymentType||"",isPosted:outgoing?.isPosted!==false,note:outgoing?.note||""}});}
  function editTransaction(item,duplicate=false){if(item.transferId){openTransfer(item,duplicate);return;}if(isInvestmentTransaction(item)){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(!account){setToast("Il conto di investimento non è più disponibile.");return;}editInvestmentTransaction(account,item,duplicate);return;}const account=orderedAccounts.find((row)=>row.id===item.accountId);if(duplicate&&account?.archivedAt){setToast("Riattiva il conto per duplicare il movimento.");return;}setModal({type:"transaction",item:duplicate?duplicateTransaction(item):item,duplicate});}
  async function transferSave(item){const existingPair=modal?.pair||[],transferId=item.transferId||uid("transfer");try{const pair=createAccountTransfer(activeAccounts,{...item,transferId},existingPair);await transactionOperations.saveTransfer(pair);setModal(null);showSuccess("Fondi spostati.");}catch(reason){reportOperationError(reason,"Impossibile spostare i fondi.",()=>transferSave({...item,transferId}),"salvataggio spostamento");}}
  async function deleteTransaction(item){const pair=transferPair(item);try{await transactionOperations.removeTransactions(pair);setModal(null);showSuccess(pair.length>1?"Spostamento eliminato.":"Movimento eliminato.");}catch(reason){reportOperationError(reason,"Impossibile eliminare il movimento.",()=>deleteTransaction(item),"eliminazione movimento");}}
  async function scheduleSave(item){const schedule={...item,id:item.id||uid("schedule")},returnToPlans=modal?.returnToPlans;try{await scheduleOperations.saveSchedule(schedule);setModal(plansModal(returnToPlans));showSuccess("Pianificazione salvata.");}catch(reason){reportOperationError(reason,"Impossibile salvare la pianificazione.",()=>scheduleSave(schedule),"salvataggio pianificazione");}}
  async function completeSchedule(item,dueDate){try{await scheduleOperations.saveSchedule({...item,completedThrough:dueDate});setModal(null);showSuccess(`Scadenza del ${dateLabel(dueDate)} completata senza creare un movimento.`);}catch(reason){reportOperationError(reason,"Impossibile completare la scadenza.",()=>completeSchedule(item,dueDate),"completamento scadenza");}}
  async function deleteSchedule(item,returnToPlans=null){try{await scheduleOperations.removeSchedule(item.id);setModal(plansModal(returnToPlans));showSuccess("Pianificazione eliminata.");}catch(reason){reportOperationError(reason,"Impossibile eliminare la pianificazione.",()=>deleteSchedule(item,returnToPlans),"eliminazione pianificazione");}}
  function recordSchedule(item,dueDate,returnToPlans=null){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(!account){setToast("Il conto della pianificazione non è più disponibile.");return;}if(account.archivedAt){setToast("Riattiva il conto per registrare la scadenza.");return;}if(item.scheduleType==="investment"){setModal({type:"investmentTransaction",account,schedule:{item,dueDate},initial:{type:"buy",date:dueDate,amount:Math.abs(Number(item.amount)||0),product:item.product,note:item.note},returnToPlans});return;}setModal({type:"transaction",schedule:{item,dueDate},item:scheduledTransactionDraft(item,dueDate)});}
  function editSchedule(item,returnToPlans=null){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(account?.archivedAt){setToast("Riattiva il conto per modificare la pianificazione.");return;}if(item.scheduleType==="investment"){if(!account){setToast("Il conto di investimento non è più disponibile.");return;}setModal({type:"investmentSchedule",account,item,returnToPlans});return;}setModal({type:"schedule",item});}
  function editInvestmentTransaction(account,item,duplicate=false){if(account.archivedAt&&(duplicate||!item)){setToast("Riattiva il conto per creare nuove operazioni.");return;}setModal({type:"investmentTransaction",account,item:duplicate?null:item,duplicate,initial:investmentTransactionDraft(item,{duplicate})});}
  function navigate(next,create=false){setView(next);setMenu(false);if(create)openNewTransaction();}
  const content = view==="dashboard"
    ? <Dashboard accounts={orderedAccounts} transactions={transactions} schedules={activeSchedules} onNavigate={navigate} onTransfer={()=>openTransfer()} onNewSchedule={openNewSchedule} onOpenTransaction={editTransaction}/>
    : view==="transactions"
      ? <Transactions accounts={orderedAccounts} transactions={transactions} openNew={openNewTransaction} openTransfer={()=>openTransfer()} onEdit={editTransaction} onRemove={(item)=>setModal({type:"confirmTransaction",item})}/>
      : view==="accounts"
        ? <Accounts accounts={activeAccounts} archivedAccounts={archivedAccounts} transactions={transactions} schedules={schedules} onNew={()=>setModal({type:"account"})} onEdit={(item)=>setModal({type:"account",item})} onArchive={(item)=>setModal({type:"confirmAccount",item})} onRestore={restoreAccount} onMove={moveAccount} reordering={accountsOrdering}/>
        : view==="investments"
          ? <Investments accounts={orderedAccounts} transactions={transactions} valuesHidden={valuesHidden} onNew={()=>setModal({type:"account"})} onNewTransaction={(account)=>editInvestmentTransaction(account,null)} onEditTransaction={editInvestmentTransaction} onDuplicateTransaction={(account,item)=>editInvestmentTransaction(account,item,true)} onDeleteTransaction={(item)=>setModal({type:"confirmTransaction",item,investment:true})} onManageSchedules={(account)=>account.archivedAt?setToast("Riattiva il conto per gestire i PAC."):setModal(plansModal(account))} onEdit={(item)=>setModal({type:"account",item})}/>
          : view==="schedules"
            ? <><PaymentSchedules accounts={orderedAccounts} activeAccounts={activeAccounts} transactions={transactions} schedules={activeSchedules} valuesHidden={valuesHidden} notificationPermission={scheduleOperations.notificationPermission} onEnableNotifications={scheduleOperations.enableNotifications} onNew={openNewSchedule} onEdit={editSchedule} onDelete={(item)=>setModal({type:"confirmSchedule",item})} onComplete={(item,dueDate)=>setModal({type:"confirmScheduleCompletion",item,dueDate})} onRecord={recordSchedule}/>{modal?.type==="confirmScheduleCompletion"&&<Modal title="Segnare la scadenza come eseguita?" onClose={()=>setModal(null)}><p>La scadenza di <strong>{modal.item.name}</strong> del {dateLabel(modal.dueDate)} verrà completata senza creare alcun movimento.</p><div className="modal-actions"><button className="ghost" onClick={()=>setModal(null)}>Annulla</button><button className="primary" onClick={()=>completeSchedule(modal.item,modal.dueDate)}>Segna eseguito</button></div></Modal>}</>
            : <DataAndBackup uid={user.uid} accounts={orderedAccounts} transactions={transactions} imports={imports} schedules={schedules} notify={setToast} onUpdateBlockChange={setPwaUpdateBlocked} onTransactionsImported={upsertTransactions} onRestored={reloadFinance}/>;
  return <PrivacyContext.Provider value={valuesHidden}>
    <div className="app-shell">
      <aside ref={menuRef} className={menu?"open":""} aria-label="Menu principale">
        <div className="sidebar-brand"><div className="brand-icon"><WalletCards/></div><div><strong>Finanze</strong><span>Finanze personali</span></div><button className="icon-button mobile-only" onClick={()=>setMenu(false)} aria-label="Chiudi menu"><X/></button></div>
        <nav>{nav.map(([id,label,Icon],index)=><button key={id} className={`${view===id?"active ":""}${index<4?"mobile-nav-duplicate":""}`.trim()} onClick={()=>navigate(id)}><Icon size={19}/>{label}{id==="schedules"&&scheduledDue>0&&<span className="nav-badge" aria-label={`${scheduledDue} scadenze`}>{Math.min(scheduledDue,99)}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><button onClick={()=>setTheme(theme==="dark"?"light":"dark")}>{theme==="dark"?<Sun/>:<Moon/>}Tema {theme==="dark"?"chiaro":"scuro"}</button><div className="profile"><span>{user.email?.[0]?.toUpperCase()}</span><div><strong>{user.email?.split("@")[0]}</strong><small>{user.email}</small></div><button type="button" title="Esci" aria-label="Esci dall'account" onClick={logout}><LogOut/></button></div><small>Finanze personali · v{__APP_VERSION__}</small></div>
      </aside>
      {menu&&<div className="mobile-overlay" onClick={()=>setMenu(false)}/>}
      <div className="workspace">
        <header className="topbar"><strong>{nav.find(([id])=>id===view)?.[1]}</strong><div className="topbar-actions"><button className="privacy-button" onClick={()=>setValuesHidden((current)=>!current)} aria-label={valuesHidden?"Mostra valori":"Oscura valori"} aria-pressed={valuesHidden}>{valuesHidden?<Eye/>:<EyeOff/>}</button><CircleDollarSign/></div></header>
        <main>{content}</main>
      </div>
      <nav className="mobile-bottom-nav" aria-label="Navigazione principale">{nav.slice(0,4).map(([id,label,Icon])=><button key={id} className={view===id?"active":""} aria-label={label} aria-current={view===id?"page":undefined} onClick={()=>navigate(id)}><Icon size={21}/><span>{label}</span>{id==="schedules"&&scheduledDue>0&&<b className="nav-badge">{Math.min(scheduledDue,99)}</b>}</button>)}<button className={menu||!nav.slice(0,4).some(([id])=>id===view)?"active":""} aria-label="Apri altro" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={21}/><span>Altro</span></button></nav>
      {modal?.type==="account"&&<Modal title={modal.item?"Modifica conto":"Nuovo conto"} onClose={()=>setModal(null)}><AccountForm initial={modal.item} onSave={accountSave} onClose={()=>setModal(null)}/></Modal>}
      {modal?.type==="investmentTransaction"&&<Modal title={modal.schedule?"Registra acquisto pianificato":`Nuova operazione · ${modal.account.name}`} onClose={closeModal}><InvestmentOperationForm account={modal.account} initial={modal.initial} lockType={Boolean(modal.schedule)} onSave={transactionSave} onClose={closeModal}/></Modal>}
      {modal?.type==="transaction"&&<Modal title={modal.schedule?"Registra movimento pianificato":modal.duplicate?"Duplica movimento":modal.item?"Modifica movimento":"Nuovo movimento"} onClose={()=>setModal(null)}><TransactionForm accounts={transactionFormAccounts} transactions={transactions} initial={modal.item} onSave={transactionSave} onClose={()=>setModal(null)}/></Modal>}
      {modal?.type==="transfer"&&<Modal title={modal.duplicate?"Ripeti spostamento":modal.pair?.length?"Modifica spostamento":"Sposta fondi"} onClose={()=>setModal(null)}><TransferForm accounts={activeAccounts} initial={modal.initial} onSave={transferSave} onClose={()=>setModal(null)}/></Modal>}
      {modal?.type==="schedule"&&<Modal title={modal.item?"Modifica pianificazione":"Nuova pianificazione"} onClose={()=>setModal(null)}><ScheduleForm accounts={activeAccounts} transactions={transactions} initial={modal.item} onSave={scheduleSave} onClose={()=>setModal(null)}/></Modal>}
      {modal?.type==="investmentPlans"&&<Modal title={`Piani di accumulo · ${modal.account.name}`} onClose={()=>setModal(null)} wide><InvestmentSchedules dialog account={modal.account} schedules={activeSchedules} valuesHidden={valuesHidden} onNew={(account)=>setModal({type:"investmentSchedule",account,returnToPlans:modal.account})} onEdit={(item)=>editSchedule(item,modal.account)} onDelete={(item)=>setModal({type:"confirmSchedule",item,returnToPlans:modal.account})} onRecord={(item,dueDate)=>recordSchedule(item,dueDate,modal.account)}/></Modal>}
      {modal?.type==="investmentSchedule"&&<Modal title={modal.item?"Modifica PAC":"Nuovo PAC"} onClose={closeModal}><InvestmentScheduleForm account={modal.account} initial={modal.item} onSave={scheduleSave} onClose={closeModal}/></Modal>}
      {modal?.type==="confirmTransaction"&&<Modal title={modal.item.transferId?"Eliminare lo spostamento?":"Eliminare il movimento?"} onClose={()=>setModal(null)}><p>{modal.item.transferId?"Saranno eliminati insieme il movimento in uscita e quello in entrata.":"L’operazione non può essere annullata."}</p><div className="modal-actions"><button className="ghost" onClick={()=>setModal(null)}>Annulla</button><button className="danger" onClick={()=>deleteTransaction(modal.item)}>Elimina</button></div></Modal>}
      {modal?.type==="confirmAccount"&&<Modal title="Disabilitare il conto?" onClose={()=>setModal(null)}><p><strong>{modal.item.name}</strong> non sarà più disponibile per nuove operazioni, trasferimenti o pianificazioni. Il saldo e lo storico resteranno conservati; potrai riattivarlo dalla pagina Conti.</p><div className="modal-actions"><button type="button" className="ghost" onClick={()=>setModal(null)}>Annulla</button><button type="button" className="primary" onClick={()=>archiveAccount(modal.item)}>Disabilita conto</button></div></Modal>}
      {modal?.type==="confirmSchedule"&&<Modal title="Eliminare la pianificazione?" onClose={closeModal}><p>Le scadenze future e il relativo stato di completamento verranno eliminati.</p><div className="modal-actions"><button className="ghost" onClick={closeModal}>Annulla</button><button className="danger" onClick={()=>deleteSchedule(modal.item,modal.returnToPlans)}>Elimina</button></div></Modal>}
      <ConnectionStatus online={online}/>
      <OperationIssue issue={operationIssue} onDismiss={()=>setOperationIssue(null)} onRetry={()=>{const retry=operationIssue?.retry;setOperationIssue(null);retry?.();}}/>
      {toast&&<div className="toast" role="status">{toast}</div>}
      <PwaUpdatePrompt blocked={Boolean(modal)||pwaUpdateBlocked}/>
    </div>
  </PrivacyContext.Provider>;
}
