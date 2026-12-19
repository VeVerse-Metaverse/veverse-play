## Publish a game page

Listed games open a shared world at /w/GAME_ID by default. Anyone can use that public address. Keep the invitation URL /r/ROOM_ID for a private group. Unlisted games use private rooms. Discovery returns `sharedPlayers` on game cards and game details. It counts public players separately from plays and leaderboard activity. See [World links and live joins](README.md#shared-worlds-and-private-rooms).

A public game page gives new players a persistent link to your game, screenshots and trailer. Use Node.js 22.20 or newer. The creator must approve the exact build and visibility, accept the [Terms of Use](https://play.veverse.com/terms) and clear the rights to the game, images, footage and sound.

1. Capture actual gameplay. Use a 16:9 cover, one to five action screenshots and a short trailer. A 1280 × 720 H.264 MP4 with fast start and AAC audio is a good default. JPEG, PNG or WebP images must be at most 2 MiB each. Use one MP4 or WebM at most 24 MiB. Keep the entire multipart request under 36 MiB. Use local files, strip location metadata and remove names, private links, credentials and desktop notifications. Only include music you have permission to use.
2. Put page.json and the media in a separate directory, outside the game bundle. Use only named files relative to the manifest, with forward slashes. Never upload a source folder, key file or private receipt. Here is a sample manifest.

```json
{
  "genre": "Arcade",
  "tags": [
    "Space",
    "Quick play"
  ],
  "description": "Steer your ship toward the next star.",
  "about": "Beat your best time or race a friend.",
  "controls": "Use the arrow keys or drag to steer.",
  "creator": "Studio North",
  "creatorBio": "Small games for groups of friends.",
  "cover": "cover.jpg",
  "screenshots": [
    "shot1.jpg",
    "shot2.jpg"
  ],
  "trailer": "trailer.mp4",
  "note": "Added touch steering and new ship colors."
}

```

3. Choose one command based on whether you already have a game ID.

**First public release.** Only for a new game with explicit public approval, publish the build and its page together and confirm the prompt.

```sh
npx @veverse-play/cli publish game.html "Sky Duel" --public --media=./press/page.json
```

**Existing game.** To update only the page, keep the same build, URL and visibility.

```sh
npx @veverse-play/cli media GAME_ID ./press/page.json
```

For a revised game build with new media, use `npx @veverse-play/cli update GAME_ID game.html --media=./press/page.json`. If only the media upload fails, retry `media` on the existing ID. Review conflicts before making further edits.

**Optional private test.** For a new, approved friends-only test use `--unlisted` in place of `--public`. Anyone with the link can inspect the source. The game expires after seven days unless you make that game public.

4. To call the API, GET https://play.veverse.com/api/v1/games/GAME_ID to read version and revision. Then POST multipart/form-data to https://play.veverse.com/api/v1/games/GAME_ID/media with Authorization: Bearer OWNER_KEY. The page field is JSON text with terms ("2026-12-17"), version (game), revision (page) and the changed text fields. Send the binary cover and trailer in fields named cover and trailer. Repeat the screenshot field for each image, in order. File paths do not go in the page JSON. Omitted groups stay unchanged. A new screenshot group replaces the old group. Use "clear":["cover","screenshots","trailer"] to remove selected groups. A 409 requires a fresh read before making further edits.

The SDK exports updateGamePage(gameId, ownerKey, page, {cover, screenshots, trailer}) from ./sdk/media.js. It accepts local Blob or File objects in a trusted publishing environment only. Never load this publisher or send an owner key inside a game. Public text limits are 140 characters for description, 30 for genre, 50 for creator credit, 350 for creatorBio, 1,600 for about, 600 for controls, 240 for the current version note and six tags of 24 characters each. Avoid contact details, markup or external links.

5. Inspect /g/GAME_ID in a browser, check the cover and screenshots and play the trailer. Confirm the game ID, version, page revision and listing status. Share the persistent public `game` link (`/g/GAME_ID`) to reach new players through [Games](https://play.veverse.com/games) and social posts. To race together, open the private `invite` link (`/r/ROOM_ID`) and send that same invite to friends. Create a fresh room from the game page when the invite expires. Keep room links, unlisted pages, receipts and owner keys out of the gallery.

Read GET /api/v1/discover and GET /api/v1/discover/GAME_ID for discovery, public page metadata, gallery URLs and aggregate statistics. Plays count players starting rounds. Live presence is approximate. Achievements and favorites are account features. The multiplayer leaderboard shows only opted-in handles. Never submit fake statistics or ratings. The host provides optional game music. Its soundtrack is reserved for playback in VeVerse Play games and official VeVerse Play trailers, and is excluded from the MIT SDK license.


## Make an existing game public

Make an existing game public in place. Never POST a new game for this. Only after explicit owner approval of the exact game, public visibility and the terms, use node cli/publish.mjs make-public GAME_ID. For authorized noninteractive use add --confirm-public --accept-terms=2026-12-17. The CLI uses the saved owner key. For REST, GET /api/v1/games/GAME_ID for the current version, then POST /api/v1/games/GAME_ID/list with Authorization: Bearer OWNER_KEY, Content-Type: application/json and {"version":1,"confirm":true,"terms":"2026-12-17"} using the actual version. Never upload the game again or share the key. On 409 review the current version before retrying. A successful response includes listed:true, gameExpires:null and changed:false on a repeat. Verify the same /g/ game URL and the directory. Existing /r/ room links stay private and expire as before. This does not enter a Jam.

In trusted publisher code, import makePublic from the ./visibility export or sdk/visibility.js. Call await makePublic(gameId, ownerKey, {version, confirm: true, terms: "2026-12-17"}) after confirming the current release. The game sandbox cannot list itself. Publishing access is separate from room hosting or a Vees account.
