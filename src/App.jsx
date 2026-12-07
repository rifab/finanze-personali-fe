import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowDownCircle, ArrowRightLeft, ArrowUpCircle, BarChart3, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Copy, CreditCard, Database, Download, Eye, EyeOff, FileUp, Landmark, LogOut, Menu, Moon, MoveDown, MoveUp, Pencil, ReceiptText, Search, Sun, TrendingUp, Trash2, Upload, WalletCards, X } from "lucide-react";
import { login, logout, observeSession } from "./auth.js";
import { firebaseConfigured } from "./firebase.js";
import { accountBalance, accountPendingAmount, accountTypes, categoryExpensePeriods, categoryTotals, compareTransactionsByRecency, createAccountTransfer, createInvestmentTransaction, dateLabel, duplicateTransaction, duePaymentCount, filterTransactionsByPeriod, filterTransactionsByPostingStatus, financeSummary, investmentActivity, investmentTransactionDraft, investmentTypes, isInvestmentTransaction, money, paymentTypeLabel, paymentTypeLabels, scheduledTransactionDraft, sortAccountsByImportance, today, uid, wealthHistory } from "./model.js";
import { csvFileError, parseTradeRepublicCsv, parseWalletCsv } from "./csv.js";
import { importWallet, observeFinance, removeSchedule, removeTransactions, saveAccount, saveAccountOrder, saveAccountTransfer, saveSchedule, saveScheduledTransaction, saveTransaction, setAccountArchived } from "./repository.js";
import PaymentSchedules, { ScheduleForm } from "./PaymentSchedules.jsx";
import Investments, { InvestmentScheduleForm, InvestmentSchedules } from "./Investments.jsx";
import PwaUpdatePrompt from "./PwaUpdatePrompt.jsx";
import CashFlowChart from "./CashFlowChart.jsx";
import { CategoryExpenseTrendChart, LineTrendChart } from "./TrendCharts.jsx";

const nav = [
  ["dashboard", "Panoramica", BarChart3],
  ["transactions", "Movimenti", ReceiptText],
  ["investments", "Investimenti", TrendingUp],
  ["schedules", "Pianificazioni", CalendarClock],
  ["accounts", "Conti", Landmark],
  ["data", "Dati e backup", Database]
];

const PrivacyContext = createContext(false);
function PrivateValue({ children }) {
  const hidden = useContext(PrivacyContext);
  return <span className={`private-value${hidden?" hidden":""}`} aria-label={hidden?"Valore nascosto":undefined}>{hidden?"••••••":children}</span>;
}

function Login() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); } catch { setError("Credenziali non valide o accesso non disponibile."); } finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-card"><div className="brand-icon"><WalletCards/></div><p className="eyebrow">ARCHIVIO PRIVATO</p><h1>Finanze personali</h1><p>Conti, entrate e spese in un unico spazio.</p>{!firebaseConfigured?<div className="notice error">Configura le variabili Firebase nel file <code>.env</code>.</div>:<form onSubmit={submit}><label>Email<input type="email" value={email} onChange={(event)=>setEmail(event.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={(event)=>setPassword(event.target.value)} autoComplete="current-password" required/></label>{error&&<div className="notice error" role="alert">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Accesso…":"Accedi"}</button></form>}<small>v{__APP_VERSION__}</small></section></main>;
}

function Empty({ children }) { return <div className="empty"><WalletCards size={34}/><p>{children}</p></div>; }
function Kpi({ label, value, detail, icon: Icon, tone, onClick }) { const content=<><div><span>{label}</span><strong><PrivateValue>{value}</PrivateValue></strong><small>{detail}</small></div><Icon size={23}/></>;return onClick?<button type="button" className={`kpi ${tone} clickable`} onClick={onClick}>{content}</button>:<article className={`kpi ${tone}`}>{content}</article>; }

function IncomeExpensePieChart({ income, expenses, emptyMessage = "Nessuna entrata o uscita nel mese corrente." }) {
  const valuesHidden = useContext(PrivacyContext);
  const total = income + expenses;
  if (!total) return <Empty>{emptyMessage}</Empty>;
  const incomeShare = income / total * 100;
  const expenseShare = 100 - incomeShare;
  const chartLabel = valuesHidden
    ? "Proporzioni di entrate e uscite nascoste"
    : `Entrate ${Math.round(incomeShare)}%, uscite ${Math.round(expenseShare)}%`;
  return <div className={`monthly-pie-layout${valuesHidden?" values-hidden":""}`}>
    <div className="monthly-pie" role="img" aria-label={chartLabel} style={valuesHidden?undefined:{"--income-share":`${incomeShare}%`}} />
    <ul className="monthly-pie-legend">
      <li className="income"><span>Entrate</span><strong><PrivateValue>{money(income)}</PrivateValue></strong><small><PrivateValue>{`${Math.round(incomeShare)}%`}</PrivateValue></small></li>
      <li className="expenses"><span>Uscite</span><strong><PrivateValue>{money(expenses)}</PrivateValue></strong><small><PrivateValue>{`${Math.round(expenseShare)}%`}</PrivateValue></small></li>
    </ul>
  </div>;
}

function Dashboard({ accounts, transactions, schedules, onNavigate, onTransfer, onNewSchedule, onOpenTransaction }) {
  const activeAccounts=accounts.filter((account)=>!account.archivedAt);
  const valuesHidden = useContext(PrivacyContext);
  const month = today().slice(0, 7), summary = financeSummary(accounts, transactions, month);
  const wealthPeriods = wealthHistory(accounts, transactions, month);
  const recent = [...transactions].sort(compareTransactionsByRecency).slice(0, 6);
  const monthExpenses = transactions.filter((item)=>item.date?.startsWith(month));
  const categories = categoryTotals(monthExpenses).slice(0, 6), maximum = categories[0]?.amount || 1;
  const scheduledDue = duePaymentCount(schedules, today());
  return <><header className="page-heading"><div><p className="eyebrow">QUESTO MESE</p><h1>Panoramica</h1><p>Situazione aggiornata di conti e movimenti contabilizzati.</p></div><div className="page-heading-actions"><button className="ghost" disabled={activeAccounts.length<2} onClick={onTransfer}><ArrowRightLeft size={18}/>Sposta fondi</button><button className="primary" disabled={!activeAccounts.length} onClick={()=>onNavigate("transactions",true)}><ReceiptText size={18}/>Nuovo movimento</button><button className="ghost" disabled={!activeAccounts.length} onClick={onNewSchedule}><CalendarClock size={18}/>Nuova pianificazione</button></div></header>{scheduledDue>0&&<button className="due-alert" onClick={()=>onNavigate("schedules")}><CalendarClock/><span><strong>{scheduledDue} {scheduledDue===1?"scadenza da gestire":"scadenze da gestire"}</strong><small>Apri le pianificazioni per controllare le scadenze.</small></span></button>}<section className="kpi-grid"><Kpi label="Patrimonio storico" value={money(summary.balance)} detail={`${accounts.length} conti`} icon={WalletCards} tone="green" onClick={()=>onNavigate("accounts")}/><Kpi label="Entrate" value={money(summary.income)} detail="trasferimenti esclusi" icon={ArrowUpCircle} tone="blue"/><Kpi label="Uscite" value={money(summary.expenses)} detail={`${summary.expenseCount} ${summary.expenseCount===1?"movimento":"movimenti"} nel mese`} icon={ArrowDownCircle} tone="orange"/></section><section className="dashboard-grid"><article className="panel"><header><div><h2>Entrate e uscite</h2><p>Mese corrente · trasferimenti esclusi</p></div></header><IncomeExpensePieChart income={summary.income} expenses={summary.expenses}/></article><article className="panel"><header><div><h2>Spese per categoria</h2><p>Mese corrente</p></div></header>{categories.length?<div className="category-bars">{categories.map((item)=><div key={item.label}><span>{item.label}</span><div><i style={{width:`${item.amount/maximum*100}%`}}/></div><strong><PrivateValue>{money(item.amount)}</PrivateValue></strong></div>)}</div>:<Empty>Nessuna spesa nel mese corrente.</Empty>}</article><article className="panel dashboard-recent"><header><div><h2>Movimenti recenti</h2><p>Ultime operazioni registrate</p></div><button className="text-button" onClick={()=>onNavigate("transactions")}>Vedi tutti</button></header>{recent.length?<TransactionList items={recent} accounts={accounts} onSelect={onOpenTransaction}/>:<Empty>Nessun movimento registrato.</Empty>}</article></section><LineTrendChart title="Andamento del patrimonio" subtitle="Ultimi 12 mesi · liquidità e capitale netto storico investito" periods={wealthPeriods} series={[{label:"Patrimonio",values:wealthPeriods.map((item)=>item.total),color:"var(--primary)"},{label:"Liquidità",values:wealthPeriods.map((item)=>item.liquidity),color:"var(--blue)"},{label:"Investimenti",values:wealthPeriods.map((item)=>item.investments),color:"var(--orange)"}]} valuesHidden={valuesHidden} emptyMessage="Nessun dato disponibile per ricostruire il patrimonio."/></>;
}

function TransactionList({ items, accounts, actions, onSelect }) {
  const names = new Map(accounts.map((item) => [item.id, item.name]));
  return <div className="transaction-list">{items.map((item) => <article className={`transaction-row${actions ? " has-actions" : ""}${onSelect ? " selectable" : ""}`} key={item.id} role={onSelect?"button":undefined} tabIndex={onSelect?0:undefined} onClick={onSelect?()=>onSelect(item):undefined} onKeyDown={onSelect?(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();onSelect(item);}}:undefined}>
    <time dateTime={item.date}>{dateLabel(item.date)}</time>
    <div className="movement-description">
      <div className={`movement-icon ${item.kind}`}>{item.kind === "income" ? <ArrowUpCircle /> : <ArrowDownCircle />}</div>
      <div className="movement-main"><strong>{item.payee || item.category}</strong><span>{item.category} · {names.get(item.accountId) || "Conto rimosso"}{item.paymentType ? ` · ${paymentTypeLabel(item.paymentType)}` : ""}{item.isTransfer ? " · Trasferimento" : ""}{item.isPosted === false ? " · Da contabilizzare" : ""}</span>{item.note && <small className="movement-note">{item.note}</small>}</div>
    </div>
    <strong className={item.kind}><PrivateValue>{money(item.amount)}</PrivateValue></strong>
    {actions && <div className="row-actions">
      <button title="Modifica" aria-label="Modifica movimento" onClick={() => actions.edit(item)}><Pencil size={16} /></button>
      <button title="Duplica" aria-label="Duplica movimento" onClick={() => actions.duplicate(item)}><Copy size={16} /></button>
      <button title="Elimina" aria-label="Elimina movimento" onClick={() => actions.remove(item)}><Trash2 size={16} /></button>
    </div>}
  </article>)}</div>;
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
          <small>{item.category} · {names.get(item.accountId) || "Conto rimosso"}{item.paymentType ? ` · ${paymentTypeLabel(item.paymentType)}` : ""}{item.isTransfer ? " · Trasferimento" : ""}{item.isPosted === false ? " · Da contabilizzare" : ""}</small>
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

function Accounts({ accounts, archivedAccounts, transactions, schedules, onNew, onEdit, onArchive, onRestore, onMove, reordering }) {
  const [showArchived, setShowArchived] = useState(false);
  const visibleAccounts = showArchived ? archivedAccounts : accounts;
  return <>
    <header className="page-heading">
      <div><p className="eyebrow">DISPONIBILITÀ</p><h1>{showArchived ? "Conti chiusi" : "Conti"}</h1><p>{showArchived ? "Conti disabilitati; movimenti e storico restano conservati." : "I saldi sono calcolati dal saldo iniziale e dai movimenti contabilizzati."}</p></div>
      <div className="page-heading-actions">
        <button type="button" className="ghost closed-accounts-toggle" aria-pressed={showArchived} onClick={() => setShowArchived((current) => !current)}><Archive size={18}/>{showArchived ? `Conti attivi (${accounts.length})` : `Conti chiusi (${archivedAccounts.length})`}</button>
        <button type="button" className="primary" onClick={onNew}><Landmark size={18}/>Nuovo conto</button>
      </div>
    </header>
    {visibleAccounts.length ? <section className="account-grid">{visibleAccounts.map((item,index)=>{
      const count=transactions.filter((row)=>row.accountId===item.id).length,scheduleCount=schedules.filter((row)=>row.accountId===item.id).length,balance=accountBalance(item,transactions),pending=accountPendingAmount(item,transactions),invested=item.isInvestment?investmentActivity(item.id,transactions).netInvested:0;
      return <article className="panel account-card" key={item.id}>
        <div className="account-icon"><CreditCard/></div>
        <div><span>{accountTypes[item.type]||accountTypes.other}{item.isInvestment?` · ${investmentTypes[item.investmentType]||investmentTypes.other}`:""}</span><h2>{item.name}</h2><strong><PrivateValue>{money(balance)}</PrivateValue></strong>{item.isInvestment&&<small className="account-invested" title="Capitale netto storico calcolato da acquisti meno vendite; non rappresenta il valore di mercato attuale.">Capitale netto investito (storico) <PrivateValue>{money(invested)}</PrivateValue></small>}{pending!==0&&<small className="account-pending">Da contabilizzare <PrivateValue>{money(pending)}</PrivateValue> · saldo previsto <PrivateValue>{money(balance+pending)}</PrivateValue></small>}<small>{count} movimenti · {scheduleCount} pianificazioni · saldo iniziale <PrivateValue>{money(item.initialBalance)}</PrivateValue></small></div>
        <div className="row-actions">
          {!showArchived&&<><button type="button" title="Sposta conto su" aria-label={`Sposta ${item.name} su`} disabled={reordering||index===0} onClick={()=>onMove(item.id,-1)}><MoveUp size={17}/></button><button type="button" title="Sposta conto giù" aria-label={`Sposta ${item.name} giù`} disabled={reordering||index===accounts.length-1} onClick={()=>onMove(item.id,1)}><MoveDown size={17}/></button></>}
          <button type="button" title="Modifica" aria-label={`Modifica ${item.name}`} onClick={()=>onEdit(item)}><Pencil size={17}/></button>
          {showArchived
            ? <button type="button" title="Riattiva conto" aria-label={`Riattiva ${item.name}`} onClick={()=>onRestore(item)}><ArchiveRestore size={17}/></button>
            : <button type="button" title="Disabilita conto" aria-label={`Disabilita ${item.name}`} onClick={()=>onArchive(item)}><Archive size={17}/></button>}
        </div>
      </article>;
    })}</section> : <Empty>{showArchived ? "Non ci sono conti chiusi." : archivedAccounts.length ? "Non ci sono conti attivi. Riattiva un conto chiuso o creane uno nuovo." : "Crea il primo conto o importalo dal CSV Wallet."}</Empty>}
  </>;
}

function DataAndBackup({ uid: userId, accounts, transactions, imports, schedules, notify, onUpdateBlockChange }) {
  const walletInput=useRef(null), tradeInput=useRef(null), [pending,setPending]=useState(null), [busy,setBusy]=useState(false), [error,setError]=useState(""), [errorSource,setErrorSource]=useState("");
  const activeAccounts=accounts.filter((item)=>!item.archivedAt);
  const tradeAccountDefault=activeAccounts.find((item)=>String(item.name||"").toLocaleLowerCase("it").replace(/[^a-z0-9]/g,"")==="traderepublic")?.id||"__new__";
  const [tradeAccountId,setTradeAccountId]=useState(tradeAccountDefault);
  useEffect(()=>{onUpdateBlockChange(Boolean(pending||busy));return()=>onUpdateBlockChange(false);},[pending,busy,onUpdateBlockChange]);
  async function choose(event,source){const file=event.target.files?.[0];event.target.value="";if(!file)return;const issue=csvFileError(file);if(issue){setError(issue);setErrorSource(source);return;}try{setError("");setErrorSource("");const target=activeAccounts.find((item)=>item.id===tradeAccountId);const parsed=source==="trade-republic"?parseTradeRepublicCsv(await file.text(),target?.name||"Trade Republic"):parseWalletCsv(await file.text());const ids=new Set(transactions.map((item)=>item.id));setPending({file,source,parsed,target,duplicates:parsed.transactions.filter((item)=>ids.has(item.sourceId)).length});}catch(reason){setError(reason.message||"Impossibile leggere il CSV.");setErrorSource(source);}}
  async function confirm(){setBusy(true);setError("");try{const result=await importWallet(userId,pending.file.name,pending.parsed,accounts,new Set(transactions.map((item)=>item.id)));notify(`Importati ${result.imported} movimenti e ${result.accounts} conti. ${result.duplicates} duplicati ignorati.`);setPending(null);}catch(reason){setError(reason.message||"Importazione non riuscita.");}finally{setBusy(false);}}
  function download(){const data={version:1,exportedAt:new Date().toISOString(),accounts,transactions,imports,schedules};const clean=JSON.parse(JSON.stringify(data,(key,value)=>["ownerUid"].includes(key)?undefined:value));const blob=new Blob([`${JSON.stringify(clean,null,2)}\n`],{type:"application/json"});const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=`finanze-personali-backup-${today()}.json`;link.click();URL.revokeObjectURL(url);}
  return <><header className="page-heading"><div><p className="eyebrow">GESTIONE ARCHIVIO</p><h1>Dati e backup</h1><p>Importa i movimenti da Wallet o Trade Republic e conserva una copia del tuo archivio.</p></div></header><div className="data-section-heading"><div><p className="eyebrow">IMPORTAZIONE CSV</p><h2>Scegli la provenienza</h2><p>Controlla il contenuto prima di scrivere nel tuo archivio.</p></div></div><section className="import-layout"><article className="panel drop-card"><div className="upload-icon"><Upload/></div><h2>Wallet by BudgetBakers</h2><p>CSV con separatore punto e virgola, massimo 10 MB. I conti mancanti vengono creati automaticamente.</p><button className="primary" onClick={()=>walletInput.current?.click()}><FileUp size={18}/>Scegli CSV Wallet</button><input ref={walletInput} hidden type="file" accept=".csv,text/csv" onChange={(event)=>choose(event,"wallet")}/>{error&&errorSource==="wallet"&&<div className="notice error" role="alert">{error}</div>}</article><article className="panel drop-card"><div className="upload-icon trade"><TrendingUp/></div><h2>Trade Republic</h2><p>Ricostruisce la liquidità da versamenti, operazioni, commissioni, imposte e rendimenti realizzati.</p><label className="import-account">Conto di destinazione<select value={tradeAccountId} onChange={(event)=>setTradeAccountId(event.target.value)}><option value="__new__">Crea “Trade Republic” da 0 €</option>{activeAccounts.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="primary" onClick={()=>tradeInput.current?.click()}><FileUp size={18}/>Scegli CSV Trade</button><input ref={tradeInput} hidden type="file" accept=".csv,text/csv" onChange={(event)=>choose(event,"trade-republic")}/>{error&&errorSource==="trade-republic"&&<div className="notice error" role="alert">{error}</div>}</article></section><section className="panel import-history"><header><div><h2>Importazioni</h2><p>Storico delle operazioni completate</p></div></header>{imports.length?<ul>{[...imports].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map((item)=><li key={item.id}><FileUp/><span><strong>{item.fileName}</strong><small>{item.source==="trade-republic-csv"?"Trade Republic":"Wallet"} · {item.newCount} nuovi · {item.duplicateCount} duplicati</small></span></li>)}</ul>:<Empty>Nessuna importazione effettuata.</Empty>}</section><div className="data-section-heading"><div><p className="eyebrow">SICUREZZA DEI DATI</p><h2>Backup</h2><p>Scarica una copia completa e leggibile del tuo archivio.</p></div></div><section className="backup-grid"><article className="panel backup-card"><Database/><div><h2>Archivio corrente</h2><p>{accounts.length} conti, {transactions.length} movimenti, {schedules.length} pianificazioni e {imports.length} importazioni registrate.</p></div></article><article className="panel backup-card"><Download/><div><h2>Backup JSON</h2><p>Esporta i dati senza modificare l’archivio online.</p><button className="primary" onClick={download}><Download size={18}/>Scarica backup</button></div></article></section>{pending&&<Modal title="Anteprima importazione" onClose={()=>!busy&&setPending(null)}><div className="preview-grid"><div><strong>{pending.parsed.transactions.length}</strong><span>Movimenti</span></div><div><strong><PrivateValue>{pending.source==="trade-republic"?money(pending.parsed.balance):pending.parsed.accounts.length}</PrivateValue></strong><span>{pending.source==="trade-republic"?"Saldo ricostruito":"Conti"}</span></div><div><strong><PrivateValue>{pending.source==="trade-republic"?money(pending.parsed.investment.netInvested):pending.parsed.categories.length}</PrivateValue></strong><span>{pending.source==="trade-republic"?"Capitale investito":"Categorie"}</span></div><div><strong>{pending.duplicates}</strong><span>Già presenti</span></div></div><p className="muted">Saranno aggiunti soltanto i movimenti non ancora presenti. I dati esistenti non verranno modificati.</p>{pending.source==="trade-republic"&&<p className="muted">Acquisti e vendite saranno movimenti patrimoniali, non entrate o spese. Il capitale storico sarà calcolato automaticamente dagli importi netti di acquisti e vendite.</p>}{pending.target&&Number(pending.target.initialBalance)!==0&&<div className="notice warning">Il conto selezionato ha un saldo iniziale diverso da zero: verrà sommato ai movimenti importati.</div>}{error&&<div className="notice error">{error}</div>}<div className="modal-actions"><button className="ghost" disabled={busy} onClick={()=>setPending(null)}>Annulla</button><button className="primary" disabled={busy} onClick={confirm}>{busy?"Importazione…":"Importa archivio"}</button></div></Modal>}</>;
}

function Modal({title,onClose,children,wide=false}) {
  const dialogRef=useRef(null), onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  useEffect(()=>{
    const dialog=dialogRef.current, previousFocus=document.activeElement;
    const appShell=dialog.closest(".app-shell");
    const backgroundElements=appShell ? Array.from(appShell.children).filter((element)=>!element.contains(dialog)) : [];
    const previousBackgroundStates=backgroundElements.map((element)=>({
      element,
      inert:element.hasAttribute("inert"),
      ariaHidden:element.hasAttribute("aria-hidden")
    }));
    backgroundElements.forEach((element)=>{
      element.setAttribute("inert","");
      element.setAttribute("aria-hidden","true");
    });
    const focusableSelector='button:not([disabled]),input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
    const focusable=()=>Array.from(dialog.querySelectorAll(focusableSelector)).filter((element)=>!element.closest("[hidden]"));
    (dialog.querySelector("[autofocus]")||focusable()[0]||dialog).focus();
    function handleKeyDown(event){
      if(event.key==="Escape"){onCloseRef.current();return;}
      if(event.key!=="Tab")return;
      const elements=focusable();
      if(!elements.length){event.preventDefault();dialog.focus();return;}
      const first=elements[0],last=elements[elements.length-1];
      if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
    }
    document.addEventListener("keydown",handleKeyDown);
    return()=>{
      document.removeEventListener("keydown",handleKeyDown);
      previousBackgroundStates.forEach(({element,inert,ariaHidden})=>{
        if(!inert)element.removeAttribute("inert");
        if(!ariaHidden)element.removeAttribute("aria-hidden");
      });
      if(previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus();
    };
  },[]);
  return <div className="modal-backdrop" onMouseDown={(event)=>event.target===event.currentTarget&&onClose()}><section ref={dialogRef} className={`modal${wide?" modal-wide":""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1}><header><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Chiudi"><X/></button></header>{children}</section></div>;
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

const browserNotificationPermission = () => typeof Notification === "undefined" ? "unsupported" : Notification.permission;

export default function App() {
  const [user,setUser]=useState(undefined),[accounts,setAccounts]=useState([]),[transactions,setTransactions]=useState([]),[imports,setImports]=useState([]),[schedules,setSchedules]=useState([]),[schedulesLoaded,setSchedulesLoaded]=useState(false),[view,setView]=useState("dashboard"),[menu,setMenu]=useState(false),[theme,setTheme]=useState(()=>localStorage.getItem("finance-theme")||"dark"),[modal,setModal]=useState(null),[toast,setToast]=useState(""),[notificationPermission,setNotificationPermission]=useState(browserNotificationPermission);
  const [valuesHidden,setValuesHidden]=useState(()=>localStorage.getItem("finance-values-hidden")==="true");
  const [accountsOrdering,setAccountsOrdering]=useState(false);
  const [pwaUpdateBlocked,setPwaUpdateBlocked]=useState(false);
  const menuRef=useRef(null);
  const orderedAccounts=useMemo(()=>sortAccountsByImportance(accounts),[accounts]);
  const activeAccounts=orderedAccounts.filter((account)=>!account.archivedAt);
  const archivedAccounts=orderedAccounts.filter((account)=>Boolean(account.archivedAt));
  const activeAccountIds=new Set(activeAccounts.map((account)=>account.id));
  const activeSchedules=schedules.filter((schedule)=>activeAccountIds.has(schedule.accountId));
  const scheduledDue=useMemo(()=>duePaymentCount(activeSchedules,today()),[activeSchedules]);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("finance-theme",theme);},[theme]);
  useEffect(()=>{localStorage.setItem("finance-values-hidden",String(valuesHidden));},[valuesHidden]);
  useEffect(()=>{if(!firebaseConfigured){setUser(null);return;}return observeSession((next)=>{setUser(next);setSchedulesLoaded(false);if(!next){setAccounts([]);setTransactions([]);setImports([]);setSchedules([]);setModal(null);}});},[]);
  useEffect(()=>{if(!user)return;const unsub=observeFinance(user.uid,setAccounts,setTransactions,setImports,(rows)=>{setSchedules(rows);setSchedulesLoaded(true);},()=>setToast("Sincronizzazione non riuscita."));return()=>unsub.forEach((fn)=>fn());},[user]);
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
  useEffect(()=>{if(!user||!schedulesLoaded||scheduledDue===0||notificationPermission!=="granted")return;const key=`finance-schedule-notification-${user.uid}-${today()}`;if(localStorage.getItem(key))return;const show=async()=>{const options={body:`${scheduledDue} ${scheduledDue===1?"scadenza richiede":"scadenze richiedono"} la tua attenzione.`,icon:"/icon.svg",lang:"it-IT",tag:`finance-schedules-${today()}`};if(import.meta.env.PROD&&"serviceWorker" in navigator){const registration=await navigator.serviceWorker.ready;await registration.showNotification("Pianificazioni in scadenza",options);}else new Notification("Pianificazioni in scadenza",options);localStorage.setItem(key,"shown");};show().catch(()=>{});},[user,schedulesLoaded,scheduledDue,notificationPermission]);
  if(user===undefined)return <><div className="loading">Caricamento…</div><PwaUpdatePrompt/></>;
  if(!user)return <><Login/><PwaUpdatePrompt/></>;
  async function accountSave(item){try{const account={...item,id:item.id||uid("account")};if(!Number.isSafeInteger(account.sortOrder)&&orderedAccounts.every((row)=>Number.isSafeInteger(row.sortOrder)))account.sortOrder=orderedAccounts.length;await saveAccount(user.uid,account);setModal(null);setToast("Conto salvato.");}catch{setToast("Impossibile salvare il conto.");}}
  async function moveAccount(accountId,offset){if(accountsOrdering)return;const from=activeAccounts.findIndex((item)=>item.id===accountId),to=from+offset;if(from<0||to<0||to>=activeAccounts.length)return;const reorderedActive=[...activeAccounts];[reorderedActive[from],reorderedActive[to]]=[reorderedActive[to],reorderedActive[from]];let activeIndex=0;const reorderedAccounts=orderedAccounts.map((item)=>item.archivedAt?item:reorderedActive[activeIndex++]);setAccountsOrdering(true);try{await saveAccountOrder(user.uid,reorderedAccounts);setToast("Ordine dei conti aggiornato.");}catch{setToast("Impossibile salvare l’ordine dei conti.");}finally{setAccountsOrdering(false);}}
  async function archiveAccount(item){try{await setAccountArchived(user.uid,item.id,today());setModal(null);setToast("Conto disabilitato.");}catch{setToast("Impossibile disabilitare il conto.");}}
  async function restoreAccount(item){try{await setAccountArchived(user.uid,item.id,null);setToast("Conto riattivato.");}catch{setToast("Impossibile riattivare il conto.");}}
  function openNewTransaction(){if(!activeAccounts.length){setToast("Riattiva un conto per registrare nuovi movimenti.");return;}setModal({type:"transaction"});}
  function openNewSchedule(){if(!activeAccounts.length){setToast("Riattiva un conto per creare nuove pianificazioni.");return;}setModal({type:"schedule"});}
  const plansModal = (account) => account ? {type:"investmentPlans",account} : null;
  function closeModal(){setModal(plansModal(modal?.returnToPlans));}
  const transactionFormAccounts=modal?.type==="transaction"&&modal.item?.accountId
    ? orderedAccounts.filter((account)=>!account.archivedAt||account.id===modal.item.accountId)
    : activeAccounts;
  async function transactionSave(item){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(account?.archivedAt&&(!modal?.item?.id||modal?.duplicate)){setToast("Riattiva il conto per creare nuovi movimenti.");return;}try{const transaction={...item,id:item.id||uid("transaction")};if(modal?.schedule){await saveScheduledTransaction(user.uid,transaction,modal.schedule.item,modal.schedule.dueDate);setToast(`Movimento registrato e scadenza del ${dateLabel(modal.schedule.dueDate)} completata.`);}else{await saveTransaction(user.uid,transaction);setToast("Movimento salvato.");}setModal(plansModal(modal?.returnToPlans));}catch{setToast("Impossibile salvare il movimento.");}}
  const transferPair=(item)=>item?.transferId?transactions.filter((row)=>row.transferId===item.transferId):[item].filter(Boolean);
  function openTransfer(item=null,duplicate=false){if(activeAccounts.length<2){setToast("Riattiva almeno due conti per spostare fondi.");return;}const pair=transferPair(item),outgoing=pair.find((row)=>row.transferSide==="outgoing"),incoming=pair.find((row)=>row.transferSide==="incoming");if(pair.some((row)=>orderedAccounts.some((account)=>account.id===row.accountId&&account.archivedAt))){setToast("Riattiva i conti coinvolti per modificare o ripetere lo spostamento.");return;}setModal({type:"transfer",duplicate,pair:duplicate?[]:pair,initial:{transferId:duplicate?"":item?.transferId||"",sourceAccountId:outgoing?.accountId||activeAccounts[0]?.id||"",destinationAccountId:incoming?.accountId||activeAccounts.find((row)=>row.id!==(outgoing?.accountId||activeAccounts[0]?.id))?.id||"",date:duplicate?today():outgoing?.date||today(),amount:Math.abs(Number(outgoing?.amount)||0),paymentType:outgoing?.paymentType||"",isPosted:outgoing?.isPosted!==false,note:outgoing?.note||""}});}
  function editTransaction(item,duplicate=false){if(item.transferId){openTransfer(item,duplicate);return;}if(isInvestmentTransaction(item)){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(!account){setToast("Il conto di investimento non è più disponibile.");return;}editInvestmentTransaction(account,item,duplicate);return;}const account=orderedAccounts.find((row)=>row.id===item.accountId);if(duplicate&&account?.archivedAt){setToast("Riattiva il conto per duplicare il movimento.");return;}setModal({type:"transaction",item:duplicate?duplicateTransaction(item):item,duplicate});}
  async function transferSave(item){try{const transferId=item.transferId||uid("transfer");const pair=createAccountTransfer(activeAccounts,{...item,transferId},modal?.pair||[]);await saveAccountTransfer(user.uid,pair);setModal(null);setToast("Fondi spostati.");}catch(reason){setToast(reason.message||"Impossibile spostare i fondi.");}}
  async function deleteTransaction(item){try{const pair=transferPair(item);await removeTransactions(user.uid,pair.map((row)=>row.id));setModal(null);setToast(pair.length>1?"Spostamento eliminato.":"Movimento eliminato.");}catch{setToast("Impossibile eliminare il movimento.");}}
  async function scheduleSave(item){try{await saveSchedule(user.uid,{...item,id:item.id||uid("schedule")});setModal(plansModal(modal?.returnToPlans));setToast("Pianificazione salvata.");}catch{setToast("Impossibile salvare la pianificazione.");}}
  async function completeSchedule(item,dueDate){try{await saveSchedule(user.uid,{...item,completedThrough:dueDate});setModal(null);setToast(`Scadenza del ${dateLabel(dueDate)} completata senza creare un movimento.`);}catch{setToast("Impossibile completare la scadenza.");}}
  function recordSchedule(item,dueDate,returnToPlans=null){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(!account){setToast("Il conto della pianificazione non è più disponibile.");return;}if(account.archivedAt){setToast("Riattiva il conto per registrare la scadenza.");return;}if(item.scheduleType==="investment"){setModal({type:"investmentTransaction",account,schedule:{item,dueDate},initial:{type:"buy",date:dueDate,amount:Math.abs(Number(item.amount)||0),product:item.product,note:item.note},returnToPlans});return;}setModal({type:"transaction",schedule:{item,dueDate},item:scheduledTransactionDraft(item,dueDate)});}
  function editSchedule(item,returnToPlans=null){const account=orderedAccounts.find((row)=>row.id===item.accountId);if(account?.archivedAt){setToast("Riattiva il conto per modificare la pianificazione.");return;}if(item.scheduleType==="investment"){if(!account){setToast("Il conto di investimento non è più disponibile.");return;}setModal({type:"investmentSchedule",account,item,returnToPlans});return;}setModal({type:"schedule",item});}
  function editInvestmentTransaction(account,item,duplicate=false){if(account.archivedAt&&(duplicate||!item)){setToast("Riattiva il conto per creare nuove operazioni.");return;}setModal({type:"investmentTransaction",account,item:duplicate?null:item,duplicate,initial:investmentTransactionDraft(item,{duplicate})});}
  async function enableNotifications(){if(typeof Notification==="undefined"){setNotificationPermission("unsupported");return;}const permission=await Notification.requestPermission();setNotificationPermission(permission);if(permission==="granted")setToast("Notifiche di scadenza attivate.");}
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
            ? <><PaymentSchedules accounts={orderedAccounts} activeAccounts={activeAccounts} transactions={transactions} schedules={activeSchedules} valuesHidden={valuesHidden} notificationPermission={notificationPermission} onEnableNotifications={enableNotifications} onNew={openNewSchedule} onEdit={editSchedule} onDelete={(item)=>setModal({type:"confirmSchedule",item})} onComplete={(item,dueDate)=>setModal({type:"confirmScheduleCompletion",item,dueDate})} onRecord={recordSchedule}/>{modal?.type==="confirmScheduleCompletion"&&<Modal title="Segnare la scadenza come eseguita?" onClose={()=>setModal(null)}><p>La scadenza di <strong>{modal.item.name}</strong> del {dateLabel(modal.dueDate)} verrà completata senza creare alcun movimento.</p><div className="modal-actions"><button className="ghost" onClick={()=>setModal(null)}>Annulla</button><button className="primary" onClick={()=>completeSchedule(modal.item,modal.dueDate)}>Segna eseguito</button></div></Modal>}</>
            : <DataAndBackup uid={user.uid} accounts={orderedAccounts} transactions={transactions} imports={imports} schedules={schedules} notify={setToast} onUpdateBlockChange={setPwaUpdateBlocked}/>;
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
      {modal?.type==="confirmSchedule"&&<Modal title="Eliminare la pianificazione?" onClose={closeModal}><p>Le scadenze future e il relativo stato di completamento verranno eliminati.</p><div className="modal-actions"><button className="ghost" onClick={closeModal}>Annulla</button><button className="danger" onClick={async()=>{const returnToPlans=modal.returnToPlans;await removeSchedule(user.uid,modal.item.id);setModal(plansModal(returnToPlans));setToast("Pianificazione eliminata.");}}>Elimina</button></div></Modal>}
      {toast&&<div className="toast" role="status">{toast}</div>}
      <PwaUpdatePrompt blocked={Boolean(modal)||pwaUpdateBlocked}/>
    </div>
  </PrivacyContext.Provider>;
}
