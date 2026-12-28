import { $, h, icon } from "./dom.js";
import * as api from "./api.js";
import { conversation, llm, notebook, onExternalChange, session, setSetting, settings } from "./store.js";
import { LANG_NAMES, errorText, longDate, t, translatePage } from "./i18n.js";
import { isRewrite, toCsv } from "./text.js";
import { emptyPage, markUp, replyTurn, showReading, userTurn } from "./view.js";
import { canListen, canSpeak, createMic, onSpeaking, startReading, stopSpeaking, toggleReading, unlockSpeech, watchVoices } from "./speech.js";
import { addFiles, docs } from "./files.js";
import { connectionFor } from "./llm.js";

const MAX_CHARS = 4000;   // server limits
const MAX_HISTORY = 24;

const app = $("app"), page = $("page"), logEl = $("log"), input = $("input");
let log = conversation.load();  // { role, text, mode, explainIn, t, failed?, note? }
let run = null;                 // the request in flight: { ctrl, dropped, msg }

// ---------- notices ----------
let noticeTimer, noticeFn = null;
function notice(text, { action, fn } = {}) {
  clearTimeout(noticeTimer);
  noticeFn = fn || null;
  $("noticeText").textContent = text;
  $("noticeAction").textContent = action || "";
  $("noticeAction").hidden = !action;
  $("notice").hidden = false;
  noticeTimer = setTimeout(hideNotice, 6000 + text.length * 60);
}
function hideNotice() { clearTimeout(noticeTimer); $("notice").hidden = true; noticeFn = null; }
$("noticeAction").onclick = () => { const fn = noticeFn; hideNotice(); fn?.(); input.focus(); };
$("noticeClose").onclick = () => { hideNotice(); input.focus(); };

// ---------- scrolling: follow the text only while the reader is at the bottom ----------
let atEnd = true;
const toEnd = () => { page.scrollTop = log.length ? page.scrollHeight : 0; };
page.addEventListener("scroll", () => {
  atEnd = !log.length || page.scrollHeight - page.scrollTop - page.clientHeight < 60;
  $("toEnd").hidden = atEnd;
}, { passive: true });
const follow = () => { if (atEnd) toEnd(); else $("toEnd").hidden = false; };
$("toEnd").onclick = () => { atEnd = true; toEnd(); input.focus(); };
new ResizeObserver(() => { if (atEnd) toEnd(); }).observe(page);

// ---------- drawing the conversation ----------
function drawEmpty() {
  $("date").textContent = longDate(log[0]?.t || Date.now());
  $("empty").replaceChildren(...(log.length ? [] : [emptyPage(send)]));
}
function addUser(msg) {
  const view = userTurn(msg);
  logEl.append(view.el);
  return view;
}
function showFailure(msg, view) {
  view.fail(msg.failed === "stopped" ? t("stopped") : errorText(msg.failed), {
    onRetry: () => { if (run) return; dropMessage(msg, view); send(msg.text); },
    onSettings: /^(llm_|not_configured)/.test(msg.failed) && msg.failed !== "llm_pdf" && openSettings,
    onEdit: () => { if (run) return; dropMessage(msg, view); setInput([input.value.trim(), msg.text].filter(Boolean).join("\n")); input.focus(); },
  });
}
function dropMessage(msg, view) {
  log = log.filter((m) => m !== msg);
  view.el.remove();
  conversation.save(log);
  drawEmpty();
}
function mark(view, msg, parsed, animate) {
  if (msg.mode === "correct" && parsed.ok) view.wellDone(animate);
  else if (parsed.better) view.correct(parsed.better, animate);
}
function noteFor(msg) { return msg.note ? t(msg.note) : ""; }
function drawAll() {
  logEl.replaceChildren();
  drawEmpty();
  let last = null;
  for (const msg of log) {
    if (msg.role === "user") {
      last = { msg, ...addUser(msg) };
      if (msg.failed) showFailure(msg, last);
    } else {
      const reply = replyTurn({ ...msg, original: last?.msg.text });
      logEl.append(reply.el);
      const parsed = reply.finish(msg.text, noteFor(msg));
      if (last && !msg.note) mark(last, msg, parsed, false);
    }
  }
  atEnd = true;
  toEnd();
}

// ---------- sending ----------
function setBusy(on) {
  // the focused button is about to disappear: keep the keyboard user in the composer
  const lost = document.activeElement === $(on ? "send" : "stop");
  $("send").hidden = on;
  $("stop").hidden = !on;
  if (lost) input.focus();
}
function history() {
  return log.filter((m) => !m.failed).slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.text }));
}

async function send(raw) {
  const text = raw.trim();
  if (!text || run) return;
  if (text.length > MAX_CHARS) { setInput(text); notice(t("tooLong", { n: text.length })); return; }
  unlockSpeech();
  stopSpeaking();
  hideNotice();

  const { mode, explainIn } = settings;
  const msg = { role: "user", text, mode, t: Date.now() };
  const mine = (run = { ctrl: new AbortController(), dropped: false, msg });
  conversation.save([...log, { ...msg, failed: "network" }]); // what a reload finds if it happens mid-reply
  log.push(msg);
  const messages = history();
  drawEmpty();
  const view = addUser(msg);
  const reply = replyTurn({ mode, explainIn, original: text });
  logEl.append(reply.el);
  setInput("");
  setBusy(true);
  atEnd = true;
  toEnd();

  let all = "", frame = 0;
  const read = settings.speak ? startReading(reply.listen) : () => {};
  const draw = () => {
    frame = 0;
    read(reply.update(all).reply);
    follow();
  };
  try {
    const connection = connectionFor(llm.load(), await getProviders());
    if (mine.dropped) return;
    if (!connection.ready) throw new api.ApiError("llm_setup");
    const { truncated } = await api.chat(
      { llm: connection.llm, messages, documents: docs.map(({ name, mime, data }) => ({ name, mime, data })), mode, explainIn },
      { signal: mine.ctrl.signal, onDelta(delta) { all += delta; frame ||= requestAnimationFrame(draw); } },
    );
    cancelAnimationFrame(frame);
    if (mine.dropped) return;
    if (!all.trim()) throw new api.ApiError("upstream");
    settle(truncated ? "truncated" : "");
  } catch (e) {
    cancelAnimationFrame(frame);
    if (mine.dropped) return;
    if (e.name === "AbortError" && all.trim()) return settle("stopped");
    stopSpeaking();
    reply.el.remove();
    if (e.code === "auth") {
      dropMessage(msg, view);
      setInput([text, input.value.trim()].filter(Boolean).join("\n"));
      showCover(errorText("auth"));
      return;
    }
    if (!(e instanceof api.ApiError) && e.name !== "AbortError") console.error(e);
    msg.failed = e.name === "AbortError" ? "stopped" : e.code || "upstream";
    showFailure(msg, view);
    if (msg.failed !== "stopped") $("announce").textContent = errorText(msg.failed);
    conversation.save(log);
    follow();
  } finally {
    if (run === mine) { run = null; setBusy(false); }
  }

  function settle(note) {
    const answer = { role: "assistant", text: all, mode, explainIn, t: Date.now(), ...(note && { note }) };
    const parsed = reply.finish(all, noteFor(answer));
    if (note === "stopped") stopSpeaking(); else read(parsed.reply, true);
    log.push(answer);
    conversation.save(log);
    if (!note) { // half a correction would mark words that were fine
      mark(view, answer, parsed, true);
      if (parsed.better) {
        notebook.add({ id: crypto.randomUUID?.() || String(Math.random()), original: text, corrected: parsed.better, note: parsed.why, lang: explainIn, t: Date.now() });
      }
    }
    $("announce").textContent = [parsed.ok ? t("correct") : parsed.reply, mode === "chat" && parsed.better && `${t(isRewrite(text, parsed.better) ? "translated" : "better")}: ${parsed.better}`, parsed.why].filter(Boolean).join("\n");
    follow();
  }
}

function dropRun() {
  if (!run) return;
  run.dropped = true;
  run.msg.failed = "stopped";
  run.ctrl.abort();
  run = null;
  setBusy(false);
}

// ---------- composer ----------
const autosize = CSS.supports("field-sizing", "content") ? () => {} : () => {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
};
function setInput(text) { input.value = text; autosize(); }
input.addEventListener("input", autosize);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
});
function submit() {
  if (mic.listening) mic.stop(); else send(input.value); // while dictating, sending waits for the last words
}
$("composer").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
$("stop").onclick = () => run?.ctrl.abort();

let draft = "";
const mic = createMic({
  onStart() { draft = input.value.trim(); drawMic(true); hideNotice(); },
  onText(text) { setInput([draft, text].filter(Boolean).join(" ")); input.scrollTop = input.scrollHeight; },
  onError(key) { notice(t(key)); },
  onEnd({ text, cancelled }) {
    drawMic(false);
    if (cancelled) { setInput(draft); input.focus(); } else if (text) send(input.value);
  },
});
function drawMic(on) {
  const label = t(on ? "micStop" : "mic");
  $("mic").classList.toggle("on", on);
  $("mic").setAttribute("aria-label", label);
  $("mic").title = label;
  $("cancelMic").hidden = !on;
  $("listening").textContent = on ? t("listening") : "";
  input.readOnly = on;
  input.placeholder = t(on ? "phListening" : settings.mode === "chat" ? "phChat" : "phCorrect");
}
if (!canListen) $("mic").setAttribute("aria-disabled", "true");
$("mic").onclick = () => {
  if (!canListen) return notice(t("sNoMic"));
  if (run) return;
  unlockSpeech();
  if (mic.listening) mic.stop(); else mic.start();
};
$("cancelMic").onclick = () => mic.cancel();
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mic.listening) { e.preventDefault(); mic.cancel(); } });

// ---------- attachments ----------
function drawFiles() {
  $("files").replaceChildren(...docs.map((d) => h("li", {}, icon("file"), h("span", { title: d.name }, d.name),
    h("button", { type: "button", class: "btn only", "aria-label": t("removeFile", { name: d.name }), onclick() { docs.splice(docs.indexOf(d), 1); drawFiles(); input.focus(); } }, icon("close")))));
}
async function attach(files) {
  const problems = await addFiles(files, drawFiles);
  if (problems.length) notice([...new Set(problems.map((p) => t(p.key, p)))].join(" "));
}
$("attach").onclick = () => $("file").click();
$("file").onchange = () => { const files = [...$("file").files]; $("file").value = ""; attach(files); };
input.addEventListener("paste", (e) => {
  const files = [...e.clipboardData.files];
  if (!files.length || e.clipboardData.getData("text/plain")) return; // Office pastes text plus a picture of it
  e.preventDefault();
  attach(files);
});
const carriesFiles = (e) => !app.hidden && e.dataTransfer?.types.includes("Files") && !document.querySelector("dialog[open]");
addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); $("drop").hidden = !carriesFiles(e); } });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").hidden = true; });
addEventListener("drop", (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  $("drop").hidden = true;
  if (carriesFiles(e)) attach([...e.dataTransfer.files]);
});

// ---------- new conversation ----------
$("newChat").onclick = () => {
  dropRun(); stopSpeaking(); mic.cancel();
  if (log.length || docs.length) {
    const before = log, files = [...docs];
    notice(t("newDone"), { action: t("undo"), fn() { dropRun(); log = before; docs.splice(0, docs.length, ...files); conversation.save(log); drawAll(); drawFiles(); } });
  }
  resetConversation();
  input.focus();
};
function resetConversation() {
  log = [];
  docs.length = 0;
  conversation.clear();
  $("announce").textContent = "";
  drawAll();
  drawFiles();
}

// ---------- dialogs ----------
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return dialog.close();
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
}

// ---------- notebook ----------
const PAGE = 40;
let shown = PAGE, nbTimer;
function drawNotebook() {
  const list = notebook.load();
  $("nbActions").hidden = !list.length;
  $("nbCount").textContent = list.length === 1 ? t("nbOne") : t("nbCount", { n: list.length });
  const body = $("nbBody"), top = body.scrollTop;
  body.replaceChildren();
  if (!list.length) return body.append(h("p", {}, t("nbEmpty")));
  let day = "";
  for (const entry of list.slice(0, shown)) {
    const date = longDate(entry.t);
    if (date !== day) body.append(h("h3", {}, (day = date)));
    body.append(h("article", { class: "entry" },
      h("div", {},
        h("p", { class: "mine", lang: "en" }, ...(markUp(entry.original, entry.corrected) || [entry.original])),
        h("p", { class: "corrected", lang: "en" }, entry.corrected),
        entry.note && h("p", { class: "why", lang: entry.lang }, entry.note)),
      h("button", { type: "button", class: "btn only", "aria-label": t("nbDelete"), title: t("nbDelete"), onclick() {
        const before = notebook.load();
        notebook.remove(entry.id);
        notebookUndo(t("nbDeleted"), before);
      } }, icon("trash"))));
  }
  if (list.length > shown) body.append(h("button", { type: "button", class: "btn", onclick() { shown += PAGE; drawNotebook(); } }, t("nbMore")));
  body.scrollTop = top;
}
function notebookUndo(text, before) {
  drawNotebook();
  clearTimeout(nbTimer);
  $("nbNoticeText").textContent = text;
  $("nbNotice").hidden = false;
  $("nbUndo").onclick = () => { notebook.save(before); $("nbNotice").hidden = true; drawNotebook(); $("nbBody").focus(); };
  $("nbUndo").focus();
  nbTimer = setTimeout(() => { $("nbNotice").hidden = true; }, 9000);
}
$("nbBody").tabIndex = -1;
$("openNotebook").onclick = () => { shown = PAGE; $("nbNotice").hidden = true; drawNotebook(); $("notebook").showModal(); $("nbBody").scrollTop = 0; };
$("nbClear").onclick = () => { const before = notebook.load(); notebook.clear(); notebookUndo(t("nbCleared"), before); };
$("nbExport").onclick = () => {
  const url = URL.createObjectURL(new Blob([toCsv(notebook.load(), t("csv"))], { type: "text/csv;charset=utf-8" }));
  h("a", { href: url, download: `practice-english-${new Date().toLocaleDateString("sv")}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
onExternalChange("notebook", () => { if ($("notebook").open) drawNotebook(); });

// ---------- settings ----------
$("uiLang").append(new Option("Español", "es"), new Option("English", "en"));
$("explainIn").append(...Object.entries(LANG_NAMES).map(([code, name]) => new Option(name, code)));
$("uiLang").value = settings.ui;
$("explainIn").value = settings.explainIn;
$("speak").checked = settings.speak;
$("rate").value = settings.rate;
$("voiceOptions").hidden = !canSpeak;
$("noSpeech").hidden = canSpeak;
const drawRate = () => { $("rateValue").textContent = new Intl.NumberFormat(settings.ui, { minimumFractionDigits: 2 }).format(settings.rate) + "×"; };
const testVoice = () => toggleReading($("testVoice"), "Hi! This is how I sound.");

let voiceList = [];
function drawVoices(voices = voiceList) {
  voiceList = voices;
  const select = $("voice");
  select.disabled = !voices.length;
  select.replaceChildren(...(voices.length ? voices.map((v) => new Option(`${v.name} (${v.lang})`, v.name)) : [new Option(t("sNoVoices"), "")]));
  if (voices.some((v) => v.name === settings.voice)) select.value = settings.voice;
}
$("openSettings").onclick = openSettings;
function openSettings() {
  asking = null; // someone may have just signed in to a CLI in the terminal
  getProviders().catch(() => {}); // sending a message reports the problem
  $("settings").showModal();
}

// ---------- AI provider ----------
let providers = null, asking = null;
/** What the server offers. Asked once, and again after a failure or when Settings opens. */
function getProviders() {
  return (asking ??= api.llmInfo().then((info) => { providers = info; if (!isEditing()) drawProvider(); return info; }, (e) => { asking = null; throw e; }));
}
const isEditing = () => $("settings").open && ["llmUrl", "llmModel", "llmKey"].includes(document.activeElement?.id);
const cliName = (cli) => t(cli.id === "command" ? "pCommand" : "pMine", { name: cli.name }) + (cli.status === "ready" ? "" : ` (${t("p_" + cli.status)})`);
function drawProvider() {
  $("llmOptions").hidden = !providers;
  if (!providers) return;
  const saved = llm.load(), { id } = connectionFor(saved, providers);
  const preset = providers.presets.find((p) => p.id === id), mine = saved.options[id] ?? {};
  const cli = providers.clis.find((c) => `cli:${c.id}` === id);
  $("llm").replaceChildren(
    ...(id ? [] : [new Option(t("pChoose"), "")]),
    ...(providers.server ? [new Option(t("pServer"), "server")] : []),
    ...providers.clis.map((c) => new Option(cliName(c), `cli:${c.id}`)),
    ...providers.presets.map((p) => new Option(`${p.name} (${t("p_" + p.kind)})`, p.id)),
    new Option(t("pCustom"), "custom"));
  $("llm").value = id;
  $("llmUrlRow").hidden = id !== "custom";
  $("llmModelRow").hidden = !id || id === "server" || cli?.id === "command";
  $("llmKeyRow").hidden = !id || id === "server" || !!cli || preset?.kind === "local";
  $("llmUrl").value = mine.baseUrl ?? "";
  $("llmModel").value = mine.model ?? "";
  $("llmModel").placeholder = (preset ?? cli)?.model || (cli ? t("pPlanModel") : "");
  $("llmKey").value = mine.apiKey ?? "";
  $("llmHint").textContent = t(!id ? "pHintNone" : id === "server" ? "pHintServer" : id === "custom" ? "pHintCustom" : cli?.id === "command" ? "pHint_command" : "pHint_" + (cli?.status ?? preset.kind),
    { model: providers.server?.model, name: (preset ?? cli)?.name, command: cli?.login, url: cli?.url });
  $("llmKeyNote").hidden = $("llmKeyRow").hidden;
  $("llmKeyLink").hidden = !preset?.keyUrl;
  if (preset?.keyUrl) $("llmKeyLink").href = preset.keyUrl;
}
$("llm").onchange = () => { llm.choose($("llm").value); drawProvider(); };
for (const [field, key] of [["llmUrl", "baseUrl"], ["llmModel", "model"], ["llmKey", "apiKey"]]) {
  $(field).oninput = () => {
    llm.choose($("llm").value); // typing in the default provider's fields picks it
    llm.setOption($("llm").value, key, $(field).value.trim());
    if (key === "baseUrl") $("llmKey").value = llm.load().options.custom.apiKey; // cleared with the URL it was for
  };
}
$("uiLang").onchange = () => setLanguage($("uiLang").value);
$("explainIn").onchange = () => setSetting("explainIn", $("explainIn").value);
$("speak").onchange = () => { setSetting("speak", $("speak").checked); if (!settings.speak) stopSpeaking(); };
$("voice").onchange = () => { setSetting("voice", $("voice").value); stopSpeaking(); testVoice(); };
$("rate").oninput = () => { setSetting("rate", Number($("rate").value)); drawRate(); };
$("testVoice").onclick = testVoice;
onSpeaking((now, before) => {
  for (const [button, on] of [[before, false], [now, true]]) if (button?.classList?.contains("listen")) showReading(button, on);
});

function setLanguage(ui) {
  setSetting("ui", ui);
  $("uiLang").value = ui;
  translatePage();
  $("micNote").textContent = t(canListen ? "sMicNote" : "sNoMic");
  drawMic(mic.listening);
  drawVoices();
  drawRate();
  drawProvider();
  drawFiles();
  // a reply that is still arriving keeps its element; it is redrawn in the new language next time
  if (run) $("date").textContent = longDate(log[0]?.t || Date.now()); else drawAll();
}

for (const radio of document.querySelectorAll("input[name=mode]")) {
  radio.checked = radio.value === settings.mode;
  radio.onchange = () => { setSetting("mode", radio.value); drawMic(mic.listening); drawEmpty(); };
}

// ---------- cover: login and logout ----------
function showCover(message = "") {
  stopSpeaking(); mic.cancel(); hideNotice();
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  session.set(false);
  app.hidden = true;
  $("cover").classList.remove("open");
  $("cover").hidden = false;
  $("loginForm").hidden = false;
  $("loginError").textContent = message;
  $("password").value = "";
  $("password").focus();
}
function openApp(animate) {
  session.set(true);
  app.hidden = false;
  getProviders().then((info) => {
    if (!connectionFor(llm.load(), info).ready) notice(t("err_llm_setup"), { action: t("settings"), fn: openSettings });
  }, () => {});
  toEnd();
  const cover = $("cover");
  if (animate && !cover.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    cover.classList.add("open");
    cover.addEventListener("animationend", () => { cover.hidden = true; }, { once: true });
  } else cover.hidden = true;
  if (matchMedia("(pointer: fine)").matches) input.focus(); else page.focus(); // do not pop the phone keyboard
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = $("enter");
  if (button.getAttribute("aria-disabled")) return;
  button.setAttribute("aria-disabled", "true");
  button.textContent = t("entering");
  $("loginError").textContent = "";
  try {
    await api.login($("password").value);
    $("password").value = "";
    openApp(true);
  } catch (err) {
    $("loginError").textContent = errorText(err.code);
    $("password").select();
  } finally {
    button.removeAttribute("aria-disabled");
    button.textContent = t("enter");
  }
});
$("otherLang").onclick = () => setLanguage(settings.ui === "es" ? "en" : "es");

$("logout").onclick = () => {
  $("wipeConversation").checked = true;
  $("wipeNotebook").checked = false;
  $("wipeKeys").checked = true;
  $("leaving").showModal();
};
$("leavingForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  dropRun();
  const failed = await api.logout().then(() => false, () => true);
  docs.length = 0;
  setInput("");
  drawFiles();
  if ($("wipeConversation").checked) resetConversation(); else drawAll();
  if ($("wipeNotebook").checked) { notebook.clear(); $("nbBody").replaceChildren(); }
  if ($("wipeKeys").checked) { llm.clear(); drawProvider(); }
  $("announce").textContent = "";
  showCover(failed ? t("outFailed") : "");
});

// ---------- phone keyboard on iOS, which covers the page instead of resizing it ----------
const viewport = window.visualViewport;
viewport?.addEventListener("resize", () => {
  const covered = innerHeight - viewport.height > 80 && viewport.scale === 1;
  if (covered) document.documentElement.style.setProperty("--visible", viewport.height + "px");
  else document.documentElement.style.removeProperty("--visible");
  if (covered) scrollTo(0, 0);
});

// ---------- start ----------
setLanguage(settings.ui);
watchVoices(drawVoices);
if (session.get()) openApp(false); else $("loginForm").hidden = false;
api.me().then(() => { if (app.hidden) openApp(false); }, (e) => {
  if (e.code === "auth") { if (!app.hidden || !$("password").value) showCover(); } else if (app.hidden) $("loginError").textContent = errorText(e.code);
});
