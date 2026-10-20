# Manual beta smoke-test checklist

Use this checklist in Chrome before sharing a release. These checks exercise live YouTube behavior and should use a non-production Renshuu destination when testing write actions.

## Installation and settings

- Load the release folder—not the project root—through `chrome://extensions`.
- Confirm Chrome displays version 0.7.7 and no manifest errors.
- Confirm every Renshuu-only settings area—including connection, workflow guidance, sync status, API usage, and Pro quota—clearly says it can be ignored when Renshuu is not being used.
- Turn off **Enable the extension on YouTube**, refresh YouTube, and confirm there is no overlay, title parsing, scan button, or caption bridge activity; turn it on, refresh, and confirm normal behavior returns.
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
- Toggle **Side captions** and confirm the timeline appears beside the video with past, current, and future lines, follows the active line, scrolls manually, and seeks when a line is clicked.
- In floating, side-caption, and caption-screen modes, verify font size, background opacity, Furigana, track selection, view selection, Hide controls, and collapse behavior remain available and functional.
- Open the settings page while a video is active and verify the Current session card updates without a Session control appearing in any YouTube toolbar layout.
- From floating captions, click **Caption screen + PiP**, confirm the caption timeline fills the browser viewport and the native video PiP window can be moved/resized independently, then close PiP and confirm floating captions return in their saved position.
- Repeat **Caption screen + PiP** from side-caption mode and confirm closing PiP returns to the normal side layout.
- Toggle **Floating captions** and confirm the movable caption bar returns in its saved position.
- Navigate to another video through YouTube without a full page reload.
- Confirm a video without Japanese captions shows a clear unavailable message.

## Parsing and matching

- Turn off **Show red unknown and navy To study underlines**, refresh YouTube, and confirm markings disappear from every caption layout and homepage titles while caption words remain clickable; turn it back on and refresh.
- On the YouTube homepage, confirm Japanese words in video titles use red unknown and navy To study underlines while known words remain unmarked.
- Confirm English-only titles and text rendered inside thumbnail images remain unchanged, and clicking a decorated title still opens its video normally.
- Confirm particles, auxiliaries, punctuation, spaces, and numbers are not underlined.
- Confirm known vocabulary has no underline and unknown vocabulary has a solid red underline.
- Check at least one conjugated verb and adjective against their dictionary forms.
- Confirm the original visible surface wording remains unchanged.

## Clicked-word flow

- Click words in floating captions, side captions, and caption-screen mode; confirm each opens the word card without a timeline-word click seeking the video, and that the optional pause preference is respected.
- Confirm surface form, dictionary form, reading, part of speech, sentence, timestamp, and Jisho definition appear.
- Confirm the full Jisho link opens a new tab.
- From a Jisho result, use **Browser To study** and confirm the word turns navy without changing the Renshuu API meter; use **Browser Known** and confirm it loses its underline without a Renshuu call.
- Click **Renshuu…**, choose an entry, and test **Renshuu To study** against a non-production test destination.
- Test **Known word** and confirm every visible occurrence loses its underline immediately in all three layouts.
- Test **To study** and confirm every visible occurrence receives a navy underline immediately in all three layouts; unknown words should remain red.
- Reopen the page and confirm the local-known override persists.

## Browser vocabulary import

- In settings, paste a mixture of Japanese words, conjugated forms, sentences, particles, punctuation, and duplicate words, then click **Find vocabulary**.
- Confirm the preview contains unique dictionary-form vocabulary and excludes particles, auxiliaries, punctuation, and numbers.
- Add the preview to **Browser To study**, refresh YouTube, and confirm matching words are navy without changing the Renshuu call meter.
- Add the same preview to **Browser Known**, refresh YouTube, and confirm those local study markings are removed and the words count as known.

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
