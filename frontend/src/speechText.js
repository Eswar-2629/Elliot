export function toSpeechText(markdown) {
  return String(markdown ?? "")
    .replace(/```[\w-]*\s*[\s\S]*?```/g, " Code block omitted. ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\n+/g, ". ")
    .replace(/([.!?])(?:\s*[.!?])+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitSpeechText(text, maxLength = 240) {
  const chunks = [];
  let remaining = text.trim();

  while (remaining.length > maxLength) {
    let sentenceBoundary = Math.max(
      remaining.lastIndexOf(". ", maxLength),
      remaining.lastIndexOf("? ", maxLength),
      remaining.lastIndexOf("! ", maxLength),
    );
    if (sentenceBoundary >= Math.floor(maxLength * 0.55)) {
      sentenceBoundary += 1;
    } else {
      sentenceBoundary = remaining.lastIndexOf(" ", maxLength);
    }
    if (sentenceBoundary <= 0) sentenceBoundary = maxLength;

    chunks.push(remaining.slice(0, sentenceBoundary).trim());
    remaining = remaining.slice(sentenceBoundary).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}
