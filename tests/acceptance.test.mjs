import test from 'node:test'
import assert from 'node:assert/strict'
import { gate, reviewTarget } from '../src/acceptance.mjs'
import { discoverPrimaryIssue } from '../src/github.mjs'

const head = 'a'.repeat(40)
const key = 'b'.repeat(64)
const report = { id: 'c'.repeat(64), case: { commit: head, key }, verdict: 'ACCEPTED', approval: 'CLEAR',
  evidence: { coverage: { version: 2, blockers: [] } }, assessment: { rows: [{ id: 'R1', status: 'MET' }] } }

test('repository integration accepts only an opted-in immutable PR event', () => {
  const event = { pull_request: { number: 9, base: { repo: { full_name: 'owner/repo' } },
    head: { sha: head }, labels: [{ name: 'agenttrust-review' }] } }
  assert.equal(reviewTarget('Owner/Repo', event, 'pull_request_target').head, head)
  assert.throws(() => reviewTarget('Owner/Repo', event, 'pull_request'), /trusted/)
  assert.throws(() => reviewTarget('Elsewhere/Repo', event, 'pull_request_target'))
})

test('a successful model label cannot override evidence blockers or another commit', () => {
  assert.equal(gate(report, { head, key }).clear, true)
  const partial = structuredClone(report)
  partial.evidence.coverage.blockers.push('INCOMPLETE_CHANGED_SOURCE')
  assert.equal(gate(partial, { head, key }).clear, false)
  assert.throws(() => gate(report, { head: 'e'.repeat(40), key }), /pinned/)
  assert.throws(() => gate({ ...report, evidence: {} }, { head, key }), /pinned/)
})

test('action discovers the closing issue through the public PR API', async () => {
  const fixture = body => async url => {
    assert.equal(url, 'https://api.github.com/repos/owner/repo/pulls/9')
    return Response.json({ number: 9, body, head: { sha: head }, base: { repo: { full_name: 'Owner/Repo', private: false } } })
  }
  const result = await discoverPrimaryIssue('owner/repo', 9, fixture('Fixes #52\nAll tests pass.'))
  assert.equal(result.issueURL, 'https://github.com/owner/repo/issues/52')
  await assert.rejects(discoverPrimaryIssue('owner/repo', 9, fixture('All tests pass.')), /unique/)
  await assert.rejects(discoverPrimaryIssue('owner/repo', 9, fixture('Fixes #52\nCloses #53')), /unique/)
})
