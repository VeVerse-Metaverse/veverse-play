# VeVerse Play v1

## Transport

The host injects [bridge.js](../sdk/bridge.js) once per game frame. The bridge transfers a MessagePort to the parent with the string `veverse.play.v1`. The parent must match the sending window against the expected sandboxed frame and accept a single port. The other endpoint stays in the game. Never send credentials over this channel.

The first party snapshot resolves `window.VeVerse.ready` with the API. Subscribe with `onParty(fn)` for the current snapshot and subsequent changes. It returns an unsubscribe function. Treat snapshots as read-only. The [types](../sdk/veverse.d.ts) describe each field. Reset transient effects when visit changes. Restore the round from shared, moves and player states on reconnect.

| Game call | Port message fields | Contract |
| --- | --- | --- |
| setState(value) | type=state, value | Replace your own state, 512 bytes, aim for 10–12 Hz |
| setShared(value) | type=shared, value | Host checkpoint, 2048 bytes, aim for 4 Hz |
| move(value) | type=move, index, value | Index is moves.length, 128 bytes, up to 160 moves |
| emit(name, value) | type=event, name, value | Ephemeral, includes sender, 512 bytes, aim for at most 10 Hz |
| storage.get/set/remove | type=save, id, op, key, value | Async result with the same id and value or error |
| requestPortal(gameId?) | type=portal, optional gameId | Any public player can open the picker |
| onPortal(fn) | Sends type=portalWatch. Receives type=portal, open | Boolean menu state. Returns an unsubscribe function |
| close() | Local disconnect | Releases subscriptions and closes the port |

Limits refer to UTF-8 encoded JSON. Check host identity on every snapshot. A true return from a host call means the bridge sent the request. Wait for a snapshot to confirm a change. For turns only the player at moves.length modulo players.length may act. Rebuild from the ordered {by, value} entries. Events arrive via onEvent with by, name, visit and value. Events have no replay.

Event names and storage keys use letters, digits, underscores, dots or hyphens. Maximum lengths are 32 and 48 respectively. Storage is shared across rooms and versions of one game in one browser. Keep the total within 16 KiB. Missing keys return null. Handle rejected writes.

Treat player values and moves as untrusted. Validate ranges and render names with textContent. The relay does not validate your game rules. Never include secrets, payment details or personal information.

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

## Connect compatibility

The optional connect() helper prefers the injected Play API. Outside a frame it returns null. A separate Connect host requires an explicit trusted hostOrigin and uses a distinct handshake with type veverse.connect and version 1. Restrict shared game code to party, onParty, setState, requestPortal and close. Feature-detect Play extensions.

## Publishing

Read the [REST and bundle specification](../llms.txt) and [CLI implementation](../cli/publish.mjs). The game, owner key and upload token are separate. Share the game page and public world link for listed games. Keep private room URLs within the intended group.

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

The human publisher must review https://play.veverse.com/terms and explicitly agree to version 2026-12-17 (release, liability limits, indemnity and rights to publish). Never infer acceptance. Before publishing, updating, rolling back or entering the Jam, obtain that specific authorization. Interactive publishing prompts for consent. For a noninteractive authorized operation only, use --accept-terms=2026-12-17 or include "terms":"2026-12-17" in the final JSON. A 428 means human agreement is needed. A publish POST creates a new game, even for the same title. For revisions use update with the original game ID and key. Do not retry creation blindly. No official VeVerse, Vee or Vees tokens exist. VeVerse Play has no Web3 activity. Claims to the contrary are false.

## Game pages and discovery

See the SDK root GAME-PAGES.md and examples/page.json for owner-authorized cover images, screenshots and trailer uploads. Prefer the media command on an existing ID. Never create a duplicate to change page assets. Capture real gameplay and verify playback. Never publish personal information, private links or keys. Keep the VeVerse Play soundtrack out of uploads and packages unless expressly authorized for an official trailer.


## Make an existing game public

Make an existing game public in place. Never POST a new game for this. Only after explicit owner approval of the exact game, public visibility and the terms, use node cli/publish.mjs make-public GAME_ID. For authorized noninteractive use add --confirm-public --accept-terms=2026-12-17. The CLI uses the saved owner key. For REST, GET /api/v1/games/GAME_ID for the current version, then POST /api/v1/games/GAME_ID/list with Authorization: Bearer OWNER_KEY, Content-Type: application/json and {"version":1,"confirm":true,"terms":"2026-12-17"} using the actual version. Never upload the game again or share the key. On 409 review the current version before retrying. A successful response includes listed:true, gameExpires:null and changed:false on a repeat. Verify the same /g/ game URL and the directory. Existing /r/ room links stay private and expire as before. This does not enter a Jam.

In trusted publisher code, import makePublic from the ./visibility export or sdk/visibility.js. Call await makePublic(gameId, ownerKey, {version, confirm: true, terms: "2026-12-17"}) after confirming the current release. The game sandbox cannot list itself. Publishing access is separate from room hosting or a Vees account.
