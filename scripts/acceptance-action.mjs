import { appendFile, readFile } from 'node:fs/promises'
import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { discoverPrimaryIssue, prepare } from '../src/github.mjs'
import { DEFAULT_CONTRACT, EXPLORER, read, send, transaction, verifiedReport } from '../src/chain.mjs'
import { gate, reviewTarget, STATUS_CONTEXT } from '../src/acceptance.mjs'

const target = reviewTarget(process.env.GITHUB_REPOSITORY,
  JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8')), process.env.GITHUB_EVENT_NAME)
const website = 'https://thefarlax.github.io/AgentTrust/'
const endpoint = 'https://api.github.com/repos/' + target.repo + '/statuses/' + target.head
const token = process.env.AGENTTRUST_STATUS_TOKEN
const key = process.env.AGENTTRUST_PRIVATE_KEY
const timeout = Number(process.env.AGENTTRUST_TIMEOUT || 240)
if (!token || !Number.isInteger(timeout) || timeout < 30 || timeout > 540) throw new Error('Configure a status token and a 30–540 second timeout.')
const pendingDeadline = Date.now() + timeout * 1000
let url = website

async function status(state, message) {
  const result = await fetch(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    body: JSON.stringify({ state, context: STATUS_CONTEXT, description: message.slice(0, 130), target_url: url }) })
  if (!result.ok) throw new Error('GitHub commit status returned HTTP ' + result.status + '.')
}

function safeLog(value) {
  return String(value || '').replace(/0x[0-9a-f]{64}/gi, '[redacted]').replace(/[^\x20-\x7e]/g, ' ').slice(0, 160)
}

try {
  await status('pending', 'Checking independent issue, source and CI evidence')
  const candidate = await discoverPrimaryIssue(target.repo, target.number)
  if (candidate.head !== target.head) throw new Error('PR head changed. Start a new workflow run.')
  const draft = await prepare(candidate.issueURL, candidate.prURL)
  if (draft.pull.head !== target.head) throw new Error('PR head changed during evidence collection.')
  let current = await read(DEFAULT_CONTRACT, 'get_latest', draft.key)
  if (!current) {
    if (!/^0x[a-f0-9]{64}$/i.test(key || '')) throw new Error('Set a dedicated funded Studionet key.')
    const signer = createClient({ chain: studionet, account: privateKeyToAccount(key) })
    const hash = await send(signer, DEFAULT_CONTRACT, 'assess', draft.args)
    url = EXPLORER + '/tx/' + hash
    await status('pending', 'Assessment submitted. Waiting for Studionet finality.')
    while (Date.now() < pendingDeadline) {
      const state = await transaction(hash)
      if (state.success) {
        current = await read(DEFAULT_CONTRACT, 'get_latest', draft.key)
        if (current) break
      }
      if (['UNDETERMINED', 'CANCELED'].includes(state.status) || state.status === 'FINALIZED' && !state.success) {
        throw new Error('Studionet did not finalize a successful assessment.')
      }
      await new Promise(resolve => setTimeout(resolve, 5000))
    }
    if (!current) throw new Error('Finality timeout. Check the transaction before retrying.')
  }
  const report = await verifiedReport(DEFAULT_CONTRACT, current.id)
  const result = gate(report, { head: target.head, key: draft.key })
  url = website + '#assessment/' + result.id
  const summary = result.clear ? 'Independent acceptance gate passed' : 'Acceptance withheld: ' + result.verdict.replaceAll('_', ' ')
  if (process.env.GITHUB_STEP_SUMMARY) {
    const bullets = result.blockers.map(item => '- ' + safeLog(item))
      .concat(result.unresolved.map(row => '- ' + safeLog(row.id) + ' ' + safeLog(row.status)))
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '## AgentTrust\n\n' + summary + '\n\n[Open finalized report](' +
      url + ')\n\n' + bullets.join('\n') + '\n')
  }
  await status(result.clear ? 'success' : 'failure', summary)
  console.log(summary, url)
  if (!result.clear) process.exitCode = 1
} catch (error) {
  const message = safeLog(error.shortMessage || error.message)
  try { await status('error', 'Acceptance unavailable. ' + message) } catch { /* The job still fails closed. */ }
  console.error('AgentTrust: ' + message)
  process.exitCode = 1
}
