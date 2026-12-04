import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import deployment from '../verification/studionet.json' with { type: 'json' }

let browser, server, origin
before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } })
  origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] })
})
after(async () => { await browser?.close(); await server?.close() })

test('overview, resource navigation and mobile layout', { timeout: 25000 }, async t => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  t.after(() => page.close())
  await page.goto(origin)
  await page.getByRole('heading', { name: 'Make completed work accountable.' }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByRole('link', { name: 'MCP integration' }).click()
  await page.getByRole('heading', { name: 'Connect your coding workflow.' }).waitFor()
  assert.ok(await page.getByText('submit_counter_evidence', { exact: true }).isVisible())
  await page.getByRole('link', { name: 'Watchlist' }).click()
  await page.getByRole('heading', { name: 'Watchlist' }).waitFor()
})

test('rejects an unrelated repository and handles wallet absence', { timeout: 25000 }, async t => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.goto(origin + '/#new')
  await page.getByLabel('Original GitHub issue').fill('https://github.com/astral-sh/ruff/issues/18821')
  await page.getByLabel('Candidate pull request').fill('https://github.com/modelcontextprotocol/typescript-sdk/pull/3081')
  await page.getByRole('button', { name: 'Prepare evidence' }).click()
  await page.getByText('Issue and pull request must be distinct and belong to the same repository.').waitFor()
  await page.getByRole('button', { name: 'Connect wallet' }).click()
  await page.getByText('An injected EIP-1193 wallet is required to write on Studionet.').waitFor()
})

test('injected wallet account and real finalized evidence', { timeout: 45000 }, async t => {
  let page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  t.after(() => page.close())
  if (process.env.AGENTTRUST_BROWSER_LIVE === '1') {
    // Bridge requests through the test process when the execution environment uses an outbound proxy.
    // Responses remain real Studionet responses.
    await page.route('https://studio.genlayer.com/api**', async route => {
      const req = route.request()
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      let payload
      try {
        const response = await fetch(req.url(), { method: req.method(), body: req.postData() || undefined,
          headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(22000) })
        payload = { status: response.status, body: await response.text() }
      } catch { payload = { status: 502, body: '{}' } }
      return route.fulfill({ ...payload, headers: { ...cors, 'content-type': 'application/json' } })
    })
  }
  await page.addInitScript(() => {
    globalThis.ethereum = { request: async ({ method }) => {
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x' + '1'.repeat(40)]
      if (method === 'eth_chainId') return '0xf22f'
      throw new Error('Unexpected wallet method for this test')
    } }
  })
  await page.goto(origin)
  await page.getByRole('button', { name: 'Connect wallet' }).click()
  await page.getByRole('button', { name: '0x1111…1111' }).waitFor()
  if (process.env.AGENTTRUST_BROWSER_SCREENSHOT) await page.screenshot({ path: process.env.AGENTTRUST_BROWSER_SCREENSHOT, fullPage: true })
  if (process.env.AGENTTRUST_BROWSER_LIVE !== '1') return
  const proof = deployment.receipts.find(row => row.label === 'ruff-docs')
  assert.ok(proof?.report_id)
  await page.goto(origin + '/#assessment/' + proof.report_id)
  await page.getByRole('heading', { name: 'Acceptance criteria' }).waitFor({ timeout: 28000 })
  await page.getByRole('button', { name: 'Source diff' }).click()
  assert.ok(await page.getByRole('heading', { name: 'Captured source' }).isVisible())
  await page.getByRole('button', { name: 'CI evidence' }).click()
  assert.ok(await page.getByRole('heading', { name: 'Exact-head workflows' }).isVisible())
  await page.getByRole('button', { name: 'Save to watchlist' }).click()
  await page.getByRole('link', { name: 'Watchlist' }).click()
  assert.equal(await page.locator('table tbody tr').count(), 1)
  await page.getByRole('link', { name: 'Assessments', exact: true }).click()
  await page.getByLabel('Report ID or transaction hash').fill(proof.transaction_hash)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  try {
    await page.getByRole('heading', { name: 'Transaction receipt' }).waitFor({ timeout: 4500 })
  } catch (error) {
    throw new Error(await page.locator('main').innerText() + '\nPage: ' + page.url() + '\n' + await page.locator('#notice').innerText(), { cause: error })
  }
  assert.ok(await page.getByRole('link', { name: 'Open associated report' }).isVisible())
  await page.getByRole('link', { name: 'Open associated report' }).click()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  if (deployment.legacy) {
    await page.getByRole('button', { name: 'Coverage', exact: true }).click()
    await page.getByRole('heading', { name: 'Evidence coverage', exact: true }).waitFor()
  } else {
    await page.getByRole('link', { name: 'Open the latest revision' }).waitFor()
  }
})
