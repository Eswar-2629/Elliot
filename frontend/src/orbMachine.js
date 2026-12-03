export const initialOrbState = {
  mode: "idle",
  label: "SYSTEM IDLE",
  detail: "Ready for your request",
  eventId: 0,
};

const transientDurations = {
  LISTENING_PREVIEW: 1800,
  REPLY_RECEIVED: 2200,
  REQUEST_FAILED: 1600,
  REMINDER_DUE: 5200,
  NEWS_ALERT: 5200,
};

export function orbEventDuration(eventType) {
  return transientDurations[eventType] || 0;
}

export function orbStateReducer(state, event) {
  if (event.type === "RESET") {
    return state.eventId === event.eventId ? { ...initialOrbState, eventId: event.eventId } : state;
  }

  const eventId = event.eventId;
  switch (event.type) {
    case "REQUEST_STARTED":
      return { mode: "thinking", label: "THINKING", detail: "Processing your request", eventId };
    case "TOOL_STARTED":
      return {
        mode: "using-tool",
        label: "USING TOOL",
        detail: event.toolName ? `Running ${event.toolName}` : "Tool activity",
        eventId,
      };
    case "TOOL_FINISHED":
      return {
        mode: "thinking",
        label: "THINKING",
        detail: event.toolName ? `Finished ${event.toolName}` : "Continuing your request",
        eventId,
      };
    case "REPLY_RECEIVED":
      return {
        mode: "speaking",
        label: "RESPONSE READY",
        detail: "Text reply received - voice output is not connected",
        eventId,
      };
    case "REQUEST_FAILED":
      return { mode: "error", label: "REQUEST ERROR", detail: "The request could not be completed", eventId };
    case "REMINDER_DUE":
      return { mode: "alert", label: "ALERT - REMINDER", detail: event.detail || "A reminder is due", eventId };
    case "NEWS_ALERT":
      return { mode: "alert", label: "ALERT - NEWS", detail: event.detail || "Important news arrived", eventId };
    case "LISTENING_PREVIEW":
      return {
        mode: "listening",
        label: "LISTENING · PREVIEW",
        detail: "Microphone input is not connected",
        eventId,
      };
    default:
      return state;
  }
}
