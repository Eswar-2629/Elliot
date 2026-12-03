import assert from "node:assert/strict";
import test from "node:test";
import { splitSpeechText, toSpeechText } from "./speechText.js";

test("converts markdown links and omits fenced code from speech", () => {
  const spoken = toSpeechText("## Summary\nSee [the report](https://example.com).\n```js\nalert(1)\n```");

  assert.equal(spoken, "Summary. See the report. Code block omitted.");
});

test("splits long speech into bounded, non-empty chunks", () => {
  const text = `${"First sentence. ".repeat(20)}Final sentence.`;
  const chunks = splitSpeechText(text, 64);

  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length > 0 && chunk.length <= 64));
  assert.equal(chunks.join(" "), text);
});
