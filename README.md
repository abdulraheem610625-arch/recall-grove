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

## Public card recovery
The 94 vocabulary cards from the original collection are in `known-vocabulary.csv`. The web app checks this file automatically when opened online and adds unseen cards without overwriting edits or study progress. To send a new card to the app, append a row to this CSV and let the GitHub Pages workflow deploy. Removing a row does not delete anyone's local card. This is one-way: the phone does not write back unless the separate optional push service is configured. Automatically published cards are individual JSON files under `cards/`. After downloading or cloning the repo, run `node collect-public-cards.mjs`, then import the resulting CSV in addition to the known-vocabulary CSV. Neither contains review history. Do not commit private exports.

## Set up GitHub sync
Host `worker.js` on a compatible JavaScript Worker service (e.g. Cloudflare Workers) with its local imports bundled. Set `APP_ORIGIN` to the app's exact scheme and host, `GITHUB_REPO` to the single authorized owner/repo, and optionally set `GITHUB_BRANCH` (default main). Provision `GITHUB_TOKEN` as a server secret using a fine-grained token for **only** that repository with Contents read/write. Provision an independent randomly generated `APP_SYNC_KEY` (at least 24 characters) as a server secret. Never commit or share either secret; revoke and reissue if exposed. Enter the worker URL and only the app sync key on the Import / export screen. The key is held in memory and must be re-entered after the app is closed. Changing the endpoint with pending cards is blocked. Do not expose the worker unless configured and authorized. Live credentials and a destination repo are not included.

## World Countries deck

In **Study**, choose **World Map** from the deck picker to study 195 countries in the owner's original order across
seven tiers. The front highlights one country and hides its name. **Show answer**
reveals the name. Existing due reviews come before new introductions, and new
countries follow the list order. Two correct recalls rated Good or Easy at least
24 hours apart count as learned; Again resets that progress. The next tier starts
after every country in the current tier has been seen and no more than three
remain unlearned. Earlier tiers continue to be reviewed. New tiers do not
re-lock after an ordinary lapse.

World Map uses separate local progress in the same private JSON backup. It does
not use or write to the public vocabulary CSV. Maps are for study; boundary
representation does not imply a position on disputed borders.

Map geometry is from [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/)
v5.1.2, 1:50m Admin 0 Countries ([public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/)).
Run `python3 generate-map.py` to reproduce `map-geometry.js`. Tiny countries
can use a blue locator ring; simplified reference outlines omit Antarctica.
