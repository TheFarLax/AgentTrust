import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const [issueUrl, pullUrl] = process.argv.slice(2)
assert.ok(issueUrl && pullUrl, 'Provide the public issue URL and same-repository pull request URL.')
assert.ok(process.env.AGENTTRUST_PRIVATE_KEY, 'Supply a dedicated funded Studionet signer via environment.')
const client = new Client({ name: 'agenttrust-live-client', version: '1.0.0' })
const transport = new StdioClientTransport({ command: process.execPath,
  args: ['--use-env-proxy', resolve('scripts/mcp.mjs')], env: process.env, stderr: 'pipe' })

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 45000 })
  assert.notEqual(result.isError, true, result.content[0].text)
  return JSON.parse(result.content[0].text)
}

try {
  await client.connect(transport)
  const task = await call('register_task', { issue_url: issueUrl })
  const original = await call('get_requirements', { task_id: task.task_id })
  assert.equal(original.digest, task.digest)
  const evidence = await call('prepare_evidence', { task_id: task.task_id, pull_request_url: pullUrl })
  const write = await call('submit_assessment', { case_id: evidence.case_id, confirm: true })
  console.log(JSON.stringify({ task, evidence, submission: write }))
  let reportId = write.report_id
  for (let attempt = 0; !reportId && attempt < 45; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 5000))
    const status = await call('get_status', { transaction_hash: write.hash, case_id: evidence.case_id })
    console.log(JSON.stringify(status))
    if (['FINALIZED', 'CANCELED', 'UNDETERMINED'].includes(status.status)) {
      assert.ok(status.success && status.report_id, 'No successful finalized record for this submission.')
      reportId = status.report_id
    }
  }
  assert.ok(reportId, 'Finality not observed. Use the existing transaction hash to resume.')
  const report = await call('get_report', { report_id: reportId })
  assert.equal(report.case.key, evidence.case_id)
  console.log(JSON.stringify({ report_id: report.id, verdict: report.verdict, evidence_hash: report.evidence_hash }))
} finally {
  await client.close()
}
