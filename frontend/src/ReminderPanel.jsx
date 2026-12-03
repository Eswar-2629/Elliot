function parseIST(value) {
  if (!value) return Number.NaN;
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  return Date.parse(normalized.length === 16 ? `${normalized}:00+05:30` : `${normalized}+05:30`);
}

function formatCountdown(dueAt, now) {
  const due = parseIST(dueAt);
  if (Number.isNaN(due)) return "Time unavailable";
  const delta = due - now;
  if (delta <= 0) {
    const minutes = Math.ceil(Math.abs(delta) / 60000);
    return minutes < 60 ? `Overdue by ${minutes}m` : `Overdue by ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
  const minutes = Math.ceil(delta / 60000);
  return minutes < 60 ? `Due in ${minutes}m` : `Due in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export default function ReminderPanel({ reminders, now, loading, error, onComplete, onSnooze, onRetry }) {
  return (
    <section className="reminder-panel" aria-label="Today's reminders and tasks">
      <div className="rail-section-heading">
        <h2>Reminders &amp; tasks</h2>
        <button type="button" onClick={onRetry} aria-label="Refresh today's reminders">Refresh</button>
      </div>
      {error && <p className="reminder-error" role="alert">{error}</p>}
      {loading && reminders.length === 0 && <p className="rail-empty" role="status">Loading reminders…</p>}
      {!loading && !error && reminders.length === 0 && <p className="rail-empty">No reminders due today.</p>}
      <div className="reminder-list" aria-live="polite" aria-busy={loading}>
        {reminders.map((reminder) => (
          <article className={`reminder-item ${reminder.done ? "is-done" : ""}`} key={reminder.id}>
            <div className="reminder-copy">
              <strong>{reminder.text}</strong>
              <time dateTime={reminder.due_at}>{reminder.due_at} IST</time>
              <span>{reminder.done ? "Completed" : formatCountdown(reminder.due_at, now)}</span>
            </div>
            {!reminder.done && (
              <div className="reminder-actions">
                <button type="button" onClick={() => onComplete(reminder.id)}>Done</button>
                <button type="button" onClick={() => onSnooze(reminder.id)}>Snooze 10m</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
