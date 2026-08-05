# Manual beta test checklist

Run `pnpm test` first. Automated tests must pass without making real Renshuu or Jisho requests.

## Installation and settings

- Load the release folder—not the project root—through `chrome://extensions`.
- Confirm Chrome displays version 0.5.2 and no manifest errors.
- Confirm the toolbar button opens the settings page.
- Save a valid Renshuu API key, then confirm the field clears and reports that a key is configured.
- Load destinations and confirm schedules and personal vocabulary lists appear in all applicable selectors.
- Confirm automatic My Words appears only as a known-word source, not as a write destination.
- Select a known source, To study destination, and Known word destination; save and reopen settings to confirm persistence.

## Caption capture and playback

- Start from a newly opened YouTube tab with Japanese captions enabled.
- Confirm the extension loads a Japanese track and shows synchronized custom captions.
- Test a manually authored Japanese track and an auto-generated Japanese track.
- Seek backward and forward, pause/resume, and test 0.5× and 2× playback.
- Navigate to another video through YouTube without a full page reload.
- Confirm a video without Japanese captions shows a clear unavailable message.

## Parsing and matching

- Confirm particles, auxiliaries, punctuation, spaces, and numbers are not underlined.
- Confirm known vocabulary has no underline and unknown vocabulary has a solid red underline.
- Check at least one conjugated verb and adjective against their dictionary forms.
- Confirm the original visible surface wording remains unchanged.

## Clicked-word flow

- Click a word and confirm the optional pause preference is respected.
- Confirm surface form, dictionary form, reading, part of speech, sentence, timestamp, and Jisho definition appear.
- Confirm the full Jisho link opens a new tab.
- Click **Renshuu**, choose an entry, and test **To study** against a non-production test destination.
- Test **Known word** and confirm every visible occurrence loses its underline immediately.
- Reopen the page and confirm the local-known override persists.

## Quota and cache behavior

- Confirm the call meter, percentage, Free/Pro limit, and GMT−8 countdown render correctly.
- Confirm toggling Pro mode saves without requiring the main Save button.
- Confirm repeated cached Jisho clicks do not change the Renshuu call count.
- Confirm an explicit uncached Renshuu lookup and PUT increment the counter.
- Confirm Clear local extension data asks for confirmation and removes cached/local-known entries while retaining settings.

## Release archive

- Extract the ZIP into a fresh directory and load it unpacked.
- Confirm it contains no `node_modules`, tests, scripts, lockfiles, API keys, or user data.
- Repeat the caption and clicked-word smoke tests from the extracted release.
