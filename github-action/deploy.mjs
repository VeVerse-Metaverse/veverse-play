import {appendFile, lstat, readFile, realpath} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readBuild} from '../cli/build.mjs'
import {uploadBuild} from '../cli/bundle.mjs'

const origin = 'https://play.veverse.com'
const terms = '2026-12-17'
class ReleaseError extends Error {}
function check(ok, message) {
  if (!ok) throw new ReleaseError(message)
}

async function checkTrigger(env) {
  const manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch'
  const push = env.GITHUB_EVENT_NAME === 'push' && env.VV_ALLOW_PUSH === 'true' && env.GITHUB_REF_PROTECTED === 'true'
  check(manual || push, 'Use a manual dispatch or an explicitly enabled protected branch push.')
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'))
  const repo = event.repository
  check(repo?.fork === false && repo.full_name === env.GITHUB_REPOSITORY, 'Deploy only from the original game repository.')
  check(repo.default_branch && env.GITHUB_REF === 'refs/heads/' + repo.default_branch, 'Deploy the default branch only.')
  if (push) {
    check(!event.deleted && !event.forced && event.after === env.GITHUB_SHA, 'Use an ordinary protected branch push.')
    check(env.GITHUB_RUN_ATTEMPT === '1', 'Use manual dispatch to retry a deployment after checking the current version.')
  }
}

async function buildFiles(workspace, path, key) {
  check(path && !path.includes('\\') && !path.includes(':') &&
    path.replace(/\/$/, '').split('/').every(p => p && !p.startsWith('.') && p !== 'node_modules'),
    'Use a relative HTML file or clean build folder without dot segments.')
  let target = await realpath(workspace)
  for (const part of path.replace(/\/$/, '').split('/')) {
    target = join(target, part)
    check(!(await lstat(target)).isSymbolicLink(), 'Build paths cannot include links.')
  }
  const stat = await lstat(target)
  check(stat.isDirectory() || stat.isFile() && /\.html?$/i.test(target), 'Choose HTML or a distribution folder.')
  const files = await readBuild(target)
  // Preserve file-by-file uploads. Never print paths, key material, multipart tokens or server text.
  return files.map(file => ({
    ...file,
    async read() {
      const data = await file.read()
      check(!data.includes(key), 'Owner key detected in the build. Remove it and rotate the exposed key.')
      if (file.path === 'index.html') {
        check(new TextDecoder('utf-8', {fatal:true}).decode(data).trim(), 'Empty index.html.')
      }
      return data
    }
  }))
}

export async function deploy(env) {
  const [major, minor] = process.versions.node.split('.').map(Number)
  check(major > 22 || (major === 22 && minor >= 20), 'Use Node.js 22.20 or newer.')
  await checkTrigger(env)
  check(env.VV_TERMS === terms, 'Review https://play.veverse.com/terms and explicitly approve version 2026-12-17.')
  const id = env.VV_GAME_ID
  const key = env.VV_OWNER_KEY?.trim()
  check(/^[0-9a-f]{32}$/.test(id) && /^[0-9a-f]{64}$/.test(key), 'Check the existing game ID and owner secret.')
  const pin = env.VV_EXPECTED_VERSION || ''
  if (pin || env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    check(/^[1-9][0-9]*$/.test(pin) && Number.isSafeInteger(Number(pin)), 'Supply the current game version as a positive integer.')
  }
  const files = await buildFiles(env.GITHUB_WORKSPACE, env.VV_BUILD_PATH, key)
  const api = origin + '/api/v1'
  const endpoint = api + '/games/' + id
  const metadata = await fetch(endpoint, {redirect:'error', signal:AbortSignal.timeout(20000)})
  check(metadata.ok, 'Game unavailable. Check its ID and expiration.')
  const {version,listed} = await metadata.json()
  check(Number.isSafeInteger(version) && version > 0 && typeof listed === 'boolean', 'Cannot confirm the current game version.')
  check(!pin || version === Number(pin), 'Game version changed. Review the current build before retrying.')
  const upload = await uploadBuild(files, api + '/uploads')
  const response = await fetch(endpoint + '/update', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(90000),
    headers:{'Content-Type':'application/json', Authorization:'Bearer '+key},
    body:JSON.stringify({version,upload,terms})
  })
  check(response.status !== 409, 'Game version changed or release locked. Review the latest version before retrying.')
  check(response.ok, 'Update refused. Check the game owner, permissions, terms and current version.')
  const receipt = await response.json()
  check(receipt.game === origin + '/g/' + id && receipt.version === version + 1 && receipt.listed === listed,
    'Unexpected update receipt. Check the game page before retrying.')
  return receipt.version
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const version = await deploy(process.env)
    await appendFile(process.env.GITHUB_OUTPUT, 'version=' + version + '\n')
    console.log('VeVerse Play updated to version ' + version + '.')
  } catch (error) {
    console.error(error instanceof ReleaseError ? error.message :
      'Deployment unconfirmed. Check the build path, bundle limits and current game version before retrying.')
    process.exitCode = 1
  }
}
