# Tests used for Miles From Home
Python with playwright and Chrome (software rendering, slow: one trail start takes 20 to 60 seconds, keep the picture small). They need a folder with the four trail repos and this repo side by side, served at port 8132 under their real names (`srv2.py`; the scripts were run from `/home/claude/t`, the repos were in `/home/claude/fix`, change the paths). They block everything outside 127.0.0.1, so no test shows up in the players' statistics: keep it that way.
- `mv2.py [A B C D E]`: old saves of every kind move into the new game; says which saved keys changed (should be "all" untouched). `bases.json` holds a fresh save of each earlier game.
- `mv3.py`: a full device, switching hikers with 3.4 MB of photos, the earlier version and back, a new device.
- `sw3.py`: somebody with the old game installed gets the new one, then plays without a connection.
- `pal3.py`, `palc.py` (with `dbgL.py`): friends on the trail and at a shelter fire.
- `life.py <script>`: the home and city part. `cal.py`: the calendar. `ads.py`: the ad pictures.
- `looks.json`: every ready-made hiker of the earlier games, to see how their looks come over.
