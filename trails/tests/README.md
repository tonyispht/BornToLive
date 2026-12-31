# Tests used for Miles From Home
Python with playwright and Chrome (software rendering, slow: one trail start takes 20 to 60 seconds, keep the picture small). They need a folder with the four trail repos and this repo side by side, served at port 8132 under their real names (`srv2.py`; the scripts were run from `/home/claude/t`, the repos were in `/home/claude/fix`, change the paths). They block everything outside 127.0.0.1, so no test shows up in the players' statistics: keep it that way.
- `mv2.py [A B C D E]`: old saves of every kind move into the new game; says which saved keys changed (should be "all" untouched). `bases.json` holds a fresh save of each earlier game.
- `mv3.py`: a full device, switching hikers with 3.4 MB of photos, the earlier version and back, a new device.
- `sw3.py`: somebody with the old game installed gets the new one, then plays without a connection.
- `pal3.py`, `palc.py` (with `dbgL.py`): friends on the trail and at a shelter fire.
- `life.py <script>`: the home and city part. `cal.py`: the calendar. `ads.py`: the ad pictures.
- `looks.json`: every ready-made hiker of the earlier games, to see how their looks come over.
- `files.py`: hiker files, codes and a new phone. `all4.py`: every trail starts, miles today, a backup from the menu on the trail. `pauses.py 8132`: pauses while walking, drawing switched off, processor slowed four times. All use `base.py`.
- `plants.py at 341.9 med d 14`: walk into the undergrowth and photograph the plants giving way.
- `menu.py`: every tab of the menu on nine screens must show 0 (no scrolling). `screen.py at 412 760 1`: tutorial, stick on and off, hiding, showing and resetting buttons. `dexter.py`: Miss Janet and Dexter at the window.
- `report.py`: a problem report with the interface in its picture; the report is caught on this machine and never sent.
- `edges.py`: empty space around everything movable, and dragging to the edges on three screen sizes.
- `van.py 119.341,10`: Miss Janet’s van and its whole menu. `cpu.py new`: script time of one picture. `picture.py new high 0.19`: triangles, passes and drawing time of one picture (compare versions only on the same machine).
- `stutter.py 0.23 75 2 run [pct]`: how many pictures took much longer than their neighbours while walking or running on High, and how many drawing programs were built on the way (should be 0 to 3). Compare versions on the same machine only. `hitch.py 0.23 90 2 high walk`: the same with the reason for every long picture (build with `DEV=1` for readable names).
- `grown.py cdt 900.2`: sprint 40 seconds, then a picture; the woods must be complete. `fire.py new at 2.7955`: a shelter fire at night.
- This machine's Chrome cannot build drawing programs in the background (no KHR_parallel_shader_compile), so one new animal may still cost a long wait here. Phones usually can.
- The clones must carry their exact names (`CDT`, not `cdt`): the build finds the files to edit by them, and stops when the edits were not made.
- `owner.py at`: the owner's tools must not lie on the lines at the top (seven sizes), with the page of the build that is not deployed yet.
