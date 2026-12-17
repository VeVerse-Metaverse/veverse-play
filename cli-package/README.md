# VeVerse Play CLI

**Build with AI. Play together.**

Start a multiplayer browser game from a working template and play two seats side by side. Node.js 22.20 or newer is required.

```sh
npx @veverse-play/cli init game.html --template orbit
npx @veverse-play/cli validate game.html
npx @veverse-play/cli preview game.html
```

Open [the preview](http://127.0.0.1:4173) and choose one to four players. Use `--port 4200` if needed. Press Ctrl+C to stop, edit your game, then start the preview again. Use the `relay` template for a turn-based game. The preview runs self-contained HTML in sandboxed frames on loopback. Reconnect behavior and real network timing need testing in a hosted session.

Validation checks file paths, sizes, ZIP integrity and the UTF-8 entry page without uploading. It accepts an HTML file, ZIP or clean build directory. Keep private files, owner keys, source maps and media manifests out of the build. Review gameplay and content before sharing.

## Publish and manage

Read the [terms](https://play.veverse.com/terms). Confirm the rights, visibility and exact build before uploading. New games are public by default. For an authorized seven-day test use

```sh
npx @veverse-play/cli publish game.html "My game" --unlisted
```

Anyone with the link can inspect the source. The publisher saves the owner key privately under `~/.veverse-play/GAME_ID.key`. Back it up separately. Never paste a key into prompts, links, game code, manifests or source control. Use the game ID at the end of the game URL to manage that game.

| Action | Command |
| --- | --- |
| Replace the build | `npx @veverse-play/cli update GAME_ID ./dist` |
| Change screenshots, trailer or description | `npx @veverse-play/cli media GAME_ID ./press/page.json` |
| List the existing game | `npx @veverse-play/cli make-public GAME_ID` |
| Restore the previous build within seven days | `npx @veverse-play/cli rollback GAME_ID` |
| Hide the game and start its seven-day expiry | `npx @veverse-play/cli unlist GAME_ID` |

Making a game public keeps its build and URL and removes the game expiry. Room invitations remain private with their original deadlines. If a media upload fails after publication, use the media command on the existing ID. Do not run publish again to edit a game.

## Automation

Only after a human agrees to the [terms](https://play.veverse.com/terms) and authorizes the action, pass `--accept-terms=2026-12-17`. Choose exactly one of `--unlisted` and `--public` for automated creation. Making an existing game public requires both the terms flag and `--confirm-public`. An approved unlisting uses `--confirm-unlist`.

Pin an update, rollback, listing or media edit with `--expect-version=N`. Media operations also support `--expect-revision=N`. Read both numbers using `GET /api/v1/games/GAME_ID`. On conflict, review the current game before proceeding. A new publish creates a new game by default. Preserve the first receipt and avoid automatic retries.

To install the CLI locally, run `npm install --save-dev @veverse-play/cli` and invoke `npx veverse-play --help`.

[Guide](https://play.veverse.com/guide) · [Media guide](https://play.veverse.com/guide#media) · [SDK](https://github.com/VeVerse-Metaverse/veverse-play) · [Agent instructions](https://play.veverse.com/llms.txt)

MIT license covers these developer tools. Game creators retain their own rights.
