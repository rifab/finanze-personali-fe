import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { accountTypes, createInvestmentTransaction, investmentTypes, paymentTypeLabel, paymentTypeLabels, today } from "./model.js";

export function AccountForm({ initial, onSave, onClose }) {
  const [pendingSave, setPendingSave] = useState(null);
  const [form, setForm] = useState(() => ({ name: initial?.name || "", type: initial?.type || "current", currency: "EUR", initialBalance: initial?.initialBalance ?? 0, isInvestment: Boolean(initial?.isInvestment), investmentType: initial?.investmentType || "brokerage" }));
  const change = (key) => (event) => { setPendingSave(null); setForm({ ...form, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value }); };
  function submit(event) {
    event.preventDefault();
    const account = { ...initial, ...form, initialBalance: Number(form.initialBalance), isInvestment: Boolean(form.isInvestment), investmentType: form.isInvestment ? form.investmentType : "", investmentValue: form.isInvestment ? Number(initial?.investmentValue || 0) : 0, investmentValueDate: form.isInvestment ? (initial?.investmentValueDate || today()) : "" };
    const balanceChanged = Boolean(initial) && Number(initial.initialBalance || 0) !== account.initialBalance;
    const investmentDisabled = Boolean(initial?.isInvestment) && !account.isInvestment;
    if (balanceChanged || investmentDisabled) { setPendingSave({ account, balanceChanged, investmentDisabled }); return; }
    onSave(account);
  }
  return <form onSubmit={submit}>
    <label>Nome<input autoFocus value={form.name} onChange={change("name")} maxLength="200" required/></label>
    <label>Tipo<select value={form.type} onChange={change("type")}>{Object.entries(accountTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Saldo iniziale<div className="currency-input"><span aria-hidden="true">€</span><input type="number" step="0.01" value={form.initialBalance} onChange={change("initialBalance")} aria-label="Saldo iniziale in euro" required/></div></label>
    <label className="checkbox investment-toggle"><input type="checkbox" checked={form.isInvestment} onChange={change("isInvestment")}/><span><strong>Contiene anche investimenti</strong><small>Acquisti e vendite formeranno automaticamente lo storico investito.</small></span></label>
    {form.isInvestment && <div className="form-grid investment-fields"><label>Categoria investimento<select value={form.investmentType} onChange={change("investmentType")}>{Object.entries(investmentTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>}
    {pendingSave && <div className="notice warning" role="alert"><strong>Conferma le modifiche al conto.</strong>{pendingSave.balanceChanged && <p>Il nuovo saldo iniziale cambierà i saldi attuali e storici calcolati per questo conto.</p>}{pendingSave.investmentDisabled && <p>Il conto non sarà più mostrato nella pagina Investimenti. Le operazioni e i PAC esistenti non verranno eliminati.</p>}</div>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={pendingSave ? () => setPendingSave(null) : onClose}>{pendingSave ? "Torna alle modifiche" : "Annulla"}</button>{pendingSave ? <button type="button" className="primary" onClick={() => onSave(pendingSave.account)}>Conferma e salva</button> : <button className="primary">Salva conto</button>}</div>
  </form>;
}

export function TransactionForm({ accounts, transactions, initial, onSave, onClose }) {
  const [form, setForm] = useState(() => ({ accountId: initial?.accountId || accounts[0]?.id || "", date: initial?.date || today(), kind: initial?.kind || "expense", amount: Math.abs(initial?.amount || 0), category: initial?.category || "", note: initial?.note || "", payee: initial?.payee || "", paymentType: initial?.paymentType || "", isPosted: initial?.isPosted !== false }));
  const categories = useMemo(() => [...new Set(transactions.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "it")), [transactions]);
  const change = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  return <form onSubmit={(event) => { event.preventDefault(); const absolute = Math.abs(Number(form.amount)); onSave({ ...initial, ...form, amount: form.kind === "expense" ? -absolute : absolute, currency: "EUR", labels: initial?.labels || [], isTransfer: Boolean(initial?.isTransfer), isPosted: Boolean(form.isPosted), paymentType: form.paymentType, source: initial?.source || "manual", sourceId: initial?.sourceId || "" }); }}>
    <div className="form-grid">
      <label>Conto<select value={form.accountId} onChange={change("accountId")} required>{accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Data<input type="date" value={form.date} onChange={change("date")} required/></label>
      <label>Tipo<div className="movement-kind-toggle" role="group" aria-label="Tipo di movimento"><button type="button" className={`income${form.kind === "income" ? " selected" : ""}`} aria-label="Entrata" aria-pressed={form.kind === "income"} title="Entrata" onClick={() => setForm({ ...form, kind: "income" })}><ArrowUpCircle size={25}/></button><button type="button" className={`expense${form.kind === "expense" ? " selected" : ""}`} aria-label="Uscita" aria-pressed={form.kind === "expense"} title="Uscita" onClick={() => setForm({ ...form, kind: "expense" })}><ArrowDownCircle size={25}/></button></div></label>
      <label>Pagamento<select value={form.paymentType} onChange={change("paymentType")}><option value="">Non specificato</option>{form.paymentType && !paymentTypeLabels[form.paymentType] && <option value={form.paymentType}>{paymentTypeLabel(form.paymentType)}</option>}{Object.entries(paymentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Importo<div className="currency-input"><span aria-hidden="true">€</span><input type="number" min="0" step="0.01" value={form.amount} onChange={change("amount")} aria-label="Importo in euro" required/></div></label>
      <label>Categoria<input list="transaction-categories" value={form.category} onChange={change("category")} maxLength="200" required/><datalist id="transaction-categories">{categories.map((category) => <option key={category} value={category}/>)}</datalist></label>
      <label>Beneficiario<input value={form.payee} onChange={change("payee")} maxLength="500"/></label>
      <label className="checkbox accounting-toggle"><input type="checkbox" checked={!form.isPosted} onChange={(event) => setForm({ ...form, isPosted: !event.target.checked })}/>Da contabilizzare</label>
    </div>
    {!form.isPosted && <p className="notice warning">Il movimento resterà separato dal saldo contabilizzato del conto fino alla conferma.</p>}
    <label>Note<textarea value={form.note} onChange={change("note")} maxLength="5000" rows="3"/></label>
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Annulla</button><button className="primary">Salva movimento</button></div>
  </form>;
}

export function TransferForm({ accounts, initial, onSave, onClose }) {
  const defaultSource = initial?.sourceAccountId || accounts[0]?.id || "";
  const [form, setForm] = useState(() => ({ sourceAccountId: defaultSource, destinationAccountId: initial?.destinationAccountId || accounts.find((item) => item.id !== defaultSource)?.id || "", date: initial?.date || today(), amount: initial?.amount ?? "", paymentType: initial?.paymentType || "", isPosted: initial?.isPosted !== false, note: initial?.note || "" }));
  const [error, setError] = useState("");
  const change = (key) => (event) => { setError(""); setForm({ ...form, [key]: event.target.value }); };
  return <form onSubmit={(event) => { event.preventDefault(); if (form.sourceAccountId === form.destinationAccountId) { setError("Il conto di origine e quello di destinazione devono essere diversi."); return; } if (Number(form.amount) <= 0) { setError("Inserisci un importo maggiore di zero."); return; } onSave({ ...initial, ...form, amount: Number(form.amount) }); }}>
    <p className="muted">Verranno creati due movimenti collegati e salvati insieme: un’uscita dal conto di origine e un’entrata nel conto di destinazione.</p>
    <div className="form-grid">
      <label>Dal conto<select value={form.sourceAccountId} onChange={change("sourceAccountId")} required>{accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Al conto<select value={form.destinationAccountId} onChange={change("destinationAccountId")} required>{accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Data<input type="date" value={form.date} onChange={change("date")} required/></label>
      <label>Importo<div className="currency-input"><span aria-hidden="true">€</span><input type="number" min="0.01" step="0.01" value={form.amount} onChange={change("amount")} aria-label="Importo da spostare in euro" required/></div></label>
      <label>Pagamento<select value={form.paymentType} onChange={change("paymentType")}><option value="">Non specificato</option>{Object.entries(paymentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="checkbox accounting-toggle"><input type="checkbox" checked={!form.isPosted} onChange={(event) => { setError(""); setForm({ ...form, isPosted: !event.target.checked }); }}/>Da contabilizzare</label>
    </div>
    {!form.isPosted && <p className="notice warning">L’entrata aggiorna subito il conto di destinazione; l’uscita resterà separata dal saldo del conto di origine fino alla contabilizzazione.</p>}
    <label>Note<textarea value={form.note} onChange={change("note")} maxLength="5000" rows="3"/></label>
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Annulla</button><button className="primary">Salva spostamento</button></div>
  </form>;
}

export function InvestmentOperationForm({ account, initial, lockType = false, onSave, onClose }) {
  const [form, setForm] = useState({ type: initial?.type || "buy", date: initial?.date || today(), amount: initial?.amount ?? "", product: initial?.product || "", note: initial?.note || "" });
  const change = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  return <form onSubmit={(event) => { event.preventDefault(); const { type: _type, product: _product, amount: _amount, ...existing } = initial || {}; const created = createInvestmentTransaction(account.id, { ...form, amount: Number(form.amount) }); onSave({ ...existing, ...created, source: existing.source || created.source, sourceId: existing.sourceId || created.sourceId, labels: existing.labels || created.labels }); }}>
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
