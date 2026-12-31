# Recall Grove rebuild
An independent offline-first flashcard PWA for iPhone Safari and Windows Chrome/Edge. AnkiDroid is a product reference, not code included in this repo. Real scheduling uses [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs). Import parsing uses Papa Parse; HTML card sanitization uses DOMPurify. Package licenses are recorded in their distributed packages; the licensing of the new app source can be selected by the owner before publication.

## Start
Requires Node.js 24 or later. Run `npm ci`, `npm test`, `npm run build`, then `npm run preview`. To host the app, serve `dist/` at an HTTPS URL. On iPhone, open it once online in Safari and choose Share → Add to Home Screen. Launch it from that icon before importing. Keep a full JSON backup separately from the app. Service-worker caches and IndexedDB are local to the installed app; a change of URL does not move them.

## What is in this build
- Text flashcards, browsing, deck grouping with `::` names, four FSRS ratings, undo, bury and suspend.
- IndexedDB collection with stale-tab write protection; service-worker build for offline access after install.
- Basic HTML CSV/TSV import with `Front, Back, Tags, Deck, Type` columns and duplicate checking. Script, media, links and custom styling are intentionally removed for this build. The old Recall Grove markup's title hooks are rendered using app CSS.
- JSON backup and restore for backups produced by **this build**. Old Recall Grove full backup compatibility has not been established. A CSV transfer preserves supported card content, not review history and media.
- Opt-in, append-only public GitHub sync. The web client queues new cards while offline; it sends them when online, open and unlocked. Local edits/deletions do not rewrite Git history. It never exports review state or secrets. Hosting and live GitHub integration must be configured and verified before use.

This is not AnkiDroid feature parity. Anki package import, old full backup migration, image/audio, cloze, image occlusion, complete stats, and private cross-device sync are not implemented. Modern Anki archives can carry multiple database variants; do not silently treat a compatibility stub as a collection. See [Anki package metadata](https://github.com/ankitects/anki/blob/main/rslib/src/import_export/package/meta.rs).

## Daily Mix

In **Study**, choose **Daily mix** to review due cards from every deck. Use the
plus and minus controls to set a daily time budget; the queue estimates four
cards per minute. Expand **Choose deck balance** to move cards between decks.
Increasing one deck's share takes cards evenly from the others, keeping the
daily total fixed. Your selected balance is saved with the Daily Mix settings.

## Public card recovery
The 94 vocabulary cards from the original collection are in `known-vocabulary.csv`. The web app checks this file automatically when opened online and adds unseen cards without overwriting edits or study progress. To send a new card to the app, append a row to this CSV and let the GitHub Pages workflow deploy. Removing a row does not delete anyone's local card. This is one-way: the phone does not write back unless the separate optional push service is configured. Automatically published cards are individual JSON files under `cards/`. After downloading or cloning the repo, run `node collect-public-cards.mjs`, then import the resulting CSV in addition to the known-vocabulary CSV. Neither contains review history. Do not commit private exports.

## Set up GitHub sync
Host `worker.js` on a compatible JavaScript Worker service (e.g. Cloudflare Workers) with its local imports bundled. Set `APP_ORIGIN` to the app's exact scheme and host, `GITHUB_REPO` to the single authorized owner/repo, and optionally set `GITHUB_BRANCH` (default main). Provision `GITHUB_TOKEN` as a server secret using a fine-grained token for **only** that repository with Contents read/write. Provision an independent randomly generated `APP_SYNC_KEY` (at least 24 characters) as a server secret. Never commit or share either secret; revoke and reissue if exposed. Enter the worker URL and only the app sync key on the Import / export screen. The key is held in memory and must be re-entered after the app is closed. Changing the endpoint with pending cards is blocked. Do not expose the worker unless configured and authorized. Live credentials and a destination repo are not included.

## World Countries trial

In **Study**, choose **World Map** in the deck picker. The active deck contains
ten supplied world-map images in the original rank order. The front is the
supplied highlighted map; **Show answer** reveals the country. The web images
are lossless WebP exports of the supplied PNGs, with their decoded pixels
verified identical. A phone in landscape expands the map as before.

The original 195-card map data, tier rules, and stored progress are retained
for later use, but that deck is not offered in the trial UI. Trial study uses a
separate progress field; private full JSON backups preserve both. Neither
progress field is written to the public vocabulary CSV.

The archived map geometry uses [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/)
v5.1.2, 1:50m Admin 0 Countries ([public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/)).
Run `python3 generate-map.py` to reproduce the archived `map-geometry.js`.

## Biology Foundation Course
The separate built-in course deck tracks 171 video items in 28 chapters. Mark a video watched to unlock its prepared flashcards in Study and Daily Mix. Unticking temporarily hides its cards without erasing review history. Watch state and schedules are local and included only in full private JSON backups, never in public card sync. 646 independently authored original cards with individual SVG illustrations cover selected concepts aligned to 170 of the 171 planned video topics. They are not a verbatim or exhaustive transcription of the videos or a claim that each original video is available. Original #139 is unavailable; its replacement is not confirmed. #34 has a possible language/title mismatch and an optional English alternative, not a silent replacement.
