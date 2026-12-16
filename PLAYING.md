# Pact & Plunder

[Play on GitHub Pages](https://laaksopeter.github.io/pact-and-plunder/)

Use a desktop browser with WebGL, a mouse and a keyboard. Choose **New Realm**, set one to four villages and a seed, then create a room. Copy the invite link after the room is online. Each friend chooses an open village. The host can start immediately, and guests can join a running session.

## Controls

| Action | Control |
| --- | --- |
| Move the camera or hero | WASD |
| Orbit and zoom | Q and E, right drag, scroll wheel |
| Change village | Tab cycles through unclaimed seats |
| Open the land atlas | L or Land |
| Open the builder | B or Build |
| Place a structure | Select a type and click the grid |
| Lay roads or walls | Drag a line and release to commit |
| Rotate walls | Press R before placing, or inspect an existing segment and press R |
| Paint zones | Drag a rectangle with House, Market or Workshop selected |
| Clear an area | Choose Remove and drag a line. Public roads and the keep are protected |
| Inspect population and tax | Click the population counter |
| Inspect or repair | Click a plot or open the town ledger in Build |
| Command soldiers | Militia for a destination, or Frontier for a siege |
| Change view | V |
| Look around as hero | Mouse, or hold the right button if pointer lock is unavailable |
| Jump, sprint, ride | Space, hold left Shift, tap left Shift |
| Attack and switch weapons | Left click and F |
| Guard | Hold right click while facing a fight |
| Pick up or deliver loot, fill a bucket, douse a fire, repair a bridge | E |
| Cancel or open realm options | Esc |

## Building a city

New villages start 132 metres apart. Old saves retain their original terrain and starting locations. Each starting parcel has 11 × 11 squares. The land atlas shows your seat, neighboring borders, unclaimed territory and rivals. Select a plus to buy a parcel sharing an edge. The first costs 125 gold. Each parcel under your control increases the next price by 25 gold.

Paint zones beside roads that lead to a keep, an outpost or an annexed fort. Green housing attracts residents, blue markets create trade and amber workshops produce timber. To found a remote settlement, start with an outpost and a road beside it. Connected zones develop one at a time. The town panel lists sites that need road access. A lower tax rate accelerates construction. Higher taxes increase revenue. Staff workshops with nearby housing, track jobs and aim for population milestones to earn building supplies. Traders add gold and builders mend damaged buildings in reach of their routes.

For a quick start, build a well and watchtower near the cottages. Road access and water unlock stone buildings. Nearby trade and patrols unlock the third tier. Gold and timber accrue every six seconds. Recruit militia and send them to a nearby stronghold. Annexation grants continuing income. Razing grants an immediate payout.

## Warfare

Your guards patrol until ordered to move. Archers fight at range. Wounded troops withdraw and heal near your keep. Walls and buildings intercept projectiles. Leave an opening for friendly traffic. Hold right click to guard in hero view and release to restore stamina. Put down buckets with E and deliver chests before attacking.

Defeat a frontier garrison and choose its fate to unlock construction in that territory. Razing clears the entire site. Annexing preserves a tributary and grants a road connection at the fort. To invade another village, select the rival plot on the atlas, declare hostility and lay siege. Defeat soldiers on the plot, destroy the keep if present, and hold the center with troops for ten seconds. The conqueror takes the land and remaining buildings. A displaced ruler receives a fresh keep elsewhere. Returning to neutral or allied relations ends the siege.

Use Diplomacy to arrange aid or declare a feud. Heroes can travel to an allied village or annexed fort via its panel when empty-handed. Carry stolen gold home on foot or horseback. Siege damage, fires and depleted garrisons persist across saves.

## Saving and multiplayer

The host simulates the realm. Keep that tab open. Local play pauses in the realm menu, while connected games continue. The host autosaves every 30 simulation seconds to one IndexedDB slot. Use **Save Realm** before leaving and export separate JSON files for multiple campaigns or backups. Each import checks SHA-256 to detect corruption. Only import files from trusted players. Load a save to create a fresh room and share its new code.

Room codes are short invitations. Play with trusted friends. Public PeerJS signaling and STUN require network access. If the network blocks direct connections, enter your own TURN server and short-lived credentials under Network on each device before connecting. These settings use session storage and stay out of the realm file. There is no dedicated game server or host migration.

## Development

Use Node 22.18+ and run `npm ci`, then `npm run dev`. To test the production build, run `npm run build` and `npm run preview -- --host 127.0.0.1`. Leave preview running on port 4173. In a second terminal run the following commands.

```sh
npx playwright install chromium --only-shell
node --experimental-strip-types simulation.mjs
npm test
node --experimental-strip-types physics.mjs
node online.mjs
node live.mjs
```

The browser checks save screenshots and video to `recordings/`. The online test uses two independent browser contexts and public signaling. The live test uses four and defaults to the published game. Set `GAME_URL` to target another deployment. Pushes to main publish the Vite dist directory through GitHub Actions. The base path is /pact-and-plunder/.
