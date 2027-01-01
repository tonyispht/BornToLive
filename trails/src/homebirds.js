// The birds of the trails for the life at home (owner, 2026-12-31: everybody who can be a bird on the trail can be all of them at home too). A file of its own, fetched when somebody turns
// into one: homebird.js draws and flies them. The bodies are the trail's own (birds.js), without the trail's haze (sky.js is left out by the build).
import { prepareBird, takeBird } from '@at/birds.js';
globalThis.__btl.birds = { ready: prepareBird, take: takeBird };
