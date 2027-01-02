# Miles From Home (the long trails inside Born To Live)

**Name:** the owner chose *Miles From Home* on 2026-12-29 for this hiking version. Born To Live stays Born To Live. Players never see the old name here; only `GAME` keeps it, as the mark in saved character files, so characters move between both games.

Owner's wish (2026-12-29): the Appalachian, Pacific Crest, Continental Divide and Florida trails become places in Born To Live, with Born To Live's own characters, as beautiful and as customizable as they are. A hike is part of a character's life. Everything on a preview first; the live game stays as it is until he approves.

## Rules
- Two ways in. **Just Hike**: pick a trail and go; gear is free and the player sets the spending money; no money comes home, but miles, photos and patches do. **Live It**: earn the money, buy the gear, settle home and work, hike, come back changed.
- On foot only on every trail: no flying, boost, sky rings, dirt bikes, cars or riding animals. Guns stay home. Wings may be worn.
- Exceptions: **donors** become any bird, as in the trail games. **Spirit animals** are unlocked by the same trials as in the trail games. **Flying as yourself** is for the developer only, perhaps for bigger donors one day.
- While somebody is a bird or flies, their hike waits. Real Hike keeps one fair leaderboard; outdoor skill never makes anyone faster there; hikers who earned their trip get an "Earned it" badge.
- The four trail games stay live, with their own players, saves and leaderboards.

## The way it feels (owner, 2026-12-29)
The game presents itself as a **trail game with a life attached**, although it is built the other way round. Create a character, name them, and the big button says **Hike**. Then a trail, then one of three ways:
- **Peaceful Walk**: anything and everything, nothing to manage.
- **Real Hike**: the trail game's challenge as it is, with free choice of gear and budget. That money stays with the hike and never comes home.
- **From Scratch**: the character owns next to nothing, has a cheap room and $45. Work, buy gear piece by piece in the shops underground, and hike with what there is, or set out with nothing at all. One wallet, one set of gear, on the trail and at home.

**Go home** (menu on the trail) sends the hiker home from anywhere; the hike waits at its mile. The **Trail** button at home leads back through a packing sheet: gear, money and food to take. The clock at home, rent included, stands still during a hike.
- `src/home.js`: what the character owns for the trail (`btl.hike`), the shops Long Trail Outfitters and The Resupply, packing, going home and coming back. What is packed is `carry` until the trail has saved it; if the hike never begins, `unpack()` puts it all back.
- `src/shops.js`: how the two shops look. `src/born-hike.js`: puts what was packed on the hiker. The shelves are the trail game's own list (`gear.js`), read at build time.
- `src/trail.css`: every trail panel in Born To Live's look (owner's wish). Colors, type and corners only; sizes stay the trail's.
- Hikes and gear belong to the character (`Lives.K`), like the rest of their life.
- **The preview writes to a copy** (`pv~btl.*`, src/early.js): lives in the real game are read once and never changed. Take this out when it goes live.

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
1. Done: the AT inside the game, with the game's own body.
2. Done (first version): the front door, three ways to hike, going home and back, two shops, the trail in the game's look.
3. Next: working on the trail (hostel and trail crew jobs), patches and photos on the wall at home, a cinematic arrival, rent or a business while away as a choice.
4. PCT, CDT and Florida. Then the live game, when the owner says so.


## Added 2026-12-29 (owner's requests)
- **The game opens with the lineup** (`src/lineup.js`): everybody saved stands in a row on the trail, the last one played first, with their hike and a Continue hiking button. More than four scroll sideways. Buttons: Home, Edit, New hiker; the three dots open the old Characters sheet (delete, share, scenes, codes). The bookmark keeps the hiker and opens the row. Whoever sets out is saved without asking. An unfinished new hiker waits as "New".
- Pictures of the row are taken by the studio, once per look, in front of black and of white, and kept in `btl.stand.<id>`. Backdrop: `preview/lineup.webp`, a picture of the trail itself.
- **Trail light and color** live in `beauty.mjs`. The game replaces three.js's shadow code for its studio lamps; `__sunShade` puts the original back before a trail starts. Without that the woods have no sun and no shade.
- **Panels on the trail never scroll**: `B.fit` in `host.js`, `data-fit` in `trail.css`.
- **Views**: Pet instead of Bust. Without a pet it opens the Pet tab.
- **Walk anywhere** (`walk.mjs`): one stick at the bottom middle (W A S D on a computer) leads the hiker anywhere, on the trail or off it, without an edge. The Walk button is the auto walk: it finds the path and follows it. "Walk around" at shelters and at your own camp closes the panel, the coral pill brings it back, and your camp stands until you walk on. Trees, walls, tables and fires are solid; open shelters have a floor. A cliff stops you unless you run.
- **The Trail button at home** sits in the top row; the bottom corners belong to the game's own buttons.
- **Testing** (owner, 2026-12-29): small changes only need a build and a load check, bigger ones one quick run, then he tests on his phone. Saves and the live games are still tested fully.
- **Tap what stands there** (owner, 2026-12-29): the shelter or your bed (sleep), the privy (use it), the fire ring, the picnic table. Privies along the trail too. ↩ Trail and the camp menu are small round buttons in the left column; nothing stands over the hiker. Notices are small, at the top right when sideways.
- **Your screen** (`ui.js`, owner, 2026-12-29): bottom buttons and bars are 12% smaller by default; a size slider (60 to 140%) and "Move the buttons" are in the menu under Game on the trail, and in Settings at home. Places are kept in `mfh-ui`, apart for upright and sideways, trail and home. New buttons: add them to `PLACES` so they can be moved too.
- **One way of moving everywhere** (owner, 2026-12-29): the trail copies home's stick, speeds (walk 1.4, run 3.2, sprint 5.4 m/s) and camera. Home's own controls are never changed; if they are, change `walk.mjs` to match. The stick ignores the trail's 1x/2x/4x, which is for the auto walk.
- **Fair miles** (owner, 2026-12-29): on the trail the stick goes through the same `advance()` as the auto walk (miles, clock, food, feet, towns, shelters, finish). Sprinting never beats what the hiker could jog on the hiking clock. Shortcuts through the woods are charged to the clock and left out of the miles. See `footTrail` in `walk.mjs`. The preview never posts to the leaderboard.
- **The camera turns with you** (owner, 2026-12-29): hiker and bird, on the trail and at home, on by default. The rule and its one switch are `B.turn` in `ui.js` (kept in home's settings as `turn`; in the trail menu under World, at home under Settings, Controls). Turning the view by hand wins for 1.6 s; letting go of the stick brings the view round behind once. Pulling the stick straight back does not spin it, you walk towards the camera. Off = the picture keeps its direction. A bird always uses its own follow, also when it took off after a walk with the stick (`roam.free`).
- **Back to the character screen** (owner, 2026-12-29): "← My hikers" at the top of the trail menu, on every tab. It saves and opens the lineup, just like closing the game and coming back. "Go home" is something else: the hiker goes to live at home.
- **Gear fits every body** (owner, 2026-12-30): `size()` in `born-person.js` moves and sizes pack, straps, headlamp and poles from the hidden hiker's hips and shoulders to the character's own (the hidden hiker stops growing at about 6'10").
- **Halls underground**: anything that runs along a wall goes through `Deep.rail`, which stops at every door (build.mjs). Back at home leads to the lineup.
- **The campfire** (owner, 2026-12-30, replaces the row with one backdrop): `src/lineup.js`. Five hikers stand round a fire at night; a button shows them by day. Nobody is deleted by the limit: more than five take turns ("N more"). The plates `preview/camp-*.webp` are photographs from the trail engine: `G.at(620.5)`, a tent camp, camera 5.05 m from the fire, 2 m up, fov 62, 1800x1400; the same numbers are in `at()`, so a spot in metres is a spot in the picture. A new place = new plates and new numbers in `at`, `land` and the ring's box. Hikers are photographed by the studio per spot (turn and light differ) as day, moonlight and firelight, and kept in the database `btl.stand`; raise `VER` when the light or the spots change.
- **All four trails** (owner, 2026-12-30): `TRAILS` in `build.mjs` (repo, tile folders, inlined data) and in `host.js` (name, words, repo). The same edits (`beauty.mjs`, `walk.mjs`, EDIT) go over every engine; where a game reads differently the edit is a pattern or a condition. `ONLY=pct node trails/build.mjs ...` builds one. After changing an edit, look at the ground of every trail (a shader that does not compile is a blank ground) and lint a DEV build for undefined names: `clean` was missing in Florida.
- **One hike per trail and hiker**: `<id>-hike-v1-btl`. `P.last` = the trail walked last; `B.hikes()` lists them, that one first. From Scratch has one pack and one wallet: `B.unpackAll()` brings everything home from the last trail before the next is packed.
- Open campsites (`BARE` in `walk.mjs`) have no walls; a new kind of shelter in any game must be put there or in `OPEN_SHELTERS`.
- The shops sell the CDT's gear list, which has everything the four trails ask for.

## 2026-12-30, the jungle's look everywhere, rain clothes, full screen
- **Owner's aim:** "the entire game to look just as good as the jungle scenes". `jungle()` in `trails/beauty.mjs` carries the jungle's look (World.GL, leafM, Stage.outQ in src/app.js) into the trail engine: film curve, green mist by distance and towards the sun, thickets with their own darkness, varied greens, wet sheen, greener floor, thicker undergrowth on the A.T. The west (PCT, CDT) gets clearer air and a lower exposure. `window.__jung.value = 0` shows the old look, for comparing.
- **Character screen:** plates filmed in the jungle engine at z = 900 (camera 5.05 m from the fire, 2 m up, fov 62, looking 1.35 m up; the ground is flat there). Hikers are photographed with the jungle's lamps, exposure and film. The flame frames carry transparency; adding their light on top burned them out.
- **Full screen:** a button on the character screen, and by itself at the first touch (browsers allow it only then). Whoever turns it off with the button is left alone (`mfh-full`).
- **Calendar (player report AT-8):** never fewer days than midnights gone by, nor than nights slept. Hikes begun before nights counted had been held back for good. The itinerary says what day it is now. Fixed in this version only; the live trail games still have it.
- **Rain clothes (player's wish):** `trails/src/born-rain.js`. Jacket, poncho or trash bag from the pack go on in the rain by themselves; menu: when, which, color.
- **Later, when the owner is happy with the game (his words, 2026-12-30):** everybody who plays the trail games moves to this version without losing any of their hikes or stats, and seamlessly. All games share one web address, so this one can read the old saves (`at-hike-v1`, `pct-`, `cdt-`, `ft-`, photos, cid, donor status) on the player's own device. Copy, never move; keep the old saves; test with real old saves of all four trails, several hikers, linked devices, backups and installed apps. Nothing of this before he says so.
- **Umbrella (owner):** `trails/src/born-brolly.js`, gear id `sun` on all four trails. Clipped to the pack strap (both hands keep the poles) or in the right hand. Opens by itself in rain and above 84°F in the open; less water used in heat, cold rain tires less. Menu: when, how carried, color.
- **Switch trail (owner could not find it):** in the trail's menu, straight to the list of trails for the same hiker (`btl.pick`); the button on the character screen says "Switch trail" too.


## Live for everybody (2026-12-30)
Owner: "update the main trail game with the new beautiful Miles From Home Game so that all current players will be playing the new game without having to do anything different", "without loosing anything", "seamless".
- The four trail addresses serve this game. It reads and writes the players' own hikes under the same keys. The first visit (`moved.js`) makes a character from the old look (every slider when the old hiker had them, otherwise the nearest hair, clothes and build), shows one calm screen while that happens, then the campfire and a short welcome with a way to the earlier version (`classic/`). The old look stays in `S.look0`.
- Continue goes to the hike of the page that was opened; the other trails are under Switch trail. Section Hike and Trail Days start from "Where to?" like in the earlier games.
- A new device: "I already have a hiker on another device" on the name question leads to the earlier game's Back up or move panel and back.
- Checked with old saves: thru, southbound, speed record, peaceful, left while scouting, shared hiker without a hike, linked devices, test-version leftovers, an installed offline copy, a nearly full device.

## Friends on the trail (2026-12-30)
Owner: "The other created characters should be able to join the hiker on their hike as an NPC."
- Up to four of your other characters. Chosen per hiker by the fire ("Bring your other hikers along") or in the menu (Hike, Friends). Kept in `btl.pals`. Their own hikes stay where they are.
- They walk a few steps ahead of you, so they never fill the picture, stay at your side off the path, stop and turn to you when you stop, and sit down by the fire at a shelter or your camp. Tap one to say hello. `S.palMi` counts the miles together.
- They are drawn with the trail's own hiker, made from the same sliders; there is one full-quality body in memory and it is yours.
- They cost nothing and change nothing in the rules of a Real Hike.

## Players' reports after the first day (2026-12-30)
- **Hiker files did not open** (Facebook). Import and Restore knew only files of Born To Live. Now every hiker file (`hiker-backup-….txt`, `hiker-build.json`), the long code and the short code open there, behind the three dots by the fire and on the first screen of a new device. They always become one more hiker with their own hikes; nobody who is there is changed. Backups made here also carry the character (`born`), but linked devices do not send it. A file opened from the menu on the trail replaces the hike, as it always did, and dresses whoever walks there (`mfh-wear`).
- **Freezing, also on Low; the hiker card stops the page** (a player). Three causes, see the top of `smooth.mjs`: the body was drawn in full (296,000 triangles a frame, now 95,000 on Low), the other hikers' programs were built in the middle of a step, and every hiker was put together in one go. Measured with the drawing switched off and the processor slowed four times, 75 seconds of walking: 13 pauses over 0.2 s before, 7 after; the longest 1.1 s before, 0.4 s after. Not measured on a real phone.
- Anything new that should not be seen from behind or far away goes into `born-lean.js`. It runs before every picture, so cards and selfies always get the whole face.
- **"A tracker for today's mileage"** (PCT-6): 👣 under the mile and in Trail stats, from `S.dayMi` in days.js. It starts at nought at midnight and after every night.
- **"I don't like the big dot on the hiker"** (AT-9): on a computer (`.pc`: mouse and no touch) the resting stick is small and faint. Phones keep it as it is.
- **18 pictures a second on High on a Windows PC (AT-10); 34 to 41 on the owner's phone, about 60 before the new look.** The game's own work is not heavier (6 ms a picture in both). It is the drawing: leaf shades are worked out per corner instead of per pixel (`materials.js` in smooth.mjs), and the lighter body is used from 3.2 m on High and Medium. On the test machine a picture on High took 1.66 s in the earlier game, 1.89 s in the first Miles From Home, 1.78 s now, with more people in it. **To be judged on the owner's phone.** Whoever chose High or Medium by hand and stays under 24 is told once that Auto is smoother.
- **Miss Janet's van** (her own wish on Facebook): `src/janetvan.js` in the AppalachianTrail repo.
- Rent at home only runs while you are at home, never on the trail.

## Still open
- The door fix (panels across doorways) is only in Miles From Home, not yet in Born To Live.
- High western slopes (PCT, CDT) look plain compared with the Appalachian Trail. Speed on phones was never measured by us, only judged by the owner.
- Ideas offered: work along the trail, photos and patches on the wall at home, an arrival scene, tents for friends at your own camp.

## Plants that move, and a version players can see (2026-12-30)
- Owner: "I want plants and bushes to move when the hiker walks through them like they do at home." `trails/brush.mjs`: a spray turns about its twig, a fern or a tuft about its foot, away from the hiker; the last five places he passed tremble for 1.5 seconds. On foot only, not in flight or at camp. Low plants right behind him no longer draw back from the camera, bushes still do.
- Owner: "Make sure you're updating the game version with each update." Players saw Born To Live's own number (7.5.0) on the loading screen and in the menu; now it is the build's.
- Owner, after a player's video: "remove the extra space on the buttons so it can be placed on screen better with the custom UI." A movable thing must be no wider than what is in it (`#waveBar`, `#next` in trail.css). `trails/tests/edges.py` measures the spare room of everything movable and drags to the edges. `#next` is kept by its left end (`ax` in ui.js), and `mfh-ui` has `v: 2` since then.

## The screen is the player's (owner, 2026-12-31)
- **Control stick for hiking** can be switched off (menu, Screen; on by default; `D.stick` in `mfh-ui`). Off: touch screens get the arrows back (holding one walks and turns, Walk leads back to the path), on a computer W A S D walk anyway. Home keeps its stick.
- **Hide any button**: Move or hide buttons, tap one, Hide this one. Hidden things keep their room. The menu button, home's Settings and the visiting bar can never be hidden (`FIXED`), or nobody finds the way back. "Show all hidden" and "Reset to default" (places, sizes, hidden, stick) are on the same card. Hiding the stick is switching it off.
- **Menu**: a little larger, a sixth tab Screen (stick, buttons, camera, full screen), because World had grown too tall. It still never scrolls: `trails/tests/menu.py` measures every tab on nine screens. Run it after adding anything to the menu.
- **Tutorial**: a step for the control stick with a try, how to switch it off, and a last step on sizes, moving and hiding.
- **New players start as Wingit** (owner, 2026-12-31): the look in the creator on a new device, instead of the Wanderer. Born To Live itself keeps the Wanderer. `build.mjs`.

## Stutters while walking (owner, 2026-12-31: OnePlus 13r, High)
- **Cause 1, the big one: the number of lights.** Every campfire, shop lamp, camp lamp and the rescue helicopter brought a real light. three.js builds the number of lights into every drawing program, so whenever a shelter came within 350 m or fell 90 m behind, some 45 programs were built again in the middle of a step. Now `trails/src/steady.js`: lamps only say where they are and how bright, and a fixed set of lights (3 points, 1 spot, the headlamp) takes their places. Lights that are off are stepped over in the shader, the headlamp by day too. **Never put a new THREE.PointLight or SpotLight into the trail's scene**; the build stops when it finds one in a file that is not in `LAMPS` (smooth.mjs).
- **Cause 2: a row of patches every 24 metres**, each built whole within one picture, and several at once when a shelter or a creek came or went. `trails/stream.mjs` grows them a few milliseconds per picture and puts a row in place together. Patches within 40 m are still replaced at once.
- **Cause 3, small:** the elevation strip was drawn four times a second; now every 5 metres.
- Measured with drawing switched off, processor slowed twice, from mile 0.23, 75 s walking: programs built on the way 54 before, 3 after; pictures over twice the usual time 153 before, 68 after; pauses over 0.1 s 7 before, 2 after. Not measured on a phone: **to be judged on the owner's**.
- **The owner's tools keep clear of the screen** (owner, 2026-12-31: the visitor counter lay on the mile, the mile buttons on the progress %). `free()` in ui.js moves the counter, the mile buttons, the developer button and the FPS out of the way of everything else, wherever that was put and whatever its size. A tool he has placed himself stays there; the counter can now be moved and hidden too. `trails/tests/owner.py` checks seven sizes and must say OVERLAPS [].
- **"Trees randomly growing" (AT-11, an iPhone on Low, 2026-12-31): caused by v2026.12.31.1533.** Growing the woods bit by bit was too slow for a slow phone at 4x or time-lapse: a patch in reach was missing 34% of the time (17% before that version), so its trees turned up late; and patches that changed while loading were swapped two seconds later, in full view. Now the next row is grown ahead and kept (`spare` in stream.mjs) and placed in the very picture in which it is needed (0% missing), a slow device does more per picture, and at the start or after a jump everything stands there at once. `trails/tests/growing.py 2150 low fast 35 4` measures it (it needs `window.__W = this; window.__U = uImp;` put into `World.update` of a DEV build).

## Trail maintenance badge of honor (owner, 2026-12-31)
- "Implement keeping track of how many bug reports a player has submitted. Give a trail maintenance badge of honor for submitting 20 or more bug reports." `src/steward.js` (the same file in all four trail repos): counts over all four trails together, a line on the report page, a card when it is earned, a patch on the pack under the supporter patch (can be taken off), a line in Trail stats. A report the owner deletes does not count. Counted per browser, like the answers. Other players do not see it yet (that needs the rooms, `worker/trail.js`).
- **The servers count.** `total` in `/api/report/answers` and `sent` in the owner's inbox: `aishowcase/worker/worker.js` and the three `worker/stats.js`, live in all four Workers since 2026-12-31 (deployed over the Cloudflare API: only the code, bindings kept). Versions before it, to roll back to in Cloudflare: florida-trail 6ca9e361, continental-divide-trail b794d324, pacific-crest-trail ef89f3a1, ai-showcase-api 4e522ed6. A server that does not count shows no badge line at all. `trails/tests/badge.py at` (`badge.py at old` = servers that do not count).
- goofus's 23 sayings (AT-14) are in `passerby.js` of all four trails.

## A thank-you when somebody donates (2026-12-31)
`src/gratitude.js`, the same file in all four trail repos. Asks the public count (`GET /api/trails/donations`, kept ten minutes on the server) every five minutes while the page is seen; when the count grew since the page was opened, a small pill and two soft bells (`audio.thanks()`, through `master`, so sound off means silent). Never a name, an amount or a total. It waits until no panel and no other message is open. ☰ > Donation notices turns it off (`trails-gives`, one choice for the four games, not backed up), and then nothing is asked. Test: `trails/tests/gave.py`.

## Marked trees (AT-16, 2026-12-31)
The tree that carries the blaze (`trunk`, in Florida also `pinetrunk` and `cypresstrunk`) had no far picture, so it shrank away past about 30 m and grew out of the ground as you came near. Now it has one like every tree, and it is planted in the far patches too (`markAt`, `farMarks`), always with the same tint (`markTint`). Anything tall needs a far picture (`imp` true in flora.js). Test: `trails/tests/marks.py`.

## Hiking partners near a shelter (AT-20, 2026-12-31)
Every named hiker has one body only (`hiker(id)` is kept and used again). `moments.people()` walks your partners until you are 45 m from the shelter; `social.js` seated them at its fire from 220 m on, so both moved the same body: they floated along sitting, without a pack. Now `social.tick(..., here)` leaves whoever is marked `mate` alone until you have arrived, and gives them back when you go. Test: `trails/tests/partner.py`.

## FPS counter (2026-12-31)
`src/fps.js` also says the graphics level that runs and `(Auto)`: `makeFps(sel, label)`, label read at every count. Tests: `trails/tests/fpsq.py`, `owner.py`.

## The developer flies as at home (2026-12-31)
`trails/wing.mjs` (build edits) and `src/born-wing.js` (the rules of `Fly` in `src/app.js`). 🦸 `#selfFly`, only with the owner key: up at once, hover, a light push drifts, a full push flies off; Climb, Dive, Hover, Boost, Land. The hike waits (`visit`), nothing counts. Never mention it in news or on the Trailhead. Left out: passing out in thin air. Test: `trails/tests/selffly.py`.

## Report AT-24 (goofus, 2026-12-31)
- `↩ Trail` (roam.auto) at a cliff: `backToPath()` instead of `startFall`. Hospital: `relieved(S)`.
- Roads: `roads.shoulder()` + `keepLeft()` walk on the left shoulder where the trail runs along a paved road; `traffic.js` cars wait 1.4 s, move over, then pass (no more rolling back).
- `sitOut()` at shelters in rain or snow, A.T. and Florida. Tests: `at24t.py cliff|hospital|rain|road`, `cars.mjs`.

## Cat hole, cinema, body in the air, weight (2026-12-31)
- `src/cathole.js` (all four): hole, tool, dirt, `censor()` (blur over the hips), `makeView()` (film). `catHole()` in main.js runs it. Test: `cat.py trowel|stick squat|view [mile] [trail]`.
- Developer's cinema: 🛠 > 🎥 Cinema. `trails/reel.mjs` (tie-in) + `src/born-reel.js` (places, moods, shots). Runs on a copy of the hike with `S.visit`, nothing is saved; two quick taps or Esc end it. Test: `reel.py [trail] [places] p`.
- In the air: `src/born-air.js` makes copies of home's `Fly` and uses its poses, for the developer (`born-fly.js`) and for other players' bodies (`born-flyers.js`). The room sends an eagle with `fl: 1`, name and look; older games show the eagle. Needs `worker/trail.js` of 2026-12-31 on the servers. Test: `flyers.py`.
- Weight: `bornWeight()`/`weigh()` in `born-hike.js`: the creator's pounds are the trail's `S.bw0`; a change at home moves the whole record. Test: `lbs.py`.
- Florida has no `land.js`: heights there are `D.demFar`, cover is `D.habAt`.

## Breath, bolts, trail magic, gear (2026-12-31)
- `src/breath.js`: pure; `breathe()` in main.js; `breath.k` in both walking speeds. A jog lasts about 4 minutes on the flat, a full sprint 75 s; not in Peaceful.
- `src/bolt.js` (stroke) and `fx.strike(side, metres)`; thunder after metres/343 s. Only when `WXN.thunder`.
- `src/magic.js`: `magicOf(e)` = the kind at a place, `stall()`, `meet()`.
- `supplies.js`: `share()`, past 20% of body weight a pack costs more; `S.fresh` = miles of fresh legs after a zero. New gear ids: bugs, beacon, gaiters, comfort, salts.
- Test: `body.py breath|gear|storm|magic <kind>`. Publishing: `tests/pub.py <file.json> build|push`.

## Compass, camp games, jokes, hidden camps (2026-12-31)
- `trails/compass.mjs` + `src/born-compass.js`: bearing of the view; orange = `dirAt(S.s)`, off the path the nearest point of it. `body.cmpOn` moves the top of the HUD down.
- `src/campgames.js` (all four): `stoveGame`, `hangGame3D`, tied in through `stage()` in main.js (`[data-bath=cg:*]`, `bath.game`). `stage().room()` clears trees and brush round the throw (`clears` with `all` and `keep`). Once per meal time (`S.stoveAt`). Tests: `games.py stove perfect|over|early|bang [stove]`, `games.py hang <power> <side>`.
- `src/jests.js` (all four): `jestLine` (smell, gear, bad advice), hunger sights, the squirrel, hidden camps (`campAt(k)`, one per 7 miles at most, built with `buildWild`), `awkward()`. Test: `jests.py camp|thief|food|lines`.
- Test folder link `serve2/BornToLive` must point to the dev build, or the live code is tested (`pub.py build` turns it back).

## In bed (2026-12-31)
At a camp of your own `tucked()` is true from the night card until morning (not on a zero day by daylight). `active.tuck(group, height)` in wildcamp.js lays the hiker in the bag (`K.bagAt`, kept by `sleepingBag`), `st.bed` in people/anim.js folds the hands (2 = bent in a hammock). A bathroom visit from the morning card or a camp panel runs as mode `event`, or the hiker is not drawn. `intoWoods()` puts a cat hole 64 to 88 m from your own camp and walks you back. Tests: trails/tests/bed.py, cathome.py.

## Realism (2026-12-31)
`src/realism.js` and `src/ache.js` are the same file in all four trail repos. ache.js: S.ache {k,s,h}, used by U.speedFactor (slow) and U.rest (heal). realism.js: slips on worn shoes, boxes from home (S.mail, the post office in moments.js hands them out), layers on cold climbs, `senseSite` for a camp site (active.sense), `hitch` (thumb() in trailui.js calls it, main.js `thumb` poses the hiker on the shoulder), eye shine. AT and Florida: `isDry` in trailui.js; a dry creek is not drawn (creeks.js `dry`). `canWalk` in campgames.js replaces the drawn canister map. Before every release run trails/tests/names.sh: esbuild does not complain about a name that does not exist, and two of those broke Florida on 2026-12-31.

## What is new for those who were away (2026-12-31)
`trails/src/whatsnew.js`: localStorage `mfh-seen` = the version whose news was read, shared by all four trails; news.json is fetched from `B.site` (the page has another base). Each news.json batch repeats news.txt, so items in batches at or before `seen` are left out (newver.js too). Test: since.py. Letters: `src/letters.js`, S.post. Trail fund: `trails/src/fund.js`, btl.hike `p.fund`. Pace: `hsSel` in main.js (AT-29), test pace.py.

**Headlamp button (2026-12-31, owner's report):** a 44 px square: picture, Off/Low/Med/High, and a bar for the charge. The wide one with the percentage covered the animal button and the messages. Test: `lampbtn.py`.

**Slow down for (2026-12-31, AT-31):** `slow.js`, the same in all four. `cfg.see` = what is checked; `kindOf` sorts the animals. Overlooks hold 1x from 34 m before to 12 m after, animals and people 9 s each, butterflies 7 s and then 75 s rest. In ☰ > Screen (`#sightBtn`). Test `slow.py`.

**Footbridges (AT-30):** decks under 40 m are drawn nearly straight, the mapped line bends. `D.decks` makes `pathPos` follow the deck while a bridge stands, for walkers, passers-by and other players alike. `bridgeoff.mjs` counts the bridges where line and deck differ, `bridge.py <trail> <mile> <length>` walks one both ways. Florida's decks follow the path already.

**Fireflies:** only on the AT and in Florida, and not under 45 °F.

**Four hikers at once (owner only, never in the news):** `AppalachianTrail/four/index.html`, reached from 👥 Hikers and the watch bar. Each view is the whole game in a frame with `?pane=n`; `trails/src/pane.js` runs first and seals it off: writes go to a list in memory, nothing but the trail socket reaches a server, no sound, 12 pictures a second on touch screens, textures at most 512. It joins as a silent watcher (`z`), so the server needs no change. Views load one after another. When the graphics memory runs out the page goes on with two, then one. About 250 MB of graphics memory and 250 MB of script memory each. Test `four.py` (8 GB without a graphics card cannot hold four).

**Owner tools in the four views (2027-01-01):** the button with the tools turns the lower half of `four/index.html` into them. Animals and scenes go through `spawn.js` of that view (`pane.api.pets()`), so players near them see it, six for each hiker. Camera, hour and weather go through `pane.eye` (`tapi` in main.js) and change only this screen. Full game leaves the hiker's name in sessionStorage `mfh-watch`; `watch.js` picks it up once the trail is online. Test `fourkit.py`.

**Hair and beards (2027-01-01):** `Mane` in app.js makes 'Swept back long' lock by lock over the skull; 'Natural full beard' and 'Natural moustache' are `Locks.KINDS` with `m:1`; 'Green trail pack' in `Bag.KINDS`. In SubMesh v runs from the tip up: the root of a painted lock is at v .99, not .01. Until now the bushy beards had it upside down. The owner's own character is a file only he has (`hypfile.py` makes one); it is not among the presets and stays out of ads.

**Dance anywhere (2027-01-01):** `dance.js`, the same in all four: the button `#danceBtn`, the bar `#dnBar`, the beat (112 a minute) and the music. The poses are `Club.MV` of Born To Live; `BornPerson.jig` lays them over the body with `Act.wear`. `st` 3 to 9 in the net message means dancing (older games and the server pass over it); `others.js` shows a simple version. Not while walking, in water, flying, as an animal or at camp. Test `dance.py <trail> [w h]`.

**Birds at home (2027-01-01):** `BornToLive/trails/src/homebird.js` (buttons, flight, perches, friends) and `homebirds.js` (the bodies, its own file, fetched on first use). Same rule as on the trail: donors, the owner, and hikers who earned a bird as spirit animal. Fly is the flight; a bird turns round before the thin air. Boughs come from `World.tube`, so they are where the trees really have them. Friends get `{k:'brd'}` twice a second. Tests `homebird.py`, `homebird2.py`.
- **Total time times something that changes (2027-01-01, AT-32, AT-33):** the gusts were `uTime*(0.8+uWind*1.3)`; after nearly three hours each small change of the wind threw the treetops about. Use `ATM.uGust` and `ATM.uWindAt` (running sums kept in `step()`), never `uTime` or `t` times the wind, rain or snow.

**Keys and controllers (2027-01-01):** arrows = W A S D on the trail (`WASD` map in walk.mjs) and at home (build.mjs); Q and E turn the view, X turns round, Space is the auto walk. Setting `Prefs.wasd` (`B.turn.keys`, `#keySel`): off, the keys turn the camera as before. `trails/src/pad.js` reads a controller on the trail and the right stick at home; window listeners added by the home page die when a trail starts (early.js), so it looks for a controller every two seconds. Test `keys.py`, `homekeys.py`.
- **Notices (2027-01-01, owner):** never in the middle of the view: last block of trail.css. Test `toast.py`.
- **Fix with Claude (2027-01-01, owner):** a button at each report in all-trails.html starts his Claude task (API trigger); server part `ownerFix` and `fixResult` in aishowcase/worker/worker.js, table `gp_fix`, test `fix.mjs`. The task answers to `/api/fix/<id>` with a key for that one report. How the task works: `BornToLive/trails/docs/fix-a-report.md`. Nothing is sent to a player by itself.

- **Deployed (2027-01-01, owner's OK):** the setup-step fix on pct, cdt, ft and ai-showcase-api, and the server part of Fix with Claude. Versions now / before: pct 38a65d54 / 989adadd, cdt 611cf4e2 / 9400a55d, ft 4707c89c / c78ccfc9, ai-showcase-api 9c687fd8 / 932213ac. The Claude task is `Fix a bug report` (trig_01NCDNcapyyaMvHQyPL6L4wo). `overlap.py` finds buttons that lie on top of each other, with the developer's own shown; `dash.py` tests the report window.
- **Fix with Claude without the API trigger (2027-01-01):** the owner was not offered the API option, so the button makes a ready message (key and address inside) and opens it with the official link `claude.ai/code/new?q=&repo=&branch=`; he presses send. Linked with a Fire URL and token, it starts by itself. The task `Fix a bug report` was deleted by the owner and is not needed. Test `dash2.py`.
- **Fix with Claude starts by itself (2027-01-01, owner: "I want that to automatically send it to you … test it and push it live and let me know when it's done"):** the task is back, `Fix a bug report` (trig_017rjSHR94bgwugufzh6FgJs), made by Claude, with a push message at the end. Its Fire URL is filled in on the dashboard; the owner makes the token once on claude.ai (only he can) and pastes it there. Until then the message link of before stays. Ideas are built and put live too, see fix-a-report.md.
- Server part live 2027-01-01 (owner's OK): ai-showcase-api 23960d7d, before it 9c687fd8.

- **Flying with keys (2027-01-01, owner's Steam Deck):** forward held for 0.45 s on keys, a direction pad or a controller's stick starts the flight, on the trail (born-wing.js) and at home (build.mjs). It used to need the thumb stick or Shift, so a control pad only drifted. Tests `selfkeys.py`, `homefly.py`.

**Movie mode (2027-01-01):** `trails/movie.mjs` (also the 🐞 button `#bugBtn` and the owner's 🛠 button in every browser that has his key). Runs on a copy of the hike that counts as a visit, like the cinema; nothing is saved while it plays (`save` returns). `movieTick` closes whatever opens. Even speed, no slopes, no breath; `slow.js` still holds it at 1×. How far it was watched: `trails-movie-<id>`. Test `movie.py <trail> <challenge|peaceful>`.
- **Into a tree:** `trails/bonk.mjs` on the trail (uses `fall` with the mark `bonk`, no rescue) and `trails/src/hometree.js` at home. Sprinting, or flying as yourself faster than 4 m/s. Birds are left out. Tests `bonk.py`, `hometree.py`.
- **Hover:** flying as yourself, nothing pushed for 0.25 s = hover at that height (born-wing.js, build.mjs for home). After Go it flies on by itself.
- **Run button with keys:** `foot.gait` 0 walk, 1 run, 2 sprint (walk.mjs, `gaitNext`), only after walking with keys or a controller. Test `gait.py`.
- **Stick on a computer:** off by default when the first pointer is a mouse (`KEYED` in ui.js), trail and home; `D.stick` 1 = switched on.
- **See-through hole:** beauty.mjs, `sky.js` part: clear to 0.60 m, then a fade that grows with the distance. Dots repeat every 4 pixels and are marked with alpha 64; post.js averages them 4 by 4 inside `SEE.uScr`. Pictures `hole.py`.
- **Fireflies:** `moteMat` shader in beauty.mjs: fade out from 4.2 to 1.6 m before the lens, each with its own rhythm. In a slow test browser the swarm needs many frames to reach the camera: see `fliesd.py`.
- **Out of hospital:** `mended()` in main.js. Test `hosp.py`.

- **Sunglasses (2027-01-01, AT-36, a player's idea):** in clear weather, when the low sun of morning or evening is before the hiker's eyes, a card offers a pair, once per sunrise and once per sunset. `src/born-shades.js`, `shades.mjs`. On: a dark pair from the character's wardrobe is laid over the look (`Char.wants`), the character itself is not changed; in first person the glare is softer. They come off when the sun is higher or gone. Keys: G or X on a controller puts them on, Escape or B says no. Menu: ask, by themselves, all day, never (`mfh-shades`). No weight, no cost, no effect on the hike. Hills and trees do not count as shade, because the game's light shines over them. Test `shades.py`.
- **Reports wait in line (2027-01-01, owner: "you just queue them up one after another"):** one task at a time, because two would publish over each other. What he taps meanwhile waits (`queued` in the aishowcase worker); the next one starts when the running one leaves its result, or after three hours of silence (checked every 15 minutes). A task asks `{"state":"working"}` right before it publishes and stops when the answer is not `"turn":true`. Without the token there is no line: the dashboard refuses a second one. Server test `tests/fixline.mjs`.

- **The plate behind the status bars was too short in Firefox (2027-01-01, PCT-11, a player's report):** `.btl #chips{width:max-content}` (trail.css) sizes the row by its contents. The bars had their width only as `flex-basis` (`#chips .mt{flex:0 0 54px}` in page.html); Chrome counts that, Firefox counts what is inside them (an emoji and a number, about 28px), so the plate ended after the sixth bar and the row was off centre. Now they have a real `width` (34, 29 or 54px; `auto` in the two-column grid of a phone held sideways). Same in all four trails. **Give anything inside a `max-content` box a real width, never only a flex-basis.** Tests `chipsff.py` (Firefox 162: 5 of 10 bars outside before, 0 after, seven screens, four trails) and `chipsbg.py` (Chrome: unchanged).
- **A pair sees the same van (2027-01-01, owner: "ensure that Miss Janet's van is seen by them both if hiking together"):** the van's places came from each hike's own `S.wseed`, so two players walking together (pair.js) had it at different crossings. While two hike together the places come from the code they share (`pairSeed`, `vanHere` in janetvan.js; `G.pairCode` in main.js), and she is there at any hour, because each player has a clock of their own. Alone nothing changed. A crossing more than 150 m ahead is rebuilt when the van comes or goes (roads.js); one already in sight stays as it is, so the ground is never laid again under the hiker's eyes. Nothing new is sent or saved, no server part. Only the A.T. has the van. `window.__vans()` tells tests where it is due and drawn. Test `van2.py`: before, the first player stood at the van and the second walked past an empty crossing; after, both stand at it, one at 10 am and one at 11 pm.

- **The way to the privy (2027-01-01, AT-42):** `usePrivy` walked one straight line from wherever the hiker stood to the privy door, so from the fire or the far side he went through the shelter's corner, there and back. `src/around.js` (`wayRound`, the same file in all four trail games) reads the models themselves (the shelter, the tents, standalone privies; trunks from `world.standing`) into a 15 cm grid: knee to head high is a wall, lower things cost ten times their length, then A* and a tight string. No way found = the old straight line. Use it for any new walk past buildings. Test: `privy.py` (fails on the old build from three of nine places at Leeman Brook, passes in all four games).

- **Everybody stays on the boards (2027-01-01, AT-51):** strangers, friends, other players and the player's own hikers were all drawn a fixed 0.75 to 0.95 m beside the middle of the path, but a boardwalk is only 0.40 to 0.68 m wide to each side, so only the player was on it. `D.lane(s, off)` in data.js (the same in all four) says how far aside somebody may really walk at that place; bridges.js fills it (`D.addNarrow`) with every boardwalk and footbridge. **Use it for anybody new who walks beside the path.** On boards the player steps aside for somebody who passes (`makeWay` in main.js, auto walk only), and led by the stick the own hikers go ahead instead of beside you (born-pals.js). Test `boards.py`.

- **Roads that meet the trail more than once (2027-01-01, AT-34, 35, 50, 52 to 55):** every crossing built a road of its own. Where the trail runs along a road, or crosses it again within a few hundred metres (523 places on the A.T.), the same road lay there two to seven times, each at another height, each up to miles long, and the trail's own ground came up through the asphalt. Now (`roads.js`, all four trails): `pin` gives a road the trail's height wherever the two meet and the height of a road that is drawn already (`elder`); the ribbon is clear where an elder lies; a crossing whose road is all there already builds nothing (`on`); the widest of roads close together is built first; a road is kept for 400 m, and on only as long as the trail stays beside it. Before, a jump to Wayah Bald took 23 s on a Steam Deck and the walk towards mile 484.8 stood still for 5 s. Service roads have no lines (`roadTexture(true)`). Signs look for a place off the road, tents ask `onRoad`. Boardwalks end at a road (`LAID` in bridges.js). Test `roadfit.js`.
- **The way on after a camp (2027-01-01, AT-40):** Walk on the path goes the way you look. Coming back by hand from a camp a little further on you look back, so the whole hike turned round. `roam.out` (walk.mjs) remembers where you came out of the woods; within 15 m of it Walk keeps the direction. Walking back along the path and then Walk still turns round.
- **Two people talking (2027-01-01, AT-44):** a toast that begins with “ goes below the one that is being said (`said` in main.js), each for its own time; a passer-by may now speak while a friend does. Anything else still replaces them.

- **Weight on long days (2027-01-01, AT-58):** a player on 25 to 30 miles a day was 6.5 lb heavier after 28 days; on the dashboard 19 hikers had gained and 5 lost. Cause: people eat to get Energy back, and in town, far beyond what hunger asks for, and 35% of that stuck. `extra()` in bodyweight.js: 35% on a lazy day, down to 6% when the last days burned two or three times what rest does. Simulated (`tests/weight.mjs`): 27 miles a day now ends 2 to 4 lb lighter after four weeks instead of up to 5 heavier; lying about with a full bag still puts weight on. Hikers who are too heavy now come down by themselves while they hike.
- **Partners (2027-01-01, AT-57):** who takes a week off stays away a week, who pulls ahead three, who goes home a month and a half (`S.gone`, `AWAY` in moments.js). Everybody keeps a place of their own in the row (`w.i`): it was their number in the list, so when one left the rest crossed the path sideways. They face where they really walk.
- **The view comes back on the auto walk (2027-01-01, AT-41):** with "Camera turns with you" on, 2.5 seconds after you let go of it, as with the stick.
- **Graphics lost (2027-01-01, AT-49):** `src/lost.js` stops, saves, says so; the next start is one level lower for a week (`trails-gfx-lost`). Listeners on window and document do not survive the start of a hike (early.js): use `<html>`.
- **Water you can stand in, you can drink (2027-01-01, PCT-13):** lakes and ponds that only the map knows gave 💦 but no 💧. `pond()` in main.js of AT, PCT and CDT (not Florida: salt water).
- **Towns at a bridge (2027-01-01, PCT-14):** the stop and its road move to the nearer end (`offBridge` in trailui.js of PCT and CDT: Belden, Lake Arrowhead, Banning, Butte, Many Glacier). In the middle of the Belden bridge the road ran down into the river.

- **The clock of a Peaceful Walk (2027-01-01, PCT-15):** standing still, a day takes the chosen minutes (24 by default), also at 4x; 10 seconds in a menu cost 40 game minutes before. `clockHeld()` in main.js holds it while a menu, panel or the loading page is open. A Real Hike keeps its real-time clock.

- **Six wishes from players (2027-01-01; owner: "do them all, I like them all"):**
  - AT-56 yellow spot in the snow: `yellowSnow()` in main.js, where there is snow on the ground (`uSnow` 0.3 and up). It is one of the `bathMarks`.
  - AT-43 drying the tent: an hour at a time, from 🎒 or at 🥪; `airing.js` hangs it on a line between the poles beside your seat.
  - AT-39 cook or cold soak: `S.soak`, switched at the top of every meal list (`soakRow`). Soaked = no fuel, 12 minutes at most, 80% of the lift of a hot meal. Without a stove you always soak; out of fuel or with wet sticks it was not planned and takes longer, as before.
  - AT-38 bug net: `born-net.js`, only for hikers who carry the head net. The card comes once a day while the bugs are out (`S.buggy`); "Put on" = by itself from then on, "Not now" = three days of peace; 🎒 at any time. Over a hat with a brim, otherwise a plain hat comes with it. Listeners and card as the sunglasses (`CARD` in born-shades.js). `mfh-net` belongs to the device. How bugs work is unchanged.
  - AT-47 sharing with a partner: `share()` in moments.js. Food goes both ways (`owe`, on the partner). `S.split` = who carries half the shelter or the stove and pot; `splitLb` works it out from the gear you own now and counts only while that partner is with you. Everything comes back when you part.
  - AT-37 The Spoon Man (`spoonman.js`, A.T. only, miles 1066 to 1104): a real person. Only published facts, no quotes, no selfie (he hides his face from cameras), name never in news or ad pictures. He has not been asked yet: if he says no, take `spoonNext` out. `S.spoon` hangs the spoon on the pack.

- **Partners and the stick (2027-01-02, AT-57, AT-60):** the fix of AT-57 held on the automatic walk only. With the stick you wander, `S.s` goes back and forth, and partners moved by exactly that: sideways or backwards in up to 45% of the pictures. In `people()` they now have a speed of their own (`w.u`, from your smoothed progress `w.y` and the gap), never step back unless you are 18 m behind (`w.rev`), and cross the path at a slant. They stay in sight until you are 45 m off the path (12 before). **Test anything that walks along with the player with the stick too, not only on the automatic walk** (`tests/partners.js`).

- **Partners while you are down (2027-01-02):** running into a trunk (`fall.bonk`) used to hide them for two seconds. Only a real fall (over an edge, with a rescue) hides them now.

- **Cat holes (2027-01-02, a player's report):** she kept crossing switchbacks looking for 200 ft, and five times somebody walked by: that was the `awkward()` joke, 40% at any distance, which looked like her mistake. Now it only happens within 60 m of the trail. `intoWoods()` works from anywhere (`data-bath=far`): the best place up to 180 m out, away from every leg of the trail, then back to the same spot with `S.s` restored (it follows you in the woods, so it would give free distance). Asleep, bowels fill at half speed, and a night never brings them past 65 or the bladder past 80, unless they were higher at bedtime.

- **The food bar showed pounds in kg (2027-01-02, PCT-16, a player's report):** the 🥪 number of `meters()` in main.js was `S.food.toFixed(1)`, a bare number without its unit, so `watchUnits` could not turn it into kilograms, while the pack beside it (`per('lb')`) and the pack sheet did: 17.1 on the bar, 7.8 kg in the pack. Now `S.food * per('lb')`, and its name and the tutorial say kilograms or pounds. Same in all four trails. **A number shown without its unit must be multiplied by `per()` where it is written.** Test `foodkg.py` (all four trails, kg and lb; failed before).
