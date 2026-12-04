# Independent acceptance gate

AgentTrust retrieves the issue title and body, checks their SHA-256 pin, and walks bounded original Markdown sections. The contract also retrieves up to two same-repository issues named by closing references or explicit requirement language. Material references outside the read policy and overflow are retained as gaps. The issue timestamp is shown as activity, since it cannot identify what changed. Local MCP registrations preserve the prior captured digest and record whether a later registration differs. API evidence from before the first capture remains unknown.

GitHub's immutable commit comparison includes changed files on the first page with a documented 300-file cap. The contract reconciles that inventory with the PR's changed-file count and checks captured diff line totals before it permits acceptance. It captures up to 18 patches, 6,000 characters per patch and 24,000 in total. The browser preview can list up to 90 files across three pages and is provisional. It does not decide coverage. An incomplete patch or issue reference withholds acceptance even if every model row says MET. Supplemental verified blobs can resolve semantic questions within inspected files. They cannot prove what a truncated diff omitted.

The contract records removed test files, new skip markers, fewer assertion lines, changes to CI configuration, and added literal returns. These are review signals. A literal return may be an ordinary implementation and is advisory. Stronger test and CI changes require human review before an otherwise positive result. Public exact-head CI records are checked independently. They establish status metadata rather than test coverage or faithful execution. Coverage artifacts and equivalent hidden tests remain outside the public profile.

GenLayer's equivalence logic requires independent evidence retrieval and an independent validator audit of criterion findings. Validators can disagree. The required-status workflow defaults to withholding on an unresolved or undetermined result. Existing legacy reports remain readable and never satisfy the new gate.

## Install the optional GitHub Action

Use a public repository and pin the action reference to an audited AgentTrust commit. Set one dedicated funded Studionet secret named `AGENTTRUST_STUDIONET_KEY`. A maintainer applies the `agenttrust-review` label after reviewing the public candidate. The workflow writes `agenttrust/acceptance` to the exact PR head. In branch protection, require that commit status after a trial run with representative changes.

~~~yaml
name: Independent pull request acceptance
on:
  pull_request_target:
    types: [labeled, synchronize, reopened]
permissions:
  contents: read
  statuses: write
concurrency:
  group: agenttrust-${{ github.event.pull_request.number }}
  cancel-in-progress: true
jobs:
  acceptance:
    if: contains(github.event.pull_request.labels.*.name, 'agenttrust-review')
    runs-on: ubuntu-latest
    steps:
      - uses: TheFarLax/AgentTrust@main
        with:
          github-token: ${{ github.token }}
          studionet-key: ${{ secrets.AGENTTRUST_STUDIONET_KEY }}
~~~

The example uses `main` for initial trials. Pin an audited full SHA for protected branches. This workflow never checks out, runs, or imports the pull request. Keep the caller workflow on the trusted base branch and leave pull request scripts out of this job. A maintainer label authorizes testnet fees for subsequent heads until removed. The job fails if no unique closing issue can be discovered, if the chain cannot finalize, or if the verified report withholds acceptance. The required check applies to an exact head. Re-run or require a new head after a requirements edit or a change of trust policy, since GitHub can retain a prior status on the same SHA.

The release validates the official MCP SDK and GitHub event/gate behavior through tests and real public reads. Installing an Action and approving it in a real organization remains an adopter-controlled step. Review status outputs and fee balance in the adopting repository.

## Adoption and feedback

Start with maintainers already delegating fixes to agents in public repositories. Run the Action on an opt-in label for a few low-risk PRs before adding branch protection. Record which withheld decisions were useful, which facts were missing and whether the maintainer had to reopen the issue. A public GitHub issue link in the app collects reproducible cases using issue/PR URLs and report IDs. Use organization support channels for private context. The hosted app collects no remote visitor analytics. Adopters can use their own Actions outcomes and manual feedback to measure usefulness. No adoption or user-feedback figures are claimed.

## References

- [GitHub comparison limits and pagination](https://docs.github.com/en/rest/commits/commits#compare-two-commits)
- [Issue timeline data](https://docs.github.com/en/rest/issues/timeline)
- [GitHub required commit statuses](https://docs.github.com/en/rest/commits/statuses)
- [GitHub composite actions](https://docs.github.com/en/actions/tutorials/create-actions/create-a-composite-action)
- [GenLayer equivalence](https://docs.genlayer.com/developers/intelligent-contracts/equivalence-principle)
