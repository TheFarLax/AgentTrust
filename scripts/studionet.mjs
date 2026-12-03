import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient, isSuccessful } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import { TransactionHashVariant } from 'genlayer-js/types'
import { getAddress } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

const [directory, action, label = action, ...args] = process.argv.slice(2)
assert.ok(directory && ['deploy', 'assess', 'challenge'].includes(action),
  'Usage: node --use-env-proxy scripts/studionet.mjs PRIVATE_DIR deploy|assess|challenge LABEL [JSON_ARGS]')

const root = resolve(directory)
mkdirSync(root, { recursive: true, mode: 0o700 })
const source = readFileSync(new URL('../contracts/agent_trust.py', import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const sourceSha = hash(source)
const caseArgs = args.length ? JSON.parse(args[0]) : []
const rpcURL = 'https://studio.genlayer.com/api'
const explorer = 'https://explorer-studio.genlayer.com'
const keyFile = resolve(root, label + '.private.json')
const recordFile = resolve(root, label + '.json')
const deploymentFile = resolve(root, 'deploy.json')
if (!existsSync(keyFile)) writeFileSync(keyFile, JSON.stringify({ key: generatePrivateKey() }), { mode: 0o600, flag: 'wx' })
const account = privateKeyToAccount(JSON.parse(readFileSync(keyFile)).key)
const client = createClient({ chain: studionet, account })
const deployed = action !== 'deploy' ? JSON.parse(readFileSync(deploymentFile)) : null
const state = existsSync(recordFile) ? JSON.parse(readFileSync(recordFile)) : { action, label, source_sha256: sourceSha, signer: account.address }
assert.equal(sourceSha, state.source_sha256, 'This receipt belongs to a different contract build.')
if (deployed) assert.equal(sourceSha, deployed.source_sha256)
function save() {
  const pending = recordFile + '.tmp'
  writeFileSync(pending, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 })
  renameSync(pending, recordFile)
}

let rpcId = 0
async function rpc(method, params = []) {
  const response = await fetch(rpcURL, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) })
  const data = await response.json()
  if (!response.ok || data.error) throw new Error(data.error?.message || 'RPC ' + response.status)
  return data.result
}
assert.equal(Number(BigInt(await rpc('eth_chainId'))), 61999)
if (!state.transaction_hash) {
  if (BigInt(await rpc('eth_getBalance', [account.address, 'latest'])) < 2n * 10n ** 18n) {
    await rpc('sim_fundAccount', [account.address, '0x' + (30n * 10n ** 18n).toString(16)])
  }
  const policy = await client.getCurrentFeePolicy()
  const budget = { leaderTimeunitsAllocation: 150n, validatorTimeunitsAllocation: 300n,
    executionBudgetPerRound: policy.executionBudgetFloor * 12n, totalMessageFees: 0n, rotations: [1n] }
  const { distribution, feeValue } = await client.estimateTransactionFees(budget)
  const fees = { distribution, feeValue }
  state.transaction_hash = action === 'deploy'
    ? await client.deployContract({ code: new Uint8Array(source), args: [], fees, leaderOnly: false })
    : await client.writeContract({ address: deployed.contract_address, functionName: action, args: caseArgs, fees, value: 0n, leaderOnly: false })
  state.tx_url = explorer + '/tx/' + state.transaction_hash
  save()
  console.log(label, 'SUBMITTED', state.transaction_hash)
}
const read = async (address, functionName, args = []) => {
  const value = await client.readContract({ address, functionName, args, transactionHashVariant: TransactionHashVariant.LATEST_FINAL })
  return value ? JSON.parse(value) : null
}
for (let attempt = 0; attempt < 130; attempt++) {
  let receipt
  try { receipt = await client.getTransaction({ hash: state.transaction_hash }) } catch {
    await new Promise(resolve => setTimeout(resolve, 4200))
    continue
  }
  const status = receipt.statusName || receipt.status
  if (status !== state.status) console.log(label, status, receipt.txExecutionResultName || '')
  state.status = status
  state.execution = receipt.txExecutionResultName || null
  save()
  if (status === 'FINALIZED') {
    if (!isSuccessful(receipt)) {
      const result = receipt.result
      console.error(label, 'Finalized execution failed', typeof result === 'string' ? Buffer.from(result, 'base64').toString('utf8').slice(0, 500) : '')
      process.exitCode = 1
      break
    }
    if (action === 'deploy') {
      state.contract_address = getAddress(receipt.to_address || receipt.recipient)
      state.explorer_url = explorer + '/address/' + state.contract_address
      let bytes = await client.getContractCode(state.contract_address)
      if (typeof bytes === 'string') {
        bytes = bytes.startsWith('0x') ? Buffer.from(bytes.slice(2), 'hex') : bytes.startsWith('#')
          ? Buffer.from(bytes) : Buffer.from(bytes, 'base64')
      }
      state.onchain_source_sha256 = hash(bytes)
      assert.equal(state.onchain_source_sha256, sourceSha)
      state.config = await read(state.contract_address, 'get_config')
      assert.equal(state.config.schema, 'agenttrust/1')
      console.log(label, 'VERIFIED', state.contract_address)
    } else {
      const address = deployed.contract_address
      const original = action === 'challenge' ? await read(address, 'get_report', [caseArgs[0]]) : null
      const caseKey = original?.case.key || hash(JSON.stringify(caseArgs))
      state.report = await read(address, 'get_latest', [caseKey])
      assert.ok(state.report && state.report.case.key === caseKey)
      if (original) assert.equal(state.report.previous, original.id)
      console.log(label, 'VERIFIED', state.report.id, state.report.verdict)
    }
    save()
    break
  }
  assert.ok(!['CANCELED', 'UNDETERMINED'].includes(status), label + ' ' + status)
  if (attempt === 129) throw new Error('Receipt pending. Re-run using the same private directory and label.')
  await new Promise(resolve => setTimeout(resolve, 4200))
}
