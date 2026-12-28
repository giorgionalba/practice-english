# Practice English

English | [Español](README.es.md)

A simple, self-hosted web page to practice English: you write or speak, an AI tutor answers and corrects you.

![A conversation with corrections marked on the learner's message](docs/screenshots/conversation.png)

It is a small Node server and a page in plain HTML, CSS and JavaScript. You choose the AI: the Claude, ChatGPT, Google or Grok subscription you already pay for, a free model on your own computer, or an API key.

## What it does

- **Chat mode**: the tutor answers and keeps the conversation going. If you made mistakes, it adds a better version and explains why.
- **Correction mode**: it doesn't converse. It checks your sentence, corrects it, and lists what to change.
- **Corrections on your own message**: the changes are marked on the text you wrote.
- **Notebook**: your mistakes are kept in a list you can export as CSV and import into Anki.
- **Voice**: dictate your messages and listen to the replies, if your browser supports it.
- **Files**: upload PDFs, text files or images and talk about them. Up to 5 files, 3 MB in total.
- **Languages**: the interface is in Spanish or English. Explanations can be in Spanish, English, Portuguese, French, Italian or German.
- **Streaming**: replies appear as they are written.

![The notebook of mistakes](docs/screenshots/notebook.png)

The tutor is a language model. It can miss mistakes or correct something that was fine.

## Quick start

You need [Node.js](https://nodejs.org) 20 or later. One command downloads the app and starts it:

```bash
npx github:giorgionalba/practice-english
```

Open <http://localhost:3000> and enter the password that the terminal shows. It is always the same one. Then choose who answers in **Settings**.

To change the code, clone it instead: `git clone https://github.com/giorgionalba/practice-english.git`, then `npm install` and `npm start` in the folder. No `.env` is needed.

## Choosing the AI

Each person chooses in **Settings → Who answers**.

### With the subscription you already pay for

No API key. The app starts the provider's official program on your computer, where you are already signed in. Install it, sign in once, and open Settings.

| Subscription | Program | Sign in |
| --- | --- | --- |
| Claude | [Claude Code](https://code.claude.com/docs/en/setup) | `claude auth login` |
| ChatGPT | [Codex CLI](https://developers.openai.com/codex/cli) | `codex login` |
| Google AI | [Antigravity CLI](https://antigravity.google/download) | `agy login` |
| Grok | [Grok CLI](https://docs.grok.com/build/overview) | `grok login` |
| Another one | Any command | See below |

- It counts towards your plan's limits, and your provider's terms apply. Use it only for yourself.
- It only works with the app on your own computer, not on Vercel, in Docker, or on a server that others can reach.
- It takes text files, not images or PDFs. ChatGPT's reply appears all at once.
- The programs run with their tools turned off or denied, in an empty folder.
- **Another command**: in `.env`, set `LLM_COMMAND=["my-cli", "-p"]`. It gets the whole prompt on standard input and must write only the reply. It runs as is, so turn off its tools yourself.

Gemini CLI is not on the list because Google moved its personal plans to Antigravity CLI in June 2026.

### With a local model or an API

| Provider | Cost | Key | PDFs |
| --- | --- | --- | --- |
| [Ollama](https://ollama.com), [LM Studio](https://lmstudio.ai) | Free, on the server's computer | No | No |
| [Groq](https://console.groq.com/keys), [Google Gemini](https://aistudio.google.com/apikey) | Free tier with limits | Yours | No |
| [OpenRouter](https://openrouter.ai/keys) | Free models with limits, or paid | Yours | Yes, may be charged |
| [OpenAI](https://platform.openai.com/api-keys) | Paid | Yours | Yes |
| [Anthropic](https://platform.claude.com/settings/keys) | Paid | Yours | No |
| Other | Depends | Optional | Depends |

- **Default**: the server's own OpenRouter key, if it has one. If not, the app asks you to choose, or tries Ollama if no subscription is ready.
- **Local models** run next to the server, so they work when you run the app on your computer and not on Vercel. Images need a model that accepts them. LM Studio has no suggested model: type the ID it shows.
- **Long documents** may not fit in a local model's context. In Ollama you can [make it larger](https://docs.ollama.com/context-length).
- **Other URLs**: for safety, the server only calls the addresses above. Add yours to `LLM_ALLOWED_URLS`.
- Free tiers and model names change. Type another model ID in Settings if the suggested one stops working.

## Docker

In `.env`, set `APP_PASSWORD` and `SESSION_SECRET` (a long random string, such as the output of `openssl rand -hex 32`). Then:

```bash
docker build -t practice-english .
docker run --rm -p 3000:3000 --env-file .env practice-english
```

Docker keeps quotes in `--env-file` values as part of the value, so write them without quotes.

Inside the container, `localhost` is the container. To use Ollama on your computer, set `LLM_ALLOWED_URLS=http://host.docker.internal:11434/v1` and enter that URL in Settings, under "Other". On Linux, add `--add-host=host.docker.internal:host-gateway` and make Ollama listen beyond `127.0.0.1` (`OLLAMA_HOST`).

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english&env=APP_PASSWORD,SESSION_SECRET&envDescription=The%20password%20to%20enter%20the%20app%2C%20and%20a%20long%20random%20string&envLink=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english%23configuration&project-name=practice-english&repository-name=practice-english)

The button copies the repository to your account and asks for `APP_PASSWORD` and `SESSION_SECRET`, a long random string. Each person then uses their own provider key. To pay for everyone instead, add `OPENROUTER_API_KEY`. If you change a variable later, redeploy for it to take effect.

## Configuration

Set these in `.env`, or as environment variables on your host.

| Variable | Required | Default | What it is |
| --- | --- | --- | --- |
| `APP_PASSWORD` | On servers | Created on your computer | Password to enter the app. |
| `OPENROUTER_API_KEY` | No | | An OpenRouter key shared by everyone who has the password. |
| `MODEL` | No | `qwen/qwen3.7-flash` | OpenRouter model ID used with that key. |
| `LLM_ALLOWED_URLS` | No | | Other base URLs the server may call, separated by commas. `*` allows any: use it only if nobody else has the password, because it lets whoever is inside reach your network. |
| `SESSION_SECRET` | On servers without `OPENROUTER_API_KEY` | Created on your computer | Long random string that signs the session cookie. |
| `HOST` | No | `127.0.0.1` | Address to listen on. With `0.0.0.0` other devices can connect, and subscriptions are turned off. |
| `LLM_COMMAND` | No | | Your own command, as a JSON list. `LLM_COMMAND_NAME` is the name shown. |
| `LOCAL_MODELS` | No | On only when nobody else can connect | `true` or `false`: whether to offer Ollama and LM Studio. |
| `PORT` | No | `3000` | Port the server listens on. |
| `TRUST_PROXY` | No | | Set it only behind your own reverse proxy: the number of proxies (usually `1`) or their IPs. Vercel is detected. |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | API base URL. Useful for testing against a fake server. |

## Privacy

- **Messages and files** go from your browser to your server, then to the provider you choose, directly or through its program. With Ollama or LM Studio they stay on the server's computer. Each provider has its own terms, and free tiers may use your messages to improve their models. OpenRouter passes them on to whoever runs the model, and says it doesn't store prompts or responses unless you opt in or content is flagged as potential child sexual abuse material. See [its data policy](https://openrouter.ai/docs/guides/privacy/data-collection) and [the providers' policies](https://openrouter.ai/docs/guides/privacy/logging).
- **Your voice**: speech recognition is done by the browser, not by this app. Some browsers [send the audio to a web service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), usually run by the browser vendor. The resulting text is then sent like any other message.
- **History and notebook** stay in your browser's `localStorage`. They don't sync between devices, and clearing the site's data deletes them. Anyone who uses the same browser profile can read them.
- **Your provider key** is stored in your browser's `localStorage`, unencrypted. It goes to the server with each message, only to be passed to the provider. The app doesn't store it or log it. Logging out deletes it unless you uncheck that option.
- **The server** doesn't store conversations.

Don't upload documents you wouldn't share with those services.

## Security

- There is one password, shared by everyone who uses the app. There are no user accounts. Choose a long one.
- Use HTTPS if the app is reachable from outside your computer. Without it, the password, your messages and your provider key travel in the clear.
- Only enter your provider key in a server you trust: it passes through it.
- Limits on login attempts and requests are kept in memory. They reset when the server restarts, and on serverless hosts such as Vercel each instance counts separately, so treat them as best effort.
- [Set a credit limit](https://openrouter.ai/docs/api/reference/authentication) on the OpenRouter key, if you set one. It is what caps your spending if someone gets in.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Voice and browsers

Voice uses the browser's Web Speech API. Speech recognition [doesn't work in some widely used browsers](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Chrome and Edge on desktop are the ones to try first. Reading replies aloud is a separate feature with wider support; the voices depend on your browser and system.

The microphone needs your permission and a secure page: HTTPS, or `localhost`. Everything else works by typing.

## Changing the model

This is about the server's own key. With your own provider, type the model in Settings.

Set `MODEL` to any ID from the [OpenRouter model list](https://openrouter.ai/models) and restart. To use images, choose a model that accepts image input. The prompts expect a specific reply format, so smaller models may follow it less reliably.

**PDFs**: when a model can't read PDFs natively, which is the case of the default, OpenRouter extracts the content and passes it on. That can have its own cost, apart from the model's: in December 2026 its default engine for this case, Mistral OCR, was listed at USD 2 per 1,000 pages. The app sends the attached files again with each message, so the charge may repeat. Check [OpenRouter's PDF docs](https://openrouter.ai/docs/features/multimodal/pdfs) for current prices.

## Changing the prompts

The tutor's instructions are in `lib/`, one prompt per mode. Edit them and restart the server.

Keep the output format: the page looks for the line with `---` that separates the reply from the corrections, and for markers such as `✏️ Better:` and `💡 Why:`. If you change those, change the code in `public/` too.

## Project structure

```text
bin/           What npx runs
server.js      Express server, also the entry point on Vercel
lib/           Server modules, including the prompts
public/        The page: HTML, CSS, JavaScript and fonts (no build step)
test/          Tests, run with npm test
docs/          Screenshots
Dockerfile     Container image
vercel.json    Vercel settings
```

## Troubleshooting

| Problem | What to check |
| --- | --- |
| The app says it isn't configured | On a server, `APP_PASSWORD` and `SESSION_SECRET` must be set. Restart, or redeploy on Vercel. |
| It can't connect to the provider | Ollama or LM Studio must be running on the same computer as the server, with its server started. |
| The provider rejects the request | The model ID may be wrong or not downloaded, or the model may not take images. |
| My subscription fails | Try the program in a terminal, for example `claude -p hi`. Update it if it is old. |
| I forgot the password | The terminal shows it when the app starts. |
| Too many attempts | Wait a while before trying the password again. |
| Correct password, but it asks again | Your browser must accept cookies for the site. |
| The model doesn't answer | Look at the server log. Usual causes: an invalid key, no credit or limit reached, or a wrong `MODEL`. |
| The file is too large | The limit is 3 MB across all files. Split the PDF or shrink the image. |
| The microphone doesn't work | Check the browser's permission, that the page is on HTTPS or `localhost`, and [browser support](#voice-and-browsers). |
| Port 3000 is in use | Set another `PORT` in `.env`. |

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). The bundled fonts are not covered by it: they are under the SIL Open Font License, included in `public/fonts`.
