import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Coins, RotateCcw, WalletCards, WifiOff, X } from "lucide-react";

export const PrivacyContext = createContext(false);

export function PrivateValue({ children }) {
  const hidden = useContext(PrivacyContext);
  return <span className={`private-value${hidden ? " hidden" : ""}`} aria-label={hidden ? "Valore nascosto" : undefined}>{hidden ? "••••••" : children}</span>;
}

export function Empty({ children }) {
  return <div className="empty"><WalletCards size={34}/><p>{children}</p></div>;
}

export function ArchiveSyncStatus({ fromCache = false }) {
  return <div className="archive-sync-status" role="status" aria-live="polite"><div className="money-loader compact" aria-hidden="true"><Coins/><span>€</span><span>€</span><span>€</span></div><span><strong>Aggiornamento dello storico</strong><small>{fromCache ? "Puoi già consultare i dati salvati; i totali saranno mostrati appena verificati online." : "Puoi già usare l’app; saldi, totali e grafici saranno mostrati appena completi."}</small></span></div>;
}

export function ArchiveSyncPlaceholder({ children = "Calcolo dei valori in corso…" }) {
  return <div className="archive-sync-placeholder" role="status"><div className="money-loader compact" aria-hidden="true"><Coins/><span>€</span><span>€</span><span>€</span></div><p>{children}</p></div>;
}

export function TablePagination({ currentPage, pageCount, onPageChange, className, context = "" }) {
  const label = (action) => context ? `${action} di ${context}` : action;
  const firstPage = currentPage === 1, lastPage = currentPage === pageCount;
  return <footer className={className}>
    <span>Pagina {currentPage} di {pageCount}</span>
    <div>
      <button type="button" disabled={firstPage} onClick={() => onPageChange(1)} aria-label={label("Prima pagina")}><ChevronsLeft size={18}/></button>
      <button type="button" disabled={firstPage} onClick={() => onPageChange(currentPage - 1)} aria-label={label("Pagina precedente")}><ChevronLeft size={18}/></button>
      <button type="button" disabled={lastPage} onClick={() => onPageChange(currentPage + 1)} aria-label={label("Pagina successiva")}><ChevronRight size={18}/></button>
      <button type="button" disabled={lastPage} onClick={() => onPageChange(pageCount)} aria-label={label("Ultima pagina")}><ChevronsRight size={18}/></button>
    </div>
  </footer>;
}

export function ConnectionStatus({ online }) {
  if (online) return null;
  return <div className="connection-status" role="status"><WifiOff size={18}/><span><strong>Sei offline</strong><small>Le modifiche potrebbero non essere salvate finché la connessione non torna disponibile.</small></span></div>;
}

export function OperationIssue({ issue, onRetry, onDismiss }) {
  if (!issue) return null;
  return <section className={`operation-issue ${issue.kind}`} role="alert" aria-live="assertive">
    <AlertTriangle size={21}/>
    <span><strong>{issue.title}</strong><small>{issue.message}</small></span>
    <div>{issue.retryable && issue.retry && <button type="button" className="ghost" onClick={onRetry}><RotateCcw size={16}/>Riprova</button>}<button type="button" className="icon-button" onClick={onDismiss} aria-label="Chiudi errore"><X size={18}/></button></div>
  </section>;
}

export function Modal({ title, onClose, children, wide = false }) {
  const dialogRef = useRef(null), onCloseRef = useRef(onClose);
  const titleId = useId();
  onCloseRef.current = onClose;
  useEffect(() => {
    const dialog = dialogRef.current, previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const appShell = dialog.closest(".app-shell");
    const backgroundElements = appShell ? Array.from(appShell.children).filter((element) => !element.contains(dialog)) : [];
    const previousBackgroundStates = backgroundElements.map((element) => ({ element, inert: element.hasAttribute("inert"), ariaHidden: element.hasAttribute("aria-hidden") }));
    backgroundElements.forEach((element) => { element.setAttribute("inert", ""); element.setAttribute("aria-hidden", "true"); });
    const focusableSelector = 'button:not([disabled]),input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
    const focusable = () => Array.from(dialog.querySelectorAll(focusableSelector)).filter((element) => !element.closest("[hidden]"));
    const initialField = dialog.querySelector('[autofocus],form input:not([type="hidden"]):not([disabled]),form select:not([disabled]),form textarea:not([disabled])');
    (initialField || focusable()[0] || dialog).focus();
    function handleKeyDown(event) {
      if (dialog.closest("[inert]")) return;
      if (event.key === "Escape") { onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const elements = focusable();
      if (!elements.length) { event.preventDefault(); dialog.focus(); return; }
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousBackgroundStates.forEach(({ element, inert, ariaHidden }) => { if (!inert) element.removeAttribute("inert"); if (!ariaHidden) element.removeAttribute("aria-hidden"); });
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section ref={dialogRef} className={`modal${wide ? " modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}><header><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label={`Chiudi: ${title}`}><X aria-hidden="true"/></button></header>{children}</section></div>;
}

export function EditableModal({ title, onClose, children, wide = false }) {
  const [dirty, setDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = () => dirty ? setConfirmClose(true) : onClose();
  const markDirtyFromChoice = (event) => {
    if (event.target.closest("button[aria-pressed]")) setDirty(true);
  };

  return <>
    <Modal title={title} onClose={requestClose} wide={wide}>
      <div className="editable-modal-content" onInput={() => setDirty(true)} onChange={() => setDirty(true)} onClick={markDirtyFromChoice}>
        {typeof children === "function" ? children(requestClose) : children}
      </div>
    </Modal>
    {confirmClose && <Modal title="Scartare le modifiche?" onClose={() => setConfirmClose(false)}>
      <p>Le modifiche non salvate andranno perse.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={() => setConfirmClose(false)}>Continua a modificare</button>
        <button type="button" className="danger" onClick={onClose}>Scarta modifiche</button>
      </div>
    </Modal>}
  </>;
}
