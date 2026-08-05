# Security

## Sensitive data

Never include a Renshuu API key in an issue, screenshot, diagnostic export, commit, or release archive. Revoke and rotate any exposed key from Renshuu settings.

## Reporting a problem

Until a public issue tracker is configured, share a minimal reproduction privately with the person who provided the beta. Include the extension version, Chrome version, video URL, selected caption-track type, and the exact visible error. Remove API keys, authorization headers, and private vocabulary data.

## Scope

This public beta has no developer-operated server. Its manifest limits network access to YouTube caption hosts, Jisho, and Renshuu's API. Authenticated Renshuu calls are made directly from the extension service worker to the fixed API origin in source code.
