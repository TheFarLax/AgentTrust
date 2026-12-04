# AgentTrust

**Evidence-backed acceptance for software tasks.**

See the [acceptance gate and GitHub Action guide](docs/ACCEPTANCE-GATE.md) and [changelog](CHANGELOG.md).

AgentTrust binds a public GitHub issue to one pull request and its exact head commit. GenLayer validators independently retrieve GitHub evidence and evaluate whether the implementation satisfies the issue. Reviewers can inspect criterion findings, source citations, CI records, and amendments on a shareable public report.

- [Open AgentTrust](https://thefarlax.github.io/AgentTrust/)
- [Studionet contract](https://explorer-studio.genlayer.com/address/0x279AB6066beB38f03B8804d1f177E50E98272aE8)
- [Finalized receipts and source checksum](verification/studionet.json)
- [Research and provenance](docs/RESEARCH.md) · [MCP guide](docs/MCP.md) · [Architecture and security](docs/ARCHITECTURE.md) · [Real-world validation](docs/VALIDATION.md) · [Portal submission](PORTAL.md)

## Who uses it

Maintainers can review a candidate against the original issue and retain the evidence behind an acceptance decision. Teams delegating to AI coding agents can request the same record from an MCP handoff, without taking completion claims at face value. Independent reviewers can inspect the exact task and commit, diff citations, and every revision without an account.

An acceptance report concerns the requirements and evidence it actually records. Software security, regression coverage and production readiness need independent checks.

## Run the web app

Use Node.js 24 or Node.js 22.12+. A modern browser can read the public registry without a wallet.

~~~bash
npm ci
npm run dev
# Production build
npm run build
npm run preview
~~~

Open the URL printed by Vite. For a project-hosted or GitHub Pages deployment serve `dist/` with a static HTTP server. The bundled Pages workflow is manually enabled with **Settings → Pages → GitHub Actions**. The live deployment targets GenLayer Studionet.

## Review an existing task

1. Select **Assess a task** and enter public GitHub issue and PR URLs from the same repository. Open, closed and merged PRs are eligible.
2. Click **Prepare evidence** to inspect the original issue, exact commit, changed files and eligible Actions status. An explicit GitHub issue reference in the PR body is required for semantic evaluation. An unlinked pair can still record insufficient evidence.
3. To publish, connect an EIP-1193 browser wallet on Studionet (chain 61999) with test GEN. Select **Review with GenLayer** and inspect the wallet confirmation. Network finality can take several minutes.
4. Open a finalized report. Switch between requirements, captured diff, CI evidence and historical revisions. Use **Copy report link** or **Download evidence JSON**. The browser verifies the evidence hash after reading the record.
5. A challenge checks the Git object ID of a small, previously uninspected changed file and records a new revision. Prior reports remain addressable and retain their original verdict and evidence. Follow challenge status from the transaction link.

The local watchlist saves finalized report IDs across repositories in the current browser. Registry search filters the page currently loaded. A report can always be opened by exact ID.

## Test and verify

~~~bash
npm test
npm run build
npm run test:browser
python3.12 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
pytest -q tests/test_contract.py
genvm-lint check contracts/agent_trust.py

# Recheck real GitHub/MCP calls and finalized deployment evidence
AGENTTRUST_LIVE_TEST=1 npm test
AGENTTRUST_BROWSER_LIVE=1 node --use-env-proxy --test tests/browser.mjs
node --use-env-proxy scripts/verify-live.mjs
~~~

Playwright uses an installed Chromium executable. Set `CHROMIUM_PATH` if it is outside `/usr/bin/chromium`. For reproducible testnet deployment, use `scripts/studionet.mjs` with a private working directory outside the checkout. It creates a disposable key and uses Studionet's simulated funding endpoint. Never use a production wallet. To run the MCP server, follow [the installation and signing guide](docs/MCP.md).

## Limits and roadmap

The assessment uses the issue text observed on submission. GitHub edits before that point require human historical review. Large, binary, generated and proprietary changes are outside the bounded public evidence workflow. The contract examines original issue anchors and code excerpts, rather than all behavioral implications. CI is metadata, workflows may be weak, and the application never executes PR code. Model or evidence disagreements can leave a transaction undetermined with no report. Studionet availability and state retention depend on the network.

Possible next work includes issue revision attestations from maintainers, GitHub GraphQL cross-reference evidence, a scalable registry index, more source context with Merkle-backed content references, and a published multi-repository evaluation benchmark with independently annotated outcomes.
