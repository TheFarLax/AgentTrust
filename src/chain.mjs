import { createClient, isSuccessful } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import { TransactionHashVariant } from 'genlayer-js/types'
import { getAddress } from 'viem'
import deployment from '../verification/studionet.json' with { type: 'json' }
import { digest, ID } from './github.mjs'

export const EXPLORER = 'https://explorer-studio.genlayer.com'
export const RPC = 'https://studio.genlayer.com/api'
export const ADDRESS = /^0x[\da-f]{40}$/i
export const HASH = /^0x[\da-f]{64}$/i
export const DEFAULT_CONTRACT = deployment.contract_address
export const MAX_FEE = 2n * 10n ** 18n
const CHAIN_ID = '0xf22f'
const readClient = createClient({ chain: studionet })

export function contractAddress(value) {
  if (!ADDRESS.test(value ?? '')) throw new Error('A valid AgentTrust Studionet contract address is required.')
  return getAddress(value)
}

export async function read(address, functionName, ...args) {
  const raw = await readClient.readContract({ address: contractAddress(address), functionName, args,
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL })
  return raw ? JSON.parse(raw) : null
}

export async function verifiedReport(address, id) {
  if (!ID.test(id)) throw new Error('Use a 64-character assessment ID.')
  const data = await read(address, 'get_report', id)
  if (!data) return null
  if (data.schema !== 'agenttrust/1' || data.id !== id ||
    await digest(data.evidence) !== data.evidence_hash) throw new Error('Report evidence failed its on-chain hash check.')
  return data
}

export async function verifiedById(address, id) {
  const report = await verifiedReport(address, id)
  if (report || !deployment.legacy?.contract_address || address === deployment.legacy.contract_address) return report
  return verifiedReport(deployment.legacy.contract_address, id)
}

export function provider() {
  if (!globalThis.ethereum?.request) throw new Error('An injected EIP-1193 wallet is required to write on Studionet.')
  return globalThis.ethereum
}

export async function connect(wallet = provider()) {
  const [account] = await wallet.request({ method: 'eth_requestAccounts' })
  if (!ADDRESS.test(account ?? '')) throw new Error('No wallet account selected.')
  return account.toLowerCase()
}

export async function switchNetwork(wallet) {
  if ((await wallet.request({ method: 'eth_chainId' })).toLowerCase() === CHAIN_ID) return
  try {
    await wallet.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_ID }] })
  } catch (error) {
    if (Number(error.code ?? error.data?.originalError?.code) !== 4902) throw error
    await wallet.request({ method: 'wallet_addEthereumChain', params: [{
      chainId: CHAIN_ID, chainName: 'GenLayer Studionet', rpcUrls: [RPC], blockExplorerUrls: [EXPLORER],
      nativeCurrency: { name: 'Test GEN', symbol: 'GEN', decimals: 18 },
    }] })
  }
  if ((await wallet.request({ method: 'eth_chainId' })).toLowerCase() !== CHAIN_ID) throw new Error('Select GenLayer Studionet in your wallet.')
}

export async function send(client, address, functionName, args, budgetCap = MAX_FEE) {
  const policy = await client.getCurrentFeePolicy()
  const transaction = { address: contractAddress(address), functionName, args, value: 0n, leaderOnly: false }
  const { distribution, feeValue } = await client.estimateTransactionFees({
    leaderTimeunitsAllocation: 150n, validatorTimeunitsAllocation: 300n,
    executionBudgetPerRound: policy.executionBudgetFloor * 12n, totalMessageFees: 0n, rotations: [1n],
  })
  if (feeValue > budgetCap) throw new Error('The Studionet execution budget exceeds the configured fee limit.')
  const hash = await client.writeContract({ ...transaction, fees: { distribution, feeValue } })
  if (!HASH.test(hash)) throw new Error('The signer did not return a valid transaction hash.')
  return hash
}

export async function sign(address, account, functionName, args, wallet = provider()) {
  await switchNetwork(wallet)
  const [selected] = await wallet.request({ method: 'eth_accounts' })
  if (selected?.toLowerCase() !== account) throw new Error('The active wallet account changed. Reconnect it.')
  return send(createClient({ chain: studionet, account, provider: wallet }), address, functionName, args)
}

export async function transaction(hash) {
  if (!HASH.test(hash)) throw new Error('Invalid transaction hash.')
  const receipt = await readClient.getTransaction({ hash })
  const status = receipt.statusName || receipt.status
  return { hash, status, execution: receipt.txExecutionResultName || '', success: status === 'FINALIZED' && isSuccessful(receipt),
    address: receipt.to_address || receipt.recipient || '', explorer: EXPLORER + '/tx/' + hash }
}
