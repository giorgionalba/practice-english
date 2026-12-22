# Practice English

English | [Español](README.es.md)

A simple, self-hosted web page to practice English: you write or speak, an AI tutor answers and corrects you.

![A conversation with corrections marked on the learner's message](docs/screenshots/conversation.png)

It is a small Node server and a page in plain HTML, CSS and JavaScript. You bring your own [OpenRouter](https://openrouter.ai) API key and pay OpenRouter for what you use.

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

You need [Node.js](https://nodejs.org) 20 or later and an OpenRouter account.

```bash
git clone https://github.com/giorgionalba/practice-english.git
cd practice-english
npm install
cp .env.example .env
```

1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys). Set a credit limit on it.
2. Open `.env` and fill in `OPENROUTER_API_KEY`.
3. In the same file, choose a password for `APP_PASSWORD`. You will type it to enter the app.
4. Start the server:

```bash
npm start
```

Open <http://localhost:3000>.

## Docker

With the same `.env` file:

```bash
docker build -t practice-english .
docker run --rm -p 3000:3000 --env-file .env practice-english
```

Docker keeps quotes in `--env-file` values as part of the value, so write them without quotes.

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english&env=OPENROUTER_API_KEY,APP_PASSWORD&envDescription=Your%20OpenRouter%20API%20key%20and%20the%20password%20to%20enter%20the%20app&envLink=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english%23configuration&project-name=practice-english&repository-name=practice-english)

The button copies the repository to your account and asks for `OPENROUTER_API_KEY` and `APP_PASSWORD`. If you change a variable later, redeploy for it to take effect.

## Configuration

Set these in `.env`, or as environment variables on your host.

| Variable | Required | Default | What it is |
| --- | --- | --- | --- |
| `OPENROUTER_API_KEY` | Yes | | Your OpenRouter key. |
| `APP_PASSWORD` | Yes | | Password to enter the app. Without it, nobody can use the API. |
| `MODEL` | No | `qwen/qwen3.7-flash` | OpenRouter model ID. |
| `SESSION_SECRET` | No | | Long random string used to sign the session cookie. |
| `PORT` | No | `3000` | Port the server listens on. |
| `TRUST_PROXY` | No | | Set it only behind your own reverse proxy: the number of proxies (usually `1`) or their IPs. Vercel is detected. |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | API base URL. Useful for testing against a fake server. |

## Privacy

- **Messages and files** go from your browser to your server, then to OpenRouter, then to the provider that runs the model. Each has its own terms. OpenRouter says it doesn't store prompts or responses unless you opt in or content is flagged as potential child sexual abuse material. See [its data policy](https://openrouter.ai/docs/guides/privacy/data-collection) and [the providers' policies](https://openrouter.ai/docs/guides/privacy/logging).
- **Your voice**: speech recognition is done by the browser, not by this app. Some browsers [send the audio to a web service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), usually run by the browser vendor. The resulting text is then sent like any other message.
- **History and notebook** stay in your browser's `localStorage`. They don't sync between devices, and clearing the site's data deletes them. Anyone who uses the same browser profile can read them.
- **The server** doesn't store conversations.

Don't upload documents you wouldn't share with those services.

## Security

- There is one password, shared by everyone who uses the app. There are no user accounts. Choose a long one.
- Use HTTPS if the app is reachable from outside your computer. Without it, the password and your messages travel in the clear.
- Limits on login attempts and requests are kept in memory. They reset when the server restarts, and on serverless hosts such as Vercel each instance counts separately, so treat them as best effort.
- [Set a credit limit](https://openrouter.ai/docs/api/reference/authentication) on the OpenRouter key. It is what caps your spending if someone gets in.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Voice and browsers

Voice uses the browser's Web Speech API. Speech recognition [doesn't work in some widely used browsers](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Chrome and Edge on desktop are the ones to try first. Reading replies aloud is a separate feature with wider support; the voices depend on your browser and system.

The microphone needs your permission and a secure page: HTTPS, or `localhost`. Everything else works by typing.

## Changing the model

Set `MODEL` to any ID from the [OpenRouter model list](https://openrouter.ai/models) and restart. To use images, choose a model that accepts image input. The prompts expect a specific reply format, so smaller models may follow it less reliably.

**PDFs**: when a model can't read PDFs natively, which is the case of the default, OpenRouter extracts the content and passes it on. That can have its own cost, apart from the model's: in December 2026 its default engine for this case, Mistral OCR, was listed at USD 2 per 1,000 pages. The app sends the attached files again with each message, so the charge may repeat. Check [OpenRouter's PDF docs](https://openrouter.ai/docs/features/multimodal/pdfs) for current prices.

## Changing the prompts

The tutor's instructions are in `lib/`, one prompt per mode. Edit them and restart the server.

Keep the output format: the page looks for the line with `---` that separates the reply from the corrections, and for markers such as `✏️ Better:` and `💡 Why:`. If you change those, change the code in `public/` too.

## Project structure

```text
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
| The app says it isn't configured | `OPENROUTER_API_KEY` and `APP_PASSWORD` must both be set. Restart, or redeploy on Vercel. |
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
