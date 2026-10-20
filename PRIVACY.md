# Privacy Policy

**Effective date:** October 1, 2026
**Last updated:** October 1, 2026

This Privacy Policy describes how **Youtube Immersion Local Browser Extension (Renshuu API Support)** (the **Extension**) processes information. The Extension is an independent browser extension and is not affiliated with, sponsored by, or endorsed by YouTube, Google, Renshuu, or Jisho.

## Summary

The Extension is designed to process Japanese YouTube captions and vocabulary primarily on the user's device. The developer does not operate a server for the Extension and does not receive Extension users' captions, browsing history, vocabulary, API keys, settings, or usage statistics.

The Extension has no advertising, analytics, telemetry, crash reporting, or behavioral tracking. It does not sell user data.

## Information processed from YouTube

When the Extension is enabled on YouTube, it can access and process information needed for its caption-learning features, including:

- YouTube video URLs, video identifiers, and video titles;
- available caption-track information;
- caption text and timing information;
- the current playback time and related player state; and
- words selected by the user from captions or video titles.

This information is used to display and synchronize captions, parse Japanese words, show vocabulary markings, calculate personalized caption difficulty, support caption seeking, and summarize study sessions.

Caption text is processed locally in the browser. Complete caption transcripts are not sent to the developer, Jisho, or Renshuu and are not stored as complete transcripts in the Extension's persistent storage. The Extension may temporarily keep caption data in browser memory while the relevant YouTube page is open. A user-requested thumbnail difficulty scan may temporarily open a background YouTube tab to load and analyze that video's available captions; the temporary tab is then closed.

## Information stored locally

The Extension uses `chrome.storage.local`, storage managed by Chrome on the user's device, to store information needed for its features. Depending on the features used, this can include:

- Extension settings and display preferences;
- an optional user-provided Renshuu API key;
- selected Renshuu vocabulary sources and destinations;
- cached Renshuu vocabulary and word-search results;
- locally created **Known** and **To study** vocabulary entries, including entries derived from text the user pastes into the Extension;
- cached Jisho definition results;
- YouTube video identifiers, titles, personalized difficulty results, and the times those results were generated;
- study-session summaries, such as session times, duration, number of captions viewed, word-click counts, unique-word counts, and counts of words marked Known or To study; and
- a locally observed count of Renshuu API requests for quota guidance.

Pasted source text is parsed locally. The Extension stores resulting vocabulary entries when the user chooses to add them, but it does not intentionally store the original pasted passage.

This locally stored information is not synchronized by the Extension and is not transmitted to the developer. A person or program with access to the user's Chrome profile or device may be able to access it.

## Requests to third-party services

The Extension communicates only with the services described below for user-facing features. Those services receive ordinary network information such as the user's IP address and request metadata under their own privacy policies.

### YouTube and Google video hosts

The Extension runs on YouTube pages and reads caption responses made available to the YouTube player. It may request an available caption track when necessary to provide caption display or a user-requested difficulty scan. The developer does not receive these requests or their contents.

### Jisho

When a user deliberately requests a definition for a word, the Extension sends that word's locally determined dictionary form to Jisho's HTTPS word-search endpoint. Jisho does not receive the complete caption transcript from the Extension.

### Renshuu

Renshuu integration is optional. If the user supplies a Renshuu API key and uses a Renshuu feature, the Extension sends the key in an HTTPS authorization header directly to `https://api.renshuu.org`. Depending on the action selected by the user, the request may include a word, word identifier, list or schedule identifier, pagination value, or requested vocabulary action.

Renshuu requests are made for destination discovery, vocabulary synchronization, an explicit Renshuu word lookup, or an explicit Renshuu **Add** action. Local **Known**, local **To study**, and pasted-vocabulary actions do not contact Renshuu unless the user separately selects a Renshuu action.

### Ko-fi and other user-opened links

The settings page contains an optional Ko-fi link, and definition results can contain a link to Jisho. The Extension contacts those pages only when the user chooses to open the link. The destination site then handles the visit under its own privacy policy. The Extension does not receive payment information or Ko-fi account information.

## How information is used

Information handled by the Extension is used only to provide and maintain its disclosed Japanese caption and vocabulary-learning features. It is not used for advertising, profiling, credit decisions, data brokerage, or unrelated purposes. User data is not sold, rented, or transferred to the developer or advertising companies.

The Extension's use of user data is intended to comply with the Chrome Web Store User Data Policy, including its Limited Use requirements.

## Retention and deletion

Locally stored information remains in the user's Chrome profile until it is replaced, cleared through an available Extension control, or removed with the Extension. Some caches are also invalidated automatically when the user's vocabulary configuration changes. Stored study-session history is limited by the Extension on a per-video basis.

Disabling the Extension through its settings stops its YouTube interaction but does not by itself erase stored settings or caches. Users can clear vocabulary and definition caches from the settings page. Users can remove a saved Renshuu API key by clearing it in settings. Uninstalling the Extension directs Chrome to remove the Extension's local storage, subject to Chrome's own storage, backup, and deletion behavior.

Because the developer does not receive or maintain this local information, the developer cannot view, recover, correct, or delete it on a user's behalf.

Third-party services may retain requests or related information according to their own policies. Users must contact the relevant third party regarding information controlled by that service.

## Security

Network requests initiated by the Extension use HTTPS. The Extension does not intentionally write the Renshuu API key to logs or include it in exported release files. The API key is stored in Chrome-managed local Extension storage; the Extension does not apply separate application-level encryption to that stored key. Users should protect access to their device and Chrome profile and should revoke or rotate a Renshuu API key they believe may have been exposed.

No method of storage or transmission is completely secure, and the developer cannot guarantee absolute security.

## Children's privacy

The Extension is a general Japanese-language learning tool and is not directed to children under 13. The developer does not knowingly collect personal information from children through the Extension. Parents and guardians should supervise children's browser-extension and third-party-service use as appropriate.

## Do Not Track

The Extension does not perform behavioral advertising or track users across unrelated websites. Because it does not conduct that type of tracking, its behavior does not change in response to a browser **Do Not Track** signal.

## Changes to this policy

This policy may be updated when the Extension's features or data practices change or when legal or platform requirements change. The effective date and last-updated date will be revised when the policy changes. If a change materially affects how the Extension handles user data, the change will be disclosed through the Extension, its listing, or another prominent notice as required before the new practice is used.

## Contact

Questions or privacy requests may be sent to:

For privacy questions or requests, open an issue in the [project's GitHub repository](https://github.com/skeleboss46/Renshuu-Youtube-Immersion-Tool-Beta/issues). Do not include API keys, authorization headers, or private vocabulary in a report.
