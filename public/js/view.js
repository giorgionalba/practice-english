// Builds the page: what the learner wrote, the marks on it, and the reply slips.
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";
import { settings } from "./store.js";
import { diffWords, isRewrite, parseReply } from "./text.js";
import { canSpeak, toggleReading } from "./speech.js";

const ABOVE_MAX = 26; // longer fixes do not fit above the line and are written after the struck words

/** The learner's words with the fixes written in. Returns null if there is nothing to mark. */
export function markUp(original, corrected, { animate } = {}) {
  const ops = diffWords(original, corrected);
  if (!ops) return null;
  const marks = h("span", { class: animate ? "marks fresh" : "marks", "aria-hidden": "true" });
  let count = 0;
  ops.forEach((op, i) => {
    if (typeof op === "string") return marks.append(op);
    const { del, ins } = op;
    const long = Math.max(del.length, ins.length) > ABOVE_MAX;
    const fix = h("span", { class: "fix" + (long ? " long" : "") + (del ? "" : ins.length > 3 ? " added wide" : " added") });
    if (long) fix.append(h("del", {}, del), del && ins ? " " : "", h("ins", {}, ins));
    else fix.append(h("ins", {}, ins), h("del", {}, del));
    if (animate) fix.style.setProperty("--wait", Math.min(count++ * 140, 1400) + "ms");
    marks.append(fix);
    if (/^[^\s]/.test(ops[i + 1] ?? "")) marks.append("\u2060"); // keep the comma with its word
  });
  // screen readers get the plain sentence; the correction is read from the reply
  return [h("span", { class: "sr" }, original), marks];
}

/** One message of the learner. */
export function userTurn(msg) {
  const text = h("p", { class: "mine", lang: "en" }, msg.text);
  const el = h("li", { class: "turn me" }, text);
  let foot = null;
  return {
    el,
    correct(corrected, animate) {
      const marked = markUp(msg.text, corrected, { animate });
      if (marked) text.replaceChildren(...marked);
    },
    wellDone(animate) {
      el.classList.add("right");
      if (animate) el.classList.add("fresh");
      el.prepend(icon("tick"));
      text.after(h("p", { class: "praise" }, t("wellDone")));
    },
    fail(reason, { onRetry, onEdit, onSettings }) {
      foot?.remove();
      foot = h("div", { class: "failed" },
        h("p", {}, icon("alert"), h("span", {}, reason)),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn", onclick: onRetry }, icon("retry"), t("retry")),
          h("button", { type: "button", class: "btn", onclick: onEdit }, icon("pencil"), t("edit")),
          onSettings && h("button", { type: "button", class: "btn", onclick: onSettings }, icon("settings"), t("settings"))));
      el.append(foot);
    },
    pending() { foot?.remove(); foot = null; },
  };
}

function listenButton(label, text) {
  if (!canSpeak) return null;
  const button = h("button", { type: "button", class: "btn listen", "aria-label": label }, icon("listen"), h("span", {}, t("listen")));
  button.addEventListener("click", () => toggleReading(button, text()));
  return button;
}
export function showReading(button, on) {
  if (!(button instanceof HTMLElement)) return;
  button.classList.toggle("on", on);
  button.replaceChildren(icon(on ? "stop" : "listen"), h("span", {}, t(on ? "stopListening" : "listen")));
}

// Appends only what is new, so the browser does not lay out the whole text again.
function growText(node, text) {
  const old = node.data;
  if (text === old) return;
  if (text.startsWith(old)) node.appendData(text.slice(old.length));
  else node.data = text;
}

// "x → y: why" reads as the struck words, the fix and the reason.
function noteParts({ kind, text }) {
  if (kind === "natural") return [h("b", {}, t("natural")), " ", text.replace(/^more natural\s*:\s*/i, "")];
  const m = kind === "fix" && /^(.+?)\s*(?:→|[-=]>)\s*(.+?)(?:\s*:\s+(.*))?$/s.exec(text);
  return m ? [h("del", {}, m[1]), " ", h("ins", {}, m[2]), m[3] && h("span", {}, m[3])].filter(Boolean) : [text];
}

/** One reply. update() can run many times while it streams, finish() once. */
export function replyTurn({ mode, explainIn, original }) {
  const replyNode = document.createTextNode("");
  const reply = h("p", { class: "reply", lang: "en" }, replyNode);
  const status = h("p", { class: "status" }, icon("tick"), t("correct"));
  const waiting = h("p", { class: "waiting" }, h("span", { class: "sr" }, t("thinking")), h("i"), h("i"), h("i"));
  const slip = h("div", { class: "slip", "aria-busy": "true" }, waiting);
  const el = h("li", { class: "turn tutor" }, slip);
  let parsed = parseReply("", mode, original), fix = null, titled = null, betterNode, whyNode;

  const listen = listenButton(t("listenReply"), () => parsed.reply);

  const heading = () => t(isRewrite(original, parsed.better) ? "translated" : "better");
  function correction() {
    if (fix) return;
    betterNode = document.createTextNode(""); whyNode = document.createTextNode("");
    fix = h("div", { class: "correction" },
      h("h3", {}, heading()),
      h("p", { class: "better", lang: "en" }, betterNode),
      h("p", { class: "why", lang: explainIn }, whyNode));
    slip.append(fix);
  }
  function notes(list) {
    if (!fix) { fix = h("ul", { class: "notes", lang: explainIn }); slip.append(fix); }
    list.forEach((note, i) => {
      let li = fix.children[i];
      if (!li) fix.append((li = h("li")));
      if (li.dataset.text === note.text) return;
      li.dataset.text = note.text;
      li.replaceChildren(...noteParts(note));
    });
  }

  function update(raw, final = false) {
    parsed = parseReply(raw, mode, original, final);
    const first = parsed.ok ? status : reply;
    if ((parsed.reply || parsed.ok) && !first.isConnected) {
      waiting.remove(); reply.remove();
      slip.prepend(first);
    }
    if (!parsed.ok) growText(replyNode, parsed.reply);
    if (mode === "correct") {
      if (parsed.better && !titled && isRewrite(original, parsed.better)) slip.prepend((titled = h("h3", {}, t("translated"))));
      if (parsed.notes.length) notes(parsed.notes);
    }
    else if (parsed.better || parsed.why) {
      correction();
      growText(betterNode, parsed.better);
      growText(whyNode, parsed.why);
    }
    return parsed;
  }

  return {
    el, listen, update,
    finish(raw, note) {
      update(raw, true);
      waiting.remove();
      slip.removeAttribute("aria-busy");
      if (note) slip.append(h("p", { class: "aside" }, note));
      if (listen && parsed.reply) (parsed.ok ? status : reply).after(listen);
      if (fix && betterNode?.data) {
        const again = listenButton(t("listenBetter"), () => parsed.better);
        if (again) fix.append(again);
      }
      return parsed;
    },
  };
}

/** The first page: what this is and a few ways to begin. */
const STARTERS = {
  chat: ["Let's talk about my weekend.", "Ask me about my job.", "Can we practice a job interview?", "Help me order food at a restaurant."],
  correct: ["She don't like coffee.", "I have 25 years old.", "Yesterday I go to the cinema with my friends.", "I am agree with you."],
};
export function emptyPage(onStart) {
  const chat = settings.mode === "chat";
  return h("div", { class: "empty" },
    h("p", { class: "lead" }, t(chat ? "emptyChat" : "emptyCorrect")),
    h("p", {}, t(chat ? "emptyChatFiles" : "emptyCorrectFiles")),
    h("h2", { id: "starters" }, t(chat ? "startChat" : "startCorrect")),
    h("ul", { "aria-labelledby": "starters" }, ...STARTERS[settings.mode].map((s) =>
      h("li", {}, h("button", { type: "button", lang: "en", onclick: () => onStart(s) }, s)))));
}
