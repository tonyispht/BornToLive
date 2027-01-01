# Born To Live and Miles From Home: read this first

Owner: tonyispht. Two games live in this repo.
- **Born To Live**: `index.html` in the root (from `src/`), https://tonyispht.github.io/BornToLive/ . Not changed by anything below.
- **Miles From Home**: Born To Live's engine with the four long trails inside (Appalachian `at`, Pacific Crest `pct`, Continental Divide `cdt`, Florida `ft`). Since 2026-12-30 it is what players get at
  https://tonyispht.github.io/AppalachianTrail/ , `/PCT/`, `/CDT/`, `/FloridaTrail/`. The trail is the main thing; home, work and the city are the extra.

`trails/docs/design.md` has every rule and decision with the owner's words. Read it before changing how the game behaves.

## Folders
- `trails/src/`: our modules. `steady` (a fixed number of lights: never add a real PointLight or SpotLight, see design.md, Stutters) · `early` (storage prefixes) · `host` (start a trail, menus) · `home` (gear, packing, going home, switching hikers safely) · `moved` (bringing over trail players) · `lineup` (campfire character screen) · `pals` + `born-pals` (friends who hike along) · `bring` + `files` (hiker files and codes of the trail games) · `born-lean` (what of the hiker is drawn) · `born-*` (the character, rain clothes, umbrella, falls, flying on the trail) · `ui` (scale, moving and hiding buttons, stick on or off, the Screen tab) · `shops` · `sw` (service worker).
- `trails/build.mjs`, `walk.mjs` (walk anywhere), `beauty.mjs` (the jungle's look), `smooth.mjs` (no freezes, miles today), `brush.mjs` (plants give way to the hiker), `stream.mjs` (the woods grow a little in every picture): edits applied to the trail repos' `src/` while bundling. `swap()` stops the build when the text it looks for is gone.
- `bonfire/`: a gathering place with a big fire, still being built on a test page of its own (`bonfire/README.md`). Not part of either game yet.
- `preview/`: test build, https://tonyispht.github.io/BornToLive/preview/ , with books of its own. `miles/`: the live build.

## Build and publish
Clone the four trail repos side by side (`AppalachianTrail`, `PCT`, `CDT`, `FloridaTrail`), run `npm install` in AppalachianTrail (esbuild, three).
1. `node trails/build.mjs ../AppalachianTrail` builds `preview/` (`ONLY=at` for one trail, `DEV=1` for readable code).
2. `LIVE=1 node trails/build.mjs ../AppalachianTrail` builds `miles/`. New `camp-*.webp` pictures are copied by hand from `preview/`.
3. Write what is new for players in `trails/news.txt` (one line each, an emoji first).
4. Commit and push this repo to `main`, wait until `miles/version.txt` is online.
5. `node trails/deploy.mjs <folder with the four repos>` writes `index.html`, `sw.js`, `manifest.webmanifest`, `news.json` into each. Commit and push all four to `main`.
6. Update the Trailhead (`trailhead/` in AppalachianTrail, how-to in its CLAUDE.md), make an ad image for each new feature, and give the owner the links. **Every ad image shows the version of the game it was made for** (owner's rule, 2027-01-01: "so the web app and everyone else seeing them can know which version number the update was for"): the build's number for Miles From Home, `VERSION` for Born To Live. `trails/tests/ads.py` prints it beside the game's name; do the same in any other ad picture.
**Version (owner's rule, 2026-12-30): every update gets a new number that players can see.** The build stamps it (date and time, UTC) on the loading screen, in the menu, `version.txt`, `sw.js` and the page's `game-version`; the deploy puts it in `news.json` and `trailhead/stats.json`. So never publish without steps 2 and 5, and check the loading screen. Born To Live has its own number (`VERSION` in `src/app.js`, `version.json`): raise it with every update of that game.
Order matters: the pages in the trail repos load `/BornToLive/miles/<trail>.js`.

**Owner's rule (2026-12-31): always push to `main` without asking**, as long as it can be taken back. Never rewrite history (no force push), and keep each update to one commit per repo, named with its version. **Taking an update back:** `git revert --no-edit <its commit>` in this repo and in the four trail repos (the commit named with that version), push this repo first, wait until `miles/version.txt` is online, then the four. Players get the earlier version at their next start. Saves are not part of the repos: a change to how saves are written cannot be taken back this way, so test those fully first.

Tests: `trails/tests/README.md`.

## Saved data: never break this
- Hikes: `at-hike-v1`, `pct-`, `cdt-`, `ft-hike-v1`, photos `<id>-hike-photos`, plus visitor, donor, link and board keys. Exactly the keys of the earlier games, which stay playable in `/<trail>/classic/`.
- Character and home life: `btl.*`, stored with the prefix `mfh~` (live) or `pv~` (preview); reads fall back to the older ones. The preview keeps hikes in `<id>-hike-v1-btl`.
- Hikes belong to a character. Switching moves them to `btl.life.<character>` and back (`home.js`): moved, never copied, and refused when the device is full.
- `mfh-in` marks a device that has been brought over; `mfh-linkwho` is the character that linked devices follow.
- `GAME:'Born To Live'` stays inside character files, so characters can move between the two games.
- Anything that touches saves is tested with real old saves before it goes live.

## Working with the owner
- Small change: build and see that it loads. Big one: one quick run; he tests on his phone. Saves and live games: test properly.
- Never change the controls at home ("they are great"). Panels do not scroll. Text for players is short and plain.
- Flying as a person and becoming any animal is for the developer; donors get birds.
