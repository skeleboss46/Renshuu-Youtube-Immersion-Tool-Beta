# Security

## Sensitive data

Never include a Renshuu API key in an issue, screenshot, diagnostic export, commit, or release archive. Revoke and rotate any exposed key from Renshuu settings.

## Reporting a problem

For ordinary bugs, use the [GitHub issue tracker](https://github.com/skeleboss46/Renshuu-Youtube-Immersion-Tool-Beta/issues). For a suspected security vulnerability, do not post exploit details publicly. Use GitHub's private vulnerability reporting for this repository if it is available; otherwise contact the repository owner through [GitHub](https://github.com/skeleboss46). Include the extension version and a minimal reproduction, but remove API keys, authorization headers, and private vocabulary data.

## Scope

This public beta has no developer-operated server. Its manifest limits network access to YouTube caption hosts, Jisho, and Renshuu's API. Authenticated Renshuu calls are made directly from the extension service worker to the fixed API origin in source code.
