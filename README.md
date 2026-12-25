# Born To Live

Version 1.4

A photorealistic character creator that runs in the browser, built for touchscreens in portrait. `index.html` is the game. It fetches the clothes, hair and textures a character needs from `data/`, so it opens quickly. `born-to-live-offline.html` is the same game with everything in one file.

## What it does

- Name a character and shape every part of the face and body with sliders
- Dress them in outfits, tops, bottoms, swimwear, underwear, shoes, hats, glasses and backpacks, with dyes and prints
- Change hair, skin, makeup, tattoos, pose, lighting and backdrop
- Idle, walk and run animations, with physics for hair, clothing and body
- Zoom and rotate to see every angle, save characters, and take photos

## What's new in 1.4

- Opens much faster: a first visit downloads about 3 MB instead of 13 MB, and the browser keeps what it has already fetched
- Sharper faces with their own skin map: pores, lip creases, fine mottling
- Hair with visible strands and light that slides along them, softer and more accurate shadows, cloth with threads and folds
- One control stick: push a little to walk, all the way to run. W A S D (Shift to run) and a gamepad's left stick work too
- One tap on the dice randomizes everything; press and hold it to change only the face, body or outfit
- New starting looks Juno, Mara and Trail Rider; Faun removed

## What's new in 1.3

- Removed the Elf, Orc and Android presets

## What's new in 1.2

- New wardrobe: Dirt bike tee, Cutoff shorts, Riding jacket, Cowgirl boots, and a hip bandana in any color
- New starting look: Tony
- Weight shown in pounds, worked out from the body's volume, with a wider range
- Expression lines slider
- Version number on screen
- Fixed the occasional screen flash, feet showing through platform boots, ragged collars, and trousers in tall boots

## Play

Play at https://tonyispht.github.io/BornToLive/ in a current version of Chrome, Edge, Safari or Firefox. It needs WebGL 2. To play without a connection, download `born-to-live-offline.html` and open it. Saved characters stay in that browser.

## Building

The source is in `src/`. After changing it, run `python3 src/build.py` to rebuild both HTML files.

## Credits

- Body, sculpt targets, skins, clothes and most hair: MakeHuman Community and contributors, CC0
- Brow and lash strands and muscle maps: Mindfront, CC0
- Pompadour, Spiked, Curly puff, Shaggy, Side sweep, Long waves, Flowing and Loose layers hair: Elvaerwyn, CC BY, texture recolored
- Sports top, Briefs, Lace balconette, Lace briefs, and the Brazilian, Bandeau and Frill bikinis: punkduck, CC BY 3.0, textures resized
- Tall boots: culturalibre, CC BY, recolored
- Dirt bike tee, Cutoff shorts, Riding jacket, bandana and Cowgirl boots: made for this game
- Environments: Poly Haven, CC0
- Rendering: three.js, MIT

Keep these credits if you share or adapt the game.
