---
name: veverse-play
description: Build, preview, publish and update multiplayer HTML games on VeVerse Play. Use when asked for a game that friends can play by link.
---

1. Read https://play.veverse.com/llms.txt for current limits and https://play.veverse.com/guide for the game protocol. Use Node.js 22.20 or later. Work in a clean directory.
2. Run `npx @veverse-play/cli init game.html --template orbit` for realtime play or choose `relay` for turns. Use the injected `window.VeVerse` and await `window.VeVerse.ready`. Build for touch and keyboard. Validate player data. Bundle all dependencies locally. Exclude personal data, source maps, owner keys and receipts.
3. Run `npx @veverse-play/cli validate game.html` and `npx @veverse-play/cli preview game.html`. Test both seats through a complete round at http://127.0.0.1:4173. The local simulator requires self-contained HTML. Check reconnect and host handoff on the authorized hosted build. Report any untested steps.
4. Ask the creator to review the terms and approve the exact game, its rights and visibility. For authorized tests or friends-only games run `npx @veverse-play/cli publish game.html "Title" --unlisted`. Use `--public` only with explicit public authorization. Noninteractive runs also need the human-approved terms flag below. For a bundle pass a ZIP or clean distribution directory.
5. Keep the owner key in the private CLI key directory. Never echo keys or upload tokens. For changes use `npx @veverse-play/cli update GAME_ID game.html --expect-version=N` with the current version from `GET /api/v1/games/GAME_ID`. Review conflicts before retrying. Never create another copy just to change an existing game.
6. Test with two separate browser sessions, using display aliases. For a fresh invite POST an empty JSON object to the returned createRoom endpoint on play.veverse.com. Give the user the unused invite, game URL, listing status and expiration. Treat invite URLs as private.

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

## Game pages and discovery

See https://play.veverse.com/guide#media and the SDK examples/page.json for owner-authorized cover images, screenshots and trailer uploads. Use `npx @veverse-play/cli media GAME_ID ./press/page.json` for an existing ID. Never create a duplicate to change page assets. Capture real gameplay and verify playback. Never publish personal information, private links or keys. Keep the VeVerse Play soundtrack out of uploads and packages unless expressly authorized for an official trailer.


## Make an existing game public

Make an existing game public in place. Never POST a new game for this. Only after explicit owner approval of the exact game, public visibility and the terms, use `npx @veverse-play/cli make-public GAME_ID`. For authorized noninteractive use add --confirm-public --accept-terms=2026-12-17. The CLI uses the saved owner key. For REST, GET /api/v1/games/GAME_ID for the current version, then POST /api/v1/games/GAME_ID/list with Authorization: Bearer OWNER_KEY, Content-Type: application/json and {"version":1,"confirm":true,"terms":"2026-12-17"} using the actual version. Never upload the game again or share the key. On 409 review the current version before retrying. A successful response includes listed:true, gameExpires:null and changed:false on a repeat. Verify the same /g/ game URL and the directory. Existing /r/ room links stay private and expire as before. This does not enter a Jam.

In trusted publisher code, import makePublic from the ./visibility export or sdk/visibility.js. Call await makePublic(gameId, ownerKey, {version, confirm: true, terms: "2026-12-17"}) after confirming the current release. The game sandbox cannot list itself. Publishing access is separate from room hosting or a Vees account.
