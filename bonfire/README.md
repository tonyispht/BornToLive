# Bonfire: a gathering place for Miles From Home (in the making)

A test page of its own: https://tonyispht.github.io/BornToLive/bonfire/ . It is Born To Live's engine with `bonfire.js` added.
Nothing in `index.html`, `miles/` or `preview/` is changed by it, and it keeps books of its own (`bf~`: it can read what the real game saved, everything it writes goes to a copy).

Owner (2027-01-01): a realistic large bonfire where players gather to hang out with other real hikers; to look as good as the rest of the game; built apart from the live game and added later.
His choices: open to everyone (a public fire, so it needs a room on the Cloudflare side) · a gathering place of its own, the same for every trail · first version: sit and walk around, text chat and emotes, fire activities (add wood, roast food, warm hands), music with the instruments hikers own.

## Stage 1 (done): the clearing and the fire
- `bonfire.js`: finds a level, dry place clear of trunks near the start (`find`, the same spot for everybody), levels it, keeps plants out, lays trodden earth, and builds the fire (river stones, stood-up logs, embers, flames, sparks, smoke) and a ring of logs with the camp's own workshop (`Camp.mesh`, `rod`, `sheet`, `done`, `log`).
- **No light is added.** The engine has one firelight (`World.U.uFire`). The bonfire borrows it while it is the nearest fire, and `uFireR` (new, 1 everywhere else) lets it reach across the clearing. `Camp.glow` (firelight on the hiker) is given the same reach.
- The engine is wrapped, not edited (`World.raw`, `Camp.step`, `glow`, `fit`, `strike`). `build.py` makes three edits while bundling and stops when their text is gone: plants (`__bfBare`), the firelight's reach in the jungle's shader, and `uFireR` among the uniforms.
- On this page the hiker is taken to the fire at night as soon as the jungle stands. `Bonfire.go(hour)` does it again.
- Build: `python3 bonfire/build.py` after any change to `src/` or `bonfire.js`. Checked in Chrome (software drawing) by night and by day, 2027-01-01.

## Still to do
- Sitting on the logs (the camp's seats know only the camp's own log), fire activities, music at the fire, the fire's sound at this size.
- Other players: a public room, chat, emotes, tap for the bio card; a cap per fire and a second fire when it is full.
- The way in from the game (menu or campfire screen), and the same place inside Miles From Home (`trails/`).
- To be judged on the owner's phone: speed, and the look of the flames close up.
