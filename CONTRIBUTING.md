# Contributing

Issues and pull requests can be in English or Spanish.

For anything larger than a small fix, open an issue first so we can agree on the approach. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Setup

Follow the [quick start](README.md#quick-start), then:

```bash
npm run dev     # restarts the server when files change
npm test        # runs the tests
npm run check   # checks the syntax
```

Tests must not call the real OpenRouter API. Set `OPENROUTER_BASE_URL` to a local fake server instead.

## Guidelines

- Keep it simple: Express on the server, plain HTML, CSS and JavaScript in the browser. No framework and no build step.
- Avoid new runtime dependencies. If you think one is needed, explain why in the issue.
- Update the interface text in both Spanish and English, and both READMEs when behavior changes.
- Add or update tests when you change the server.
- If you change a prompt, include a few example messages and the replies before and after, with the model you used.
- Never commit `.env`, keys, or private conversations.

By contributing, you agree that your work is released under the [MIT License](LICENSE) and that you will follow the [code of conduct](CODE_OF_CONDUCT.md).
