# The long trails inside Born To Live

Owner's wish (2026-12-29): the Appalachian, Pacific Crest, Continental Divide and Florida trails become places in Born To Live, with Born To Live's own characters, as beautiful and as customizable as they are. A hike is part of a character's life. Everything on a preview first; the live game stays as it is until he approves.

## Rules
- Two ways in. **Just Hike**: pick a trail and go; gear is free and the player sets the spending money; no money comes home, but miles, photos and patches do. **Live It**: earn the money, buy the gear, settle home and work, hike, come back changed.
- On foot only on every trail: no flying, boost, sky rings, dirt bikes, cars or riding animals. Guns stay home. Wings may be worn.
- Exceptions: **donors** become any bird, as in the trail games. **Spirit animals** are unlocked by the same trials as in the trail games. **Flying as yourself** is for the developer only, perhaps for bigger donors one day.
- While somebody is a bird or flies, their hike waits. Real Hike keeps one fair leaderboard; outdoor skill never makes anyone faster there; hikers who earned their trip get an "Earned it" badge.
- The four trail games stay live, with their own players, saves and leaderboards.

## Approaches considered
1. Link to the trail games and carry the character over. Quick, but the trail's own copy of the character and its menus. Not chosen.
2. **Chosen by the owner:** the trail engine runs inside Born To Live, with one three.js, one renderer, and Born To Live's own body.
3. Rebuild the trails in the jungle's engine. Years of trail work done twice. Dropped.

## How it works
- `build.mjs` reads the trail game's repo (never writes to it), makes small named edits, and bundles it to use Born To Live's three.js and renderer. If the trail game changes something an edit relies on, the build stops and says what. `node trails/build.mjs ../AppalachianTrail` writes `preview/` only.
- The trail's pictures and land are loaded from the trail game's own address, so nothing is stored twice. **After every change to the trail game's `assets/` or `data/`, build the preview again.**
- `src/host.js`: the Trails button, the trailhead, clearing the creator away, and the way home (the page starts afresh, so a phone never holds both worlds).
- `src/born-person.js`: the trail's hiker gives the movement, pack, poles and lamp and is not drawn; Born To Live's body follows it joint by joint, with its own hair and cloth physics. The pack and straps are moved onto this body and its clothes.
- `src/born-fall.js`: falls and passing out as in Born To Live (owner's wish), in place of the trail game's stiff roll. The trail still decides when, where and at what cost.
- `src/born-fly.js`: flying as yourself. Other players see an eagle, since the live games know no flying person.
- Saves: `at-hike-v1-btl`. The trail games' own saves and shared hiker are not read or changed. The preview counts no visits, sends no stats and posts to no leaderboard.

## Steps
1. Done: Springer proof on the AT. The whole AT runs, so what follows is polish.
2. Just Hike: one plan sheet in Born To Live's style, patches and photos that come home, a cinematic arrival.
3. Live It: savings goal, the outfitter's gear carried over, rent and business while away, trail money, coming home, trail jobs.
4. PCT, CDT and Florida. Then the live game.
