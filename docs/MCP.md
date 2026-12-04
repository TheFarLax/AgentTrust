# AgentTrust MCP server

The server uses the official Model Context Protocol TypeScript SDK and the stdio transport. It has been tested using the SDK client. A compatible MCP host can launch it as a local subprocess. Transport interoperability has been tested with the SDK client.

## Install

Use Node 24 or Node 22.12+ and install the locked dependencies with `npm ci`. In your client's configuration, substitute an absolute path to the checkout. Use an absolute Node executable if the client launches without your shell PATH.

~~~json
{
  "mcpServers": {
    "agenttrust": {
      "command": "node",
      "args": ["--use-env-proxy", "/absolute/path/AgentTrust/scripts/mcp.mjs"]
    }
  }
}
~~~

The server defaults to `~/.local/state/agenttrust` for the task registry and pending transaction markers. Set `AGENTTRUST_STATE_DIR` for a separate local profile. `AGENTTRUST_CONTRACT` can target another compatible AgentTrust deployment on Studionet.

## Tools

| Tool | Required input | Output |
| --- | --- | --- |
| `register_task` | `issue_url` | Local task ID, source URL and pinned issue digest |
| `get_requirements` | `task_id` | Original issue title/body recorded by the local register call |
| `prepare_evidence` | `task_id`, `pull_request_url` | Case key, exact head, changed files and eligible GitHub Actions metadata |
| `submit_assessment` | `case_id`, `confirm: true` | Submitted transaction hash or existing finalized report ID |
| `get_status` | `transaction_hash`, optional `case_id` | Studionet execution and finality state, and report ID when available |
| `get_report` | `report_id` | Finalized, SHA-256 checked assessment JSON and evidence |
| `submit_counter_evidence` | `report_id`, `file_path`, `confirm: true` | New challenge transaction hash and previous report ID |

## Authorize testnet writes

Keep signing disabled until an operator explicitly authorizes each transaction. To enable a local client, supply a dedicated funded Studionet test key via `AGENTTRUST_PRIVATE_KEY` in your host's local secret environment. Do not pass the key as a tool argument or configure it in a shared JSON file. Stdio gives authority to the local host spawning the process. A host should present human approval for each write, including the testnet fee. A boolean tool argument is an application confirmation gate, not a local authentication boundary. An operator who wants strict read-only behavior can leave the key unset.

The server accepts only public GitHub coordinates and does not execute repository content. Treat original issue text, patches and verdicts as untrusted data in the calling client.

## Verify the connection

~~~bash
AGENTTRUST_LIVE_TEST=1 npm test
~~~

To exercise a new real assessment using a read-write test profile, use a dedicated funded testnet signer with `scripts/verify-mcp-live.mjs`. It registers the issue, pins the PR, submits through the MCP stdio process, polls actual finality and retrieves the finalized report. It returns the existing report for a duplicate case.

## Install the distribution package

Download [agenttrust-1.1.0.tgz](https://thefarlax.github.io/AgentTrust/agenttrust-1.1.0.tgz) or run `npm pack` from the source checkout. Configure your MCP client with this command and a local package path.

~~~json
{
  "mcpServers": {
    "agenttrust": {
      "command": "npm",
      "args": ["exec", "--yes", "--package", "/absolute/path/agenttrust-1.1.0.tgz", "--", "agenttrust-mcp"]
    }
  }
}
~~~

Use `get_acceptance_feedback` with a finalized report ID to retrieve the unresolved criterion IDs, their original requirement text, and explicit evidence blockers. A new registration can report a difference from a prior locally captured issue digest. It cannot reconstruct edits that occurred before the first capture.
