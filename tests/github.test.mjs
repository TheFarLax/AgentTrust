import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { githubRef, explicitLink, importTask, prepare, digest } from '../src/github.mjs'
import { connect, switchNetwork, transaction, verifiedReport, send } from '../src/chain.mjs'

const repo = 'owner/repo'
const issue = 'https://github.com/' + repo + '/issues/4'
const pull = 'https://github.com/' + repo + '/pull/5'
const head = 'a'.repeat(40)
const base = 'b'.repeat(40)
const address = '0x' + '1'.repeat(40)

function data(url) {
  if (url.endsWith('/issues/4')) return { number: 4, title: 'Validate input 🧭', body: 'Reject malformed input.', updated_at: '2026-01-01' }
  if (url.endsWith('/pulls/5')) return { number: 5, title: 'Implement parsing', body: 'Fixes #4', base: { sha: base, repo: { full_name: repo } },
    head: { sha: head }, merged: true, user: { login: 'fixture', type: 'User' }, changed_files: 1 }
  if (url.includes('/actions/runs?')) return { workflow_runs: [
    { id: 1, head_sha: base, status: 'completed', conclusion: 'success' },
    { id: 2, head_sha: head, status: 'in_progress' },
    { id: 3, head_sha: head, status: 'completed', conclusion: 'success', name: 'Fixture CI' },
  ] }
  return [{ filename: 'parser.py', status: 'modified', patch: '+return parse(value)', sha: 'c'.repeat(40), additions: 1, deletions: 0 }]
}
const fake = async url => Response.json(data(url))

test('normalizes only public GitHub refs with bounded identifiers', () => {
  assert.deepEqual(githubRef(issue + '?plain=1#fragment', 'issues'), { repo, url: issue, number: 4 })
  for (const input of ['https://github.com.attacker.example/owner/repo/issues/4', 'https://a@github.com/owner/repo/issues/4',
    'http://github.com/owner/repo/issues/4', issue + '/123', issue.replace('/4', '/4294967296'), issue.replace('/4', '/0'),
    'https://github.com/owner/%2e%2e/issues/4']) assert.throws(() => githubRef(input, 'issues'))
})

test('matches a conservative explicit link and does not accept neighboring issue numbers', () => {
  assert.equal(explicitLink('Intro\nCloses owner/repo#4.', repo, 4), true)
  assert.equal(explicitLink('Fixes https://github.com/owner/repo/issues/4', repo, 4), true)
  for (const body of ['Fixes #42', 'Checked issue #4', 'Fixes other/repo#4', 'Fixes #4/surprise']) {
    assert.equal(explicitLink(body, repo, 4), false)
  }
})

test('prepares pinned evidence and selects completed exact-head runs', async () => {
  const result = await prepare(issue, pull, fake)
  assert.equal(result.pull.head, head)
  assert.equal(result.key, await digest(result.args))
  assert.equal(result.linked, true)
  assert.deepEqual(result.evidence.runs.map(run => run.id), ['3'])
  assert.equal(result.files[0].path, 'parser.py')
  assert.equal(result.task.digest, createHash('sha256').update(JSON.stringify(['Validate input 🧭', 'Reject malformed input.'])).digest('hex'))
})

test('rejects unsafe or cross-repository candidate before fetch', async () => {
  await assert.rejects(prepare(issue, pull.replace('/repo', '/unrelated'), () => assert.fail('unexpected fetch')), /same repository/)
})

test('CI request failure remains explicitly unavailable', async () => {
  const result = await prepare(issue, pull, async url => url.includes('/actions/') ? new Response(null, { status: 503 }) : fake(url))
  assert.deepEqual(result.evidence, { state: 'unavailable', runs: [] })
})

test('primary public API rate limit is actionable', async () => {
  await assert.rejects(importTask(issue, async () => new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })), /rate limit/)
})

test('wallet adds Studionet if needed and verifies selected chain', async () => {
  let chain = '0x1'
  const calls = []
  const wallet = { request: async ({ method, params }) => {
    calls.push(method)
    if (method === 'eth_requestAccounts') return [address]
    if (method === 'eth_chainId') return chain
    if (method === 'wallet_switchEthereumChain') throw Object.assign(new Error('Missing'), { code: 4902 })
    if (method === 'wallet_addEthereumChain') chain = params[0].chainId
  } }
  assert.equal(await connect(wallet), address)
  await switchNetwork(wallet)
  assert.equal(chain, '0xf22f')
  assert.ok(calls.includes('wallet_addEthereumChain'))
})

test('fee ceiling blocks budget before a signer request', async () => {
  const client = { getCurrentFeePolicy: async () => ({ executionBudgetFloor: 1n }),
    estimateTransactionFees: async () => ({ feeValue: 100n, distribution: {} }),
    writeContract: () => assert.fail('write exceeded user budget') }
  await assert.rejects(send(client, address, 'assess', [], 50n), /fee limit/)
  await assert.rejects(transaction('fake'), /hash/)
  await assert.rejects(verifiedReport(address, 'fake'), /assessment ID/)
})
