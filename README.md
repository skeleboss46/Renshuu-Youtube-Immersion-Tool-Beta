# Youtube Immersion Local Browser Extension (Renshuu API Support)

An independent Chrome extension for learning Japanese from YouTube captions. It captures the caption track already loaded by YouTube, parses Japanese locally, compares dictionary forms with a cached Renshuu vocabulary source, and underlines unknown words in red.

This is a public beta. It is not affiliated with or endorsed by YouTube, Renshuu, or Jisho.

## What it does

- Keeps a custom Japanese caption overlay synchronized during playback, seeking, and speed changes.
- Joins short caption fragments progressively and offers either movable floating captions or a scrollable caption timeline beside the video.
- Keeps the complete font-size, background-opacity, furigana, track, view, and caption-screen toolbar available in every caption layout.
- Shows the active study-session summary on the settings page instead of taking space in the YouTube caption toolbar.
- Makes words clickable in floating, side, and full caption-screen layouts, with the same Jisho/Renshuu flow and red/navy-blue vocabulary markings.
- Offers a temporary caption-screen mode with the YouTube video in native Picture-in-Picture so video and captions can be sized separately, then returns to the previous layout.
- Can scan a video's personalized vocabulary difficulty from thumbnail buttons using a temporary background tab, including YouTube's newer thumbnail layouts.
- Marks Japanese vocabulary in homepage video titles using the same red unknown and navy-blue To study underlines, without changing thumbnail images or normal title-link behavior.
- Parses pasted Japanese word lists or prose in settings and bulk-adds the detected dictionary forms to browser-only Known or To study caches.
- Adds browser-only Known and To study actions beside the Renshuu action in Jisho word results; local actions make no Renshuu calls.
- Can hide all vocabulary underlines without disabling word clicks, or disable all YouTube integration with a master settings switch.
- Uses bundled Kuromoji/IPADIC data to tokenize and reduce conjugated verbs and adjectives locally.
- Offers an expandable step-by-step conjugation breakdown when a caption verb is opened.
- Treats only entries from the configured Renshuu source plus explicit local-known overrides as known.
- Underlines unknown words in red and words explicitly added **To study** in navy blue.
- Uses cached Jisho results for clicked-word definitions; ordinary clicks make no Renshuu calls.
- Offers deliberate Renshuu actions for **To study** and **Known word**, each with its own destination.
- Paginates and caches Renshuu vocabulary instead of making one request per caption word.
- Tracks locally observed Renshuu calls against a 500-call standard or 2,000-call Pro limit per fixed GMT−8 day.

## Install the beta

1. Download and extract `youtube-immersion-local-0.7.7.zip`.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Pin **Youtube Immersion Local Browser Extension (Renshuu API Support)** from Chrome's Extensions menu if desired.

Chrome 111 or newer is required. Because this is an unpacked extension, testers must repeat **Load unpacked** after moving or deleting the extracted folder.

## Configure it

Renshuu integration is optional. The settings page labels Renshuu-only sections and controls with **Ignore if not using Renshuu**; Browser Known, Browser To study, local parsing, and caption tools work without a Renshuu account or API key.

1. Click the extension toolbar button to open settings.
2. Paste a personal Renshuu API key and click **Save settings**. The key is stored only in Chrome's local extension storage.
3. Click **Load my schedules and lists**. This makes two documented Renshuu calls: `/schedule` and `/lists`.
4. Choose the source used for **Words treated as known**:
   - **My Words** reads all vocabulary Renshuu considers studied via `/list/all/vocab`.
   - A schedule reads only its `studied` group.
   - A personal vocabulary list reads all entries in that list.
5. Choose separate **To study** and **Known word** destinations. These must be real writable schedules or personal lists; automatic My Words is read-only through the documented API.
6. Click **Sync known words now**, then reload the YouTube tab.

## Known-word workflow

The Renshuu API can add a word to a schedule or personal list, but it cannot set mastery or write directly to automatic My Words.

You can use either a dedicated personal vocabulary **list** or a dedicated **schedule**, for example `YouTube Known Words`:

1. Select the list or schedule as the extension's **Known word destination**.
2. Click any caption vocabulary word—known or unknown—to review its dictionary form, detected conjugation, and Jisho definition. Use **Browser Known** for a local-only change, or click **Renshuu…**, choose the correct entry, then click **Renshuu Known word**.
3. The extension immediately stores a persistent local-known override and removes that word's underline.
4. Open the dedicated list or schedule in Renshuu, click **Study**, and mark the terms as **known very well** / assign mastery.
5. Sync My Words again. Once Renshuu considers the terms studied, they appear in its automatic My Words aggregate.

The settings page can also parse pasted Japanese text and bulk-add its dictionary forms to Browser Known or Browser To study. These browser-only actions never contact Renshuu. Clearing local extension data removes cached definitions and browser vocabulary overrides but keeps the API key and destination settings.

## API-efficiency model

- Loading schedules and lists: 2 calls.
- Full vocabulary sync: 1 call per returned page.
- Caption loading, parsing, matching, seeking, repeated words, and cached Jisho definitions: 0 Renshuu calls.
- Clicking **Renshuu** for an uncached word: normally 1 search call.
- Clicking **To study** or **Known word**: 1 PUT call.
- Successful searches are cached and simultaneous identical requests are deduplicated.
- Automatic vocabulary sync runs no more than once every 24 hours.

The meter counts only calls made by this extension; it cannot see calls made by other clients. Its daily window resets at fixed GMT−8 midnight.

## Build and manual checks

The Japanese tokenizer and dictionary are bundled, so the release build does not need a dependency install. On Windows, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-release.ps1
```

The script creates a versioned unpacked folder and ZIP under `dist/`. That output directory is generated and excluded from the repository. Before sharing a build, follow the manual Chrome checklist in [docs/TESTING.md](docs/TESTING.md); YouTube player behavior and visual layouts need to be checked in Chrome.

## Privacy and limitations

See [PRIVACY.md](PRIVACY.md) for data handling and [SECURITY.md](SECURITY.md) for reporting guidance.

- YouTube's player internals and Jisho's JSON endpoint are not guaranteed stable public integration contracts.
- Videos without an available Japanese caption track cannot be processed.
- Kuromoji/IPADIC tokenization is contextual but not infallible, especially for names, slang, and newly coined words.
- The documented Renshuu API does not expose a write operation for mastery or automatic My Words.

## License

Extension code is MIT licensed. Bundled Kuromoji/IPADIC artifacts retain their included Apache-2.0 license and notices under `vendor/kuromoji/`.
