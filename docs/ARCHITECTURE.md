# Architecture and security model

## Data flow

1. The browser and MCP use a shared, read-only GitHub adapter. It validates public URL origins and repository/path structure, pins the issue title/body and PR head, and previews public CI results. The UI and MCP are clients of the registry. They do not generate verdicts.
2. The Intelligent Contract derives a key from lowercase repository, issue number, PR number, exact head commit, and SHA-256 of the original issue title/body. Duplicate writes return the existing revision. It verifies repository and head identity and asks GitHub for an immutable base-to-head comparison. Validators independently fetch the same sources and compare the canonical evidence; the chain stores an evidence hash. EIP-1193 users and the operator of a local MCP signer can call the same write methods.
3. Deterministic extraction yields original issue excerpts with stable criterion IDs. A constrained model returns one status per excerpt and existing changed-line IDs. Each validator independently evaluates whether the proposed classifications are defensible under the rubric. Exact evidence agreement is required. Model validators assess proposed judgment using the cited source and rubric. They may accept a defensible conclusion with alternative wording or line choices. Disagreement prevents finalization.
4. Deterministic verdict aggregation produces accepted, partially accepted, rejected, insufficient evidence, or requires human review. Unknown linkage and unavailable source coverage remain uncertainty. CI status does not participate in verdict aggregation.
5. A challenge identifies an exact previously uninspected changed file from the latest linked report. GenLayer independently downloads its Git blob from GitHub and checks length, Git object digest, UTF-8, and presence of substantive new lines. It appends a new report linked to its parent. One case supports up to four permanent revisions. A third-party reviewer can search the registry or open any assessment by ID.

## Trust and integrity controls

| Risk | Safeguard and residual limit |
| --- | --- |
| Caller submits a different task or commit | Exact task digest, base repository, PR head, and immutable comparison are checked. A new baseline is a separate case. Historical issue edits before publication need corroboration. |
| Git substitution | GitHub compare uses pinned commit IDs. Challenge text must match the Git SHA-1 object and is additionally committed under SHA-256. Validator retrieval assumes availability and accuracy of the public GitHub API. |
| Prompt injection in code or issue | No remote instructions are executed. Original text is JSON-delimited data. Models receive a narrow rubric, ordered rows, valid status codes and citation references. Outputs are schema-checked and verdicts aggregated deterministically. This reduces injection risk while model judgments remain fallible. |
| Fake completion claims or manipulated tests | PR prose is used for issue linkage, without being forwarded as proof. Only matching exact-head Actions metadata is shown. The rubric requires support in the actual implementation or docs and validators check claims against cited lines. |
| Malicious URLs and prompts | The contract constructs fixed official GitHub endpoints from allowlisted coordinates. The client rejects alternate host names, credentials, redirects and cross-repo candidate pairs. UI escaping renders all repository text as text. |
| Stale revisions, replay, duplicates | Case IDs are content-bound. Challenge calls target the latest parent, reject already-inspected blobs, have bounded size and count, and append history. Public submitters cannot overwrite finalized records. |
| Upstream failures | Core fetches fail closed. CI can be marked unavailable or absent. Reads distinguish pending, finalized and undetermined transactions. Public unauthenticated GitHub rate limits apply independently to client and validator traffic. |
| Local signing | MCP is stdio and read-only unless a testnet signer is configured in the local environment. Writes require a prepared case or validated latest report, explicit confirmation, and a fee ceiling. Transaction markers allow status recovery within the operator's state folder. A shared signer should run through a single MCP process. |
| Public state | Issue anchors, captured diffs and report authors are public. Repository material may carry upstream licenses. Keep private or sensitive material out of the workflow. |

## Data boundaries

GitHub links can change or become inaccessible. The report keeps bounded excerpts, a content-addressed evidence digest, immutable commit references and CI IDs. Evidence collection considers the first 18 changed patches, up to 6,000 characters per patch and 24,000 characters total, up to five recent completed runs in the query window, and up to 12 KB for each challenge blob. Large or absent patches are marked incomplete. The contract does not execute code or download CI artifacts. Git plus SHA-256 and on-chain evidence are sufficient for this bounded design, with no IPFS uploader or external backend service to trust.

## Acceptance gate update

[Coverage, linked requirements, release modes, and the optional GitHub status integration](ACCEPTANCE-GATE.md).
