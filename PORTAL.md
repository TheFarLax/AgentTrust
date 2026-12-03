# AgentTrust · GenLayer Portal submission

## Submission fields

| Field | Value |
| --- | --- |
| Contribution type | Builder → Projects → Project |
| Project name | AgentTrust |
| Title | AgentTrust — Evidence-backed acceptance for AI coding tasks |
| Category | Developer tooling and AI agent accountability |
| One-liner | Turn a public GitHub issue, a pinned PR commit, and exact-head CI into an inspectable acceptance report on GenLayer. |
| Website | [AgentTrust](https://agenttrust.speedykayak32.chatgpt.site) |
| GitHub | [TheFarLax/AgentTrust](https://github.com/TheFarLax/AgentTrust) |
| Application source commit | [`64b58ee`](https://github.com/TheFarLax/AgentTrust/commit/64b58ee17bb2de60bb4374227cf6b674714f0fd3) |
| Logo | [AgentTrust logo PNG](https://raw.githubusercontent.com/TheFarLax/AgentTrust/main/public/mark.png) |
| GenLayer network | Studionet, chain ID 61999 |
| Intelligent Contract | [`0xF6B886FD3F3f8DFC70b68cdDdd8bb13dB4DD6BF9`](https://explorer-studio.genlayer.com/address/0xF6B886FD3F3f8DFC70b68cdDdd8bb13dB4DD6BF9) |
| Deployment | [Finalized deployment transaction](https://explorer-studio.genlayer.com/tx/0x4b42bbd36be0d8cca64b6df82139fddb8687b87d3fd0a7473f90ca7a9b97934a) |
| Source | [Intelligent Contract](https://github.com/TheFarLax/AgentTrust/blob/64b58ee17bb2de60bb4374227cf6b674714f0fd3/contracts/agent_trust.py) · [Source ZIP](https://agenttrust.speedykayak32.chatgpt.site/AgentTrust.zip) · [Verification manifest](https://github.com/TheFarLax/AgentTrust/blob/64b58ee17bb2de60bb4374227cf6b674714f0fd3/verification/studionet.json) |

## Description

AI coding agents can open a pull request and report completion while task requirements remain unverified. AgentTrust lets maintainers and independent reviewers pin the original GitHub issue to an exact PR head. It captures code changes and public GitHub Actions evidence for the same commit and publishes criterion-level findings with source citations.

The GenLayer Intelligent Contract checks issue and commit identity and commits a digest of the retrieved evidence. Validators independently retrieve the public sources and assess whether the proposed findings follow from the cited changes. Green CI is recorded as evidence of the checks that ran. Requirement coverage is judged against the original issue and the inspected source. A challenge can add a verified changed-file blob, triggering reassessment while the previous report remains accessible.

The web workspace supports wallet submission, shareable reports, code and CI inspection, evidence export, and a watchlist. A local stdio MCP server supports the same workflow for compatible clients. Public GitHub data is enough to use the core product.

## Finalized evidence

| Case | Finding | On-chain evidence |
| --- | --- | --- |
| Ruff hashability documentation | Partially accepted after inspecting the pinned diff. Public exact-head CI was green. | [Report](https://agenttrust.speedykayak32.chatgpt.site/#assessment/220aa03c25904ba37c05192d79953b0296860a7f898b74cdeeddae707d3ccd9a) · [Transaction](https://explorer-studio.genlayer.com/tx/0x1768c222da3e16db02b00fd47d40772eca3f6f7a6d0ccee3a4722850984cb328) |
| Ruff counter-evidence | Accepted after validators inspected the full changed file at the same commit. Revision 1 remains accessible. | [Revised report](https://agenttrust.speedykayak32.chatgpt.site/#assessment/34e72a8b8cdf94ddb047fb30ddfe16414c8c44060a48650d395b94074d717069) · [Challenge transaction](https://explorer-studio.genlayer.com/tx/0x7bd845161931d35da6ac1c27c830e68d943cb23f113b415bb2b58872e00dd983) |
| MCP end-to-end control | The official MCP SDK client submitted an intentionally unrelated pair of real GitHub records, tracked finality and fetched the Insufficient Evidence report. | [Report](https://agenttrust.speedykayak32.chatgpt.site/#assessment/53d674ce0242758a85f62b4a5183b59d3cebe5b49b7bca6173415a38d8f5eced) · [Transaction](https://explorer-studio.genlayer.com/tx/0xe6e95810fa4ce667cff0526e70bdaba5376619c2c984bed63346f66c640ed9fc) |

## How to review

1. Open the public web app and select **Assessments**. A wallet is needed only for writes.
2. Open the Ruff revision 2 report above. Inspect **Requirements**, **Source diff**, and **CI evidence**. Open **History** to retrieve the original verdict.
3. Choose **Download evidence JSON** to inspect the recorded digest, issue references, and citations. The app verifies the digest against finalized contract state.
4. For local reproduction, clone the repo, run `npm ci` and `npm run dev`. Run `node --use-env-proxy scripts/verify-live.mjs` with Node.js 24 to recheck deployed source and finalized receipts. [MCP guide](https://github.com/TheFarLax/AgentTrust/blob/main/docs/MCP.md)

## Scope and validation

The review covers bounded public evidence for an issue and candidate from the same repo. Passing CI cannot establish completeness, runtime security, or production readiness. Two linked live attempts remained undetermined. Four application transactions finalized, and the official MCP client completed a live submit-and-read flow. The release passed 25 contract, Node/MCP, and browser automated tests. [Validation and limitations](https://agenttrust.speedykayak32.chatgpt.site/VALIDATION.md) · [Architecture](https://github.com/TheFarLax/AgentTrust/blob/main/docs/ARCHITECTURE.md)
