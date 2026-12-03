import { useEffect, useReducer, useRef, useState } from "react";
import OrbCanvas from "./OrbCanvas.jsx";
import ConversationMessage from "./ConversationMessage.jsx";
import NewsPanel, { NewsTicker } from "./NewsPanel.jsx";
import ReminderPanel from "./ReminderPanel.jsx";
import SystemStatusPanel from "./SystemStatusPanel.jsx";
import VoiceCapture from "./VoiceCapture.jsx";
import useSpeechOutput from "./useSpeechOutput.js";
import { API_URL, websocketUrl } from "./api.js";
import { initialOrbState, orbEventDuration, orbStateReducer } from "./orbMachine.js";

const HUD_ENABLED = import.meta.env.VITE_STAGE7_HUD !== "false";

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState(import.meta.env.VITE_VOICE_LANGUAGE || "en");
  const [voiceTranscript, setVoiceTranscript] = useState(null);
  const [status, setStatus] = useState(null);
  const [orbState, dispatchOrb] = useReducer(orbStateReducer, initialOrbState);
  const [documentVisible, setDocumentVisible] = useState(() => document.visibilityState !== "hidden");
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [articles, setArticles] = useState([]);
  const [newsCategory, setNewsCategory] = useState("");
  const [newsTopic, setNewsTopic] = useState("");
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState("");
  const [alertTopics, setAlertTopics] = useState([]);
  const [websocketStatus, setWebsocketStatus] = useState("connecting");
  const [newArticleIds, setNewArticleIds] = useState(() => new Set());
  const [reminders, setReminders] = useState([]);
  const [remindersLoading, setRemindersLoading] = useState(true);
  const [reminderError, setReminderError] = useState("");
  const [clockNow, setClockNow] = useState(Date.now());
  const [systemErrors, setSystemErrors] = useState([]);
  const [toast, setToast] = useState(null);
  const [memories, setMemories] = useState([]);
  const [memoryLearning, setMemoryLearning] = useState(true);
  const [showMemory, setShowMemory] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [profile, setProfile] = useState(null);
  const [activeJobPanel, setActiveJobPanel] = useState(null);
  const [coachVisible, setCoachVisible] = useState(false);
  const [interviewSetup, setInterviewSetup] = useState({ type: "behavioral", role: "", job_id: "", difficulty: "medium", num_questions: 5, mode: "feedback_each", source: "profile", topic: "" });
  const [interview, setInterview] = useState(null);
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [canAdvance, setCanAdvance] = useState(false);
  const [report, setReport] = useState(null);
  const [coachError, setCoachError] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [codingProblem, setCodingProblem] = useState(null);
  const [code, setCode] = useState("def solution(*args):\n    pass\n");
  const [codeResult, setCodeResult] = useState(null);
  const [codingHint, setCodingHint] = useState(null);
  const [codingHintLevel, setCodingHintLevel] = useState(0);
  const [quickDrill, setQuickDrill] = useState(null);
  const [drillAnswer, setDrillAnswer] = useState("");
  const [drillFeedback, setDrillFeedback] = useState(null);
  const [drillSecondsLeft, setDrillSecondsLeft] = useState(null);
  const [prepResults, setPrepResults] = useState(null);
  const [studyDate, setStudyDate] = useState("");
  const [studyPlan, setStudyPlan] = useState(null);
  const {
    supported: speechSupported,
    enabled: speechEnabled,
    speaking,
    error: speechError,
    speak: speakReply,
    stop: stopSpeech,
    toggle: toggleSpeech,
  } = useSpeechOutput();
  const endRef = useRef(null);
  const orbEventIdRef = useRef(0);
  const orbResetTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const newsAnimationTimersRef = useRef(new Map());
  const newsFiltersRef = useRef({ alertTopics: [] });

  function emitOrbEvent(type, details = {}) {
    window.clearTimeout(orbResetTimerRef.current);
    const eventId = ++orbEventIdRef.current;
    dispatchOrb({ ...details, type, eventId });
    const duration = orbEventDuration(type);
    if (duration) {
      orbResetTimerRef.current = window.setTimeout(
        () => dispatchOrb({ type: "RESET", eventId }),
        duration,
      );
    }
  }

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(orbResetTimerRef.current);
    window.clearTimeout(toastTimerRef.current);
    newsAnimationTimersRef.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  function recordSystemError(source, error) {
    const detail = error instanceof Error ? error.message : String(error);
    const formatted = `${source}: ${detail}`;
    setSystemErrors((current) => [formatted, ...current.filter((item) => item !== formatted)].slice(0, 5));
  }

  function clearSystemError(source) {
    setSystemErrors((current) => current.filter((item) => !item.startsWith(`${source}:`)));
  }

  function showToast(message) {
    window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 8000);
  }

  function markNewsAsNew(articleId) {
    if (articleId == null) return;
    setNewArticleIds((current) => new Set(current).add(articleId));
    window.clearTimeout(newsAnimationTimersRef.current.get(articleId));
    const timer = window.setTimeout(() => {
      setNewArticleIds((current) => {
        const next = new Set(current);
        next.delete(articleId);
        return next;
      });
      newsAnimationTimersRef.current.delete(articleId);
    }, 2400);
    newsAnimationTimersRef.current.set(articleId, timer);
  }

  useEffect(() => {
    newsFiltersRef.current = { alertTopics };
  }, [alertTopics]);

  async function loadStatus() {
    try {
      const response = await fetch(`${API_URL}/api/health`);
      if (!response.ok) throw new Error("Backend is unavailable");
      setStatus(await response.json());
      clearSystemError("Backend");
    } catch (error) {
      setStatus({ status: "offline" });
      recordSystemError("Backend", error);
    }
  }

  async function loadLatestNews() {
    setNewsLoading(true);
    setNewsError("");
    try {
      const params = new URLSearchParams({ limit: "50" });
      const response = await fetch(`${API_URL}/api/news/latest?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load stored news");
      setArticles(data.articles || []);
      clearSystemError("News");
    } catch (error) {
      setNewsError(error.message);
      recordSystemError("News", error);
    } finally {
      setNewsLoading(false);
    }
  }

  async function loadNewsSettings() {
    try {
      const response = await fetch(`${API_URL}/api/news/settings`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load news alert settings");
      setAlertTopics(Array.isArray(data.topics) ? data.topics : []);
    } catch (error) {
      recordSystemError("News settings", error);
    }
  }

  async function loadTodayReminders() {
    setRemindersLoading(true);
    setReminderError("");
    try {
      const response = await fetch(`${API_URL}/api/reminders/today`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load today's reminders");
      setReminders(data.reminders || []);
      clearSystemError("Reminders");
    } catch (error) {
      setReminderError(error.message);
      recordSystemError("Reminders", error);
    } finally {
      setRemindersLoading(false);
    }
  }

  async function updateReminder(reminderId, action) {
    setReminderError("");
    try {
      const path = action === "complete"
        ? `/api/reminders/${reminderId}/complete`
        : `/api/reminders/${reminderId}/snooze`;
      const response = await fetch(`${API_URL}${path}`, {
        method: action === "complete" ? "PATCH" : "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not update reminder");
      showToast(action === "complete" ? "Reminder marked complete." : "Reminder snoozed for 10 minutes.");
      await loadTodayReminders();
    } catch (error) {
      setReminderError(error.message);
      recordSystemError("Reminders", error);
    }
  }

  async function loadMemories() {
    try {
      const [memoryResponse, settingResponse] = await Promise.all([
        fetch(`${API_URL}/memories`),
        fetch(`${API_URL}/memory-settings`),
      ]);
      if (memoryResponse.ok) setMemories((await memoryResponse.json()).memories || []);
      if (settingResponse.ok) setMemoryLearning((await settingResponse.json()).memory_learning);
    } catch {
      // Memory controls remain available when the backend is restarted.
    }
  }

  async function loadJobs() {
    try {
      const response = await fetch(`${API_URL}/jobs?limit=100`);
      if (response.ok) setJobs((await response.json()).jobs || []);
    } catch {}
  }

  async function loadProfile() {
    try {
      const response = await fetch(`${API_URL}/profile`);
      if (response.ok) setProfile(await response.json());
    } catch {}
  }

  async function loadInterviewProgress() {
    try {
      const response = await fetch(`${API_URL}/interviews/progress`);
      if (response.ok) setProgress(await response.json());
    } catch {}
  }

  async function loadConversationHistory() {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await fetch(`${API_URL}/conversations`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load conversation history");
      setConversations(data.conversations || []);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function openConversation(id) {
    stopSpeech();
    setHistoryError("");
    try {
      const response = await fetch(`${API_URL}/conversations/${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not open conversation");
      setConversationId(data.conversation.id);
      setMessages((data.messages || []).map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        tools: message.tools_used || [],
      })));
      setHistoryOpen(false);
    } catch (error) {
      setHistoryError(error.message);
    }
  }

  async function startNewConversation() {
    stopSpeech();
    setHistoryError("");
    try {
      const response = await fetch(`${API_URL}/conversations`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not start a new conversation");
      setConversationId(data.id);
      setMessages([]);
      setHistoryOpen(false);
      setConversations((current) => [data, ...current.filter((item) => item.id !== data.id)]);
      document.getElementById("command")?.focus();
    } catch (error) {
      setHistoryError(error.message);
    }
  }

  async function loadActiveInterview() {
    try {
      const response = await fetch(`${API_URL}/interviews/active`);
      if (!response.ok) return;
      const active = (await response.json()).sessions?.[0];
      if (!active) return;
      const sessionResponse = await fetch(`${API_URL}/interviews/${active.id}`);
      if (!sessionResponse.ok) return;
      const data = await sessionResponse.json();
      setInterview(data.session);
      setQuestion(data.current_question);
      setFeedback(data.last_feedback);
      setCanAdvance(data.can_advance);
      setInterviewSetup((current) => ({ ...current, type: data.session.type, role: data.session.role, job_id: data.session.job_id || "", difficulty: data.session.difficulty, num_questions: data.session.num_questions, mode: data.session.mode }));
      setCoachVisible(true);
    } catch {}
  }

  async function interviewRequest(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Interview request failed");
    return data;
  }

  async function beginInterview(overrides = {}) {
    setCoachBusy(true);
    setActiveJobPanel(null);
    setCoachError("");
    setFeedback(null);
    setReport(null);
    setCanAdvance(false);
    try {
      const setup = { ...interviewSetup, ...overrides };
      if (!setup.role.trim()) setup.role = profile?.target_roles?.[0] || "Target role";
      const data = await interviewRequest("/interviews", {
        method: "POST",
        body: JSON.stringify({ ...setup, job_id: setup.job_id ? Number(setup.job_id) : null, num_questions: Number(setup.num_questions) }),
      });
      setInterview(data.session);
      setQuestion(data.question);
      setAnswer("");
      setInterviewSetup(setup);
      setCoachVisible(true);
      window.setTimeout(() => document.querySelector(".coach-panel")?.scrollIntoView({ behavior: "smooth" }), 0);
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function submitInterviewAnswer(event) {
    event.preventDefault();
    if (!interview || !question || !answer.trim()) return;
    setCoachBusy(true);
    setCoachError("");
    try {
      const data = await interviewRequest(`/interviews/${interview.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ answer }),
      });
      setFeedback(data.feedback);
      setAnswer("");
      setCanAdvance(!data.follow_up);
      if (data.follow_up) setQuestion(data.follow_up);
      loadInterviewProgress();
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function advanceInterview() {
    if (!interview) return;
    setCoachBusy(true);
    setCoachError("");
    try {
      const data = await interviewRequest(`/interviews/${interview.id}/next`, { method: "POST" });
      if (data.complete) {
        setReport(data.report);
        setQuestion(null);
        setInterview((current) => ({ ...current, status: "completed" }));
        loadInterviewProgress();
      } else {
        setQuestion(data.question);
        setFeedback(null);
        setCanAdvance(false);
      }
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function endInterview() {
    if (!interview) return;
    setCoachBusy(true);
    try {
      const data = await interviewRequest(`/interviews/${interview.id}/end`, { method: "POST" });
      setReport(data);
      setQuestion(null);
      setInterview((current) => ({ ...current, status: "completed" }));
      loadInterviewProgress();
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function skipInterviewQuestion() {
    if (!interview) return;
    setCoachBusy(true);
    try {
      const data = await interviewRequest(`/interviews/${interview.id}/skip`, { method: "POST" });
      if (data.complete) {
        setReport(data.report);
        setQuestion(null);
        setInterview((current) => ({ ...current, status: "completed" }));
        loadInterviewProgress();
      } else {
        setQuestion(data.question);
        setFeedback(null);
        setCanAdvance(false);
      }
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function requestInterviewHint() {
    if (!interview) return;
    try {
      const data = await interviewRequest(`/interviews/${interview.id}/hint`, { method: "POST" });
      setCoachError(`Hint: ${data.hint}`);
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function startCodingPractice(topic = "arrays", difficulty = "easy") {
    setCoachError("");
    try {
      const data = await interviewRequest("/interviews/coding", {
        method: "POST", body: JSON.stringify({ topic, difficulty }),
      });
      setCodingProblem(data);
      setCode("def solution(*args):\n    pass\n");
      setCodeResult(null);
      setCodingHint(null);
      setCodingHintLevel(0);
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function runCode() {
    if (!codingProblem) return;
    setCoachBusy(true);
    setCoachError("");
    try {
      setCodeResult(await interviewRequest(`/interviews/coding/${codingProblem.problem_id}/run`, {
        method: "POST", body: JSON.stringify({ code }),
      }));
    } catch (error) {
      setCoachError(error.message);
    } finally {
      setCoachBusy(false);
    }
  }

  async function getCodingHint(level) {
    if (!codingProblem) return;
    try {
      const data = await interviewRequest(`/interviews/coding/${codingProblem.problem_id}/hint?level=${level}`, { method: "POST" });
      setCodingHint(data);
      setCodingHintLevel({ nudge: 1, bigger_hint: 2, approach: 3 }[level] || codingHintLevel);
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function startQuickDrill(type) {
    setCoachError("");
    setDrillFeedback(null);
    setDrillAnswer("");
    try {
      const data = await interviewRequest("/interviews/drills", {
        method: "POST", body: JSON.stringify({ type, job_id: interviewSetup.job_id ? Number(interviewSetup.job_id) : null }),
      });
      setQuickDrill(data);
      setDrillAnswer(data.draft || "");
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function submitQuickDrill(event) {
    event.preventDefault();
    if (!quickDrill || !drillAnswer.trim()) return;
    try {
      const data = await interviewRequest(`/interviews/drills/${quickDrill.id}/answer`, {
        method: "POST", body: JSON.stringify({ answer: drillAnswer }),
      });
      setDrillFeedback(data);
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function createStudyPlan(jobId = null) {
    setCoachError("");
    try {
      const data = await interviewRequest("/interviews/study-plan", {
        method: "POST", body: JSON.stringify({ interview_date: studyDate, job_id: jobId }),
      });
      setStudyPlan(data);
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function prepareJobInterview(jobId) {
    setCoachVisible(true);
    setActiveJobPanel(null);
    setPrepResults(null);
    setCoachError("");
    try {
      setPrepResults(await interviewRequest(`/interviews/prep/${jobId}`));
    } catch (error) {
      setCoachError(error.message);
    }
  }

  async function updateJobStatus(jobId, status) {
    await fetch(`${API_URL}/jobs/${jobId}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, note: "" }) });
    loadJobs();
  }

  useEffect(() => {
    loadStatus();
    loadMemories();
    loadJobs();
    loadProfile();
    loadInterviewProgress();
    loadActiveInterview();
    const timer = window.setInterval(loadStatus, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    loadLatestNews();
    loadNewsSettings();
  }, []);

  useEffect(() => {
    let disposed = false;
    let socket;
    let reconnectTimer;
    let attempts = 0;
    const wsUrl = websocketUrl("/ws/news");

    function connect() {
      if (disposed) return;
      setWebsocketStatus(attempts ? "reconnecting" : "connecting");
      socket = new WebSocket(wsUrl);
      socket.onopen = () => {
        attempts = 0;
        setWebsocketStatus("connected");
        clearSystemError("News socket");
        loadLatestNews();
      };
      socket.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch (error) {
          recordSystemError("News socket", error);
          return;
        }
        if (data.type !== "news" || !data.article || typeof data.article !== "object") return;
        const { alertTopics: topics = [] } = newsFiltersRef.current;
        const article = data.article;
        const haystack = [
          article.title,
          article.summary,
          ...(Array.isArray(article.topics) ? article.topics : []),
        ].join(" ").toLocaleLowerCase();
        setArticles((current) => [article, ...current.filter((item) => item.id !== article.id)].slice(0, 50));
        markNewsAsNew(article.id);
        const isAlert = Boolean(article.alerted)
          || topics.some((item) => item && haystack.includes(item.toLocaleLowerCase()));
        if (isAlert) {
          emitOrbEvent("NEWS_ALERT", { detail: article.title || "Important news arrived" });
          showToast(`News alert: ${article.title || "An alert topic matched."}`);
        }
      };
      socket.onerror = () => {
        setWebsocketStatus("reconnecting");
        recordSystemError("News socket", "Connection failed; retrying.");
        socket.close();
      };
      socket.onclose = () => {
        if (disposed) return;
        setWebsocketStatus("reconnecting");
        const delay = Math.min(30000, 1000 * (2 ** Math.min(attempts, 5)));
        attempts += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      }
    }

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  useEffect(() => {
    loadTodayReminders();
    const timer = window.setInterval(loadTodayReminders, 60000);
    return () => window.clearInterval(timer);
  }, []);

  async function pollDueReminders() {
    try {
      const response = await fetch(`${API_URL}/api/reminders/due`);
      if (!response.ok) throw new Error("Could not check due reminders");
      const data = await response.json();
      clearSystemError("Reminders");
      if (data.reminders?.length) {
        const detail = data.reminders.length === 1
          ? data.reminders[0].text
          : `${data.reminders.length} reminders are due`;
        emitOrbEvent("REMINDER_DUE", { detail });
        const notice = data.reminders
          .map((reminder) => `${reminder.text} (${reminder.due_at})`)
          .join("\n");
        setMessages((current) => [...current, { role: "assistant", content: `Reminder:\n${notice}` }]);
        showToast(data.reminders.length === 1 ? `Reminder due: ${data.reminders[0].text}` : `${data.reminders.length} reminders are due.`);
        loadTodayReminders();
      }
    } catch (error) {
      recordSystemError("Reminders", error);
    }
  }

  useEffect(() => {
    pollDueReminders();
    const timer = window.setInterval(pollDueReminders, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!quickDrill?.deadline) {
      setDrillSecondsLeft(null);
      return undefined;
    }
    const update = () => setDrillSecondsLeft(Math.max(0, Math.ceil((Date.parse(quickDrill.deadline) - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [quickDrill]);

  async function sendMessage(event) {
    event.preventDefault();
    const content = input.trim();
    if (!content || loading) return;

    stopSpeech();
    setMessages((current) => [...current, { role: "user", content }]);
    setInput("");
    setLoading(true);
    emitOrbEvent("REQUEST_STARTED");

    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, conversation_id: conversationId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Request failed");
      setConversationId(data.conversation_id || conversationId);
      setMessages((current) => [...current, {
        role: "assistant",
        content: data.reply,
        tools: Array.isArray(data.tools_used) ? data.tools_used : undefined,
      }]);
      emitOrbEvent("REPLY_RECEIVED");
      if (speechEnabled) {
        speakReply(data.reply, voiceLanguage, (speechState) => {
          if (speechState === "started") emitOrbEvent("SPEECH_STARTED");
          if (speechState === "ended" || speechState === "interrupted") emitOrbEvent("SPEECH_ENDED");
          if (speechState === "error") emitOrbEvent("REQUEST_FAILED");
        });
      }
      loadMemories();
    } catch (error) {
      setMessages((current) => [...current, {
        role: "assistant",
        type: "error",
        content: `Elliot error: ${error.message}`,
      }]);
      emitOrbEvent("REQUEST_FAILED");
    } finally {
      setLoading(false);
      loadStatus();
    }
  }

  useEffect(() => {
    if (speechError) showToast(`Voice output: ${speechError}`);
  }, [speechError]);

  return (
    <main className={`shell ${HUD_ENABLED ? "hud-theme" : "legacy-theme"} ${documentVisible ? "" : "document-hidden"}`}>
      <header className="topbar">
        <div>
          <p className="eyebrow">PERSONAL AI SYSTEM</p>
          <h1>Elliot</h1>
        </div>
        <div className="header-actions">
          <button className="memory-toggle" onClick={() => { setCoachVisible((visible) => !visible); loadInterviewProgress(); }}>Interview Coach</button>
          <button className="memory-toggle" onClick={() => setActiveJobPanel((current) => current === "jobs" ? null : "jobs")}>Jobs</button>
          <button className="memory-toggle" onClick={() => setActiveJobPanel((current) => current === "tracker" ? null : "tracker")}>Tracker</button>
          <button className="memory-toggle" onClick={() => setActiveJobPanel((current) => current === "profile" ? null : "profile")}>Profile</button>
          <button className="memory-toggle" onClick={() => setShowMemory((visible) => !visible)}>Memory</button>
          <div className={`system-status ${status?.status === "ok" ? "online" : "offline"}`}>
            <span className="status-dot" />
            {status?.status === "ok" ? `${status.provider} / ${status.model}` : "OFFLINE"}
          </div>
        </div>
      </header>

      <NewsTicker
        articles={articles}
        category={newsCategory}
        topic={newsTopic}
        loading={newsLoading}
        newArticleIds={newArticleIds}
      />

      <div className="stage-layout">
      <nav className="hud-rail" aria-label="Quick access">
        <div className="rail-heading">
          <p className="eyebrow">QUICK ACCESS</p>
          <span>CONTROL DECK</span>
        </div>
        <div className="rail-links">
          <button className="rail-link" onClick={() => document.getElementById("command")?.focus()}>
            <span className="rail-index">01</span><span>Chat</span>
          </button>
          <button className={`rail-link ${activeJobPanel === "jobs" ? "is-active" : ""}`} aria-pressed={activeJobPanel === "jobs"} onClick={() => setActiveJobPanel((current) => current === "jobs" ? null : "jobs")}>
            <span className="rail-index">02</span><span>Jobs</span>
          </button>
          <button className={`rail-link ${activeJobPanel === "tracker" ? "is-active" : ""}`} aria-pressed={activeJobPanel === "tracker"} onClick={() => setActiveJobPanel((current) => current === "tracker" ? null : "tracker")}>
            <span className="rail-index">03</span><span>Tracker</span>
          </button>
          <button className={`rail-link ${activeJobPanel === "profile" ? "is-active" : ""}`} aria-pressed={activeJobPanel === "profile"} onClick={() => setActiveJobPanel((current) => current === "profile" ? null : "profile")}>
            <span className="rail-index">04</span><span>Profile</span>
          </button>
          <button className={`rail-link ${showMemory ? "is-active" : ""}`} aria-pressed={showMemory} onClick={() => setShowMemory((visible) => !visible)}>
            <span className="rail-index">05</span><span>Memory</span>
          </button>
          <button className={`rail-link ${coachVisible ? "is-active" : ""}`} aria-pressed={coachVisible} onClick={() => { setCoachVisible((visible) => !visible); loadInterviewProgress(); }}>
            <span className="rail-index">06</span><span>Interview</span>
          </button>
        </div>
        <div className={`rail-status ${status?.status === "ok" ? "online" : "offline"}`} role="status">
          <span className="status-dot" />
          <span><strong>CORE LINK</strong><small>{status?.status === "ok" ? "CONNECTED" : status ? "OFFLINE" : "CHECKING"}</small></span>
        </div>
        <div className="rail-clock" aria-label="Current time in India Standard Time">
          <span>LOCAL TIME · IST</span>
          <time>{new Date(clockNow).toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}</time>
        </div>
        <ReminderPanel
          reminders={reminders}
          now={clockNow}
          loading={remindersLoading}
          error={reminderError}
          onComplete={(id) => updateReminder(id, "complete")}
          onSnooze={(id) => updateReminder(id, "snooze")}
          onRetry={loadTodayReminders}
        />
        <SystemStatusPanel
          status={status}
          websocketStatus={websocketStatus}
          errors={systemErrors}
          onClearErrors={() => setSystemErrors([])}
        />
      </nav>
      <section className="chat-panel" aria-label="Chat with Elliot">
        <OrbCanvas
          state={orbState}
          isPaused={!documentVisible}
        />
        <div className="conversation-toolbar">
          <div className="conversation-actions">
            <button type="button" onClick={startNewConversation}>New chat</button>
            <button
              type="button"
              aria-expanded={historyOpen}
              aria-controls="conversation-history"
              onClick={() => {
                const nextOpen = !historyOpen;
                setHistoryOpen(nextOpen);
                if (nextOpen) loadConversationHistory();
              }}
            >
              History
            </button>
            <button
              type="button"
              className="voice-output-toggle"
              aria-pressed={speechEnabled}
              disabled={!speechSupported}
              title={speechSupported
                ? "Automatically speak new replies using a browser/OS voice. Press Escape or start the mic to interrupt."
                : "Speech output is not supported by this browser."}
              onClick={toggleSpeech}
            >
              {speechSupported ? `Voice ${speechEnabled ? "on" : "off"}` : "Voice N/A"}
            </button>
            {speaking && (
              <button type="button" className="voice-output-stop" onClick={stopSpeech}>
                Stop speech
              </button>
            )}
            <span className="sr-only" role="status" aria-live="polite">
              {speaking ? "Elliot is speaking. Press Escape or start the microphone to interrupt." : ""}
            </span>
          </div>
          <span>{conversationId ? `SESSION ${conversationId}` : "NEW SESSION"}</span>
        </div>
        {historyOpen && (
          <aside className="conversation-drawer" id="conversation-history" aria-label="Conversation history">
            <div className="conversation-drawer-heading">
              <h2>Conversation history</h2>
              <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close conversation history">Close</button>
            </div>
            {historyLoading && <p role="status">Loading conversations…</p>}
            {historyError && <p className="conversation-history-error" role="alert">{historyError}</p>}
            {!historyLoading && !historyError && conversations.length === 0 && (
              <p className="conversation-history-empty">No saved conversations yet.</p>
            )}
            <div className="conversation-history-list">
              {conversations.map((conversation) => (
                <button
                  type="button"
                  className={conversation.id === conversationId ? "is-current" : ""}
                  key={conversation.id}
                  onClick={() => openConversation(conversation.id)}
                >
                  <strong>{conversation.title || "Untitled conversation"}</strong>
                  <small>{conversation.updated_at || conversation.created_at || ""}</small>
                </button>
              ))}
            </div>
          </aside>
        )}
        <div className="messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions text">
          {messages.length === 0 && (
            <div className="welcome">
              <span className="signal">J</span>
              <p>How can I help you today?</p>
            </div>
          )}
          {messages.map((message, index) => (
            <ConversationMessage key={message.id ?? `${message.role}-${index}`} message={message} />
          ))}
          {loading && <div className="loading">Elliot is thinking<span>.</span><span>.</span><span>.</span></div>}
          <div ref={endRef} />
        </div>

        <form className="command-bar" onSubmit={sendMessage}>
          <label htmlFor="command" className="sr-only">Command</label>
          <textarea
            id="command"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey || !event.shiftKey)) {
                event.preventDefault();
                if (!loading && input.trim()) event.currentTarget.form.requestSubmit();
              }
            }}
            placeholder="Ask Elliot..."
            maxLength={10000}
            autoComplete="off"
            rows={1}
          />
          <VoiceCapture
            language={voiceLanguage}
            onLanguageChange={setVoiceLanguage}
            onTranscript={(result) => {
              setVoiceTranscript(result);
            }}
            onVoiceState={(voiceState) => {
              if (voiceState === "requesting" || voiceState === "listening") stopSpeech();
              if (voiceState === "listening") emitOrbEvent("MICROPHONE_ACTIVE");
              if (voiceState === "transcribing") emitOrbEvent("VOICE_TRANSCRIBING");
              if (voiceState === "idle") emitOrbEvent("VOICE_COMPLETE");
              if (voiceState === "error") emitOrbEvent("REQUEST_FAILED");
            }}
          />
          <button type="submit" disabled={loading || !input.trim()} aria-label="Send message">Send</button>
          <small className="command-hint">Enter to send · Shift+Enter for a new line · Ctrl/⌘+Enter to send</small>
        </form>
        {voiceTranscript && (
          <div className="voice-transcript" aria-live="polite">
            <div>
              <strong>Transcript ready to review · {voiceTranscript.language || "language unavailable"}</strong>
              <p>{voiceTranscript.text}</p>
              <small>Recorded {voiceTranscript.duration_seconds}s · Local transcription {voiceTranscript.processing_ms}ms</small>
            </div>
            <button type="button" onClick={() => {
              setInput(voiceTranscript.text);
              setVoiceTranscript(null);
              document.getElementById("command")?.focus();
            }}>Use transcript</button>
            <button type="button" onClick={() => setVoiceTranscript(null)} aria-label="Discard transcript">Discard</button>
          </div>
        )}
      </section>
      <NewsPanel
        articles={articles}
        category={newsCategory}
        topic={newsTopic}
        onCategoryChange={setNewsCategory}
        onTopicChange={setNewsTopic}
        onApplyFilters={loadLatestNews}
        onRetry={loadLatestNews}
        loading={newsLoading}
        error={newsError}
        websocketStatus={websocketStatus}
        alertTopics={alertTopics}
        newArticleIds={newArticleIds}
      />
      </div>
      {toast && (
        <div className="hud-toast" key={toast.id} role="alert" aria-live="assertive">
          <span>{toast.message}</span>
          <button type="button" onClick={() => {
            window.clearTimeout(toastTimerRef.current);
            setToast(null);
          }} aria-label="Dismiss alert">×</button>
        </div>
      )}
      {coachVisible && (
        <section className="coach-panel" aria-label="Interview Coach">
          <div className="coach-heading">
            <div><p className="eyebrow">STAGE 6</p><h2>Interview Coach</h2></div>
            <button className="panel-close" onClick={() => setCoachVisible(false)}>Close</button>
          </div>
          <p className="coach-disclaimer">Scores are AI estimates, not predictions. Interview records are stored in the ignored local database. With Claude, only the relevant profile, job and answer text is sent to Anthropic for coaching; use AI_PROVIDER=ollama and a local COACH_MODEL to keep those model requests on this computer. The coach cannot replicate every interviewer.</p>
          {coachError && <p className="coach-error" role="alert">{coachError}</p>}

          {!interview || interview.status !== "active" ? (
            <form className="coach-setup" onSubmit={(event) => { event.preventDefault(); beginInterview(); }}>
              <label>Session type<select value={interviewSetup.type} onChange={(event) => setInterviewSetup({ ...interviewSetup, type: event.target.value })}>
                {["hr", "behavioral", "technical", "coding", "aptitude", "situational", "full_mixed"].map((item) => <option key={item} value={item}>{item.replace("_", " ")}</option>)}
              </select></label>
              <label>Role<input value={interviewSetup.role} onChange={(event) => setInterviewSetup({ ...interviewSetup, role: event.target.value })} placeholder={profile?.target_roles?.[0] || "e.g. Python developer"} required /></label>
              <label>Topic (optional)<input value={interviewSetup.topic} onChange={(event) => setInterviewSetup({ ...interviewSetup, topic: event.target.value })} placeholder="e.g. API design" /></label>
              <label>Tracked job<select value={interviewSetup.job_id} onChange={(event) => {
                const job = jobs.find((item) => String(item.id) === event.target.value);
                setInterviewSetup({ ...interviewSetup, job_id: event.target.value, role: job?.title || interviewSetup.role, source: event.target.value ? "job" : "profile" });
                if (job?.interview_at) setStudyDate(job.interview_at.slice(0, 10));
              }}><option value="">Profile / role only</option>{jobs.map((job) => <option value={job.id} key={job.id}>{job.company} — {job.title}</option>)}</select></label>
              <label>Difficulty<select value={interviewSetup.difficulty} onChange={(event) => setInterviewSetup({ ...interviewSetup, difficulty: event.target.value })}>{["easy", "medium", "hard"].map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Questions<input type="number" min="1" max="30" value={interviewSetup.num_questions} onChange={(event) => setInterviewSetup({ ...interviewSetup, num_questions: event.target.value })} /></label>
              <label>Feedback<select value={interviewSetup.mode} onChange={(event) => setInterviewSetup({ ...interviewSetup, mode: event.target.value })}><option value="feedback_each">After every answer</option><option value="realistic">At the end (realistic)</option></select></label>
              <button type="submit" disabled={coachBusy}>{coachBusy ? "Starting…" : "Start interview"}</button>
            </form>
          ) : (
            <div className="interview-workspace">
              <div className="interview-output">
                <p className="coach-session-label">{interview.role} · {interview.type} · {interview.difficulty}</p>
                <h3>Interviewer</h3>
                <p className="interview-question">{question?.question || "No unanswered question. Continue when ready."}</p>
                <div className="interview-controls">
                  <button disabled={coachBusy || !question} onClick={requestInterviewHint}>Hint</button>
                  <button disabled={coachBusy || !question} onClick={skipInterviewQuestion}>Skip</button>
                  <button disabled={coachBusy || !question} onClick={() => setQuestion({ ...question })}>Repeat</button>
                  {canAdvance && <button disabled={coachBusy} onClick={advanceInterview}>Next question</button>}
                  <button className="danger-button" disabled={coachBusy} onClick={endInterview}>End interview</button>
                </div>
                <form className="answer-form" onSubmit={submitInterviewAnswer}>
                  <label htmlFor="interview-answer">Your answer</label>
                  <textarea id="interview-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Type your answer here. The coach will score it after you submit." maxLength={12000} />
                  <button type="submit" disabled={coachBusy || !answer.trim() || !question}>{coachBusy ? "Scoring…" : "Submit answer"}</button>
                </form>
              </div>
              <aside className="interview-output coach-feedback">
                <h3>Feedback</h3>
                {interview.mode === "realistic" && !report ? <p>Feedback is held until the interview ends.</p> : feedback ? (
                  <>
                    <strong>Answer score: {feedback.scores ? (Object.values(feedback.scores).reduce((sum, score) => sum + score, 0) / Object.keys(feedback.scores).length).toFixed(1) : "—"}/10</strong>
                    <div className="score-grid">{Object.entries(feedback.scores || {}).map(([name, score]) => <span key={name}>{name}: <b>{score}/10</b></span>)}</div>
                    <h4>What worked</h4><ul>{feedback.what_worked?.map((item, index) => <li key={index}>{item}</li>)}</ul>
                    <h4>Improve next time</h4><ul>{feedback.what_to_improve?.map((item, index) => <li key={index}>{item}</li>)}</ul>
                    <h4>Stronger version, using your facts</h4><p>{feedback.stronger_answer}</p>
                    <h4>Model answer</h4><p>{feedback.model_answer}</p>
                  </>
                ) : <p>Submit your answer to see scores and specific suggestions.</p>}
              </aside>
            </div>
          )}

          {report && (
            <div className="coach-report">
              <h3>Session report · {report.overall_score}/10</h3>
              <p>{report.summary}</p>
              <p>Per-skill: {Object.entries(report.per_skill || {}).map(([name, score]) => `${name} ${score}/10`).join(" · ") || "No scored answers"}</p>
              {report.best_answer && <p><strong>Best answer ({report.best_answer.score}/10):</strong> {report.best_answer.question}<br />{report.best_answer.my_answer}</p>}
              {report.weakest_answer && <p><strong>Weakest answer ({report.weakest_answer.score}/10):</strong> {report.weakest_answer.question}<br />{report.weakest_answer.my_answer}</p>}
              <h4>Top three things to work on</h4><ul>{report.top_3_to_fix?.map((item, index) => <li key={index}>{item}</li>)}</ul>
              {report.turns?.map((turn) => <article className="report-turn" key={turn.id}><h4>{turn.question} · {turn.score}/10</h4><p><strong>Your answer:</strong> {turn.my_answer}</p><p><strong>Scores:</strong> {Object.entries(turn.feedback?.scores || {}).map(([name, score]) => `${name} ${score}/10`).join(" · ")}</p><ul>{turn.feedback?.what_to_improve?.map((item, index) => <li key={index}>{item}</li>)}</ul><p><strong>Stronger factual version:</strong> {turn.feedback?.stronger_answer}</p><p><strong>Model answer:</strong> {turn.feedback?.model_answer}</p></article>)}
              {interview && <button onClick={async () => {
                try {
                  const data = await interviewRequest(`/interviews/${interview.id}/practice-again`, { method: "POST" });
                  setInterview(data.session); setQuestion(data.current_question); setReport(null); setFeedback(null); setCanAdvance(false);
                } catch (error) { setCoachError(error.message); }
              }}>Practice this again</button>}
            </div>
          )}

          <div className="coach-tools">
            <section className="coach-card">
              <h3>Coding practice</h3>
              <div className="inline-controls"><select aria-label="Coding topic" id="coding-topic">{["arrays", "strings", "hash maps", "recursion", "SQL"].map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Coding difficulty" id="coding-difficulty">{["easy", "medium", "hard"].map((item) => <option key={item}>{item}</option>)}</select><button onClick={() => startCodingPractice(document.getElementById("coding-topic")?.value || "arrays", document.getElementById("coding-difficulty")?.value || "easy")}>New problem</button></div>
              {codingProblem && <><p><strong>{codingProblem.title}</strong> · {codingProblem.difficulty}</p><p>{codingProblem.prompt}</p><pre>{JSON.stringify(codingProblem.examples, null, 2)}</pre><textarea className="code-editor" aria-label="Python code editor" spellCheck="false" value={code} onChange={(event) => setCode(event.target.value)} /><button disabled={coachBusy} onClick={runCode}>Run tests</button><div className="inline-controls">{["nudge", "bigger_hint", "approach"].map((level, index) => <button key={level} onClick={() => getCodingHint(level)} disabled={index > codingHintLevel}>{level}</button>)}<button disabled={codingHintLevel < 3} onClick={() => getCodingHint("solution")}>Show solution</button></div>{codingHint && <pre>{codingHint.hint || codingHint.solution}</pre>}{codeResult && <pre className="code-results">{JSON.stringify(codeResult, null, 2)}</pre>}</>}
            </section>
            <section className="coach-card">
              <h3>Study plan</h3>
              <label>Interview date<input type="date" value={studyDate} onChange={(event) => setStudyDate(event.target.value)} /></label>
              <button disabled={!studyDate} onClick={() => createStudyPlan(interviewSetup.job_id ? Number(interviewSetup.job_id) : null)}>Build plan from weak areas</button>
              {studyPlan && <><p>{studyPlan.days?.length} daily sessions for {studyPlan.interview_date}. Reminders are not created until you confirm.</p><ul>{studyPlan.days?.map((item) => <li key={item.date}>{item.date}: {item.title} — {item.practice}<br /><small>Look up: {item.resource_to_look_up}</small></li>)}</ul><button onClick={async () => {
                try { await interviewRequest(`/interviews/study-plan/${studyPlan.plan_id}/confirm`, { method: "POST" }); setStudyPlan({ ...studyPlan, reminders_created: true }); }
                catch (error) { setCoachError(error.message); }
              }} disabled={studyPlan.reminders_created}>Confirm daily reminders</button></>}
            </section>
            <section className="coach-card">
              <h3>Quick drills</h3>
              <div className="inline-controls"><select aria-label="Drill type" id="drill-type">{["quantitative", "logical", "verbal", "tell_me_about_yourself", "why_this_company", "salary_negotiation"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select><button onClick={() => startQuickDrill(document.getElementById("drill-type")?.value || "quantitative")}>Start drill</button></div>
              {quickDrill && <><p>{quickDrill.prompt}</p>{quickDrill.draft && <p className="coach-note">Profile-based draft below: edit it into your own 60-90 second version. Submitting confirms that you approve the version you wrote.</p>}{quickDrill.company_research?.map((result) => <p key={result.url}><a href={result.url} target="_blank" rel="noreferrer">{result.title}</a><br /><small>{result.snippet}</small></p>)}
                <form className="answer-form" onSubmit={submitQuickDrill}><label htmlFor="drill-answer">Your response {quickDrill.time_limit_seconds ? `(${drillSecondsLeft ?? quickDrill.time_limit_seconds}s left)` : ""}</label><textarea id="drill-answer" value={drillAnswer} onChange={(event) => setDrillAnswer(event.target.value)} /><button disabled={!drillAnswer.trim() || Boolean(drillFeedback)}>Submit drill</button></form>
                {drillFeedback && <div><strong>Score: {drillFeedback.score}/10</strong><pre>{JSON.stringify(drillFeedback.feedback, null, 2)}</pre></div>}
              </>}
            </section>
            {prepResults && <section className="coach-card prep-card"><h3>Interview day prep · {prepResults.company} / {prepResults.role}</h3><ul>{prepResults.checklist?.map((item) => <li key={item}>{item}</li>)}</ul><p>{prepResults.company_research_summary}</p>{prepResults.company_research?.map((item) => <p key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a><br /><small>{item.snippet}</small></p>)}<h4>Likely questions</h4><ol>{prepResults.likely_questions?.map((item) => <li key={item.question}>{item.question}</li>)}</ol><h4>Questions to ask</h4><ul>{prepResults.questions_to_ask?.map((item) => <li key={item}>{item}</li>)}</ul><p>Prepare for listed gaps: {prepResults.gaps_to_prepare?.join(", ") || "No Stage 5 match gaps recorded."}</p></section>}
            <section className="coach-card progress-card">
              <div className="coach-card-heading"><h3>Progress</h3><button onClick={loadInterviewProgress}>Refresh</button></div>
              <p>{progress?.sessions_count || 0} completed sessions · {progress?.current_streak_days || 0}-day streak</p>
              <p>{progress?.message}</p>
              {Object.entries(progress?.by_category || {}).map(([name, score]) => <div className="progress-row" key={`category-${name}`}><span>Category · {name}</span><div><i style={{ width: `${score * 10}%` }} /></div><b>{score}/10</b></div>)}
              {Object.entries(progress?.by_skill || {}).map(([name, score]) => <div className="progress-row" key={`skill-${name}`}><span>Skill · {name}</span><div><i style={{ width: `${score * 10}%` }} /></div><b>{score}/10</b></div>)}
              {!!progress?.score_trends?.length && <div className="trend-list">{progress.score_trends.slice(-8).map((item) => <div key={item.session_id}><span>{new Date(item.date).toLocaleDateString()}</span><strong>{item.type}</strong><b>{item.score}/10</b></div>)}</div>}
              <div className="inline-controls"><button onClick={async () => {
                if (!window.confirm("Delete all interview sessions, scores, coding problems and study plans?")) return;
                try { await interviewRequest("/interviews?confirm=true", { method: "DELETE" }); setInterview(null); setQuestion(null); setReport(null); setFeedback(null); setQuickDrill(null); setStudyPlan(null); loadInterviewProgress(); }
                catch (error) { setCoachError(error.message); }
              }}>Delete all interview data</button>{interview && <button onClick={async () => {
                if (!window.confirm("Delete this interview session and its scores?")) return;
                try { await interviewRequest(`/interviews/${interview.id}`, { method: "DELETE" }); setInterview(null); setQuestion(null); setReport(null); setFeedback(null); loadInterviewProgress(); }
                catch (error) { setCoachError(error.message); }
              }}>Delete this session</button>}</div>
            </section>
          </div>
        </section>
      )}
      {activeJobPanel && (
        <section className="jobs-panel" aria-label={`${activeJobPanel} panel`}>
          <div className="memory-heading"><span>{activeJobPanel.toUpperCase()}</span><button className="panel-close" onClick={() => setActiveJobPanel(null)}>Close</button></div>
          {activeJobPanel === "profile" && profile && (
            <div className="job-panel-list">
              <label>Name<input defaultValue={profile.full_name} /></label>
              <label>Email<input defaultValue={profile.email} /></label>
              <label>Location<input defaultValue={profile.location} /></label>
              <label>Target roles<input defaultValue={(profile.target_roles || []).join(", ")} /></label>
              <label>Skills<input defaultValue={(profile.skills || []).join(", ")} /></label>
              <button onClick={async (event) => {
                const fields = event.currentTarget.parentElement.querySelectorAll("input");
                await fetch(`${API_URL}/profile`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ full_name: fields[0].value, email: fields[1].value, location: fields[2].value, target_roles: fields[3].value.split(',').map((value) => value.trim()).filter(Boolean), skills: fields[4].value.split(',').map((value) => value.trim()).filter(Boolean) }) });
                loadProfile();
              }}>Save Profile</button>
              <button onClick={async () => { await fetch(`${API_URL}/jobs/fetch`, { method: "POST" }); loadJobs(); }}>Fetch Jobs Now</button>
            </div>
          )}
          {activeJobPanel !== "profile" && (
            <div className="job-panel-list">
              {jobs.filter((job) => activeJobPanel !== "tracker" || !["new", "ignored"].includes(job.status)).map((job) => (
                <article className={`job-item ${job.scam_risk ? "scam" : ""}`} key={job.id}>
                  <div className="job-meta"><strong>{job.company}</strong><span>{job.match_score}%</span></div>
                  <a href={job.url} target="_blank" rel="noreferrer">{job.title}</a>
                  <p>{job.match_reason || "Not scored yet."}</p>
                  {!!job.gaps?.length && <small>Gaps: {job.gaps.join(", ")}</small>}
                  <div className="job-actions">
                    <button onClick={() => updateJobStatus(job.id, "saved")}>Save</button>
                    <button onClick={() => updateJobStatus(job.id, "ignored")}>Ignore</button>
                    <button onClick={async () => { await fetch(`${API_URL}/jobs/${job.id}/tailor-resume`, { method: "POST" }); }}>Tailor Resume</button>
                    <button onClick={async () => { await fetch(`${API_URL}/jobs/${job.id}/cover-letter?tone=formal`, { method: "POST" }); }}>Cover Letter</button>
                    <button onClick={() => beginInterview({ job_id: String(job.id), role: job.title, source: "job", type: "full_mixed" })}>Practice</button>
                    <button onClick={() => prepareJobInterview(job.id)}>Interview prep</button>
                  </div>
                  {activeJobPanel === "tracker" && <select value={job.status} onChange={(event) => updateJobStatus(job.id, event.target.value)}>
                    {["new", "saved", "applied", "interview", "offer", "rejected", "ignored"].map((status) => <option key={status}>{status}</option>)}
                  </select>}
                </article>
              ))}
              {!jobs.length && <p className="news-empty">No jobs found yet.</p>}
            </div>
          )}
        </section>
      )}
      {showMemory && (
        <section className="memory-panel" aria-label="Memory controls">
          <div className="memory-heading">
            <span>MEMORIES</span>
            <label><input type="checkbox" checked={memoryLearning} onChange={async (event) => {
              const enabled = event.target.checked;
              await fetch(`${API_URL}/memory-settings?enabled=${enabled}`, { method: "PATCH" });
              setMemoryLearning(enabled);
            }} /> Learning</label>
          </div>
          <div className="memory-list">
            {memories.map((memory) => (
              <article className="memory-item" key={memory.id}>
                <select value={memory.category} onChange={async (event) => {
                  const category = event.target.value;
                  await fetch(`${API_URL}/memories/${memory.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category }) });
                  loadMemories();
                }}>
                  {["preference", "skill", "goal", "personal", "work", "other"].map((category) => <option key={category}>{category}</option>)}
                </select>
                <input defaultValue={memory.content} onBlur={async (event) => {
                  await fetch(`${API_URL}/memories/${memory.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: event.target.value }) });
                  loadMemories();
                }} />
                <button onClick={async () => {
                  await fetch(`${API_URL}/memories/${memory.id}`, { method: "DELETE" });
                  loadMemories();
                }}>Delete</button>
              </article>
            ))}
            {!memories.length && <p className="news-empty">No memories stored yet.</p>}
          </div>
        </section>
      )}
    </main>
  );
}
