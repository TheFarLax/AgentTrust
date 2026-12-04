# AgentTrust · GenLayer Portal submission

**Title** AgentTrust — Evidence-backed acceptance for AI coding tasks

**Category** Developer tooling and coding-agent accountability

**One-liner** Pin a public issue and exact commit, then withhold acceptance when critical source, requirements or test evidence is missing.

## Description

AgentTrust helps maintainers determine whether a coding task is ready to accept. It retrieves original GitHub task text and material linked issues, independently verifies the pinned change inventory, checks exact-head CI, and surfaces overlooked requirements, truncated source and changed test safeguards. GenLayer validators audit whether criterion findings are supported by the cited evidence. A deterministic gate can withhold acceptance even when CI is green or an agent reports success.

The public app provides shareable assessments and coverage detail. The local MCP package returns actionable gaps. The optional GitHub Action writes an exact-head commit status that maintainers can require with branch protection. No paid GitHub access is required to inspect public cases.

## Live evidence

- **Withheld despite green CI.** The real MCP TypeScript SDK PR #3081 and linked issue #3032 reached an **Insufficient Evidence** verdict. The complete requirement exceeds the bounded section capture. Validators did not turn successful checks or the visible changes into acceptance. This assessment does not allege that the merged contribution was defective. [Issue](https://github.com/modelcontextprotocol/typescript-sdk/issues/3032) · [PR](https://github.com/modelcontextprotocol/typescript-sdk/pull/3081) · [Finalized report](https://thefarlax.github.io/AgentTrust/#assessment/1a0855ebbbec7588c3963458c6e3fae28c256d60ac326bede141c520c0765ba7) · [Explorer](https://explorer-studio.genlayer.com/tx/0x03b420393d7db9c6150b21e12c94a8b0db41a4ef8c953813c979677c60a3b120)
- **Evidence-supported acceptance.** The independent validators accepted Ruff's documented hashability change. [Finalized report](https://thefarlax.github.io/AgentTrust/#assessment/a002079e20c8a0b71056b5888d172162309606ea72546605d5c6488fc0e7acf2) · [Explorer](https://explorer-studio.genlayer.com/tx/0x2eb7c9491c3c6bcb3b6f988d4d3b3228d72240aa7feb3b9e602fe43b03ef50d5)
- **Unrelated candidate control.** A deliberate real issue/PR mismatch returned **Insufficient Evidence**. [Explorer](https://explorer-studio.genlayer.com/tx/0x2bd0ad6bf9142ca9587054a7d0d1455380c68cab902bf997ef752153be2cfc28)

Open **Coverage** on a report to inspect blockers, the original task references, changed-file inventory, and unverified PR claims. The public application uses GenLayer Studionet, chain 61999. Two live outcomes do not establish general AI detection accuracy or adoption.

## Links

- [GitHub Pages](https://thefarlax.github.io/AgentTrust/) · [GitHub repository](https://github.com/TheFarLax/AgentTrust) · [Logo](https://thefarlax.github.io/AgentTrust/mark.png)
- [Studionet contract](https://explorer-studio.genlayer.com/address/0x279AB6066beB38f03B8804d1f177E50E98272aE8) · [Finalized deployment](https://explorer-studio.genlayer.com/tx/0x5af7d095ff7998a5c1678d8e60ab0b754868328f8654b624cbd84c02bd9821aa)
- [GitHub Action and adoption guide](https://github.com/TheFarLax/AgentTrust/blob/main/docs/ACCEPTANCE-GATE.md) · [MCP package](https://thefarlax.github.io/AgentTrust/agenttrust-1.1.0.tgz) · [Finalized evidence manifest](https://github.com/TheFarLax/AgentTrust/blob/main/verification/studionet.json)
