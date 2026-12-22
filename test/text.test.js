import assert from "node:assert/strict";
import { test } from "node:test";
import { csvField, diffWords, isRewrite, parseReply, sentenceFeeder, toCsv } from "../public/js/text.js";

test("chat reply: the correction is separated from the answer", () => {
  const p = parseReply("Nice!\n---\n✏️ Better: I went home.\n💡 Why: pasado de go", "chat", "I go home");
  assert.deepEqual([p.reply, p.better, p.why], ["Nice!", "I went home.", "pasado de go"]);
});

test("a correction equal to the message is no correction", () => {
  assert.equal(parseReply("Nice!\n---\n✏️ Better: I went home.\n💡 Why: perfect", "chat", "i went home").better, "");
  const p = parseReply("✏️ I went home.\n---\nPerfecto", "correct", "I went home");
  assert.deepEqual([p.ok, p.better], [true, ""]);
});

test("correct mode: praise without notes, and notes without the tick", () => {
  assert.deepEqual(parseReply("✅ I went home.\n---", "correct", "I went home.").notes, []);
  const p = parseReply("✏️ I am 25.\n---\n❌ I have 25 → I am 25: edad", "correct", "I have 25");
  assert.deepEqual(p.notes, [{ kind: "fix", text: "I have 25 → I am 25: edad" }]);
});

test("the separator is held back while it streams", () => {
  for (const raw of ["Nice!\n-", "Nice!\n--", "Nice!\n---"]) assert.equal(parseReply(raw, "chat", "x", false).reply, "Nice!");
});

test("word diff marks only what changed", () => {
  assert.deepEqual(diffWords("Yesterday I go home.", "Yesterday I went home."), ["Yesterday", " I", " ", { del: "go", ins: "went" }, " home", "."]);
  assert.equal(diffWords("I went home", "I went home."), null);
  assert.equal(isRewrite("Quiero hablar de mi trabajo", "I want to talk about my job"), true);
});

test("speech gets one finished sentence at a time", () => {
  const said = [];
  const feed = sentenceFeeder((s) => said.push(s));
  feed("Hi Mr. Smith! How a");
  feed("Hi Mr. Smith! How are you?", true);
  assert.deepEqual(said, ["Hi Mr. Smith!", "How are you?"]);
});

test("CSV escapes quotes and neutralizes spreadsheet formulas", () => {
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  for (const bad of ["=1+1", "+1", "-1", "@x", " =1"]) assert.ok(csvField(bad).startsWith("\"'"));
  assert.match(toCsv([{ original: "a", corrected: "b", note: "c", t: 0 }], ["A", "B"]), /#columns:A,B\r\n"a","b","c",/);
});
