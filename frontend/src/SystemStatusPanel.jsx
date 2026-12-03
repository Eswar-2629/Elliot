export default function SystemStatusPanel({ status, websocketStatus, errors, onClearErrors }) {
  const backendOnline = status?.status === "ok";
  return (
    <section className="system-readouts" aria-label="System status">
      <div className="rail-section-heading"><h2>System status</h2></div>
      <dl>
        <div><dt>Backend</dt><dd className={backendOnline ? "status-good" : status ? "status-bad" : ""}>
          {backendOnline ? "Connected" : status ? "Unavailable" : "Checking"}
        </dd></div>
        <div><dt>AI</dt><dd>{backendOnline ? `${status.provider} · ${status.model}` : "Unavailable"}</dd></div>
        <div><dt>News socket</dt><dd>{websocketStatus}</dd></div>
        <div><dt>News poll</dt><dd>Unavailable</dd></div>
        <div><dt>Last job fetch</dt><dd>Unavailable</dd></div>
        <div><dt>AI usage today</dt><dd>Unavailable</dd></div>
      </dl>
      <div className="system-errors" aria-live="polite">
        <div className="system-error-heading">
          <strong>Recent errors</strong>
          {errors.length > 0 && <button type="button" onClick={onClearErrors}>Clear</button>}
        </div>
        {errors.length ? (
          <ul>{errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
        ) : <p>No reported errors.</p>}
      </div>
    </section>
  );
}
