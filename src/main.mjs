import './style.css'
import cases from './cases.json'
import deployed from '../verification/studionet.json' with { type: 'json' }
import { digest, links, prepare, ID } from './github.mjs'
import { ADDRESS, HASH, DEFAULT_CONTRACT as contract, EXPLORER, connect, read, sign, transaction, verifiedReport, verifiedById } from './chain.mjs'

const app = document.querySelector('#app')
const notice = document.querySelector('#notice')
const safe = value => String(value ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x])
const mono = text => '<code>' + safe(text) + '</code>'
const short = (value, size = 8) => String(value || '').slice(0, size)
const icons = { overview: '▤', registry: '◫', saved: '◇', mcp: '⌘', new: '+', link: '↗', arrow: '→', wallet: '▱', check: '✓', search: '⌕' }
const icon = name => '<span class="icon" aria-hidden="true">' + icons[name] + '</span>'
const labels = {
  ACCEPTED: 'Accepted', PARTIALLY_ACCEPTED: 'Partially accepted', REJECTED: 'Rejected',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence', REQUIRES_HUMAN_REVIEW: 'Requires human review',
  MET: 'Met', PARTIAL: 'Partial', MISSING: 'Missing', CONFLICT: 'Conflict', UNCLEAR: 'Unclear', CONTEXT: 'Context',
}
const explanations = {
  MET: 'The inspected source or documentation supports this requirement.',
  PARTIAL: 'The cited change supports part of this requirement. The remaining behavior still needs evidence.',
  MISSING: 'The inspected changes leave this requested behavior unaddressed.',
  CONFLICT: 'The cited change conflicts with the requested behavior.',
  UNCLEAR: 'The available evidence or wording is insufficient to determine coverage.',
  CONTEXT: 'This excerpt supplies context or an alternative approach.',
}
const verdictCopy = {
  ACCEPTED: 'The inspected changes support the actionable requirements in this review.',
  PARTIALLY_ACCEPTED: 'Some requirements are supported. Other requirements still have gaps or uncertainty.',
  REJECTED: 'The inspected evidence indicates an unmet or conflicting requirement.',
  INSUFFICIENT_EVIDENCE: 'The candidate link or source coverage is too limited for a definitive result.',
  REQUIRES_HUMAN_REVIEW: 'Conflicting scope, ambiguity, or uncertain coverage needs a human reviewer.',
}
const pct = value => Math.max(0, Math.min(100, value))
const date = input => {
  const parsed = new Date(input)
  return Number.isNaN(Number(parsed)) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(parsed)
}
function setting(key, fallback) {
  try { return JSON.parse(localStorage.getItem('at-' + key)) ?? fallback } catch { return fallback }
}
function store(key, value) {
  try { localStorage.setItem('at-' + key, JSON.stringify(value)) } catch { toast('Browser storage is unavailable.') }
}
const state = {
  account: '', filter: '', skip: 0, registry: null, registryError: '', page: 'overview', detail: null, pendingDraft: null,
  loading: false, error: '', tab: 'requirements', fileIndex: 0, selectedLine: '', busy: false, navEpoch: 0,
  previous: [], historyError: '', latestId: '', pending: setting('pending', null), saved: setting('saved', []),
}
const receipts = [...deployed.receipts, ...(deployed.legacy?.receipts || [])]
const txFor = id => receipts.find(item => item.report_id === id)
const explorer = () => EXPLORER + '/address/' + contract
const external = (url, text, cls = '') => '<a class="' + cls + '" href="' + safe(url) + '" target="_blank" rel="noopener noreferrer">' + safe(text) + ' ' + icon('link') + '</a>'
const status = value => '<span class="badge ' + safe(String(value).toLowerCase()) + '"><span></span>' + safe(labels[value] || value) + '</span>'
const link = (route, label, cls = '') => '<a class="' + cls + '" href="#' + route + '">' + label + '</a>'
const itemHref = key => '#assessment/' + key
const sampleHref = id => '#sample/' + id
const count = number => Number.isFinite(number) ? number.toLocaleString() : '—'
const disabled = () => state.busy ? ' disabled' : ''
const mcpConfig = JSON.stringify({ mcpServers: { agenttrust: { command: 'node', args: ['--use-env-proxy', '/absolute/path/AgentTrust/scripts/mcp.mjs'] } } }, null, 2)

function toast(message) {
  notice.textContent = message
  notice.classList.add('shown')
  window.clearTimeout(toast.timer)
  toast.timer = setTimeout(() => notice.classList.remove('shown'), 5400)
}

function navigate(path) {
  if (location.hash === '#' + path) void route()
  else location.hash = path
}

function render() {
  const active = state.page === 'sample' || state.page === 'assessment' || state.page === 'transaction' ? 'registry' : state.page
  app.innerHTML = `
    <aside class="sidebar">
      <a href="#overview" class="brand"><img src="./mark.png" alt=""><span>AgentTrust<span class="brand-sub">Acceptance workspace</span></span></a>
      <nav aria-label="Workspace">
        ${[['overview', 'Overview'], ['registry', 'Assessments'], ['saved', 'Watchlist'], ['mcp', 'MCP integration']].map(([key, title]) =>
          '<a href="#' + key + '" class="' + (active === key ? 'selected' : '') + '"' + (active === key ? ' aria-current="page"' : '') + '>' + icon(key) + safe(title) + '</a>').join('')}
      </nav>
    </aside>
    <div class="shell">
      <header class="topbar">
        <div class="crumb"><span>Workspace</span><span aria-hidden="true">/</span><b>${safe({ overview: 'Overview', registry: 'Assessments', saved: 'Watchlist', mcp: 'MCP integration', new: 'New assessment', assessment: 'Acceptance report', transaction: 'Transaction receipt', sample: 'Public case' }[state.page])}</b></div>
        <div class="top-actions"><span class="chain-tag"><i></i>Studionet</span>
          <button data-action="wallet" class="btn quiet" ${disabled()}>${icon('wallet')}${state.account ? safe(short(state.account, 6) + '…' + state.account.slice(-4)) : 'Connect wallet'}</button>
          ${link('new', icon('new') + ' Assess task', 'btn primary top-new')}</div>
      </header>
      <main id="main" tabindex="-1">${pendingBanner()}${content()}</main>
      <footer class="page-footer"><span>AgentTrust · GitHub public evidence + GenLayer</span><a href="https://github.com/TheFarLax/AgentTrust/issues/new" target="_blank" rel="noopener noreferrer">Report an acceptance gap</a>${contract ? external(explorer(), 'Contract explorer') : ''}</footer>
    </div>`
}

function pendingBanner() {
  if (!state.pending) return ''
  return `<section class="banner transaction"><div><b>${safe(state.pending.status || 'Submitted')}</b> · Studionet transaction
    ${external(EXPLORER + '/tx/' + state.pending.hash, short(state.pending.hash, 12))}</div>
    <div class="inline"><button class="btn quiet" data-action="check">Check status</button><button class="btn text" data-action="dismiss">Dismiss</button></div></section>`
}

function content() {
  if (state.loading) return '<div class="loading" role="status"><i></i> Loading public evidence…</div>'
  if (state.error) return '<div class="empty"><h1>Evidence could not be loaded</h1><p>' + safe(state.error) + '</p><button class="btn primary" data-action="reload">Try again</button></div>'
  if (state.page === 'overview') return overview()
  if (state.page === 'registry') return registry()
  if (state.page === 'saved') return saved()
  if (state.page === 'mcp') return mcp()
  if (state.page === 'new') return draft()
  if (state.page === 'sample') return draft(state.detail)
  if (state.page === 'assessment') return report()
  if (state.page === 'transaction') return receiptView()
  return ''
}

function overview() {
  const records = state.registry?.reports || []
  return `
    <section class="hero">
      <div class="hero-content"><div class="eyebrow"><i></i> SOFTWARE TASK ACCEPTANCE</div>
        <h1>Make completed<br> work accountable.</h1>
        <p>Trace GitHub requirements to the exact code and CI a pull request produced. Publish an independent acceptance record on GenLayer.</p>
        <div class="inline">${link('new', icon('new') + ' Assess a task', 'btn mint')}${link('registry', 'Explore records ' + icon('arrow'), 'btn ghost')}</div>
      </div>
      <img class="hero-art" src="./hero.webp" alt="" decoding="async">
    </section>
    <section class="proof-strip" aria-label="Verification protocol">
      <div><span class="mini-icon">§</span><span><b>Original requirement</b><small>GitHub issue text, SHA-256 pinned</small></span></div>
      <div><span class="mini-icon">⌘</span><span><b>Immutable implementation</b><small>PR head, code diff and matching CI</small></span></div>
      <div><span class="mini-icon proof">✓</span><span><b>Independent verdict</b><small>GenLayer validators and public revisions</small></span></div>
    </section>
    <section class="panel recent">
      <div class="section-head"><div><h2>Latest assessments</h2><p>Finalized acceptance records across public repositories.</p></div>${link('registry', 'View registry ' + icon('arrow'), 'btn quiet')}</div>
      ${state.registryError ? '<p class="banner">Studionet could not be reached. <button class="textbtn" data-action="refresh">Retry</button></p>' :
        state.registry ? rows(records.slice(0, 5)) : '<p class="muted table-empty" role="status">Reading finalized records…</p>'}
    </section>
    ${samples()}
  `
}

function samples() {
  return `<section class="sample-section">
    <div class="section-head"><div><h2>Public case library</h2><p>Inspect real GitHub issue and candidate PR pairs.</p></div></div>
    <div class="sample-grid">${cases.map(item => {
      const finalized = receipts.find(receipt => receipt.case_key === item.key && receipt.action === 'assess')
      const href = finalized ? itemHref(finalized.report_id) : sampleHref(item.id)
      return '<a class="sample" href="' + href + '"><span class="sample-id">' + safe(item.repo.split('/')[0]) + ' / #' + item.issue +
        '</span><b>' + safe(item.label) + '</b><small>' + safe(item.note) + '</small><span class="sample-link">' +
        (finalized ? 'Open finalized report' : 'Inspect public evidence') + ' ' + icon('arrow') + '</span></a>'
    }).join('')}</div></section>`
}

function rows(records) {
  if (!records.length) return '<div class="table-empty muted">No finalized assessments match this view.</div>'
  return `<div class="table-scroll"><table><thead><tr><th>Task</th><th>Commit</th><th>Verdict</th><th>Revision</th><th><span class="sr-only">Open</span></th></tr></thead>
    <tbody>${records.map(row => `<tr><td><a class="row-title" href="${itemHref(row.id)}">${safe(row.title)}</a><small>${safe(row.case.repo)} · Issue #${row.case.issue} → PR #${row.case.pr}</small></td>
      <td>${mono(short(row.case.commit))}</td><td>${status(row.verdict)}</td><td>${row.revision}</td>
      <td><a href="${itemHref(row.id)}" aria-label="Open report ${safe(row.title)}" class="arrow-link">${icon('arrow')}</a></td></tr>`).join('')}</tbody></table></div>`
}

function registry() {
  return `<div class="title-block"><div class="overline">GENLAYER REGISTRY</div><h1>Assessments</h1><p>Browse finalized records, open a report by ID, or look up a transaction hash.</p></div>
    <div class="split-tools"><form id="search" class="inline"><label class="sr-only" for="filter">Filter this page</label><input id="filter" name="filter" value="${safe(state.filter)}" placeholder="Filter this page by task or repository"><button class="btn quiet">Filter</button></form>
      <form id="lookup" class="inline"><label for="report-id" class="sr-only">Report ID or transaction hash</label><input id="report-id" name="reference" placeholder="Report ID or 0x transaction hash" maxlength="66" required><button class="btn quiet">Open</button></form></div>
    <section class="panel" id="registry-results">${registryResults()}</section>
    ${samples()}`
}

function registryResults() {
  const page = state.registry
  const filter = state.filter.toLowerCase().trim()
  const matches = (page?.reports || []).filter(item => !filter || (item.title + ' ' + item.case.repo + ' ' + item.case.issue + ' ' + labels[item.verdict]).toLowerCase().includes(filter))
  return `${state.registryError ? '<p class="banner">' + safe(state.registryError) + ' <button class="textbtn" data-action="refresh">Retry</button></p>' : page ? rows(matches) : '<p role="status" class="table-empty muted">Loading registry…</p>'}
      ${page ? '<div class="pager"><span>' + count(page.total) + ' finalized revisions</span><div class="inline"><button data-action="prev-page" class="btn quiet"' +
        (state.skip ? '' : ' disabled') + '>Previous</button><button data-action="next-page" class="btn quiet"' +
        (state.skip + 15 >= page.total ? ' disabled' : '') + '>Next</button></div></div>' : ''}`
}

function receiptView() {
  const record = state.detail
  const known = receipts.find(item => item.transaction_hash === record.hash)
  return '<div class="title-block"><div class="overline">STUDIONET TRANSACTION</div><h1>Transaction receipt</h1>' +
    '<p>' + safe(record.hash) + '</p></div><section class="panel form"><div class="inline">' + status(record.status) +
    '<span>' + safe(record.execution) + '</span></div><p>' + external(record.explorer, 'View consensus in explorer') + '</p>' +
    (known ? '<p>' + link('assessment/' + known.report_id, 'Open associated report ' + icon('arrow'), 'btn primary') + '</p>' : '') +
    '<div><button class="btn quiet" data-action="reload">Refresh transaction</button></div></section>'
}

function saved() {
  return `<div class="title-block"><div class="overline">PERSONAL WORKSPACE</div><h1>Watchlist</h1><p>Keep finalized reports from multiple repositories together on this browser.</p></div>
    <section class="panel">${rows(state.saved)}${!state.saved.length ? '<div class="table-empty">' + link('registry', 'Browse finalized assessments ' + icon('arrow'), 'btn quiet') + '</div>' : ''}</section>`
}

function draft(sample) {
  const item = state.pendingDraft
  const urls = sample ? links(sample) : {}
  return `<div class="title-block"><div class="overline">${sample ? 'PUBLIC CASE STUDY' : 'PUBLIC GITHUB SOURCES'}</div><h1>${safe(sample ? sample.label : 'Assess a task')}</h1>
    <p>${safe(sample ? sample.note : 'Import a public GitHub issue and the pull request that addresses it.')}</p></div>
    <form class="panel form" id="prepare">
      <label for="issue">Original GitHub issue</label><input type="url" name="issue" id="issue" placeholder="https://github.com/owner/repository/issues/123" required value="${safe(item?.task.url || urls.issue || '')}">
      <label for="pull">Candidate pull request</label><input type="url" name="pull" id="pull" placeholder="https://github.com/owner/repository/pull/456" required value="${safe(item?.pull.url || urls.pr || '')}">
      <div class="inline"><button class="btn primary"${disabled()}>${state.busy ? 'Working…' : 'Prepare evidence'} ${icon('arrow')}</button><span class="muted">Public repositories · Same repository pair</span></div>
    </form>
    ${item ? draftEvidence(item) : ''}`
}

function draftEvidence(item) {
  const urls = links({ repo: item.task.repo, issue: item.task.number, pr: item.pull.number, commit: item.pull.head })
  return `<section class="panel evidence-panel"><div class="section-head"><div><h2>${safe(item.task.title)}</h2><p>${safe(item.pull.title)} · ${safe(item.pull.state)}</p></div>
      ${status(item.linked ? 'Issue reference found' : 'No explicit issue reference')}</div>
      <div class="pipeline"><div><span>ORIGINAL ISSUE</span>${external(urls.issue, '#' + item.task.number)}</div><div><span>CANDIDATE PR</span>${external(urls.pr, '#' + item.pull.number)}</div>
      <div><span>PINNED HEAD</span>${external(urls.commit, short(item.pull.head))}</div><div><span>PUBLIC CI</span><strong>${item.evidence.runs.length} runs shown</strong></div></div>
      <details><summary>Read original issue text</summary><pre>${safe(item.task.body)}</pre></details>
      <p class="muted">Preview inventoried ${item.previewCount} of ${item.pull.changed} files. Validators check the immutable inventory during assessment.</p>
      <details><summary>Inspect changes · ${item.files.length} shown</summary>${fileRows(item.files, urls)}</details>
      ${checks(item.evidence, urls)}
      <p class="note">Submitting stores bounded public source excerpts on-chain. Validators independently fetch the pinned issue, PR and CI evidence.</p>
      <button class="btn primary" data-action="submit"${disabled()}>Review with GenLayer ${icon('arrow')}</button>
    </section>`
}

function fileRows(files, urls) {
  return files.length ? '<div class="file-list">' + files.map(file =>
    '<details><summary>' + safe(file.path) + ' <span class="diff-count">+' + Number(file.additions) + ' −' + Number(file.deletions) +
    '</span></summary>' + external(urls.file(file.path), 'Source at pinned commit') + '<pre>' + safe(file.patch || 'No textual patch exposed.') + '</pre></details>').join('') + '</div>'
    : '<p class="muted">GitHub returned no changed-file evidence.</p>'
}

function checks(ci, urls) {
  if (!ci.runs.length) return '<p class="note">' + (ci.state === 'unavailable' ? 'Public Actions metadata was unavailable during capture.' : 'No completed exact-head workflows appeared in the public query window.') + '</p>'
  return '<div class="ci-timeline">' + ci.runs.slice().sort((a, b) => String(a.started).localeCompare(String(b.started))).map(run =>
    '<div><div class="timeline-dot"></div><div><b>' + safe(run.name) + '</b><small>' + safe(date(run.started)) + '</small></div>' +
    status(run.outcome) + external(urls.action(run.id), 'Run') + '</div>').join('') + '</div>'
}

function report() {
  const data = state.detail
  const { evidence, case: record, assessment } = data
  const urls = links(record)
  const tx = txFor(data.id)
  const watched = state.saved.some(item => item.id === data.id)
  const rows = assessment.rows.filter(row => row.status !== 'CONTEXT')
  const met = rows.filter(row => row.status === 'MET').length
  return `<div class="report-head">
      ${link('registry', '← All assessments', 'back')}
      <div class="report-title"><div><div class="overline">${safe(record.repo)} / ISSUE #${record.issue} / PR #${record.pr}</div><h1>${safe(evidence.task.title)}</h1><p>${safe(evidence.pr.title)} · ${safe(evidence.pr.state)}</p></div>
        <div class="inline report-actions"><button class="btn quiet" data-action="save">${watched ? 'Remove from watchlist' : 'Save to watchlist'}</button><button class="btn primary" data-action="share">Copy report link</button></div></div>
    </div>
    <div class="pipeline report-pipeline"><div><span>ISSUE</span>${external(urls.issue, '#' + record.issue)}</div><div><span>PULL REQUEST</span>${external(urls.pr, '#' + record.pr)}</div><div><span>PINNED HEAD</span>${external(urls.commit, short(record.commit))}</div>
      <div><span>GENLAYER</span>${external(tx?.tx_url || explorer(), 'Revision ' + data.revision)}</div></div>
    <div class="report-grid"><section class="panel report-main">
      <div class="tabs" role="group" aria-label="Report views">${[['requirements', 'Requirements'], ['coverage', 'Coverage'], ['diff', 'Source diff'], ['checks', 'CI evidence'], ['history', 'History']].map(([key, title]) =>
        '<button data-action="tab" data-key="' + key + '" aria-pressed="' + (state.tab === key) + '">' + title + '</button>').join('')}</div>
      ${reportTab(data, urls)}
    </section><aside class="rail">
      <section class="panel verdict"><div class="overline">FINALIZED VERDICT</div>${status(data.verdict)}<h2>${met} of ${rows.length} anchored requirements met</h2>
        <div class="progress" role="progressbar" aria-label="Requirements met" aria-valuenow="${met}" aria-valuemin="0" aria-valuemax="${rows.length || 1}"><span style="width:${pct(met * 100 / (rows.length || 1))}%"></span></div>
        <p>${safe(verdictCopy[data.verdict])}</p></section>
      <section class="panel receipt"><h2>Evidence receipt</h2><dl><dt>Evidence commitment</dt><dd title="${safe(data.evidence_hash)}">${mono(short(data.evidence_hash, 16) + '…')}</dd><dt>Report ID</dt><dd title="${safe(data.id)}">${mono(short(data.id, 16) + '…')}</dd><dt>Public issue reference</dt><dd>${evidence.linked ? 'Found in PR' : 'No explicit reference'}</dd><dt>Source coverage</dt><dd>${evidence.complete ? 'Captured diff window complete' : 'Partial diff coverage'}</dd></dl>
      <button class="btn quiet" data-action="export">Download evidence JSON</button>
      ${external(tx?.tx_url || explorer(), tx ? 'Finalized transaction' : 'Open registry explorer', 'receipt-link')}</section></aside></div>`
}

function reportTab(data, urls) {
  const { evidence, assessment } = data
  if (state.tab === 'coverage') {
    const coverage = evidence.coverage
    if (!coverage) return '<div class="tab-body"><h2>Legacy assessment</h2><p class="note">This report predates the completeness gate. Use a new assessment for acceptance decisions.</p></div>'
    const list = values => values.map(value => '<li>' + safe(String(value).replaceAll('_', ' ')) + '</li>').join('')
    return `<div class="tab-body"><h2>Evidence coverage</h2><p class="note">${data.approval === 'CLEAR' ? 'Acceptance gate cleared for this pinned review.' : 'Acceptance withheld for this pinned review.'}</p>
      <p>${coverage.complete_patches} of ${coverage.changed} changed files have complete captured patches. ${evidence.task.sources.length} GitHub issue snapshots.</p>
      ${coverage.issue_activity_after_pr ? '<p>GitHub reports issue activity after the PR opened. Archived issue versions were unavailable.</p>' : ''}
      <h3>Blocking findings</h3><ul>${list(coverage.blockers)}</ul>
      <h3>Referenced requirements</h3><ul>${list(evidence.task.sources.map(row => '#' + row.issue + ' · ' + row.digest).concat(coverage.gaps))}</ul>
      <h3>Test and CI indicators</h3><ul>${list(coverage.signals.map(flag => flag.kind + ' · ' + flag.path))}</ul>
      <p>Public CI metadata is checked at the exact head. Runtime test coverage has not been measured.</p>
      <h3>Changed-file inventory</h3><ul>${list(coverage.manifest.map(file => file.path + (file.truncated ? ' · partial or outside the capture window' : ' · captured')))}</ul>
      ${evidence.claims?.length ? '<h3>Unverified PR claims</h3><ul>' + list(evidence.claims) + '</ul>' : ''}</div>`
  }
  if (state.tab === 'checks') return '<div class="tab-body"><h2>Exact-head workflows</h2><p class="muted">Run status comes from GitHub Actions. Passing tests cannot establish requirement coverage on their own.</p>' + checks(evidence.ci, urls) + '</div>'
  if (state.tab === 'diff') {
    const diff = evidence.files[state.fileIndex]
    return `<div class="tab-body"><h2>Captured source</h2><label class="sr-only" for="file-select">Select changed file</label>
      <select id="file-select">${evidence.files.map((file, index) => '<option value="' + index + '"' + (state.fileIndex === index ? ' selected' : '') + '>' + safe(file.path) + '</option>').join('')}</select>
      ${diff ? '<div class="source-header">' + external(urls.file(diff.path), 'Source at pinned commit') + (diff.truncated ? '<span class="muted">Partial patch</span>' : '') + '</div><pre class="codebox">' +
      (diff.patch ? diff.patch.split('\n').map((line, index) => '<span id="line-' + (index + 1) + '" class="' + (line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : 'context') +
      (state.selectedLine === String(index + 1) ? ' highlight' : '') + '"><b>' + (index + 1) + '</b>' + safe(line) + '</span>').join('') : 'No textual diff available.') + '</pre>' : '<p class="muted">No files captured.</p>'}
      ${evidence.supplements.map(blob => '<details class="blob"><summary>Verified blob · ' + safe(blob.path) + '</summary><p>' + mono(blob.sha256) + '</p><pre>' + safe(blob.text) + '</pre></details>').join('')}</div>`
  }
  if (state.tab === 'history') return history(data)
  const rowMap = new Map(assessment.rows.map(row => [row.id, row]))
  return `<div class="tab-body">
    <div class="section-head"><div><h2>Acceptance criteria</h2><p>Excerpts from the pinned issue with validator classifications.</p></div></div>
    ${evidence.task.anchors.map(anchor => {
      const row = rowMap.get(anchor.id)
      return '<article class="criterion"><div class="criterion-head"><span class="id">' + safe(anchor.id) + '</span>' + status(row.status) + '</div><h3>' +
        safe(anchor.text) + '</h3>' + (anchor.source ? '<small>GitHub issue #' + anchor.source + '</small>' : '') + '<p>' + safe(explanations[row.status]) + '</p>' + cites(row.refs, data) + '</article>'
    }).join('')}
    ${assessment.scope.length ? '<article class="criterion"><h3>Potential unrelated changes</h3>' + cites(assessment.scope, data) + '</article>' : ''}
    <p class="note">This is a bounded semantic review of public evidence. Security, runtime behavior and rollout readiness require separate checks.</p>
  </div>`
}

function cites(refs, data) {
  return refs.map(ref => {
    const evidence = data.citations[ref]
    return '<div class="citation"><button class="textbtn" data-action="citation" data-key="' + safe(ref) + '">' + safe(evidence[0]) + ' · ' + safe(ref) + ' ' + icon('arrow') +
      '</button><code>' + safe(evidence[1]) + '</code></div>'
  }).join('')
}

function history(data) {
  const used = new Set(data.evidence.supplements.map(entry => entry.blob))
  const options = data.evidence.files.filter(file => file.state !== 'removed' && !used.has(file.blob))
  const isOld = state.latestId && state.latestId !== data.id
  const mayChallenge = data.evidence.coverage?.version === 2 && !isOld && data.evidence.linked && data.revision < 4 && options.length > 0
  return `<div class="tab-body"><h2>Revision history</h2>
    <div class="revision"><b>Revision ${data.revision}</b>${status(data.verdict)}<small>${safe(data.counter_path || 'Initial assessment')}</small></div>
    ${state.previous.map(item => '<a class="revision" href="' + itemHref(item.id) + '"><b>Revision ' + item.revision + '</b>' + status(item.verdict) +
      '<small>' + safe(item.counter_path || 'Initial assessment') + '</small></a>').join('')}
    ${state.historyError ? '<p class="note">' + safe(state.historyError) + '</p>' : ''}
    ${data.previous && !state.previous.length ? '<button class="btn quiet" data-action="history">Load previous revisions</button>' : ''}
    ${isOld ? '<p class="note">' + link('assessment/' + state.latestId, 'Open the latest revision ' + icon('arrow'), 'textbtn') + '</p>' : ''}
    ${mayChallenge ? `<form id="challenge" class="challenge"><h3>Add counter-evidence</h3><p>Append a new review of an uninspected, UTF-8 changed file from the pinned head. Older reports stay available. Only the latest revision can be challenged.</p>
      <label for="candidate-path">Changed file</label><select name="path" id="candidate-path">${options.map(file => '<option value="' + safe(file.path) + '">' + safe(file.path) + '</option>').join('')}</select>
      <button class="btn primary"${disabled()}>Request reassessment</button></form>` : '<p class="note">This record has no further eligible evidence file or revision slot.</p>'}
  </div>`
}

function mcp() {
  return `<div class="title-block"><div class="overline">MODEL CONTEXT PROTOCOL</div><h1>Connect your coding workflow.</h1><p>Give an MCP client access to the public acceptance workflow through a local stdio server.</p></div>
  <div class="mcp-grid"><section class="panel form"><h2>Client configuration</h2><p>Download the source, run <code>npm ci</code>, and point your MCP client to the absolute script path.</p>
    <pre class="config">${safe(mcpConfig)}</pre><div class="inline"><button class="btn primary" data-action="copy-mcp">Copy configuration</button><a class="btn quiet" href="./MCP.md">Read MCP guide</a><a class="btn quiet" href="./agenttrust-1.1.0.tgz" download>Download MCP package</a></div></section>
    <section class="panel form"><h2>Available tools</h2><ol class="tool-list">${['register_task', 'get_requirements', 'prepare_evidence', 'submit_assessment', 'get_status', 'get_report', 'get_acceptance_feedback', 'submit_counter_evidence'].map(tool => '<li>' + mono(tool) + '</li>').join('')}</ol>
      <p>Read-only by default. Write tools require a local, dedicated Studionet key and explicit operator confirmation.</p></section></div>`
}

async function registryLoad() {
  state.registryError = ''
  const skip = state.skip
  try {
    const data = await read(contract, 'get_recent', skip, 15)
    if (state.skip === skip) state.registry = data
  } catch (error) {
    if (state.skip === skip) state.registryError = error.shortMessage || error.message || 'Registry unavailable.'
  }
  if (state.page === 'overview') render()
  if (state.page === 'registry') app.querySelector('#registry-results').innerHTML = registryResults()
}

async function route() {
  const epoch = ++state.navEpoch
  const [view, key] = location.hash.slice(1).split('/')
  const page = ['overview', 'registry', 'saved', 'new', 'mcp', 'sample', 'assessment', 'transaction'].includes(view) ? view : 'overview'
  Object.assign(state, { page, error: '', loading: false, detail: null, pendingDraft: null,
    tab: 'requirements', fileIndex: 0, selectedLine: '', previous: [], historyError: '', latestId: '' })
  if (page === 'sample') {
    state.detail = cases.find(item => item.id === key)
    if (!state.detail) state.error = 'No public case has this identifier.'
  }
  if (page === 'transaction') {
    state.loading = true
    render()
    try {
      const result = await transaction(key || '')
      if (!result.address || ![contract, deployed.legacy?.contract_address].some(address => address?.toLowerCase() === result.address.toLowerCase())) throw new Error('This transaction targets another contract.')
      if (epoch !== state.navEpoch) return
      state.detail = result
    } catch (error) {
      if (epoch !== state.navEpoch) return
      state.error = error.shortMessage || error.message
    }
    state.loading = false
  }
  if (page === 'assessment') {
    if (!ID.test(key || '')) state.error = 'Use an exact finalized report ID.'
    else {
      state.loading = true
      render()
      try {
        const data = await verifiedById(contract, key)
        if (epoch !== state.navEpoch) return
        if (!data) throw new Error('This assessment ID has no finalized report.')
        state.detail = data
      } catch (error) {
        if (epoch !== state.navEpoch) return
        state.error = error.shortMessage || error.message
      }
      state.loading = false
    }
  }
  render()
  if (page === 'sample' && state.detail) {
    const urls = links(state.detail)
    await doPrepare(urls.issue, urls.pr)
  }
  if (['overview', 'registry'].includes(page)) await registryLoad()
}

async function doPrepare(issue, pull) {
  const epoch = state.navEpoch
  state.pendingDraft = null
  const issueInput = app.querySelector('#issue')
  const pullInput = app.querySelector('#pull')
  const control = app.querySelector('#prepare button')
  if (control) { control.disabled = true; control.textContent = 'Retrieving public evidence…' }
  try {
    const item = await prepare(issue, pull)
    if (epoch !== state.navEpoch) return
    state.pendingDraft = item
    render()
  } catch (error) {
    if (epoch !== state.navEpoch) return
    toast(error.message)
    if (control) { control.disabled = false; control.textContent = 'Prepare evidence →' }
    if (issueInput) issueInput.value = issue
    if (pullInput) pullInput.value = pull
  }
}

async function check(quiet = false) {
  const pending = state.pending
  if (!pending) return
  try {
    const result = await transaction(pending.hash)
    if (state.pending?.hash !== pending.hash) return
    state.pending = { ...pending, status: result.status }
    store('pending', state.pending)
    if (result.success) {
      const record = await read(contract, 'get_latest', pending.key)
      if (record?.id) {
        state.pending = null
        store('pending', null)
        navigate('assessment/' + record.id)
        toast('Finalized assessment opened.')
        return
      }
    }
    if (['FINALIZED', 'CANCELED', 'UNDETERMINED'].includes(result.status)) {
      toast('Transaction ' + result.status.toLowerCase() + '. ' + result.execution)
    }
    render()
  } catch (error) { if (!quiet) toast(error.shortMessage || error.message || 'Transaction is pending.') }
}
setInterval(() => {
  if (state.pending && !['FINALIZED', 'CANCELED', 'UNDETERMINED'].includes(state.pending.status) && !state.busy && !document.hidden) void check(true)
}, 13000)

async function publish(method, args, key) {
  if (state.busy) return
  if (state.pending && !['FINALIZED', 'CANCELED', 'UNDETERMINED'].includes(state.pending.status)) {
    toast('Check or dismiss the current pending transaction first.')
    return
  }
  state.busy = true
  render()
  try {
    const latest = await read(contract, 'get_latest', key)
    if (method === 'assess' && latest) {
      navigate('assessment/' + latest.id)
      toast('The exact issue and commit already have a finalized record.')
      return
    }
    if (method === 'challenge' && latest?.id !== args[0]) throw new Error('A newer revision exists. Open the latest report before challenging.')
    if (!state.account) state.account = await connect()
    toast('Confirm this Studionet transaction in your wallet.')
    const hash = await sign(contract, state.account, method, args)
    state.pending = { hash, key, status: 'Submitted' }
    store('pending', state.pending)
    toast('Transaction submitted. Waiting for finality.')
  } catch (error) {
    toast(error.shortMessage || error.message || 'The wallet request failed.')
  } finally { state.busy = false; render() }
}

async function historyLoad() {
  let next = state.detail?.previous
  const previous = []
  const epoch = state.navEpoch
  try {
    const registry = state.detail.evidence.coverage ? contract : deployed.legacy?.contract_address || contract
    const latest = await read(registry, 'get_latest', state.detail.case.key)
    if (epoch === state.navEpoch) state.latestId = latest?.id || ''
    while (next && previous.length < 3) {
      const report = await verifiedById(contract, next)
      if (!report) break
      previous.push(report)
      next = report.previous
    }
    if (epoch === state.navEpoch) state.previous = previous
  } catch (error) {
    if (epoch === state.navEpoch) state.historyError = error.shortMessage || error.message
  }
  if (epoch === state.navEpoch) render()
}

app.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]')
  if (!button) return
  try {
    const { action, key } = button.dataset
    if (action === 'wallet') {
      state.account = await connect()
      render()
      toast('Wallet connected.')
    } else if (action === 'reload') await route()
    else if (action === 'refresh') await registryLoad()
    else if (action === 'prev-page' || action === 'next-page') {
      state.skip = Math.max(0, state.skip + (action === 'next-page' ? 15 : -15))
      await registryLoad()
    } else if (action === 'submit') {
      const item = state.pendingDraft
      if (item) await publish('assess', item.args, item.key)
    } else if (action === 'check') await check()
    else if (action === 'dismiss') { state.pending = null; store('pending', null); render() }
    else if (action === 'tab') {
      state.tab = key
      render()
      if (key === 'history') await historyLoad()
      app.querySelector('[data-action="tab"][data-key="' + key + '"]')?.focus()
    } else if (action === 'citation') {
      const match = /^F(\d+):(\d+)$/.exec(key)
      state.tab = 'diff'
      if (match) { state.fileIndex = Number(match[1]) - 1; state.selectedLine = match[2] }
      render()
      if (match) document.getElementById('line-' + match[2])?.scrollIntoView({ block: 'center' })
      else {
        const index = Number(/^B(\d+):/.exec(key)?.[1]) - 1
        const blob = app.querySelectorAll('.blob')[index]
        if (blob) { blob.open = true; blob.scrollIntoView({ block: 'center' }) }
      }
    } else if (action === 'history') await historyLoad()
    else if (action === 'save') {
      const d = state.detail
      if (state.saved.some(item => item.id === d.id)) state.saved = state.saved.filter(item => item.id !== d.id)
      else state.saved = [{ id: d.id, case: d.case, verdict: d.verdict, revision: d.revision, title: d.evidence.task.title }, ...state.saved].slice(0, 150)
      store('saved', state.saved); render()
    } else if (action === 'share') {
      await navigator.clipboard.writeText(location.href)
      toast('Permanent report link copied.')
    } else if (action === 'copy-mcp') {
      await navigator.clipboard.writeText(mcpConfig)
      toast('MCP configuration copied.')
    } else if (action === 'export') {
      if (await digest(state.detail.evidence) !== state.detail.evidence_hash) throw new Error('Evidence hash check failed.')
      const blob = new Blob([JSON.stringify(state.detail, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: state.detail.id + '.json' })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    }
  } catch (error) { toast(error.shortMessage || error.message || 'The request failed.') }
})

app.addEventListener('submit', async event => {
  event.preventDefault()
  const form = new FormData(event.target)
  if (event.target.id === 'prepare') await doPrepare(form.get('issue'), form.get('pull'))
  if (event.target.id === 'search') {
    state.filter = String(form.get('filter'))
    app.querySelector('#registry-results').innerHTML = registryResults()
  }
  if (event.target.id === 'lookup') {
    const key = String(form.get('reference')).trim().toLowerCase()
    if (ID.test(key)) navigate('assessment/' + key)
    else if (HASH.test(key)) navigate('transaction/' + key)
    else toast('Enter an assessment ID or a Studionet transaction hash.')
  }
  if (event.target.id === 'challenge') {
    const record = state.detail
    await publish('challenge', [record.id, form.get('path')], record.case.key)
  }
})

app.addEventListener('change', event => {
  if (event.target.id === 'file-select') {
    state.fileIndex = Number(event.target.value)
    state.selectedLine = ''
    render()
    app.querySelector('#file-select')?.focus()
  }
})
globalThis.ethereum?.on?.('accountsChanged', accounts => {
  state.account = ADDRESS.test(accounts[0] || '') ? accounts[0].toLowerCase() : ''
  render()
})
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); void route() })
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault()
  app.querySelector('main')?.focus()
})
void route()
