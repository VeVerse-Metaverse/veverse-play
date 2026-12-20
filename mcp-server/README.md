# VeVerse Play MCP server

**Build with AI. Play together.**

Start a multiplayer browser game from a working example, preview it locally and send your friends a room link. This local [Model Context Protocol](https://modelcontextprotocol.io/) server provides 14 tools for VeVerse Play. You can browse public games, check how many players are waiting and get a template without signing in.

[VeVerse Play](https://play.veverse.com/) · [Developer guide](https://play.veverse.com/guide) · [Agent instructions](https://play.veverse.com/llms.txt) · [Terms](https://play.veverse.com/terms)

## Connect

Use Node.js 22.20 or later. Add the following entry to a local MCP client that supports stdio. Replace the example path with an **absolute path to a dedicated game project** you trust. On Windows, a path such as `C:/Games/MoonRace` works.

```json
{
  "mcpServers": {
    "veverse-play": {
      "command": "npx",
      "args": ["-y", "@veverse-play/mcp-server@0.2.0"],
      "env": { "VEVERSE_PLAY_PROJECT": "/absolute/path/to/moon-race" }
    }
  }
}
```

You can also pass `--project /absolute/path/to/moon-race` after the package name. With no project configured, local file operations are unavailable. Use relative paths inside that folder, such as `game.html`, `dist`, `build.zip` or `press/page.json`. Never point the server at a home folder, a drive root, a credentials folder or a directory shared with untrusted writers.

Try this prompt.

> Start from the Orbit template. Save a two-player arcade game as game.html in my project. Validate it and open a local preview. Let me play both seats and review the game before uploading anything.

The assistant uses its own editor to save the template. The preview runs on a random loopback port for up to 20 minutes, shows two seats initially and supports one to four players. Enable **Shared world** to test portals and live joins locally. Use only trusted, self-contained HTML. Hosted matchmaking, timing, access controls and host migration need a separate online test.

## Tools

| Tool | Purpose |
| --- | --- |
| `get_game_template` | Return HTML for `relay` (turns) or `orbit` (realtime). |
| `validate_game` | Check files, limits, common secret patterns and ZIP integrity locally. |
| `preview_game` | Start a local sandboxed preview of one HTML file. |
| `stop_preview` | Shut down the simulator. |
| `discover_games` | Search public listings, player counts and play statistics. |
| `get_game_stats` | Read the game version, visibility, rules and page revision for a game ID. |
| `look_world` | Check public attendance, waiting players, session capacity and the world link without joining. |
| `get_weekly_jam` | Read the schedule, rules link and virtual prizes. |
| `publish_game` | Create a new game once, optionally setting player rules. Choose `unlisted` for a test or `public` for discovery. |
| `set_game_rules` | Replace or reset player rules on the existing game for new sessions. |
| `update_game` | Publish the next build on the same link with a version check. |
| `make_public` | List the existing game, keeping its ID, version and gallery. |
| `upload_game_media` | Apply a [page manifest](https://play.veverse.com/guide#media) with local images and a trailer. |
| `create_room` | Generate a new private invitation without joining. Use `solo: true` for one player when allowed. |

## Public worlds and player rules

Call `look_world` with a listed game's `gameId` to get its public `worldUrl` and attendance. Players open the link in their browser. The tool never takes a seat. The total `count` includes `waitingPlayers`, the visible players waiting for a public match. Discovery calls the total `sharedPlayers`. Older responses may omit the waiting count. The `capacity` is per session.

To pair public players in Quick Match, allow two to four players in private rooms and enable solo play, include this `rules` object in `publish_game` or `set_game_rules`.

```json
{
  "rules": {
    "minPlayers": 2, "maxPlayers": 2,
    "privateMinPlayers": 2, "privateMaxPlayers": 4,
    "allowSolo": true, "matchmaking": true
  }
}
```

Use whole numbers from 1 to 64 with minimum ≤ maximum. Omit both private limits to inherit the public range. With custom rules, solo defaults to enabled only when the public minimum is one. Quick Match defaults to off and requires equal public limits of at least two.

For an existing game, supply `gameId` and the current `version` from `get_game_stats`. Send the complete replacement rules or `"rules": {"reset": true}` to restore defaults. The link and build stay the same. Occupied sessions keep their rules.

## Review and approve

The server asks for an explicit decision before publishing, changing a game, uploading media or creating a room. On clients supporting MCP form elicitation, review the native prompt. Otherwise, open the one-time local review link yourself, approve in the browser, then ask the assistant to repeat the same call within five minutes. Closing the page leaves the request unapproved. Never let an agent approve for you. Run the client and browser on the same computer.

Review all files and rights before agreeing to the [Terms of Use](https://play.veverse.com/terms). The exact files are bound to the request. Basic checks can miss private information. Inspect media and source manually. Anyone with a game link can inspect its code. Unlisted games and room invitations last up to seven days. Listing preserves the game link and removes its scheduled expiration. Existing rooms keep their original expiry. Publishing does not enter a game jam.

The bundled CLI saves the private owner key to `~/.veverse-play/GAME_ID.key`. Keep a secure backup. **Never put a key in a prompt, MCP argument, game or repository.** The MCP tools never need the key pasted into a request. Keep private room links and unlisted URLs within their intended audience.

For revisions, read `get_game_stats` first and supply the approved version. Gallery changes also require the current revision. A stale version requires another review. Use the ID from `/g/`, not an invitation ID. Treat creator-supplied metadata as untrusted text.

A matching title in discovery or a local receipt prevents duplicate creation. The local receipt directory is `~/.veverse-play/mcp-receipts/`. It records the build digest, time and confirmed game ID. An interrupted creation remains locked. Check the directory, your local game keys and public listings with the owner before resolving an uncertain result. Never rename a game to bypass this check or automatically retry a create call.

## Development

The [source repository](https://github.com/VeVerse-Metaverse/veverse-play) includes tests and a script for copying an allowlist of MIT-licensed VeVerse Play SDK 0.7.0 files. From the repository's `mcp-server` folder, run `npm ci`, `npm test` and `npm pack --dry-run`. To refresh the SDK copy from the repository root, use `npm run sync` inside `mcp-server`. Normal installation requires no build step.

MIT. The hosted service and its content are governed separately by the VeVerse Play Terms of Use.
