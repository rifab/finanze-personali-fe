import { useContext, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, ChevronDown, ChevronLeft, ChevronRight, Copy, Pencil, ReceiptText, Search, Trash2 } from "lucide-react";
import CashFlowChart from "./CashFlowChart.jsx";
import { IncomeExpensePieChart } from "./Dashboard.jsx";
import { CategoryExpenseTrendChart } from "./TrendCharts.jsx";
import { ArchiveSyncPlaceholder, Empty, PrivacyContext, PrivateValue } from "./Ui.jsx";
import { categoryExpensePeriods, compareTransactionsByRecency, dateLabel, filterTransactionsByPeriod, filterTransactionsByPostingStatus, isInvestmentTransaction, money, paymentTypeLabel, today } from "./model.js";

export function TransactionTable({ items, accounts, actions }) {
  const names = new Map(accounts.map((item) => [item.id, item.name]));
  const archivedAccountIds = new Set(accounts.filter((item) => item.archivedAt).map((item) => item.id));
  return <div className="movement-table" role="table" aria-label="Movimenti">
    <div role="rowgroup">
      <div className="movement-table-head" role="row">
        <span role="columnheader">Data</span><span role="columnheader">Tipo</span><span role="columnheader">Descrizione</span><span role="columnheader">Importo</span><span role="columnheader">Azioni</span>
      </div>
      {items.map((item) => <div className="movement-table-row" role="row" key={item.id}>
        <time role="cell" dateTime={item.date}>{dateLabel(item.date)}</time>
        <span role="cell" className={`movement-type ${item.kind}`}>{item.kind === "income" ? "Entrata" : "Uscita"}</span>
        <span role="cell" className="movement-table-description">
          <strong>{item.payee || item.category}</strong>
          <small className="movement-metadata">
            <span><b>Categoria:</b> {item.category}</span><span><b>Conto:</b> {names.get(item.accountId) || "Conto rimosso"}</span>
            {item.paymentType && <span><b>Pagamento:</b> {paymentTypeLabel(item.paymentType)}</span>}
            {item.isTransfer && <span><b>Operazione:</b> Trasferimento</span>}
            {item.isPosted === false && <span><b>Stato:</b> Da contabilizzare</span>}
          </small>
          {item.note && <small className="movement-note">{item.note}</small>}
        </span>
        <strong role="cell" className={item.kind}><PrivateValue>{money(item.amount)}</PrivateValue></strong>
        <span role="cell" className="movement-table-actions">
          <button type="button" className="icon-button" title="Modifica" aria-label="Modifica movimento" onClick={() => actions.edit(item)}><Pencil size={17}/></button>
          {!archivedAccountIds.has(item.accountId) && <button type="button" className="icon-button" title="Duplica" aria-label="Duplica movimento" onClick={() => actions.duplicate(item)}><Copy size={17}/></button>}
          <button type="button" className="icon-button" title="Elimina" aria-label="Elimina movimento" onClick={() => actions.remove(item)}><Trash2 size={17}/></button>
        </span>
      </div>)}
    </div>
  </div>;
}

export default function Transactions({ accounts, transactions, historyComplete = true, openNew, openTransfer, onEdit, onRemove }) {
  const [query, setQuery] = useState(""), [account, setAccount] = useState("all"), [kind, setKind] = useState("all"), [postingStatus, setPostingStatus] = useState("all"), [scope, setScope] = useState("ordinary"), [periodMode, setPeriodMode] = useState("month"), [month, setMonth] = useState(""), [dateFrom, setDateFrom] = useState(""), [dateTo, setDateTo] = useState("");
  const [pageSize, setPageSize] = useState(10), [page, setPage] = useState(1);
  const valuesHidden = useContext(PrivacyContext);
  const syncNativeDateValue = (setter) => (event) => setter(event.currentTarget.value);
  const filteredTransactions = useMemo(() => filterTransactionsByPostingStatus(transactions, postingStatus)
    .filter((item) => (account === "all" || item.accountId === account) && (kind === "all" || item.kind === kind) && (scope === "all" || (scope === "investment") === isInvestmentTransaction(item)) && (!query || `${item.category} ${item.note} ${item.payee}`.toLocaleLowerCase("it").includes(query.toLocaleLowerCase("it")))), [transactions, account, kind, postingStatus, scope, query]);
  const rows = useMemo(() => filterTransactionsByPeriod(filteredTransactions, periodMode === "month" ? { month } : { from: dateFrom, to: dateTo }).sort(compareTransactionsByRecency), [filteredTransactions, periodMode, month, dateFrom, dateTo]);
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
  const activeAccounts = accounts.filter((item) => !item.archivedAt);
  return <>
    <header className="page-heading"><div><p className="eyebrow">ARCHIVIO</p><h1>Movimenti</h1><p>Entrate, uscite e trasferimenti di tutti i conti.</p></div><div className="page-heading-actions"><button className="ghost" disabled={activeAccounts.length < 2} onClick={openTransfer}><ArrowRightLeft size={18}/>Sposta fondi</button><button className="primary" disabled={!activeAccounts.length} onClick={openNew}><ReceiptText size={18}/>Nuovo movimento</button></div></header>
    <div className="toolbar">
      <label className="search" aria-label="Cerca movimenti"><Search size={17}/><input aria-label="Cerca descrizione o categoria" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cerca descrizione, categoria…"/></label>
      <label>Conto<select value={account} onChange={(event) => setAccount(event.target.value)}><option value="all">Tutti</option>{accounts.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown/></label>
      <label>Tipo<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Tutti</option><option value="expense">Uscite</option><option value="income">Entrate</option></select><ChevronDown/></label>
      <label>Contabilizzazione<select value={postingStatus} onChange={(event) => setPostingStatus(event.target.value)}><option value="all">Tutti</option><option value="posted">Contabilizzati</option><option value="pending">Da contabilizzare</option></select><ChevronDown/></label>
      <label>Ambito<select value={scope} onChange={(event) => setScope(event.target.value)}><option value="all">Tutti</option><option value="ordinary">Classici</option><option value="investment">Investimenti</option></select><ChevronDown/></label>
      <label>Periodo<select value={periodMode} onChange={(event) => setPeriodMode(event.target.value)}><option value="month">Mese</option><option value="range">Intervallo date</option></select><ChevronDown/></label>
      {periodMode === "month" ? <div className="month-filter"><label>Mese<input type="month" value={month} onInput={syncNativeDateValue(setMonth)} onChange={syncNativeDateValue(setMonth)}/></label><button type="button" className="ghost" onClick={() => setMonth("")} disabled={!month}>Ripristina</button></div> : <><label className="date-filter">Dal<input type="date" value={dateFrom} onInput={syncNativeDateValue(setDateFrom)} onChange={syncNativeDateValue(setDateFrom)}/></label><label className="date-filter">Al<input type="date" value={dateTo} onInput={syncNativeDateValue(setDateTo)} onChange={syncNativeDateValue(setDateTo)}/></label></>}
    </div>
    <section className="panel movement-history"><header><div><h3>Movimenti</h3><span>{historyComplete ? <>{rows.length} risultati · Saldo movimenti <PrivateValue>{money(rows.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</PrivateValue></> : "Risultati recenti · storico in sincronizzazione"}</span></div><label>Elementi per pagina<div><select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{[10, 15, 25].map((size) => <option key={size} value={size}>{size}</option>)}</select><ChevronDown size={15}/></div></label></header>{rows.length ? <><TransactionTable items={visibleRows} accounts={accounts} actions={{ edit: onEdit, duplicate: (item) => onEdit(item, true), remove: onRemove }}/>{historyComplete && <footer className="movement-pagination"><span>Pagina {currentPage} di {pageCount}</span><div><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Pagina precedente"><ChevronLeft size={18}/></button><button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="Pagina successiva"><ChevronRight size={18}/></button></div></footer>}</> : <Empty>Nessun movimento recente corrisponde ai filtri.</Empty>}</section>
    {historyComplete ? <><section className="panel movement-pie-card"><header><div><h2>Entrate e uscite</h2><p>Periodo e filtri selezionati{scope === "investment" ? "" : " · trasferimenti esclusi"}</p></div></header><IncomeExpensePieChart income={pieTotals.income} expenses={pieTotals.expenses} emptyMessage="Nessuna entrata o uscita corrisponde ai filtri."/></section><CashFlowChart transactions={filteredTransactions} referenceMonth={chartReferenceMonth} valuesHidden={valuesHidden} includeTransfers={scope === "investment"}/><CategoryExpenseTrendChart data={categoryTrend} valuesHidden={valuesHidden} includeTransfers={scope === "investment"}/></> : <section className="panel"><ArchiveSyncPlaceholder>Completamento di saldi, risultati e grafici in corso…</ArchiveSyncPlaceholder></section>}
  </>;
}
