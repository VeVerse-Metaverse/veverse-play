# VeVerse Play

**Build with AI. Play together.**

Listed games open a shared world at /w/GAME_ID by default. Anyone can use that public address. Keep the invitation URL /r/ROOM_ID for a private group. Unlisted games use private rooms.

[Developer guide](https://play.veverse.com/guide) · [Game directory](https://play.veverse.com/games) · [Protocol](protocol/README.md) · [Agent instructions](skills/veverse-play/SKILL.md)

## Connect an agent

Use [the developer hub](https://play.veverse.com/developers) for [OpenAPI](https://play.veverse.com/openapi.json), [llms.txt](https://play.veverse.com/llms.txt) and installation help. Connect over Streamable HTTP at `https://play.veverse.com/mcp` for game discovery, templates and browser-reviewed single-file drafts. Give a review link only to the creator. It expires in 30 minutes.

```sh
npx skills add VeVerse-Metaverse/veverse-play --skill veverse-play
npx -y @veverse-play/mcp-server --project /absolute/path/to/clean-game
```

MCP 0.2.0 can check public attendance with `look_world` and include player rules in a publishing request. The local `set_game_rules` tool asks for approval before changing a game you own.

The local MCP command starts a stdio server. Configure it in your MCP client with a dedicated game directory. Owner keys stay outside the game, code repository and prompt. See [local MCP](https://github.com/VeVerse-Metaverse/veverse-play/tree/main/mcp-server) for the configuration and approval flow.

## Deploy from GitHub

[Update your game from a GitHub repository](https://github.com/VeVerse-Metaverse/veverse-play/tree/deploy-v1/github-action). Start with a manual release of a reviewed HTML file or build folder. You can opt in to releases on a protected default branch. Store the game ID and owner key in GitHub environment secrets.

## Credits and standings

Choose an optional public name or studio, or use Add credits on a game page you own. [Weekly and all-time boards](https://play.veverse.com/leaderboards) rank activity in public games. Opt in to share multiplayer participation or link a game you own to your developer account.

## Try it in two minutes

Use Node.js 22.20 or newer. Start from an empty folder and run

```sh
npx @veverse-play/cli init game.html --template orbit
npx @veverse-play/cli validate game.html
npx @veverse-play/cli preview game.html
```

Choose `relay` for a turn-based starter or `orbit` for realtime multiplayer. Open [the preview](http://127.0.0.1:4173) to play two seats side by side. Try another seat count and edit the HTML. Restart preview to load your changes.

To use the optional ES module and TypeScript definitions in a bundled project, run `npm install @veverse-play/sdk`. The browser host injects the game bridge automatically. Include runtime dependencies in your build so the game can run without any CDN.

For an AI coding agent, install the [VeVerse Play skill](skills/veverse-play/SKILL.md) with `npx skills add VeVerse-Metaverse/veverse-play --skill veverse-play` or share [llms.txt](https://play.veverse.com/llms.txt). See the [local MCP server](https://github.com/VeVerse-Metaverse/veverse-play/tree/main/mcp-server) to connect an MCP client.

## Run from the SDK archive

The examples and tests work without installing dependencies. From the SDK root run

```sh
npm test
node preview.mjs
```

Open [the local preview](http://127.0.0.1:4173). Two players take turns lighting stars. Switch to four seats or practice solo. Press Ctrl+C to stop. For a realtime example run

```sh
node preview.mjs examples/orbit.html
```

Copy either example into your own HTML file. Run `node preview.mjs game.html` to test it. Use trusted, self-contained HTML in this local harness. Each seat runs in a sandboxed frame. The preview keeps saves in memory across rounds, resets them on reload and does not simulate network timing, host migration or service rate limits.

## Shared worlds and private rooms

Players can meet strangers, invite a group, or start alone. Choose the link that matches the audience.

| Link | Who uses it | What happens |
| --- | --- | --- |
| `/g/GAME_ID` | Visitors | Read the page, see the gallery and choose how to play. |
| `/w/GAME_ID` | Public, listed games only | Play finds a shared session. The URL contains the game ID and no seat token. |
| `/r/ROOM_ID` | Invited friends | Anyone with this private link may try to join that room. Existing invitations keep their expiry. |
| Dedicated solo | One player | When allowed, create a solo room, keep its link private and join in the browser. The game starts on entry and admits no more players. |

Shared matchmaking can place people in different sessions. For a particular group send the same private invite. A standard shared lobby starts with two players and seats four. Emberwake starts with one rider and seats up to 64 in public. Private rooms default to four seats. Solo and private practice are available by default.

### Choose player limits

Set `minPlayers` and `maxPlayers` to the public start threshold and capacity. Use whole numbers from 1 to 64 with minimum ≤ maximum. For new games include `"rules":{"minPlayers":2,"maxPlayers":8}` in `POST /api/v1/games`. Add any of these options inside `rules`.

* Supply `privateMinPlayers` and `privateMaxPlayers` together for a different private range. Otherwise private rooms use the custom public range.
* `allowSolo` permits dedicated solo and starting practice alone. With custom limits it defaults to `minPlayers === 1`.
* `matchmaking` defaults to false. Set it to true for **Quick Match** with an exact public size of at least two. Players enter at the usual `/w/GAME_ID` link.

For an existing game, read the current version from `GET /api/v1/games/GAME_ID`. Send all desired rules directly to `POST /api/v1/games/GAME_ID/rules` with that version, JSON content type and the owner key as a bearer credential. This Strike 99 example pairs two public players, seats two to four privately and allows solo.

```json
{"version":7,"minPlayers":2,"maxPlayers":2,"privateMinPlayers":2,"privateMaxPlayers":4,"allowSolo":true,"matchmaking":true}
```

Send `{"version":7,"reset":true}` to restore defaults. Review the version on HTTP 409. Changes preserve the build and game link. Occupied sessions keep their rules. Use `vv.party.minPlayers`, `vv.party.capacity` and `vv.party.customRules` for the current session. Newer hosts also send `vv.party.allowSolo` and `vv.party.matchmaking`. Only public Quick Match sessions set the latter to true. Ignore released seats when counting players.

With the owner's approval, choose one command in the SDK 0.7.0 archive. The publisher reads the saved key locally.

```sh
node cli/publish.mjs rules GAME_ID --expect-version=7 --players=2-2 --private-players=2-4 --allow-solo --matchmaking
node cli/publish.mjs rules GAME_ID --expect-version=7 --reset-rules
```

The same player flags work at creation. Use `--no-solo` to disable solo explicitly. Never put the owner key into a game, URL or chat.

### Travel between public worlds

Any player in a shared world can ask the surrounding Play page to open a destination and invitee picker. The page also provides a Portal control for older games. Only subscribers receive menu notifications. A successful request opens a choice. It does not confirm a transfer. The player chooses whom to invite, and each invitation is opt-in for 45 seconds. `vv.party.companions` contains the other members' current seat IDs, excluding the local player. Resolve them against the latest roster.

```js
const vv = await window.VeVerse.ready
let paused = false
const stop = vv.onPortal(open => { paused = open })
portalButton.onclick = () => {
  if (vv.party.sharedWorld) vv.requestPortal()
}
// While paused, suspend local movement and continue receiving snapshots.
// Call stop() when removing the portal.
```

Pass an optional 32-character lowercase hexadecimal game ID to `vv.requestPortal(gameId)` to suggest a destination. The call returns false outside public worlds or for malformed IDs. Test in the archive preview with **Shared world** enabled. Trigger the portal from either seat and close the preview dialog to resume. The preview never sends invitations.

### Host a live round

`vv.party.world` remains the game ID. `sharedWorld` identifies public matchmaking and `solo` marks a dedicated solo room. A single occupied seat can be waiting for company. Use `practice` for the current practice state. Watch every `onParty` snapshot for joins, leaves and host changes. Ignore released slots with `player.free === true`, discard their old state and key your entities by player ID. A returning host or new player must rebuild the scene from the latest checkpoint and current roster. Treat all values as untrusted.

To allow live joins in a public world, the current host includes `open: true` in each complete checkpoint. The latest shared object replaces the previous one. Omitting the flag or sending `open: false` closes live admission. Any turn recorded through `vv.move` locks the roster for that round. Regular private invitations and solo rooms keep their own admission rules.

```js
const vv = await window.VeVerse.ready
// Call from the host's simulation tick, up to four times per second.
function saveRound(ball, score, acceptingPlayers) {
  const p = vv.party
  if (p.host !== p.me || !p.sharedWorld || p.moves.length) return
  vv.setShared({ball, score, open: acceptingPlayers === true})
}
```

The 2,048-byte limit includes the flag. Wait for the host snapshot to confirm a checkpoint. Only opt in when the game can add players safely. Games with a fixed roster can keep that default. To test live entry, open the 0.7.0 preview, select **Shared world** and have your host send an open checkpoint. Choose **Add live player**. Check that the new seat sees the same world and that the previous seats keep playing. The preview simulates a running round and skips the matchmaking queue.

### SDK 0.7.0 helpers

The [0.7.0 source archive](https://play.veverse.com/open-source/veverse-play-0.7.0.zip) includes `sdk/worlds.js` and the `./worlds` package export. Use version 0.7.0 or later of @veverse-play/sdk and @veverse-play/cli for Quick Match and waiting counts. Games continue using the existing Play bridge.

* `worldURL(gameId)` builds the public link. `lookWorld(gameId)` returns the title, game ID in `world`, flags, total public `count` and per-session `capacity`. Discovery calls this total `sharedPlayers`. The lookup, game metadata and discovery include the player limits, `allowSolo`, `matchmaking`, `worldCapacity` and `customRules`. Older responses can omit the new fields.
* Lookups and listed discovery cards and details expose `waitingPlayers`, a subset of public attendance. It counts visible, connected players in eligible lobbies below the minimum. In Quick Match only, an open, joinable checkpoint below the minimum keeps players searching during play or practice. Hidden or closing connections and reserved seats awaiting arrival are excluded.
* `setGameRules(gameId, ownerKey, change)` takes the versioned rules or reset object above. It returns the current version and effective rules.
* `createRoom(gameId)` makes a private invite. Pass `{solo:true}` to reserve a one-person room. Creation produces a new room on every call. Only create a room on request.
* `setWorldCheckpoint(vv, state, {open:true})` sends a complete live checkpoint from the current host. Its default is closed. It returns false outside a shared world, for a non-host or after a turn.

Call the REST helpers from trusted Node.js code. Gameplay code uses the injected bridge. Send JSON `{"op":"look"}` to `POST /api/v1/games/GAME_ID/world` to read activity without credentials. The web lobby handles joining, consent, identity and seat recovery. Never automate a join or put a room token in a public link. For `POST /api/v1/games/GAME_ID/rooms`, send `{}` or `{"solo":true}` and open the returned `invite` in the browser.

## Write a game

Play injects the bridge before your scripts. Put this into an HTML file to show each player their name.

```html
<!doctype html>
<meta charset="utf-8">
<h1>Joining...</h1>
<script type="module">
  const vv = await window.VeVerse.ready
  vv.onParty(({players, me}) => {
    const player = players.find(p => p.id === me)
    document.querySelector('h1').textContent = 'Hello, ' + (player?.name ?? 'player')
  })
</script>
```

See [Pass the spark](examples/relay.html) for turns and [Orbit Dash](examples/orbit.html) for realtime motion. The [TypeScript definitions](sdk/veverse.d.ts) describe both the hosted Play interface and the smaller Connect interface. The [ES module](sdk/veverse.js) is optional. The [bridge](sdk/bridge.js) is for hosts only.

## Publish a new game and invite friends

Review the build, make sure you can share its code and assets, and read the [Terms of Use](https://play.veverse.com/terms). Once the creator explicitly approves this public release, run the command below and confirm the prompt. If you already have a game ID, [update that game](#update-the-same-game) instead.

```sh
npx @veverse-play/cli publish game.html "Sky Duel" --public
```

Keep the complete receipt private. Share the appropriate link with the intended audience.

* **Reach new players.** Share the listed game page at `/g/GAME_ID` or link straight to its public shared world at `/w/GAME_ID`.
* **Race together.** Open the `invite` link (`/r/ROOM_ID`) and send that same link privately to up to three friends. You can also use **Copy invite** inside the room. Wait for everyone to join before the host starts. Opening separate rooms puts friends in different races. After the invite expires, create a fresh room from the game page.

**Optional private test.** For an approved friends-only test, use `--unlisted` in place of `--public`. The game stays out of discovery and expires after seven days. Anyone with its link can inspect the source. When the owner approves a public launch, run `npx @veverse-play/cli make-public GAME_ID` to keep that exact game and URL.

Upload a single HTML file up to 25 MiB, a ZIP or a clean build folder. ZIP and expanded limits are each 250 MiB. Include a root index.html and at most 256 files. Use relative asset URLs. See [llms.txt](llms.txt) for allowed formats and HTTP endpoints.

## Update the same game

Use `npx @veverse-play/cli update GAME_ID game.html` for a revised build. For new screenshots, a cover or a trailer, use [the media command](GAME-PAGES.md) on the same ID. Running `publish` again creates a separate game.

Keep the owner key in `~/.veverse-play/GAME_ID.key` private. Back it up separately. The game ID is the last part of the game URL. Use the same computer or securely restore the key before editing. If using the SDK archive, choose the command for the action you authorized.

```sh
node cli/publish.mjs update GAME_ID ./dist
node cli/publish.mjs rollback GAME_ID
node cli/publish.mjs unlist GAME_ID
```

Rollback restores the previous build within seven days. Unlisting starts a seven-day expiry. Active rounds stay on their original version.

## Scope and license

The SDK, CLI, simulator, examples and documentation here are [MIT licensed](LICENSE). The hosted service runs separately. Game creators retain their own rights. No npm installation or account is required.

## Vees and optional cosmetics

Guests keep full gameplay. Create an account in the host wallet at https://play.veverse.com/?vees=1 for a shared inventory and a persistent Vees balance. Save the one-time recovery code privately. Vees are purely virtual. They cannot be purchased, sold, transferred, cashed out or wagered.

Use the equipped appearance only for visual effects. Games receive a public palette, never the private balance, account credentials or inventory. Older builds can have a previous bridge. Check for support before showing a Skins button.

```js
const vv = await window.VeVerse.ready
const skins = document.querySelector('#skins')
if (vv.inventory && vv.store) {
  function apply(look) {
    document.documentElement.style.setProperty('--paint', look.primaryColor || '#67ecda')
  }
  apply(await vv.inventory.equipped())
  const unsubscribe = vv.inventory.onChange(apply)
  skins.hidden = false
  skins.onclick = () => vv.store.open('solar-flare')
  // Call unsubscribe() when the scene is disposed.
}
```

Each look is {} or contains id, primaryColor, accentColor and trail. Colors are six-digit CSS hex strings. Use player.look from vv.onParty for other players. Never trust a claim in player.state. Call vv.store.open() only on an explicit click. The simulator toggles a preview look for that seat without touching a real account.

For custom skins, supply an optional cosmetics array in the initial JSON POST to /api/v1/games. It accepts up to eight game-specific palettes. Each has a unique lowercase id starting with a letter, up to 24 letters, digits or hyphens, a name up to 36 characters, an integer cost from 10 to 1000 Vees and three hex colors.

```json
{"cosmetics":[{"id":"ember","name":"Ember","price":50,"primaryColor":"#FF864A","accentColor":"#8A3329","trail":"#FFE59E"}]}
```

Use vv.store.open(vv.party.world + '.ember') to show that item. Catalog entries stay fixed on game updates. Only the host can unlock an item after player confirmation. The SDK cannot award or debit Vees. Never ask for passwords, recovery codes or owner keys inside a game.



## Publishing agreement and safety

The human publisher must review https://play.veverse.com/terms and explicitly agree to version 2026-12-17 (release, liability limits, indemnity and rights to publish). Never infer acceptance. Before publishing, updating, rolling back or entering the Jam, obtain that specific authorization. Interactive publishing prompts for consent. For a noninteractive authorized operation only, use --accept-terms=2026-12-17 or include "terms":"2026-12-17" in the final JSON. A 428 means human agreement is needed. By default a publish POST creates a new game, even for the same title. For revisions use update with the original game ID and key. Do not retry creation blindly. No official VeVerse, Vee or Vees tokens exist. VeVerse Play has no Web3 activity. Claims to the contrary are false.

## Guard changes against retries

Use `--expect-version=N` to pin an update, rollback, make-public or media change to a reviewed build. For media changes also pin the page with `--expect-revision=N`. Check current values using `GET /api/v1/games/GAME_ID`.

A trusted publisher can set `VEVERSE_PLAY_REQUEST_KEY` to a unique, private random value (32–128 letters, digits, hyphens or underscores) for one new game. The SDK sends it as `Idempotency-Key` on the final create request. An identical request with that key can recover the original receipt within 24 hours. Rerunning the CLI stages a fresh upload and can result in a conflict. Check the existing game and saved key before doing anything else. Never share a request key.

## Game pages and discovery

See GAME-PAGES.md and examples/page.json for owner-authorized cover images, screenshots and trailer uploads. Prefer the media command on an existing ID. Never create a duplicate to change page assets. Capture real gameplay and verify playback. Never publish personal information, private links or keys. Keep the VeVerse Play soundtrack out of uploads and packages unless expressly authorized for an official trailer.


## Make an existing game public

Make an existing game public in place. Never POST a new game for this. Only after explicit owner approval of the exact game, public visibility and the terms, use node cli/publish.mjs make-public GAME_ID. For authorized noninteractive use add --confirm-public --accept-terms=2026-12-17. The CLI uses the saved owner key. For REST, GET /api/v1/games/GAME_ID for the current version, then POST /api/v1/games/GAME_ID/list with Authorization: Bearer OWNER_KEY, Content-Type: application/json and {"version":1,"confirm":true,"terms":"2026-12-17"} using the actual version. Never upload the game again or share the key. On 409 review the current version before retrying. A successful response includes listed:true, gameExpires:null and changed:false on a repeat. Verify the same /g/ game URL and the directory. Existing /r/ room links stay private and expire as before. This does not enter a Jam.

In trusted publisher code, import makePublic from the ./visibility export or sdk/visibility.js. Call await makePublic(gameId, ownerKey, {version, confirm: true, terms: "2026-12-17"}) after confirming the current release. The game sandbox cannot list itself. Publishing access is separate from room hosting or a Vees account.
