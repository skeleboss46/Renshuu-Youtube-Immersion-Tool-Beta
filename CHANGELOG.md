# Changelog

## 0.7.7

- Add YouTube's supplied **Developed with YouTube** attribution to the standalone extension settings tab, linked to YouTube and kept out of the on-video overlay.
- Correct the version displayed at the top of the settings tab.

## 0.7.6

- Change **To study** underlines from purple to a distinct studious navy blue in captions and YouTube video titles.

## 0.7.5

- Replace the 16 pixel toolbar icon with a higher-visibility version.

## 0.7.4

- Add custom 16, 32, 48, and 128 pixel PNG icons for Chrome's toolbar, extension-management page, installation flow, and Web Store listing.
- Include the icon directory in every built release package.

## 0.7.3

- Add an optional **Support development on Ko-fi** link beneath the settings-page introduction so it is visible without scrolling.
- Clarify that supporting development does not unlock or change extension features.
- Open Ko-fi only after a deliberate user click and request no additional extension permissions.

## 0.7.2

- Rename the extension to **Youtube Immersion Local Browser Extension (Renshuu API Support)** so its general local-vocabulary purpose leads and Renshuu is presented as optional API support.
- Use the compact **YT Immersion** label where Chrome requires a short name and **YouTube Immersion** in the limited caption-toolbar space.
- Rename release folders and archives to `youtube-immersion-local-<version>`.

## 0.7.1

- Remove the standalone general Status card and show the total directly in the top-right of the **Cached vocabulary** header.
- Remove the Session action from every YouTube caption toolbar layout.
- Add a live **Current session** card to the settings page with video, elapsed time, caption, word, study, and known-word activity.
- Keep active session snapshots fresh while YouTube is open and retain completed per-video session summaries as before.

## 0.7.0

- Reframe the settings page around general Known and To study vocabulary, without browser-specific labels.
- Consolidate all optional Renshuu connection, destination, workflow, sync, and quota controls into one Renshuu area at the bottom of the page.
- Show **Ignore if not using Renshuu** once in the Renshuu area header instead of repeating it across individual controls.
- Simplify the general status card to **Cached vocabulary** and keep Renshuu-specific status inside the Renshuu area.
- Rename local Jisho actions to **Known** and **To study**, while keeping Renshuu actions explicitly labeled.
- Keep cached vocabulary inside a bounded, independently scrollable list instead of allowing it to stretch the settings page.

## 0.6.9

- Clearly label optional Renshuu connection, workflow, sync, API-meter, reset, and Pro-quota settings with **Ignore if not using Renshuu** guidance.
- Clarify that Browser Known, Browser To study, local parsing, and caption features work without a Renshuu account or API key.
- Move general Save and Clear local data controls out of the optional Renshuu section.
- Correct the local-cache description so it covers both synced Renshuu entries and browser-only known entries.

## 0.6.8

- Add a browser-only vocabulary importer to settings that tokenizes pasted Japanese text, reduces conjugations to dictionary forms, deduplicates the result, and bulk-adds it to Browser Known or Browser To study.
- Add **Browser Known** and **Browser To study** actions directly to Jisho word results without making Renshuu API calls.
- Keep browser-local known and study destinations separate from the configured Renshuu destinations while applying the same red/purple display semantics.
- Add a global setting to hide vocabulary underlines across every caption layout and homepage titles without disabling word interaction.
- Add a master extension switch. When disabled and the YouTube tab is refreshed, the caption bridge remains dormant and the content layer starts no overlays, title parsing, scan controls, or playback observers.

## 0.6.7

- Tokenize Japanese video titles on the YouTube homepage with the bundled local Kuromoji parser.
- Apply the existing vocabulary semantics to title text: unknown words are underlined red, To study words purple, and known words remain unmarked.
- Preserve normal YouTube title-link behavior and leave text embedded in thumbnail images untouched.
- Reprocess dynamically loaded or reused homepage title elements as YouTube updates its feed.

## 0.6.6

- Keep the complete caption toolbar available in floating, side-caption, and caption-screen layouts, including the **Caption screen + PiP** action in floating mode.
- Return to the user's original floating or side-caption layout after caption-screen PiP closes.
- Make vocabulary words clickable throughout the side timeline and caption screen without seeking the video when the word itself is clicked.
- Use the same Jisho lookup, Renshuu **To study**/**Known word** actions, red unknown underline, and purple study underline in all three caption layouts.
- Refresh timeline vocabulary markings immediately after a word is added to Renshuu.

## 0.6.5

- Keep the complete caption toolbar available in side-caption mode, including font size, background opacity, Furigana, track selection, Session, toolbar visibility, and collapse controls.
- Apply font-size and background-opacity changes directly to the side-caption timeline and panel.
- Render optional Furigana inside side-caption rows.
- Add a temporary **Caption screen + PiP** mode that gives the timeline the full browser viewport while placing the YouTube video in native Picture-in-Picture for independent sizing.

## 0.6.4

- Catch invalidated-extension message errors after an unpacked extension reload.
- Replace uncaught console errors with a clear instruction to refresh the existing YouTube tab.

## 0.6.3

- Restore scan buttons for YouTube's current camel-case `ytLockupViewModelContentImage` thumbnail layout.
- Discover thumbnail video links broadly, then verify that each candidate contains thumbnail media instead of relying on one fragile component name.

## 0.6.2

- Stop stalled Jisho requests after ten seconds instead of leaving the word card loading indefinitely.
- Add a visible retry action and preserve the direct Jisho link when a lookup fails or times out.
- Prevent a slow response for an older word click from replacing the card for a newer word.

## 0.6.1

- Replace the caption-history pop-up with a persistent caption layout toggle.
- Add a scrollable side-caption timeline beside the video with visually distinct past, current, and future captions.
- Keep the current line centered automatically and make every timeline caption seek to its spoken position when clicked.
- Remember whether floating captions or side captions were selected.

## 0.6.0

- Add an expandable **Conjugation breakdown** action for verbs, showing the detected caption expression, dictionary form, stem change, attached endings, meaning, and verb class.
- Restore thumbnail difficulty controls across YouTube's newer thumbnail component layouts and render them even if the cached-score lookup fails.

## 0.5.9

- Show the percentage of vocabulary-word occurrences already known across the selected caption track.
- Underline words added with **To study** in purple and remember that state locally.
- Keep each caption visible until the next caption begins.
- Ignore bracketed non-spoken directions such as `[Music]`, `[shouting]`, and `【拍手】` so they do not replace spoken captions.
- Add a persistent in-player Furigana toggle that shows readings above caption words containing kanji.
- Support Japanese caption capture, timing, and overlay layout on YouTube Shorts.
- Keep the active Short and its loaded caption track stable while playback is paused.
- Allow dragging the caption panel around the viewport and persist its position.
- Allow hiding the full control toolbar while leaving a compact button to restore it.
- Add an explicit drag grip plus persistent caption font-size and background-opacity controls.
- Preserve the current Shorts caption state during YouTube's internal navigation events.
- Add thumbnail difficulty scanning through temporary inactive YouTube tabs, with locally cached results.
- Add a seekable caption-history panel and persistent per-video study-session summaries.
- Progressively join nearby caption fragments without showing future dialogue early.

## 0.5.2

- Replaced suffix-only conjugation labels with compositional auxiliary analysis.
- Word cards now distinguish lexical dictionary form, derived form, and complete detected expression; for example, `やる` → `やりたい` → `やりたかった` with “desiderative + past.”

## 0.5.1

- Confirmed known and unknown vocabulary are both clickable for reminders.
- Added detected conjugated expressions for any applicable vocabulary class—including verbs, adjectives, and copular noun/na-adjective expressions—plus friendly descriptions and raw Kuromoji form/type details.
- Added hover and keyboard-focus affordances without underlining known words.
- Corrected the known-word guidance: dedicated personal lists can be studied directly and do not need to be moved into a schedule.

## 0.5.0 — Public beta cleanup

- Added stable beta branding and concise onboarding documentation.
- Added privacy, security, release, and manual testing documentation.
- Clarified the dedicated list-or-schedule workflow for known words.
- Added confirmation before clearing locally cached and marked-known vocabulary.
- Added an allowlist-based release builder that excludes development content.

## 0.4.1

- Added a fixed GMT−8 daily Renshuu API meter, countdown, and enforced 500/2,000-call modes.

## 0.4.0

- Added separate To study and Known word destinations plus persistent local-known overrides.

## 0.3.0–0.3.1

- Added the read-only Renshuu My Words source and cached Jisho definitions.
- Separated known-word sources from writable Add destinations.

## 0.2.0–0.2.2

- Added local Japanese parsing, Renshuu synchronization, unknown-word underlines, clickable word cards, settings, and cached-word browsing.

## 0.1.0–0.1.2

- Added YouTube caption discovery, player-response capture, JSON3/XML parsing, and synchronized custom captions.
