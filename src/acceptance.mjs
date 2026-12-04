import { COMMIT, REPO } from './github.mjs'

export const STATUS_CONTEXT = 'agenttrust/acceptance'

export function reviewTarget(repository, event, eventName) {
  const repo = repository?.toLowerCase()
  const pr = event?.pull_request
  if (eventName !== 'pull_request_target' || !REPO.test(repo) ||
      pr?.base?.repo?.full_name?.toLowerCase() !== repo ||
      !Number.isInteger(pr?.number) || !COMMIT.test(pr?.head?.sha) ||
      !pr.labels?.some(label => label.name === 'agenttrust-review')) {
    throw new Error('A trusted pull_request_target event and maintainer-applied agenttrust-review label are required.')
  }
  return { repo, number: pr.number, head: pr.head.sha }
}

export function gate(report, { head, key }) {
  if (!report || report.case?.commit !== head || report.case.key !== key ||
      report.evidence?.coverage?.version !== 2) throw new Error('The finalized report does not cover this pinned request.')
  const blockers = report.evidence.coverage.blockers
  const unresolved = report.assessment.rows.filter(row => !['MET', 'CONTEXT'].includes(row.status))
  const clear = report.approval === 'CLEAR' && report.verdict === 'ACCEPTED' && Array.isArray(blockers) &&
    blockers.length === 0 && unresolved.length === 0
  return { clear, blockers, unresolved, id: report.id, verdict: report.verdict }
}
