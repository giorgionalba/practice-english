import { settings } from "./store.js";

const es = {
  password: "Clave", enter: "Entrar", entering: "Entrando…", otherLang: "English",
  mode: "Modo", modeChat: "Conversación", modeCorrect: "Corrección",
  new: "Nueva", newLong: "Nueva conversación", notebook: "Cuaderno", settings: "Ajustes",
  conversation: "Conversación", message: "Mensaje",
  phChat: "Escribí o hablá en inglés", phCorrect: "Escribí una oración en inglés", phListening: "Hablá en inglés…",
  attach: "Adjuntar archivos", mic: "Hablar", micStop: "Terminar y enviar", micCancel: "Cancelar sin enviar",
  send: "Enviar", stop: "Detener la respuesta", listening: "Escuchando. Se envía cuando dejás de hablar.",
  drop: "Soltá los archivos acá", removeFile: "Quitar {name}", toEnd: "Ir al final",
  emptyChat: "Escribí o hablá en inglés. Te respondo y te marco los errores.",
  emptyChatFiles: "También podés adjuntar un PDF, un texto o una imagen y conversar sobre eso.",
  emptyCorrect: "Escribí o decí una oración en inglés y te la corrijo.",
  emptyCorrectFiles: "Acá no hay charla: solo la corrección y el porqué.",
  startChat: "Para empezar", startCorrect: "Probá con una de estas, tienen errores",
  listen: "Escuchar", listenReply: "Escuchar la respuesta", listenBetter: "Escuchar la versión corregida", stopListening: "Parar",
  better: "Corregido", translated: "En inglés se dice", natural: "Más natural:", correct: "Está bien, no hay nada que corregir.", wellDone: "Muy bien",
  truncated: "La respuesta quedó cortada porque era muy larga.", stopped: "Detuviste la respuesta.",
  thinking: "Esperando la respuesta", notSent: "No se envió.",
  retry: "Reintentar", edit: "Editar", undo: "Deshacer", close: "Cerrar", dismiss: "Cerrar aviso",
  sLang: "Idioma de la app", sExplain: "Explicar los errores en", sSpeak: "Leer las respuestas en voz alta",
  sVoice: "Voz", sRate: "Velocidad", sTest: "Probar la voz", sNoVoices: "No hay voces en inglés en este dispositivo",
  sNoSpeech: "Este navegador no puede leer en voz alta.",
  sMicNote: "Cuando dictás, el navegador puede mandar el audio a su fabricante para transcribirlo (Chrome, a Google). Esta app recibe solo el texto.",
  sNoMic: "Este navegador no tiene dictado. Probá con Chrome, Edge o Safari.",
  pLabel: "Quién responde", pServer: "Este servidor", pCustom: "Otro (compatible con OpenAI)", pChoose: "Elegí un proveedor",
  p_local: "gratis, local", p_free: "nivel gratuito", p_paid: "con tu clave",
  pUrl: "URL base", pModel: "Modelo", pKey: "Clave de API", pKeyLink: "Conseguir una clave",
  pKeyNote: "La clave se guarda solo en este navegador. En cada mensaje pasa por el servidor de la app para llegar al proveedor; ahí no se guarda ni se registra.",
  pHintNone: "Este servidor no trae un modelo propio. Con tu clave de un proveedor con nivel gratuito podés practicar sin pagar.",
  pHintServer: "Usa el modelo que configuró quien instaló la app: {model}.",
  pHintCustom: "Quien administra el servidor tiene que permitir la URL en LLM_ALLOWED_URLS.",
  pHint_local: "{name} tiene que estar abierto, con el modelo descargado, en la misma computadora que el servidor de esta app.",
  pHint_free: "{name} tiene un nivel gratuito con límites de uso. Puede usar lo que escribís para mejorar sus modelos: revisá sus condiciones.",
  pHint_paid: "{name} te cobra el uso a vos, según sus precios.",
  sData: "La conversación y el cuaderno se guardan solo en este navegador. Los archivos adjuntos no se guardan.",
  logout: "Salir",
  outTitle: "Salir", outText: "Si la computadora es compartida, dejá todo borrado.",
  outConversation: "Borrar la conversación de este navegador", outNotebook: "Borrar también el cuaderno", outKeys: "Borrar los proveedores y sus claves", cancel: "Cancelar",
  outFailed: "No se pudo cerrar la sesión en el servidor. Revisá la conexión y volvé a salir.",
  nbCount: "{n} correcciones", nbOne: "1 corrección", nbEmpty: "Todavía no hay correcciones. Cada error que te marque se guarda acá para repasar.",
  nbExport: "Exportar CSV (Anki)", nbClear: "Borrar todo", nbDelete: "Borrar esta corrección", nbMore: "Ver más",
  nbDeleted: "Corrección borrada.", nbCleared: "Cuaderno vacío.", newDone: "Empezaste una conversación nueva.",
  csv: ["Original", "Corregido", "Nota", "Fecha"],
  fType: "No se puede usar {name}. Sirven PDF, TXT, MD, CSV, JSON e imágenes.",
  fSize: "{name} no entra: los archivos pueden sumar hasta 3 MB en total.",
  fCount: "Se pueden adjuntar hasta 5 archivos.", fRead: "No se pudo leer {name}.", fEmpty: "{name} está vacío.",
  err_auth: "Se cerró tu sesión. Entrá de nuevo; tu mensaje sigue en el campo de texto.",
  err_bad_password: "Esa clave no es correcta.",
  err_too_many_attempts: "Demasiados intentos. Esperá unos minutos y probá de nuevo.",
  err_rate_limited: "Hay demasiados pedidos seguidos. Esperá un momento y reintentá.",
  err_bad_request: "El servidor no aceptó el mensaje. Probá acortarlo o quitar los adjuntos.",
  err_too_large: "El mensaje o los adjuntos son muy grandes. Quitá algún archivo y reintentá.",
  err_not_configured: "Al servidor le falta configuración. Quien lo instaló tiene que revisar APP_PASSWORD; si falta el modelo, elegí un proveedor en Ajustes.",
  err_upstream: "El modelo no respondió bien. Reintentá en unos segundos.",
  err_llm_setup: "Falta elegir quién responde. En Ajustes, elegí un proveedor y completá sus datos.",
  err_llm_url: "Este servidor no puede usar esa URL. Quien lo administra tiene que agregarla en LLM_ALLOWED_URLS.",
  err_llm_key: "El proveedor no aceptó tu clave de API. Revisala en Ajustes.",
  err_llm_request: "El proveedor rechazó el pedido. Revisá el nombre del modelo en Ajustes o quitá los adjuntos: puede que no los acepte.",
  err_llm_unreachable: "No se pudo conectar con el proveedor. Si es Ollama o LM Studio, fijate que esté abierto en la computadora del servidor.",
  err_llm_quota: "Llegaste al límite de tu proveedor, o te quedaste sin crédito. Esperá un rato o elegí otro en Ajustes.",
  err_llm_pdf: "Este proveedor no acepta PDF. Quitalo, o pegá el texto en un archivo TXT.",
  err_timeout: "El modelo tardó demasiado. Reintentá.",
  err_network: "Se cortó la conexión. Revisá internet y reintentá.",
  tooLong: "El mensaje tiene {n} caracteres y el máximo es 4000. Acortalo para enviarlo.",
  mic_denied: "El micrófono está bloqueado. Dale permiso a este sitio en el navegador.",
  mic_missing: "No se encontró un micrófono.", mic_network: "El dictado necesita conexión a internet.",
  mic_silence: "No se escuchó nada. Probá de nuevo.", mic_other: "Falló el dictado. Probá de nuevo o escribí el mensaje.",
};

const en = {
  password: "Password", enter: "Enter", entering: "Entering…", otherLang: "Español",
  mode: "Mode", modeChat: "Conversation", modeCorrect: "Correction",
  new: "New", newLong: "New conversation", notebook: "Notebook", settings: "Settings",
  conversation: "Conversation", message: "Message",
  phChat: "Write or speak in English", phCorrect: "Write a sentence in English", phListening: "Speak in English…",
  attach: "Attach files", mic: "Speak", micStop: "Finish and send", micCancel: "Cancel without sending",
  send: "Send", stop: "Stop the reply", listening: "Listening. It sends when you stop talking.",
  drop: "Drop the files here", removeFile: "Remove {name}", toEnd: "Go to the end",
  emptyChat: "Write or speak in English. I reply and mark your mistakes.",
  emptyChatFiles: "You can also attach a PDF, a text file or an image and talk about it.",
  emptyCorrect: "Write or say a sentence in English and I correct it.",
  emptyCorrectFiles: "No conversation here: just the correction and the reason.",
  startChat: "To get started", startCorrect: "Try one of these, they have mistakes",
  listen: "Listen", listenReply: "Listen to the reply", listenBetter: "Listen to the corrected version", stopListening: "Stop",
  better: "Corrected", translated: "In English you say", natural: "More natural:", correct: "This is right, nothing to correct.", wellDone: "Well done",
  truncated: "The reply was cut off because it was too long.", stopped: "You stopped the reply.",
  thinking: "Waiting for the reply", notSent: "Not sent.",
  retry: "Try again", edit: "Edit", undo: "Undo", close: "Close", dismiss: "Dismiss",
  sLang: "App language", sExplain: "Explain mistakes in", sSpeak: "Read replies aloud",
  sVoice: "Voice", sRate: "Speed", sTest: "Test the voice", sNoVoices: "No English voices on this device",
  sNoSpeech: "This browser cannot read aloud.",
  sMicNote: "When you dictate, the browser may send the audio to its maker to transcribe it (Chrome sends it to Google). This app only receives the text.",
  sNoMic: "This browser has no dictation. Try Chrome, Edge or Safari.",
  pLabel: "Who answers", pServer: "This server", pCustom: "Other (OpenAI-compatible)", pChoose: "Choose a provider",
  p_local: "free, local", p_free: "free tier", p_paid: "your own key",
  pUrl: "Base URL", pModel: "Model", pKey: "API key", pKeyLink: "Get a key",
  pKeyNote: "The key is stored only in this browser. With each message it passes through the app's server to reach the provider; it is not stored or logged there.",
  pHintNone: "This server has no model of its own. With your key from a provider with a free tier you can practice without paying.",
  pHintServer: "Uses the model set up by whoever installed the app: {model}.",
  pHintCustom: "Whoever runs the server has to allow the URL in LLM_ALLOWED_URLS.",
  pHint_local: "{name} has to be running, with the model downloaded, on the same computer as this app's server.",
  pHint_free: "{name} has a free tier with usage limits. It may use what you write to improve its models: check its terms.",
  pHint_paid: "{name} charges you for what you use, at its own prices.",
  sData: "The conversation and the notebook are stored only in this browser. Attached files are not stored.",
  logout: "Log out",
  outTitle: "Log out", outText: "On a shared computer, leave nothing behind.",
  outConversation: "Delete the conversation from this browser", outNotebook: "Delete the notebook too", outKeys: "Delete the providers and their keys", cancel: "Cancel",
  outFailed: "Could not end the session on the server. Check your connection and log out again.",
  nbCount: "{n} corrections", nbOne: "1 correction", nbEmpty: "No corrections yet. Every mistake I mark is kept here for review.",
  nbExport: "Export CSV (Anki)", nbClear: "Delete all", nbDelete: "Delete this correction", nbMore: "Show more",
  nbDeleted: "Correction deleted.", nbCleared: "Notebook emptied.", newDone: "You started a new conversation.",
  csv: ["Original", "Corrected", "Note", "Date"],
  fType: "{name} can't be used. PDF, TXT, MD, CSV, JSON and images work.",
  fSize: "{name} doesn't fit: files can add up to 3 MB in total.",
  fCount: "You can attach up to 5 files.", fRead: "{name} could not be read.", fEmpty: "{name} is empty.",
  err_auth: "Your session ended. Log in again; your message is still in the text field.",
  err_bad_password: "That password is not correct.",
  err_too_many_attempts: "Too many attempts. Wait a few minutes and try again.",
  err_rate_limited: "Too many requests in a row. Wait a moment and try again.",
  err_bad_request: "The server did not accept the message. Try shortening it or removing the attachments.",
  err_too_large: "The message or its attachments are too large. Remove a file and try again.",
  err_not_configured: "The server is missing configuration. Whoever installed it should check APP_PASSWORD; if the model is missing, choose a provider in Settings.",
  err_upstream: "The model did not answer properly. Try again in a few seconds.",
  err_llm_setup: "Nobody is set up to answer yet. In Settings, choose a provider and fill in its details.",
  err_llm_url: "This server can't use that URL. Whoever runs it has to add it to LLM_ALLOWED_URLS.",
  err_llm_key: "The provider did not accept your API key. Check it in Settings.",
  err_llm_request: "The provider rejected the request. Check the model name in Settings, or remove the attachments: it may not take them.",
  err_llm_unreachable: "Could not connect to the provider. If it is Ollama or LM Studio, check that it is running on the server's computer.",
  err_llm_quota: "You reached your provider's limit, or ran out of credit. Wait a while or choose another one in Settings.",
  err_llm_pdf: "This provider does not take PDFs. Remove it, or paste its text into a TXT file.",
  err_timeout: "The model took too long. Try again.",
  err_network: "The connection dropped. Check your internet and try again.",
  tooLong: "The message has {n} characters and the limit is 4000. Shorten it to send it.",
  mic_denied: "The microphone is blocked. Allow it for this site in the browser.",
  mic_missing: "No microphone was found.", mic_network: "Dictation needs an internet connection.",
  mic_silence: "Nothing was heard. Try again.", mic_other: "Dictation failed. Try again or type the message.",
};

const dict = { es, en };
export const LANG_NAMES = { es: "Español", en: "English", pt: "Português", fr: "Français", it: "Italiano", de: "Deutsch" };

export function t(key, vars = {}) {
  const s = dict[settings.ui][key] ?? es[key] ?? key;
  return typeof s === "string" ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "") : s;
}
export const errorText = (code) => (es["err_" + code] ? t("err_" + code) : t("err_upstream"));

const locale = () => (settings.ui === "es" ? "es-AR" : "en");
export function longDate(time) {
  const s = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(time);
  return s[0].toUpperCase() + s.slice(1);
}

/** Fills static markup: data-t sets the text, data-t-label the accessible name. */
export function translatePage() {
  document.documentElement.lang = settings.ui;
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll("[data-t-label]")) {
    const label = t(el.dataset.tLabel);
    el.setAttribute("aria-label", label);
    if (el.matches("button")) el.title = label;
  }
}
