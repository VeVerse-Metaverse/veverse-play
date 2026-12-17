# Deploy to VeVerse Play from GitHub

Update an existing game from its own GitHub repository. The game URL, visibility, gallery and invitations stay in place. The next round uses the new version. This action cannot create or list games.

## Start with a manual release

1. Publish the game once using the [VeVerse Play publisher](https://play.veverse.com/guide). Keep the original 32-character game ID from the game page and the private owner key. The CLI stores it in `~/.veverse-play/GAME_ID.key`. A room link or a player login cannot authorize an update.
2. In the game repository, create a GitHub Actions environment named **veverse-play** under **Settings → Environments**. Restrict deployments to the default branch and configure a required reviewer where supported. Add two **environment secrets** named `VEVERSE_PLAY_GAME_ID` and `VEVERSE_PLAY_OWNER_KEY`. Paste only the ID and the contents of the matching key file. Never commit either value.
3. Commit the reviewed static build to `dist/index.html` with its local assets. For a single HTML game, use `path: game.html` in the workflow instead. Keep private files, other projects, source maps and media manifests out of the build. The same [bundle rules](https://play.veverse.com/guide) apply to files in GitHub.
4. Copy [manual.yml](manual.yml) into the game repository as `.github/workflows/veverse-play.yml`. Commit it on the default branch. Review the workflow and all referenced actions before entrusting them with the key. The sample uses `VeVerse-Metaverse/veverse-play@deploy-v1`. For a fixed release, pin the reviewed commit SHA.
5. In **Actions → Deploy to VeVerse Play → Run workflow**, choose the default branch. Enter the existing version as a number, for example `3` for v3. Review the [Terms of Use](https://play.veverse.com/terms), including the release, liability limits and indemnity. Only if you have publishing rights and accept those terms, enter `2026-12-17` and run the workflow.
6. Check the confirmed version in the log and open the same game page to play a fresh round. If a run ends without a confirmed version, check the game page before retrying. A network failure can occur after the server has accepted an update.

The example files here are inactive. The manual workflow never responds to pushes or pull requests. It uses an Ubuntu runner with Node.js 22.20 or newer. No npm install, project build command, game execution or persistent owner key file is needed. The action reads static bytes and calls the existing versioned update API. Only the update request carries the owner key. Build files are transferred individually without a ZIP.

## Optional protected branch automation

Use [push.yml](push.yml) as a separate workflow only after the owner explicitly approves automatic updates for that game and the current terms. Protect the default branch with review rules. The sample watches `dist/**` on `main`. If needed, change both the branch and path filter and keep the action path consistent.

* Under **Settings → Secrets and variables → Actions → Variables**, create the **repository variable** `VEVERSE_PLAY_AUTO_DEPLOY` with the exact value `true`. Remove it to stop automatic updates.
* In the **veverse-play** environment, set the **environment variable** `VEVERSE_PLAY_TERMS` to `2026-12-17` only after the owner agrees to that version for this workflow. Revisit approval when terms, scope or ownership change.
* Keep the environment restrictions and required reviewers. Use the same two environment secrets as the manual workflow. Ordinary pushes to the protected default branch get the version just before uploading. Concurrent edits fail the version check. Use the manual workflow after inspecting any conflict or uncertain outcome.

Both examples serialize deployments. Fork repositories, pull requests, forced pushes and push reruns are rejected. Use an isolated trusted runner. Never add untrusted build commands to this job or expose secrets to pull requests. If generating files in CI, build separately without deployment secrets and review the resulting static files before deploying.

## Action interface

| Input | Value |
| --- | --- |
| `game-id` | Existing game ID, 32 lowercase hexadecimal characters |
| `owner-key` | Matching 64-character owner key from a GitHub Actions secret |
| `path` | Workspace-relative HTML file or clean build directory with a root index.html. No symlinks or dot segments |
| `terms` | Human-approved terms version, currently `2026-12-17` |
| `expected-version` | Positive integer required for a manual run. Optional for approved pushes |
| `allow-push` | Defaults to `false`. Explicitly enable only for protected default branch deployments |

The only output is `version`, the new version confirmed by VeVerse Play. The action does not print credentials, the game URL, server responses or filenames. Preserve private links when sharing logs.

Run `node --test github-action/test.mjs` in this SDK checkout for isolated tests with a simulated API.
