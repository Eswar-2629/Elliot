function formatIST(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isAlert(article, alertTopics) {
  if (article.alerted) return true;
  const haystack = [
    article.title,
    article.summary,
    ...(Array.isArray(article.topics) ? article.topics : []),
  ].join(" ").toLocaleLowerCase();
  return alertTopics.some((topic) => topic && haystack.includes(topic.toLocaleLowerCase()));
}

function selectVisibleArticles(articles, category, topic) {
  return articles.filter((article) => {
    if (category && article.category !== category) return false;
    if (!topic) return true;
    const text = [
      article.title,
      article.summary,
      ...(Array.isArray(article.topics) ? article.topics : []),
    ].join(" ").toLocaleLowerCase();
    return text.includes(topic.toLocaleLowerCase());
  });
}

export function NewsTicker({ articles, category, topic, loading, newArticleIds }) {
  const latestArticles = selectVisibleArticles(articles, category, topic).slice(0, 8);
  return (
    <div className="news-ticker" aria-label="Latest news ticker">
      {latestArticles.length ? latestArticles.map((article) => (
        <a
          className={newArticleIds.has(article.id) ? "news-arrival" : ""}
          key={article.id}
          href={article.url}
          target="_blank"
          rel="noreferrer"
        >
          <strong>{article.source}</strong> {article.title}
        </a>
      )) : <span>{loading ? "Loading latest news…" : "No signals match this filter."}</span>}
    </div>
  );
}

export default function NewsPanel({
  articles,
  category,
  topic,
  onCategoryChange,
  onTopicChange,
  onApplyFilters,
  onRetry,
  loading,
  error,
  websocketStatus,
  alertTopics,
  newArticleIds,
}) {
  const visibleArticles = selectVisibleArticles(articles, category, topic);
  const categories = [...new Set(articles.map((article) => article.category).filter(Boolean))].sort();

  return (
    <aside className="news-panel" aria-label="Latest news">
        <div className="panel-heading">
          <span>LATEST NEWS</span>
          <small>LIVE · {websocketStatus.toUpperCase()}</small>
        </div>
        <form className="news-filters" onSubmit={(event) => { event.preventDefault(); onApplyFilters(); }}>
          <label>
            <span>Category</span>
            <select value={category} onChange={(event) => onCategoryChange(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span>Topic</span>
            <input value={topic} onChange={(event) => onTopicChange(event.target.value)} placeholder="Filter topic" />
          </label>
          <button type="submit" disabled={loading}>Filter</button>
        </form>
        <div className="news-list" aria-live="polite" aria-busy={loading}>
          {error && (
            <div className="news-state news-error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={onRetry}>Retry</button>
            </div>
          )}
          {visibleArticles.map((article) => {
            const alert = isAlert(article, alertTopics);
            return (
              <article
                className={`news-item ${alert ? "alerted" : ""} ${newArticleIds.has(article.id) ? "news-arrival" : ""}`}
                key={article.id}
              >
                <div className="news-meta">
                  <strong>{article.source || "Source unavailable"}</strong>
                  <time dateTime={article.published_at || undefined}>{formatIST(article.published_at)}</time>
                </div>
                <div className="news-item-heading">
                  <a href={article.url} target="_blank" rel="noreferrer">{article.title}</a>
                  {Number.isInteger(article.importance) ? (
                    <span className={`importance-badge ${alert ? "important" : ""}`}>
                      Importance {article.importance}/5
                    </span>
                  ) : <span className="importance-badge">Importance unavailable</span>}
                </div>
                {article.summary && <p>{article.summary}</p>}
                {Array.isArray(article.topics) && article.topics.length > 0 && (
                  <div className="news-topics" aria-label="Article topics">
                    {article.topics.map((item) => <span key={item}>{item}</span>)}
                  </div>
                )}
              </article>
            );
          })}
          {!error && !loading && visibleArticles.length === 0 && (
            <p className="news-empty">No signals match this filter.</p>
          )}
          {loading && visibleArticles.length === 0 && <p className="news-empty">Loading stored articles…</p>}
        </div>
      </aside>
  );
}
