# Changelog

Notable changes to this project. Versions follow [Semantic Versioning](https://semver.org).

## Unreleased

- Use the subscription you already pay for, without an API key: Claude, ChatGPT, Google or Grok through their official programs, or your own command. Only on your own computer.
- Start with one command, `npx github:giorgionalba/practice-english`, and no `.env`.
- **Changed**: the server only listens on `127.0.0.1`. Set `HOST=0.0.0.0` to let other devices connect. The Docker image already does.
- **Changed**: servers without `OPENROUTER_API_KEY` need `SESSION_SECRET`.
- Choose who answers in Settings: Ollama or LM Studio (free, local), Groq, Google Gemini, OpenRouter, OpenAI, Anthropic, or another OpenAI-compatible URL.
- `OPENROUTER_API_KEY` is now optional. Where it is set, it keeps working as before.
- New `LLM_ALLOWED_URLS` variable for other provider URLs.

## 1.0.0 - 2026-12-22

First public release.

- Chat mode and correction mode, with replies streamed as they are written.
- Corrections marked on the learner's own message.
- Notebook of mistakes, with CSV export for Anki.
- Voice input and spoken replies through the browser.
- PDF, text and image upload.
- Interface in Spanish and English. Explanations in Spanish, English, Portuguese, French, Italian or German.
- Password protection and basic rate limits.
- Runs with Node, Docker or Vercel.
