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
| Lay roads or walls | Drag a line and release to commit. Drag a wall diagonally for an L with a corner tower |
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

For a quick start, build a well and watchtower near the cottages. Road access and water unlock stone buildings. Nearby trade and patrols plus two stone per site unlock the third tier. Gold and timber accrue every six seconds. Recruit militia and send them to a nearby stronghold. Annexation grants continuing income. Razing grants an immediate payout.

## Stores and supply

The wheat counter opens the ledger. Every six seconds farms produce food and the population consumes one ration per four residents rounded up, plus one per four soldiers. One starting farm feeds a small village. If a deficit empties stores, construction and upgrades stop, morale falls and tax receipts drop. Buy 12 emergency rations for 30 gold or restore farm production. Food beyond 120 plus twelve harvests of consumption spoils. A healthy workforce increases production.

In Build, select Trades. Place sites beside a road connected to a keep, outpost or annexed stronghold. The land atlas identifies each region and the placement preview shows its full-staff yield. Terrain is a persistent property of each plot. Harvesting timber uses a renewable woodland supply.

| Trade | Full production every six seconds |
| --- | --- |
| Farm | 7 food, plus 3 on farmland and floodplains or 1 in meadows |
| Mill | 3 more food for each of up to two farms |
| Woodlot | 4 timber, doubled in forests. Forest workshops also yield 2 extra timber per tier |
| Quarry and mine | 2 stone or ore, plus 2 in highlands or 3 in mountains |
| Smithy | 2 ore and 2 timber provide 1 arms up to a reserve of 24. Each arms saves 15 gold on a recruit |
| Weaver | 1 spare ration produces 1 cloth, up to a reserve of 40 |

## Disaster planning

Open Events for the next event, its destination and a countdown. Use the coverage ring before placing protection. Inspect individual buildings to check coverage and repair them with timber. Natural events rotate through all settlements. You can also trigger them locally.

- A well within 11 m of a flammable site prevents ignition and spread. Building one during a fire can save a district.
- Dig ditches within 10 m of fields and riverbank buildings, including vulnerable bridges. Floods threaten farms inland as well as structures by the river.
- Shelters within 14 m protect buildings from storms and quake damage. During storms nearby citizens seek cover. Quakes can leave boulders.
- Small villages face smaller early raids. Parties increase to five attackers as time passes and the population grows. After a raid, neighboring rulers allow three minutes to recover before launching another.
- Watchtowers fire at nearby enemies and reduce the odds of infiltration at gates within 14 m.

## Gates and alliances

Join straight wall runs at the same square or drag an L. Turns automatically become corner towers. Choose Defence → Gate, then click a straight wall to replace it or place a gate across a private road. Press R for orientation. Open gates have a green signal. Click one or use the Town ledger to close it. An occupied passage clears foot traffic, but a hero must first move aside. Four stone reinforces a wall or gate against siege damage.

Open gates allow traffic and can admit infiltrators. Closed gates block movement and road connections, depress morale and reduce revenue. Closing every gate stops caravans and allied supplies. Each 30 seconds of blockade costs 10 trust with a player ally and 8 with an allied court. Long blockades can end alliances.

Choose Frontier to visit a ruler. Mercantile and hospitable neighbors favor trade. Guarded and warlike neighbors weigh the size of your garrison, their own population and trust before sending raiders. Gifts cost 40 gold for 10 trust. Successful exports earn 5 trust. The ruler may refuse a pact or truce. AI allies send supplies each minute through open borders and reduce the size of incoming raids.

In Diplomacy both players must agree to a pact. Either ally can arrange a recurring export. Caravans settle every 30 seconds if connected markets, open borders, stock and funds allow. Food shipments keep 15 rations in reserve. Player buyers retain 80 gold. The ledger shows delivered shipments. Self-sufficient towns can instead rely on local production.

## Warfare

Your guards patrol until ordered to move. Archers fight at range. Wounded troops withdraw and heal near your keep. Walls and buildings intercept projectiles. Use gates for friendly traffic. Marching on a neutral court declares war. End an alliance by declaring hostility before attacking an allied court. Hold right click to guard in hero view and release to restore stamina. Put down buckets with E and deliver chests before attacking.

Defeat a frontier garrison and choose its fate to unlock construction in that territory. Razing clears the entire site. Annexing preserves a tributary and grants a road connection at the fort. To invade another village, select the rival plot on the atlas, declare hostility and lay siege. Defeat soldiers on the plot, destroy the keep if present, and hold the center with troops for ten seconds. The conqueror takes the land and remaining buildings. A displaced ruler receives a fresh keep elsewhere. An accepted peace alliance ends the siege.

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
node --experimental-strip-types sample-seeds.mjs
node --experimental-strip-types campaign.mjs
node multiplayer.mjs
```

The opening balance check tests the first six minutes in 12 seeded four-village realms without player intervention. The accelerated campaign uses the host simulation and four scripted rulers for 3,600 seconds. It writes campaign-results.json and campaign-save.json. The multiplayer test opens the resulting mature save with four independent Chromium sessions in one room. It checks guest controls and synchronization and records browser-results.json. Both four-client scripts use the published game by default.

The browser checks save screenshots and video to `recordings/`. The online test uses two independent browser contexts and public signaling. The live test uses four and defaults to the published game. Set `GAME_URL` to target another deployment. Pushes to main publish the Vite dist directory through GitHub Actions. The base path is /pact-and-plunder/.
