import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import deployment from '../verification/studionet.json' with { type: 'json' }

test('official MCP stdio client lists and calls real tools', { timeout: 75000 }, async t => {
  const state = await mkdtemp(resolve(tmpdir(), 'agenttrust-mcp-'))
  const transport = new StdioClientTransport({
    command: process.execPath, args: ['--use-env-proxy', resolve('scripts/mcp.mjs')],
    env: { ...process.env, AGENTTRUST_STATE_DIR: state, AGENTTRUST_PRIVATE_KEY: '' }, stderr: 'pipe',
  })
  const client = new Client({ name: 'agenttrust-validation', version: '1.0.0' })
  t.after(async () => { await client.close(); await rm(state, { recursive: true, force: true }) })
  await client.connect(transport)
  assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), [
    'get_acceptance_feedback', 'get_report', 'get_requirements', 'get_status', 'prepare_evidence', 'register_task', 'submit_assessment', 'submit_counter_evidence',
  ])
  const call = (name, args) => client.callTool({ name, arguments: args }, undefined, { timeout: 25000 })
  const invalid = await call('register_task', { issue_url: 'https://not-github.example/a/b/issues/1' })
  assert.equal(invalid.isError, true)
  const missing = await call('get_requirements', { task_id: 'a'.repeat(64) })
  assert.equal(missing.isError, true)
  const refused = await call('submit_assessment', { case_id: 'a'.repeat(64), confirm: false })
  assert.equal(refused.isError, true)
  if (process.env.AGENTTRUST_LIVE_TEST !== '1') return
  const r = await call('register_task', { issue_url: 'https://github.com/astral-sh/ruff/issues/18821' })
  assert.equal(r.isError, undefined, r.content[0].text)
  const task = JSON.parse(r.content[0].text)
  const req = await call('get_requirements', { task_id: task.task_id })
  assert.equal(JSON.parse(req.content[0].text).digest, task.digest)
  const p = await call('prepare_evidence', { task_id: task.task_id, pull_request_url: 'https://github.com/astral-sh/ruff/pull/31264' })
  assert.equal(p.isError, undefined, p.content[0].text)
  assert.equal(JSON.parse(p.content[0].text).candidate.head, 'a22649f0c04a0495760dbee53eb40f2150286aac')
  const candidate = deployment.receipts.find(item => item.report_id)
  if (candidate) {
    const result = await call('get_report', { report_id: candidate.report_id })
    assert.equal(JSON.parse(result.content[0].text).id, candidate.report_id)
    const feedback = await call('get_acceptance_feedback', { report_id: candidate.report_id })
    assert.equal(JSON.parse(feedback.content[0].text).approval, candidate.approval)
    const status = await call('get_status', { transaction_hash: candidate.transaction_hash })
    assert.equal(JSON.parse(status.content[0].text).success, true)
  }
})
