# Security policy

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's private vulnerability reporting:

1. Go to [Report a vulnerability](https://github.com/giorgionalba/practice-english/security/advisories/new), or open the repository's security tab and choose **Report a vulnerability**.
2. Describe the problem, how to reproduce it, and what someone could do with it. English or Spanish is fine.

Don't include real API keys, passwords or private conversations.

This is a small project maintained in spare time, so there is no guaranteed response time.

## Supported versions

Fixes go to the latest version on `main`.

## Known limits

These are documented design choices, not vulnerabilities:

- Everyone shares one password. There are no user accounts.
- Rate limits are kept in memory, so they are best effort on serverless hosts.
- History, the notebook and the learner's provider keys are stored unencrypted in the browser.
- The learner's provider key passes through the server on its way to the provider. It must not be stored or logged there.
- Subscription programs run on the computer of whoever starts the app, with their tools turned off or denied. They are refused unless the server listens only on that computer and the request did not come through a proxy or tunnel.
- With `LLM_ALLOWED_URLS=*`, anyone with the password can make the server call any URL.

A way around the password, access to the API key, or a way to run code in someone else's browser is a vulnerability. Please report it.
