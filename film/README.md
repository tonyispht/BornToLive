# Film studio (owner's tool, 2026-12-31)

https://tonyispht.github.io/BornToLive/film/

Owner: "Just make it so I can run the fly through and I'll record it", then "a game trailer walkthrough that I can record as it plays".
One page, `index.html`. **It is not part of the game's build and changes nothing in the game**: no file of `miles/`, `preview/`, `trails/` or the four trail repos is touched, and no version is raised. A new game build does not need a new studio.

## What it does
- Shows Miles From Home in a frame, from its real address (`/AppalachianTrail/`, `/PCT/`, `/CDT/`, `/FloridaTrail/`), so it is the owner's real game with his real hikers and hikes.
- 🎬 at the top (only on the trail) opens the films. A film presses the game's own buttons and moves its own stick. The studio only lays a finger, captions and fades over it. Two quick taps (or Esc) end a film. Real touches do nothing meanwhile.
- **🦅 Bird fly-through** (about 2 minutes, wherever he stands): pick a bird, take off, steer, climb and dive, boost, the peregrine's dive, hover and look, tap a branch to land, call, 🌿 nearest branch, a cut to nearly a mile from the trail, ↩ Trail, ⤵️, ↩ Me. It runs in the game's own bird visit, so the hike waits as it always does; which bird 🦅 remembers is put back afterwards.
- **🎞️ Game trailer walkthrough** (about 2 minutes): Walk, the stick, looking around, three landmarks, rain, autumn, snow, night, a shelter and its fire, pack and map, a bird, the last summit. It picks its places from the trail's own list of landmarks and shelters, so it works on all four trails.

## How it works
- **Only for the owner**: without `adminKey` in this browser (the sign the game itself goes by for its owner tools) the page shows a link to the game and nothing else.
- `film/?plain` leaves the game's file alone, to see how the films go without the handle.
- **The frame may not go full screen by itself** (`allow="fullscreen 'none'"`): a frame that takes the whole screen covers the finger and the captions. The studio's own ⛶ does it for the whole page.
- **The handle.** The game's test handle (`window.__game`, only with `?test`) is also given out in normal play, under the name `__film`: `hook()` catches the moment the page asks for `miles/<trail>.js`, fetches it, and `expose()` copies that one object to where the game says it has started. In this tab only. If a build no longer fits, or the fetch takes over 25 s, the game's own file is used and films run without the handle: landings by 🌿, no far cut, and the walkthrough says it needs an update.
- **What a film reads from storage** (`mask`): `trails-last-bird` empty, so 🦅 shows the sheet of birds; `trails-fly-tour` seen. Nothing is written.
- **The owner's sheet of animals is shown the way a supporter sees it** (`birdSheet()`): the game's own words for donors and its own eleven bird buttons. The owner's buttons (🦸, 🐾 quick, 🛠, the visitor chip) and the game's notices are hidden while a film runs (`dress()`).
- **The sandbox** (`frozen`, walkthrough only): while it is set, everything the game saves goes to a shelf in the studio's memory, the browser's cupboards (IndexedDB) answer and keep nothing, and nothing goes out to other addresses (no miles, no room, no statistics). Afterwards the frame is emptied, the shelf thrown away and the game started afresh from what is really saved. A closed tab in the middle of a film loses nothing for the same reason. One thing slips through: `localStorage['btl.sprint']`, the "you can sprint" hint, is written without `setItem`.
- **The far cut** (`away()`): behind black, the bird is set down 1.3 km out, at the place farthest from every bend of the trail, and the land is given ten seconds to come. Not farther: the woods are mapped in full only to 1.4 km, beyond that the land is the picture from the air and looks bare from a bird.
- Films are lists of named parts (`BIRD_FILM`, `TOUR_FILM`). Each part makes sure of what it needs (`bird()`, `aloft()`), so one can be run alone when testing.

## Changing it
- A new part: a row in the list. `cap(title, sub)`, `tap(selector)`, `holdOn(selector, ms)`, `thumbDown()` / `push(right, up)` / `thumbUp()` for the stick, `drag()`, `tapAt(x, y)`, `fade(0|1)`, `until(() => …, most ms)`, `goTo(mile, 'MM-DD', 'r+0.5' | 'n-1' | 's+1.5', weather, yaw, pitch)` (walkthrough).
- When a button of the game changes its id or `data-` name, change the selector here. The ones used: `#birdGo`, `#beastBox [data-z=…]`, `#beastBar [data-fly=up|branch|ground|boost]`, `[data-act="0"]`, `#visitBar [data-h=zoo|home]`, `#walk`, `#stBack`, `#stick`, `#view`, `#flyTag`, `#arrive [data-act=fire|pass]`, `#campGo`, `#packBtn`, `#statsBtn`, `#event`.
- Captions are short and plain, like the game's own.

## Tests (`tests/`)
Python with playwright and Chrome, software rendering. `studio.py` opens the studio with the game in its frame on a clock it moves itself (`vt.js`), 30 pictures a second however long one takes to draw; drawing can be switched off, then two minutes of film take four. Everything outside 127.0.0.1 is blocked. Serve a folder with `BornToLive` and the trail repos under their real names at port 8132 and change the paths at the top of `common.py`.
- `run.py 960 540 high 30.6 10.5 owner stills b`: a whole film with a still after every caption (412 860 for an upright phone). `FILM=tour`, `FROM=<part>`, `REAL=<part>` (draw that part for real), `STOPAT=<seconds>` (end it early). At the end it says which saved keys changed (for the walkthrough: none).
- Distant hills look bare in the stills taken with drawing off: the far woods are pictures made while drawing, and they were not made. Use `REAL=` to judge scenery.

Checked here on 2026-12-31 with builds v2026.12.31.2306 and v2027.01.01.0205, Appalachian Trail, wide and upright: both films from start to end, ending one early, the films without the handle, and that the walkthrough leaves every saved key as it was. Not yet run on a real phone, and the walkthrough not yet on the other three trails.
