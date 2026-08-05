# Historical implementation plan and API assessment

This document records the original staged design and API review. For the current public-beta behavior, installation steps, and limitations, use the root `README.md` and `docs/TESTING.md`.

## Stages

1. MV3 shell, YouTube watch-page detection, Japanese caption discovery, local JSON3 parsing, and a playback-synchronized overlay.
2. Bundle a browser-compatible Japanese tokenizer and dictionary, expose surface/base form, reading, and part of speech, and test conjugation/filtering.
3. Add the isolated Renshuu service, bearer authentication, schedule/list selection, paginated synchronization, local caching, a 24-hour automatic-sync guard, request deduplication, and daily call accounting.
4. Normalize and match local caption tokens to only the selected cached membership; underline unknown vocabulary.
5. Add word details, cached on-demand lookup, ambiguous-entry selection, PUT-to-add, and immediate in-memory/persistent cache updates.
6. Complete settings, diagnostics, quota/error UX, and mocked integration tests.

## Documented endpoints needed

- `GET /schedule`: enumerate schedules for selection.
- `GET /schedule/{id}/list?pg={page}&group=all`: synchronize every term in a selected schedule.
- `GET /lists`: enumerate user lists for selection.
- `GET /list/{id}?pg={page}`: synchronize every term in a selected list.
- `GET /word/search?value={value}&pg={page}`: on-demand dictionary resolution after a deliberate click.
- `GET /word/{id}`: optional on-demand refresh of a selected word by stable ID.
- `PUT /word/{id}?sched_id={id}` or `PUT /word/{id}?list_id={id}`: add the chosen word to exactly one configured destination.

All requests use `https://api.renshuu.org/v1` and the documented HTTP bearer scheme (`Authorization: Bearer …`). The supplied schema documents page numbers starting at 1 for word search and exposes `total_pg`, `per_pg`, and `pg` in paginated responses. No undocumented endpoints are required.

## Expected API calls

Let `P` be the number of pages returned for the chosen membership and `S` be the number of pages of destinations. An initial setup/sync costs `1 + P` calls for schedules or `1 + P` calls for lists (the destination enumeration is one call). Each later automatic or manual full sync costs `P` calls. Ordinary caption loading, parsing, playback, seeking, matching, and repeated words cost zero Renshuu calls. An uncached deliberate word lookup normally costs one search call (more only if the user requests another result page); adding costs one PUT. Cached lookups cost zero.

The provided schema shows examples of 50 items per page but does not promise a fixed page size, so code must follow `total_pg` rather than calculate pages from 50.

## API limitations affecting the design

- The supplied OpenAPI schema contains no documented numeric rate limit, remaining-quota header, retry interval, or 2,000-call statement. The extension can enforce the user's 2,000-call budget locally and display locally observed calls, but cannot know calls made by other clients.
- The API provides full paginated sync, not a documented delta-sync endpoint; detecting remote removals/additions requires another full membership sync.
- Word search can return multiple entries. The UI must ask the user to select an entry rather than infer an ID when results are ambiguous.
- The add endpoint accepts optional `list_id` and `sched_id`; the extension will send only the configured destination parameter.
- The schema documents 200, 404, and 409 for writes, but does not document a response body or explicit 401/429 schemas. HTTP status handling must therefore remain defensive.
- Caption availability and timed-text URLs are controlled by YouTube, not Renshuu. Videos without an available Japanese track cannot be processed, and YouTube player internals may change.

## Proposed structure

```text
youtube-renshuu/
  manifest.json
  src/
    background.js            # Stage 1 caption fetch; later API orchestration
    page-bridge.js           # Reads YouTube player caption metadata in MAIN world
    caption-parser.js        # Local timed-text parsing and cue lookup
    caption-overlay.js       # Custom caption UI
    content.js               # YouTube lifecycle/playback coordinator
    tokenizer.js             # Stage 2
    vocabulary-matcher.js    # Stage 4
    renshuu-api.js           # Stage 3, all Renshuu HTTP calls
    storage.js               # Stage 3
    logger.js                # Stage 6
  options/                   # Stage 3/6 settings UI
  vendor/                    # Stage 2 tokenizer runtime/dictionary
  styles/
  tests/
  docs/
```
