export const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export function websocketUrl(path) {
  const url = new URL(path, API_URL || window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
