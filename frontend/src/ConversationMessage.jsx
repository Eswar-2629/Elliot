import { useState } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

const toolLabels = {
  web_search: "Searched the web",
  read_webpage: "Read a webpage",
  add_reminder: "Created a reminder",
  list_reminders: "Listed reminders",
  complete_reminder: "Completed a reminder",
  add_note: "Saved a note",
  search_notes: "Searched notes",
  delete_note: "Deleted a note",
  get_latest_news: "Searched live news",
  summarize_news: "Summarized news",
  search_documents: "Searched documents",
  find_jobs: "Searched jobs",
  tailor_resume: "Drafted a tailored resume",
  write_cover_letter: "Drafted a cover letter",
  start_interview: "Started a mock interview",
  submit_answer: "Submitted an interview answer",
  run_code: "Checked a coding submission",
};

function labelForTool(tool) {
  return toolLabels[tool] || `Used ${tool.replaceAll("_", " ")}`;
}

function getMarkdownText(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getMarkdownText).join("");
  if (node && typeof node === "object" && "props" in node) {
    return getMarkdownText(node.props.children);
  }
  return "";
}

function CodeBlock({ code }) {
  const [copyState, setCopyState] = useState("");

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("Copied");
    } catch {
      setCopyState("Copy unavailable");
    }
  }

  return (
    <div className="message-code">
      <div className="message-code-toolbar">
        <span>CODE</span>
        <button type="button" onClick={copyCode} aria-label="Copy code block">
          {copyState || "Copy"}
        </button>
      </div>
      <pre><code>{code}</code></pre>
      <span className="sr-only" role="status" aria-live="polite">{copyState}</span>
    </div>
  );
}

export default function ConversationMessage({ message }) {
  return (
    <article className={`message ${message.role} ${message.type === "error" ? "message-error" : ""}`}>
      <span className="message-label">{message.role === "user" ? "YOU" : "ELLIOT"}</span>
      {message.tools?.length > 0 && (
        <div className="message-tools" aria-label="Completed actions">
          {message.tools.map((tool, index) => (
            <span className="message-tool-chip" key={`${tool}-${index}`}>{labelForTool(tool)}</span>
          ))}
        </div>
      )}
      <div className="message-content">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={defaultUrlTransform}
          components={{
            a({ href, children, ...props }) {
              const external = /^https?:\/\//i.test(href || "");
              return (
                <a
                  href={href}
                  {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
                  {...props}
                >
                  {children}
                </a>
              );
            },
            pre({ children }) {
              return <CodeBlock code={getMarkdownText(children)} />;
            },
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>
    </article>
  );
}
