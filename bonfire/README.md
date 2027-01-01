# Bonfire: a gathering place for Miles From Home (in the making)

A test page of its own: https://tonyispht.github.io/BornToLive/bonfire/ . It is Born To Live's engine with `bonfire.js` added.
Nothing in `index.html`, `miles/` or `preview/` is changed by it, and it keeps books of its own (`bf~`: it can read what the real game saved, everything it writes goes to a copy).

Owner (2027-01-01): a realistic large bonfire where players gather to hang out with other real hikers; to look as good as the rest of the game; built apart from the live game and added later.
His choices: open to everyone (a public fire, so it needs a room on the Cloudflare side) · a gathering place of its own, the same for every trail · first version: sit and walk around, text chat and emotes, fire activities (add wood, roast food, warm hands), music with the instruments hikers own.

## On the beach, with a larger beach and bar (owner, 2027-01-01: "I want the bonfire on the beach. So make the beach larger and make a larger tiki bar thing.")
All of it only on this test page; Born To Live and Miles From Home keep their beach.
- **The fire** stands on the deep sand behind the loungers (`find`: 23.5 m in from the water's edge, 14 m along from the beach's middle), the way in faces the sea, and the sand round the stones is burnt grey (`floor`). The jungle clearing of stage 1 is gone.
- **The beach** (`Object.assign(Beach,…)` in `bonfire.js`): the engine's own shape given again with more room. Level sand reaches up to 31 m inland instead of 19 where the valley is wide (`D`, `F`), and 12 m further along the shore at each end. It cannot go much further along: from about 70 m out the trail runs within 45 m of the water. The hillside behind is steeper for it, and the stair is shorter (`L:26`) so it ends at the foot. The palms were placed again, clear of the bar and the fire.
- **The bar**: the engine's own, 1.6 times as wide (`Beach.HS`): 12 posts, a taller roof, a counter of 3.3 m radius with 10 stools, more fairy lights, moved 4 m inland, on sand that is levelled for it. `build.py` writes `HS` into the 22 places of the engine that held its sizes (building, posts you bump into, the floor's height, the counter, "Order", the shade under the roof, the barkeeper, walkers going round it). With `HS` 1 every one of them gives the engine's own number.
- Checked in Chrome (software drawing) by night and by day: fire, beach, stair, bar from outside and at the counter. Not looked at: the lounge's guests at the bar, a beach party (`Show.party`), swimming and the reef door after the change.

## Sitting (owner, 2027-01-01, after trying the page: "There is no sitting working")
- Walk up to a log and the button says **Sit by the fire**; seated it says **Stand up**. Three places on each log, all facing the fire (`seats`, `near`, `sit`, `spot`, `sitting` in `bonfire.js`).
- It is the camp's own sitting: the same pose, `Camp.seat` is true while you sit (so the view, the stick and everything else that asks it behave as at your own camp), and the log settles under the hiker as the camp's log does. `Camp.step` is wrapped so the camp's seat, which wants the camp's own log, is left out meanwhile; `Camp.stand` ends it; the button comes through `Trek.spot`, which the beach already asks.
- Checked in Chrome: the button's words, sitting down on a log, standing up again. Not tried: sitting with other players connected.

## Stage 1 (done): the place and the fire
- `bonfire.js`: levels the place, keeps plants out, and builds the fire (river stones, stood-up logs, embers, flames, sparks, smoke) and a ring of logs with the camp's own workshop (`Camp.mesh`, `rod`, `sheet`, `done`, `log`).
- **No light is added.** The engine has one firelight (`World.U.uFire`). The bonfire borrows it while it is the nearest fire, and `uFireR` (new, 1 everywhere else) lets it reach across the clearing. `Camp.glow` (firelight on the hiker) is given the same reach.
- The engine is wrapped, not edited (`World.raw`, `Camp.step`, `glow`, `fit`, `strike`). `build.py` edits the engine's text while bundling and stops when a text is gone: plants (`__bfBare`), the firelight's reach in the jungle's shader, `uFireR` among the uniforms, and the bar's sizes.
- On this page the hiker is taken to the fire at night as soon as the jungle stands. `Bonfire.go(hour)` does it again.
- Build: `python3 bonfire/build.py` after any change to `src/` or `bonfire.js`. Checked in Chrome (software drawing) by night and by day, 2027-01-01.

## Still to do
- Fire activities, music at the fire, the fire's sound at this size. A coconut or two of the beach's own lie inside the ring.
- Other players: a public room, chat, emotes, tap for the bio card; a cap per fire and a second fire when it is full.
- The way in from the game (menu or campfire screen), and the same place inside Miles From Home (`trails/`).
- To be judged on the owner's phone: speed, and the look of the flames close up.
- The burnt sand has a hard outline; the underside of the bar's roof is very dark.
