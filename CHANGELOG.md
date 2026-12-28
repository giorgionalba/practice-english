# Changelog

Notable changes to this project. Versions follow [Semantic Versioning](https://semver.org).

## Unreleased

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
