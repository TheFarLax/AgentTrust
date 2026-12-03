import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient, isSuccessful } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import deployment from '../verification/studionet.json' with { type: 'json' }
import { read, verifiedReport } from '../src/chain.mjs'

const client = createClient({ chain: studionet })
const deployed = deployment.contract_address
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const local = readFileSync(new URL('../contracts/agent_trust.py', import.meta.url))
let code = await client.getContractCode(deployed)
if (typeof code === 'string') {
  code = code.startsWith('0x') ? Buffer.from(code.slice(2), 'hex') : code.startsWith('#') ? Buffer.from(code) : Buffer.from(code, 'base64')
}
assert.equal(hash(code), hash(local))
assert.equal(hash(code), deployment.deployment.source_sha256)
assert.equal((await read(deployed, 'get_config')).schema, 'agenttrust/1')
for (const row of [deployment.deployment, ...deployment.receipts]) {
  const receipt = await client.getTransaction({ hash: row.transaction_hash })
  assert.equal(receipt.statusName, 'FINALIZED')
  assert.ok(isSuccessful(receipt))
  if (row.report_id) {
    const report = await verifiedReport(deployed, row.report_id)
    assert.equal(report.verdict, row.verdict)
    assert.equal(report.case.key, row.case_key)
    assert.equal(report.revision, row.revision)
  }
  console.log(row.label, 'finalized', row.transaction_hash)
}
console.log('Verified contract source', deployed, hash(code))
