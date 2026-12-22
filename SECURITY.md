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
- History and the notebook are stored unencrypted in the browser.

A way around the password, access to the API key, or a way to run code in someone else's browser is a vulnerability. Please report it.
