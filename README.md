# VeVerse Play

**Build with AI. Play together.**

Build a browser game, run it in up to four seats locally and send friends a link to play together. VeVerse hosts the lobby, realtime relay, invite links and versioned game builds.

[Developer guide](https://play.veverse.com/guide) · [Game directory](https://play.veverse.com/games) · [Protocol](protocol/README.md) · [Agent instructions](skills/veverse-play/SKILL.md)

## Connect an agent

Use [the developer hub](https://play.veverse.com/developers) for [OpenAPI](https://play.veverse.com/openapi.json), [llms.txt](https://play.veverse.com/llms.txt) and installation help. Connect over Streamable HTTP at `https://play.veverse.com/mcp` for game discovery, templates and browser-reviewed single-file drafts. Give a review link only to the creator. It expires in 30 minutes.

```sh
npx skills add VeVerse-Metaverse/veverse-play --skill veverse-play
npx -y @veverse-play/mcp-server --project /absolute/path/to/clean-game
```

The local MCP command starts a stdio server. Configure it in your MCP client with a dedicated game directory. Owner keys stay outside the game, code repository and prompt. See [local MCP](https://github.com/VeVerse-Metaverse/veverse-play/tree/main/mcp-server) for the configuration and approval flow.

## Deploy from GitHub

[Deploy an existing game](github-action/README.md) from a game repository. Start with a manual release using a reviewed HTML file or build folder. The optional push workflow only accepts the protected default branch with explicit opt-in. Put the owner key in the game's GitHub environment secrets.

## Credits and standings

Choose an optional public name or studio at publication, or use Add credits on a game page you own. [Weekly and all-time boards](https://play.veverse.com/leaderboards) count public activity. Player participation and linking a public game to a developer account are both opt-in. Read [the public API schema](openapi.json) to query these boards.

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

## Publish

**New releases are public by default.** Review the [terms](https://play.veverse.com/terms) and check the files and rights before publishing. For an authorized unlisted test followed by an edit, run these commands separately. Replace GAME_ID with the game ID from the first receipt.

```sh
npx @veverse-play/cli publish game.html "My Game" --unlisted
npx @veverse-play/cli update GAME_ID game.html
npx @veverse-play/cli make-public GAME_ID
```

The final command is optional. Use it only when the owner wants to list the game. The npm CLI requires either `--public` or `--unlisted` for automated creation with a terms flag. From the SDK archive the equivalent first command is

```sh
node cli/publish.mjs examples/relay.html "Pass the spark" --unlisted
```

Anyone with the link can see the game source. An unlisted game lasts up to seven days. Omit `--unlisted` to put a game in the public directory with no scheduled expiry. Share the invite for a specific room or the game URL so people can create their own rooms.

Upload a single HTML file up to 25 MiB, a ZIP or a clean build folder. ZIP and expanded limits are each 250 MiB. Include a root index.html and at most 256 files. Use relative asset URLs. See [llms.txt](llms.txt) for allowed formats and HTTP endpoints.

Keep the owner key in `~/.veverse-play/GAME_ID.key` private. Back it up separately. The game ID is the last part of the game URL. Use the same computer or securely restore the key before editing.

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
