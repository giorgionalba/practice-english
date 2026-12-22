// Pure text helpers: no DOM here, so everything can be tested in Node.

const SEPARATOR = /(?:^|\n)[ \t]*-{3,}[ \t]*(?:\n|$)|\n(?=\s*✏\uFE0F?\s*Better\b)/i;
const LABEL = /^(?:better|why|mejor|por qu[eéê]|melhor|mieux|pourquoi|meglio|perch[eé]|besser|warum)\s*:\s*/i;
const MARKS = /[\u2705\u270F\u274C\u2714\u2713\u{1F4A1}\u{1F5E3}\uFE0F]/gu;

const clean = (s) => s.replace(/\*\*/g, "").trim();
const unquote = (s) => s.replace(/^["“](.*)["”]$/s, "$1");

/** Splits raw model text into the reply and the correction part. While streaming, half-written separators are held back. */
export function splitReply(raw, final = true) {
  const m = SEPARATOR.exec(raw);
  if (m) return { reply: clean(raw.slice(0, m.index)), rest: raw.slice(m.index + m[0].length) };
  const reply = final ? raw : raw.replace(/(?:^|\n)[ \t]*-{1,2}[ \t]*$/, "").replace(/\n\s*✏[^\n]{0,8}$/, "").replace(/\*$/, "");
  return { reply: clean(reply), rest: "" };
}

/**
 * Turns raw model text into { reply, ok, better, why, notes }.
 * A "correction" with the learner's own words is no correction: the model adds one now and then.
 * While streaming, `better` stays empty until its line is complete.
 */
export function parseReply(raw, mode, original = "", final = true) {
  const { reply, rest } = splitReply(raw, final);
  const lines = clean(rest).split("\n").map((l) => l.trim()).filter(Boolean);

  if (mode === "correct") {
    const text = unquote(reply.replace(/^\s*(?:✅|✏)\uFE0F?\s*/u, "").replace(LABEL, ""));
    const done = final || rest !== "" || SEPARATOR.test(raw);
    const fixed = /^\s*✏/.test(reply), same = fixed && done && sameWords(text, original);
    const ok = same || /^\s*✅/.test(reply);
    const notes = lines.map((line) => ({
      kind: /^🗣/u.test(line) ? "natural" : /^❌/.test(line) ? "fix" : "plain",
      text: line.replace(MARKS, "").replace(/\s{2,}/g, " ").trim(),
    })).filter((n) => n.text);
    return { reply: text, ok, better: fixed && done && !same ? text : "", why: notes.map((n) => n.text).join("\n"), notes };
  }

  const out = { better: [], why: [] };
  let into = "better";
  for (const line of lines) {
    if (/^✏/.test(line)) into = "better";
    else if (/^💡/u.test(line)) into = "why";
    out[into].push(line.replace(/^(?:✏|💡)\uFE0F?\s*/u, "").replace(LABEL, ""));
  }
  const better = unquote(out.better.join("\n").trim()), why = out.why.join("\n").trim();
  if ((!final && !why) || sameWords(better, original)) return { reply, ok: false, better: "", why: "", notes: [] };
  return { reply, ok: false, better, why, notes: [] };
}

// ---------- word diff ----------

const words = (s) => [...s.matchAll(/[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu)]
  .map((m) => ({ start: m.index, end: m.index + m[0].length, key: m[0].replace(/’/g, "'").toLowerCase() }));

export const sameWords = (a, b) => {
  const [x, y] = [a, b].map((s) => words(s).map((w) => w.key).join(" "));
  return x !== "" && x === y;
};

function table(a, b) {
  const n = a.length, m = b.length, w = m + 1, lcs = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i].key === b[j].key ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  return lcs;
}
const TOO_LONG = 1_000_000;
const fewShared = (lcs, a, b) => lcs[0] / Math.max(a.length, b.length) < 0.35;

/** True when almost nothing of the original is left, as when the learner wrote in Spanish. */
export function isRewrite(before, after) {
  const a = words(before), b = words(after);
  return !!a.length && !!b.length && a.length * b.length <= TOO_LONG && fewShared(table(a, b), a, b);
}

/**
 * Word diff between what the learner wrote and the corrected version.
 * Returns a list of strings (unchanged text) and { del, ins } objects, or null when there is nothing
 * useful to mark: same words, or rewritten so much that marking every word would only be noise.
 * Case and punctuation are ignored: the tutor never counts them as mistakes.
 */
export function diffWords(before, after) {
  const a = words(before), b = words(after);
  const n = a.length, m = b.length;
  if (!n || !m || n * m > TOO_LONG) return null;

  const w = m + 1, lcs = table(a, b);
  if ((lcs[0] === n && n === m) || fewShared(lcs, a, b)) return null;

  const out = [];
  let at = 0; // how much of `before` is already in the output
  for (let i = 0, j = 0; i < n || j < m; ) {
    if (i < n && j < m && a[i].key === b[j].key) {
      out.push(before.slice(at, a[i].end));
      at = a[i].end;
      i++; j++;
      continue;
    }
    const i0 = i, j0 = j;
    while ((i < n || j < m) && !(i < n && j < m && a[i].key === b[j].key)) {
      if (j >= m || (i < n && lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) i++; else j++;
    }
    const ins = j > j0 ? after.slice(b[j0].start, b[j - 1].end) : "";
    if (i > i0) {
      out.push(before.slice(at, a[i0].start), { del: before.slice(a[i0].start, a[i - 1].end), ins });
      at = a[i - 1].end;
    } else if (i0 > 0) out.push(" ", { del: "", ins }); // right after the previous word, before its punctuation
    else out.push({ del: "", ins }, " ");
  }
  out.push(before.slice(at));
  return out.filter((x) => x !== "");
}

// ---------- speech ----------

const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|a\.m|p\.m)|\b[A-Z])\.$/;

/** Feeds growing text and calls `say` once per finished sentence. */
export function sentenceFeeder(say) {
  let done = 0;
  return (text, final = false) => {
    const re = /[.!?…]+["”')]*(?=\s)|\n/g;
    re.lastIndex = done;
    for (let m; (m = re.exec(text)); ) {
      const end = m.index + m[0].length, part = text.slice(done, end);
      if (ABBREVIATION.test(part)) continue;
      done = end;
      if (/[\p{L}\p{N}]/u.test(part)) say(part.trim());
    }
    if (final) {
      const tail = text.slice(done);
      done = text.length;
      if (/[\p{L}\p{N}]/u.test(tail)) say(tail.trim());
    }
  };
}

export const speakable = (s) => s.replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D|[*_#`]/gu, "").trim();

// ---------- CSV ----------

/** Quotes a field. Text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvField(value) {
  let s = String(value ?? "").replace(/\r\n?/g, "\n");
  if (/^\s*[=+\-@＝＋－＠]|^[\t\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

/** CSV with the header lines Anki understands; the BOM keeps accents right in Excel. */
export function toCsv(entries, columns) {
  const head = ["#separator:Comma", "#html:false", "#columns:" + columns.map((c) => c.replace(/,/g, " ")).join(",")];
  const rows = entries.map((e) => [e.original, e.corrected, e.note, new Date(e.t).toLocaleDateString("sv")].map(csvField).join(","));
  return "\uFEFF" + [...head, ...rows].join("\r\n") + "\r\n";
}
