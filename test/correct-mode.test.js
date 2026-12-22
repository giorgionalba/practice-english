import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMessages } from "../lib/chat.js";

const messages = [
  { role: "user", content: "Hi there" },
  { role: "assistant", content: "Hello! How are you?" },
  { role: "user", content: "I am agree" },
];

test("correct mode sends only the last message, chat mode keeps the conversation", () => {
  assert.deepEqual(buildMessages({ messages, mode: "correct" }).slice(1), [{ role: "user", content: "I am agree" }]);
  assert.equal(buildMessages({ messages, mode: "chat" }).length, 4);
});

test("correct mode still gets the attached files", () => {
  const documents = [{ name: "a.txt", mime: "text/plain", data: Buffer.from("hello").toString("base64") }];
  const [, last] = buildMessages({ messages, documents, mode: "correct" });
  assert.match(last.content[1].text, /hello/);
  assert.match(last.content.at(-1).text, /I am agree$/);
});
