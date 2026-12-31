// Hiker files and codes from the trail games, for the game's own "Import" and "Restore from a file" (a player's report, 2026-12-30: "why can I not use my hiker file with the newest
// updates?"). Those only knew files of Born To Live. Read by the trail games' own reader (backup.js), which trusts nothing; fetched only when somebody brings such a file.
import { read, fetchParcel } from '@at/backup.js';
window.__btl.reader = { read, fetchParcel };
