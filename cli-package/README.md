# VeVerse Play CLI

**Build with AI. Play together.**

Start a multiplayer browser game from a working template and play two seats side by side. Node.js 22.20 or newer is required.

```sh
npx @veverse-play/cli init game.html --template orbit
npx @veverse-play/cli validate game.html
npx @veverse-play/cli preview game.html
```

Open [the preview](http://127.0.0.1:4173) and choose one to four players. Use `--port 4200` if needed. Press Ctrl+C to stop, edit your game, then start the preview again. Use the `relay` template for a turn-based game. The preview runs self-contained HTML in sandboxed frames on loopback. Reconnect behavior and real network timing need testing in a hosted session.

Select **Shared world** to test portal requests and live joins. With a free seat and no turns recorded, **Add live player** becomes available when the host sends a checkpoint with `open: true`. The preview skips the matchmaking queue and sends no invitations.

Validation checks file paths, sizes, ZIP integrity and the UTF-8 entry page without uploading. It accepts an HTML file, ZIP or clean build directory. Keep private files, owner keys, source maps and media manifests out of the build. Review gameplay and content before sharing.

## Publish a new game

Review the [Terms of Use](https://play.veverse.com/terms), rights and exact build. After the creator approves public release, run this command and confirm the prompt. For a game that already has an ID, skip to [Manage an existing game](#manage-an-existing-game).

```sh
npx @veverse-play/cli publish game.html "Orbit Dash" --public
```

* **Share the public game page.** The receipt’s `game` URL (`/g/GAME_ID`) appears in [Games](https://play.veverse.com/games). Post it to reach new players. The URL stays the same through updates and the page has no scheduled expiry.
* **Join a public world.** Share `https://play.veverse.com/w/GAME_ID` for public matchmaking. Players may land in different sessions.
* **Race together.** Open the receipt’s private `invite` URL (`/r/ROOM_ID`) and send that exact link to your friends. Everyone joins the same lobby. Wait for the group before starting. After the invite expires, open a new room from the game page and use **Copy invite**.

For an optional approved friends-only test, replace `--public` with `--unlisted`. The game stays out of discovery for its seven-day lifetime. Anyone with the link can inspect its source. Keep both links private. If you later approve a public release, use `make-public` on the existing ID.

## Manage an existing game

The publisher saves the owner key privately under `~/.veverse-play/GAME_ID.key`. Back it up separately. Keep keys, private invites and full receipts out of public posts, prompts, game code, manifests and source control. Use the game ID at the end of the game page URL to manage that game.

| Action | Command |
| --- | --- |
| Replace the build | `npx @veverse-play/cli update GAME_ID ./dist` |
| Change screenshots, trailer or description | `npx @veverse-play/cli media GAME_ID ./press/page.json` |
| List the existing game | `npx @veverse-play/cli make-public GAME_ID` |
| Restore the previous build within seven days | `npx @veverse-play/cli rollback GAME_ID` |
| Hide the game and start its seven-day expiry | `npx @veverse-play/cli unlist GAME_ID` |

Making a game public keeps its build and URL and removes the game expiry. Room invitations remain private with their original deadlines. If a media upload fails after publication, use the media command on the existing ID. Do not run publish again to edit a game.

## Set player rules

Add `--players=MIN-MAX` to `publish` to set the public start threshold and capacity (1 to 64). Private rooms use the same range unless you set `--private-players=MIN-MAX`. With custom rules, solo play defaults to enabled only when the public minimum is one. Use `--allow-solo` or `--no-solo` to override it. Quick Match (`--matchmaking`) requires a fixed public size of at least two.

For an existing game, get the current `version` from `GET /api/v1/games/GAME_ID`. With owner approval, use `rules` to replace **all** player settings. This example pairs two players publicly, seats two to four privately and allows solo practice. Replace `7` with the version you reviewed.

```sh
npx @veverse-play/cli rules GAME_ID --expect-version=7 --players=2-2 --private-players=2-4 --allow-solo --matchmaking
```

To restore defaults, use `npx @veverse-play/cli rules GAME_ID --expect-version=7 --reset-rules` with the current version. Occupied sessions keep their rules. The build and game link stay the same.

## Automation

Only after a human agrees to the [terms](https://play.veverse.com/terms) and authorizes the action, pass `--accept-terms=2026-12-17`. Choose exactly one of `--unlisted` and `--public` for automated creation. Making an existing game public requires both the terms flag and `--confirm-public`. An approved unlisting uses `--confirm-unlist`.

Pin an update, rollback, listing or media edit with `--expect-version=N`. Media operations also support `--expect-revision=N`. Read both numbers using `GET /api/v1/games/GAME_ID`. On conflict, review the current game before proceeding. A new publish creates a new game by default. Preserve the first receipt and avoid automatic retries.

To install the CLI locally, run `npm install --save-dev @veverse-play/cli` and invoke `npx veverse-play --help`.

[Guide](https://play.veverse.com/guide) · [Media guide](https://play.veverse.com/guide#media) · [SDK](https://github.com/VeVerse-Metaverse/veverse-play) · [Agent instructions](https://play.veverse.com/llms.txt)

MIT license covers these developer tools. Game creators retain their own rights.
