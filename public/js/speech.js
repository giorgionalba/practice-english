import { settings } from "./store.js";
import { sentenceFeeder, speakable } from "./text.js";

// ---------- reading aloud ----------
const synth = window.speechSynthesis;
export const canSpeak = !!synth && "SpeechSynthesisUtterance" in window;

const NOVELTY = /novelty|zarvox|bells|whisper|trinoids|bad news|good news|organ|cellos|boing|bubbles|jester|superstar|albert|fred|junior|kathy|ralph|bahh|noticias|campanas|susurro|pitidos|órgano|violonchelos|cuerdas|burbujas|bufón|superestrella|rebote|espectro|zumbido|robot|grandma|grandpa|rocko|reed|sandy|shelley|flo|eddy|wobble/i;
function score(v) {
  let n = /^en[-_](US|GB)/i.test(v.lang) ? 10 : 5;
  if (/natural|neural|premium|enhanced/i.test(v.name)) n += 30; // Edge "Natural", macOS Premium/Enhanced
  if (/google/i.test(v.name)) n += 15;
  if (/samantha|ava|allison|serena|daniel|aria|jenny|guy/i.test(v.name)) n += 10;
  if (NOVELTY.test(v.name)) n -= 50;
  return n;
}

let voices = [];
/** Calls back with the English voices, best first, now and whenever the browser loads more. */
export function watchVoices(fn) {
  if (!canSpeak) return;
  const load = () => {
    voices = synth.getVoices().filter((v) => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a));
    fn(voices);
  };
  load();
  synth.addEventListener?.("voiceschanged", load);
}
const currentVoice = () => voices.find((v) => v.name === settings.voice) || voices[0];

let owner = null; // the button (or other token) that started the current speech
let pending = 0, closed = true, live = [], onOwner = () => {};
export const onSpeaking = (fn) => { onOwner = fn; };

function setOwner(next) {
  if (owner === next) return;
  const previous = owner;
  owner = next;
  onOwner(owner, previous);
}
export function stopSpeaking() {
  live = []; pending = 0; closed = true;
  if (canSpeak) synth.cancel();
  setOwner(null);
}

function say(sentence) {
  const text = speakable(sentence);
  if (!text) return;
  const u = new SpeechSynthesisUtterance(text);
  const voice = currentVoice();
  if (voice) u.voice = voice;
  u.lang = voice?.lang || "en-US";
  u.rate = settings.rate;
  live.push(u); // Chrome drops the events of utterances nobody references
  pending++;
  u.onend = u.onerror = () => {
    if (!live.includes(u)) return;
    live.splice(live.indexOf(u), 1);
    if (!--pending && closed) setOwner(null);
  };
  synth.speak(u);
}

/** Starts a reading that can grow while the text streams in: call it with the whole text so far. */
export function startReading(token) {
  stopSpeaking();
  if (!canSpeak) return () => {};
  closed = false;
  setOwner(token);
  const feed = sentenceFeeder(say);
  return (text, final = false) => {
    if (owner !== token) return; // stopped or replaced meanwhile
    feed(text, final);
    if (final) { closed = true; if (!pending) setOwner(null); }
  };
}
export function toggleReading(token, text) {
  if (owner === token) return stopSpeaking();
  startReading(token)(text, true);
}

/** iOS only allows speech that began in a tap, so the first tap "uses" it silently. */
let unlocked = false;
export function unlockSpeech() {
  if (unlocked || !canSpeak) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  synth.speak(u);
}

// ---------- dictation ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!Recognition;

const MIC_ERRORS = {
  "not-allowed": "mic_denied", "service-not-allowed": "mic_denied", "audio-capture": "mic_missing",
  network: "mic_network", "no-speech": "mic_silence",
};

/** handlers: onStart(), onText(text), onEnd({ text, cancelled }), onError(key) */
export function createMic({ onStart, onText, onEnd, onError }) {
  if (!canListen) return { listening: false, start() {}, stop() {}, cancel() {} };
  const rec = new Recognition();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = false;
  let text = "", cancelled = false;
  const mic = {
    listening: false,
    start() {
      if (mic.listening) return;
      text = ""; cancelled = false;
      stopSpeaking();
      try { rec.start(); mic.listening = true; onStart(); } catch { onError("mic_other"); }
    },
    stop() { if (mic.listening) rec.stop(); },
    cancel() { if (mic.listening) { cancelled = true; rec.abort(); } },
  };
  rec.onresult = (e) => {
    if (cancelled) return;
    text = Array.from(e.results, (r) => r[0].transcript).join("").trim();
    onText(text);
  };
  rec.onerror = (e) => { if (e.error !== "aborted") onError(MIC_ERRORS[e.error] || "mic_other"); };
  rec.onend = () => { mic.listening = false; onEnd({ text, cancelled }); };
  return mic;
}
