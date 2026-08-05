# Privacy notice

YouTube Renshuu Companion is a client-side Chrome extension.

## Data stored locally

The extension stores the following in `chrome.storage.local`:

- the user's Renshuu API key;
- selected Renshuu sources and destinations;
- cached Renshuu vocabulary and locally marked-known words;
- cached Jisho lookups;
- extension preferences and the locally observed daily Renshuu call count.

This data is not synchronized by the extension and is not included in the source or release package. Removing the extension removes its Chrome-managed local storage. The settings page can clear vocabulary and definition caches without deleting the API key.

## Network requests

- YouTube caption data is read from the caption response already requested by the YouTube player. Complete transcripts are not sent to Renshuu or Jisho.
- Jisho receives only a clicked word's local dictionary form when the user requests its definition.
- Renshuu receives authenticated requests only for destination discovery, vocabulary synchronization, an explicit Renshuu word lookup, or an explicit Add action.

The extension has no analytics, advertising, telemetry, crash reporting, or developer-operated backend.

## Account security

The API key is used only in an `Authorization: Bearer` header sent to `https://api.renshuu.org/v1`. It is never deliberately printed to extension logs or error messages. Users should revoke or rotate a key they believe has been exposed.

## Third parties

YouTube, Renshuu, and Jisho apply their own privacy policies to requests sent to their services. This independent beta is not affiliated with or endorsed by those services.
