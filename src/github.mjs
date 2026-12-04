export const ID = /^[a-f0-9]{64}$/
export const COMMIT = /^[a-f0-9]{40}$/
export const REPO = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_][a-z0-9_.-]{0,99}$/
const NUMBER = /^[1-9]\d{0,9}$/
const API = 'https://api.github.com/repos/'
const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }

export function githubRef(input, expected) {
  if (typeof input !== 'string' || input.length > 500) throw new Error('Enter a public GitHub URL.')
  let url
  try { url = new URL(input.trim()) } catch { throw new Error('Enter a full https://github.com URL.') }
  const [empty, owner, name, kind, raw, ...extra] = url.pathname.replace(/\/$/, '').split('/')
  const repo = (owner + '/' + name).toLowerCase()
  const number = Number(raw)
  if (url.origin !== 'https://github.com' || url.username || url.password || empty || extra.length ||
    !REPO.test(repo) || kind !== expected || !NUMBER.test(raw) || number > 4294967295) {
    throw new Error('Use a public github.com ' + (expected === 'issues' ? 'issue' : 'pull request') + ' URL.')
  }
  return { repo, number, url: 'https://github.com/' + repo + '/' + kind + '/' + number }
}

export function canonical(input) {
  if (Array.isArray(input)) return '[' + input.map(canonical).join(',') + ']'
  if (input && typeof input === 'object') {
    return '{' + Object.keys(input).sort().map(key => JSON.stringify(key) + ':' + canonical(input[key])).join(',') + '}'
  }
  return JSON.stringify(input)
}

export async function digest(input) {
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(input)))
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export function explicitLink(body, repo, number) {
  const name = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const ref = '(?:#' + number + '|' + name + '#' + number + '|https://github\\.com/' + name + '/issues/' + number + ')'
  return new RegExp('^[ \\t]*(?:[-*][ \\t]+)?(?:fix(?:es|ed)?|clos(?:e|es|ed)|resolv(?:e|es|ed))[ \\t]+' + ref + '(?![\\w/-])', 'im').test(body)
}

async function github(repo, route, fetcher) {
  let response
  try {
    response = await fetcher(API + repo + route, { headers, redirect: 'error', signal: AbortSignal.timeout(14000) })
  } catch (error) {
    throw new Error('GitHub public API connection failed. Try again or check your network.', { cause: error })
  }
  if (response.status === 429 || response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    const raw = response.headers.get('x-ratelimit-reset')
    const reset = raw && Number.isFinite(Number(raw)) ? ' Reset ' + new Date(Number(raw) * 1000).toISOString() + '.' : ''
    throw new Error('GitHub public API rate limit reached.' + reset)
  }
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status + '. Check that the resource is public.')
  const data = await response.text()
  if (data.length > 750000) throw new Error('GitHub response exceeds the evidence limit.')
  return JSON.parse(data)
}

export async function importTask(issueURL, fetcher = fetch) {
  const ref = githubRef(issueURL, 'issues')
  const issue = await github(ref.repo, '/issues/' + ref.number, fetcher)
  if (issue.number !== ref.number || issue.pull_request || typeof issue.title !== 'string' ||
    new TextEncoder().encode(issue.body || '').length > 48000) throw new Error('Use a standard public issue within the 48 KB limit.')
  const body = issue.body || ''
  return { ...ref, title: issue.title, body, digest: await digest([issue.title, body]), updated: issue.updated_at }
}

export async function discoverPrimaryIssue(repository, number, fetcher = fetch) {
  if (!REPO.test(repository) || !Number.isInteger(number) || number < 1 || number > 4294967295) {
    throw new Error('A public repository and pull request number are required.')
  }
  const pr = await github(repository, '/pulls/' + number, fetcher)
  if (pr.base?.repo?.full_name?.toLowerCase() !== repository || pr.base.repo.private || pr.number !== number ||
      !COMMIT.test(pr.head?.sha)) throw new Error('GitHub did not confirm the public candidate and head.')
  const tickets = [...new Set((pr.body || '').match(/\b[1-9][0-9]{0,9}\b/g) || [])]
    .map(Number).filter(ticket => ticket <= 4294967295 && explicitLink(pr.body || '', repository, ticket))
  if (tickets.length !== 1) throw new Error('A unique same-repository closing issue is required for an automated check.')
  return { issueURL: 'https://github.com/' + repository + '/issues/' + tickets[0],
    prURL: 'https://github.com/' + repository + '/pull/' + number, head: pr.head.sha }
}

async function previewFiles(repository, number, fetcher) {
  const seen = new Map()
  for (let page = 1; page <= 3; page++) {
    const files = await github(repository, '/pulls/' + number + '/files?per_page=30&page=' + page, fetcher)
    if (!Array.isArray(files) || files.length > 30) throw new Error('GitHub returned an invalid file page.')
    for (const file of files) seen.set(file.filename, file)
    if (files.length < 30) break
  }
  return [...seen.values()]
}

export async function prepare(issueURL, prURL, fetcher = fetch) {
  const requested = githubRef(prURL, 'pull')
  const taskRef = githubRef(issueURL, 'issues')
  if (requested.repo !== taskRef.repo || requested.number === taskRef.number) throw new Error('Issue and pull request must be distinct and belong to the same repository.')
  const [task, pr] = await Promise.all([
    importTask(taskRef.url, fetcher),
    github(requested.repo, '/pulls/' + requested.number, fetcher),
  ])
  const head = pr.head?.sha
  const base = pr.base?.sha
  if (!COMMIT.test(head) || !COMMIT.test(base) || pr.base?.repo?.full_name.toLowerCase() !== requested.repo ||
    pr.number !== requested.number) throw new Error('GitHub did not return the expected pull request and immutable commits.')
  const [files, evidence] = await Promise.all([
    previewFiles(requested.repo, requested.number, fetcher),
    github(requested.repo, '/actions/runs?per_page=5&head_sha=' + head, fetcher)
      .then(data => {
        const runs = data.workflow_runs.filter(run => run.head_sha === head && run.status === 'completed' && run.conclusion)
          .map(run => ({ id: String(run.id), name: run.name, outcome: run.conclusion, started: run.created_at }))
        return { state: runs.length ? 'observed' : 'none', runs }
      }).catch(() => ({ state: 'unavailable', runs: [] })),
  ])
  const args = [task.repo, task.number, requested.number, head, task.digest]
  return {
    task, pull: { ...requested, title: pr.title, base, head, state: pr.merged ? 'merged' : pr.state,
      author: pr.user.login, authorType: pr.user.type, created: pr.created_at, changed: pr.changed_files },
    linked: explicitLink(pr.body || '', task.repo, task.number), args, key: await digest(args), evidence,
    previewCount: files.length,
    files: files.slice(0, 18).map(file => ({ path: file.filename, blob: file.sha, patch: (file.patch || '').slice(0, 6000),
      state: file.status, additions: file.additions, deletions: file.deletions, truncated: !file.patch || file.patch.length > 6000 })),
  }
}

export function links({ repo, issue, pr, commit }) {
  if (!REPO.test(repo) || !COMMIT.test(commit)) throw new Error('Invalid evidence coordinates.')
  const root = 'https://github.com/' + repo
  return { issue: root + '/issues/' + issue, pr: root + '/pull/' + pr, commit: root + '/commit/' + commit,
    action: id => root + '/actions/runs/' + id,
    file: path => root + '/blob/' + commit + '/' + path.split('/').map(encodeURIComponent).join('/') }
}
