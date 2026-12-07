import usePwaUpdate from "./hooks/usePwaUpdate.js";

export default function PwaUpdatePrompt({ blocked = false }) {
  const { available, busy, error, activateUpdate, dismiss } = usePwaUpdate(blocked);
  if (!available) return null;
  return <>
    {busy && <div className="update-blocking-loader" role="status"><strong>Aggiornamento dell'app in corso…</strong></div>}
    <section className="update-prompt" role="status" aria-live="polite" aria-label="Aggiornamento disponibile">
      <div>
        <strong>Nuova versione disponibile</strong>
        <span>{blocked ? "Concludi o annulla le modifiche aperte prima di aggiornare." : "Aggiorna l'app per utilizzare l'ultima versione."}</span>
        {error && <small role="alert">{error}</small>}
      </div>
      <div className="update-prompt-actions">
        <button type="button" className="ghost" disabled={busy} onClick={dismiss}>Più tardi</button>
        <button type="button" className="primary" disabled={blocked || busy} onClick={activateUpdate}>Aggiorna ora</button>
      </div>
    </section>
  </>;
}
