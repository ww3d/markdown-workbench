# Common — synced from ww3d/playbook

Files in this directory are mirrors of [`ww3d/playbook`](https://github.com/ww3d/playbook), synced
into every consumer by the same rules as `docs/common/` (byte-for-byte upstream, local edits
overwritten, changes go upstream — see its `README.md`).

Repo-owned tooling lives one level up in `scripts/`, which is never synced. The split is the same
one `docs/` already draws between `docs/common/` and the repo's own docs.

## What is in here

Cross-repo checks and helpers that every consumer can run, whatever its stack:

| Script | Purpose |
|---|---|
| `check-terminology.ps1` | umlauts in repo text, retired terms from `forbidden-terms.txt`, dead relative Markdown paths, backtick-quoted repository paths that exist nowhere, a leftover `templates/` onboarding banner or placeholder, workflow boilerplate in a task spec or prompt file; with `-BodyPath` also a PR body against the closing-line rule; `-Sarif` for a SARIF 2.1.0 log; reports only on the lines the checkout changes against the merge base with `-BaseRef` (default `origin/main`), `-AllLines` checks every line — see [below](#changed-lines-only) |
| `read-run-line.ps1` | `ConvertFrom-RunLine`, the one reader of a run line (`pr.md` "Test Runs"), dot-sourced by `test-pr-form.ps1` and `test-merge-ready.ps1` so the form check and the merge gate accept the same lines |
| `get-merge-stand.ps1` | `Get-MergeStand`, the one check of a merge stand (`pr.md` "Test Runs": exactly the merge of the head and the base head, built without conflict), dot-sourced by `test-pr-form.ps1` and `test-merge-ready.ps1` so the form check and the merge gate accept the same stand |
| `new-run-line.ps1` | runs the filtered run (`-Path`, needs the playbook's test script) or reads its summary (`-SummaryPath`) and prints the run line from the result; exit 1 on a red run, 2 on no result, a dirty working copy or a line the reader refuses |
| `test-question-markers.ps1` | finds every question marked for the maintainer without its number — `(question)` or an old form such as `(Frage)` — on the lines the checkout adds against the merge base with `-BaseRef`, `-AllLines` for every tracked text file, `-Repo` with `-Issue` for the body of a tracking issue; a marker in a code span or fence is a quotation; one line per finding with the sentence as the draft of the question, `-Json`, `-Waive "<reason>"` as the way past; exit 1 on a finding, 2 on a call error — the check a design round runs before it hands over; reads only |
| `get-changed-lines.ps1` | the new-side line numbers a checkout adds or changes against the merge base with a ref, per file (`-Filter` limits the files), and the paths it deletes or renames away — the one changed-lines reading `check-terminology.ps1` and `test-question-markers.ps1` share; nothing without a merge base |
| `edit-issue-body.ps1` | the one way to edit an issue body — ticks one checkbox (`-Check`), replaces one section (`-Section`/`-Content`, with `-Create` appended when the heading is missing) sets one head line (`-Field`/`-Value`) or refreshes the status section (`-Status`, with `-Create` added where missing) and leaves every other byte as it was — see [below](#editing-an-issue-body); the only script here that writes to GitHub — `set-plan-rank.ps1` writes through it |
| `get-status-block.ps1` | computes the machine section of a tracking issue (`<!-- status:begin v1 ... -->` to `<!-- status:end -->`: `Open`, `Waiting on you`, `PRs`, `Since summary`, `As of`) from the body and REST facts without AI, offline with `-Body` and `-Facts` or online with `-Repo` and `-Issue`; `-Check -Repo` (`-Issue` for one) prints `STATUS <kind> <issue>: <text>` per finding (`edited`, `stale`, `misprint`, `summary`, `missing`, `broken`), exit 1 on a finding, 2 on a read error; writes nothing - `edit-issue-body.ps1` writes what it returns (`.agents/rules/carrier.md` § "Tracking Issue") |
| `get-plan-fields.ps1` | the two forms of the plan rule (`controller-mode` § "Planung") — the cap in the description of `plan/now` (`Now: at most <N> at once`) and the `Rank: <decimal>` line in the head of a body, with `ok`, `none` or `malformed` and the reason; `-Format` writes a rank as text — the one reading `test-plan-labels.ps1` and `set-plan-rank.ps1` share |
| `test-plan-labels.ps1` | checks the plan rule of one repository over REST: tracking issues without a plan label (`unplanned`), more than one label, more open `plan/now` issues than the cap (`-NowCap` replaces the label's for one run, the source is named), a cap that cannot be read, and the rank lines (`rank-missing`, `rank-malformed`, `rank-duplicate`, `rank-on-later`) of every open issue with a plan label; prints each column in rank order, `-Json`; exit 1 on a finding, 2 on a read error; reads only — a step of the quick check in the `state-audit` skill |
| `set-plan-rank.ps1` | moves one issue inside its plan column: `-Top`, `-Bottom`, `-After <N>`, `-Before <N>` compute the shortest decimal between the neighbours (the nearest to their middle, a tie to the larger) and write the `Rank:` line through `edit-issue-body.ps1 -Field Rank`; `-WhatIf` shows the rank without writing; carries out a decision of the maintainer, never changes the column *(playbook only: not synced to the consumers, ww3d/playbook#786)* |
| `find-closable-issues.ps1` | reports which open issues can be closed — the issues a PR names, or every open issue with a checklist — see [below](#closable-issues); reads only, never closes |
| `get-checklist-items.ps1` | lists the checkboxes of an issue body, each with its line — the one checkbox reading `get-audit-worklist.ps1`, `find-closable-issues.ps1` and `edit-issue-body.ps1` share: a checkbox in a quote counts, one in a code fence does not |
| `get-rest-items.ps1` | every page of a REST endpoint as one flat item stream — one `gh api` call per page through `page=N` on the given path, until a page is shorter than its `per_page` (the query's, else GitHub's 30), never `gh api --paginate`, whose `Link` header the proxy of a web session refuses; a single object stays one call — the one REST reader the issue and PR scripts here share |
| `get-carrier-formula.ps1` | the carrier formulas of `.agents/rules/carrier.md` (`carried in`, `getragen in`, `carrier:`, `Traeger`, `#N ist der Traeger`, …) and the clause they reach — the one recognition `find-closable-issues.ps1` and `sweep-carriers.ps1` share |
| `invoke-guarded-run.ps1` | runs a command under the hard run limit of 3:00 (`-Kind gated`, limit 170 s) and ends it with every child process — a Job Object on Windows, the process group elsewhere — then names the tests that were running and exits 124; `-Kind nightly\|e2e\|integration\|full-before-build` is the way past 3:00 and always names its limit with `-LimitSec`; reads no repo file and adds no per-test hang guard (each stack's own test tool sets that, `.agents/tech/`); `-Plan` shows the command without running it — see `.agents/rules/pr.md` § "Test Runs" |
| `invoke-utf8-output.ps1` | runs a script block with native output decoded as UTF-8 and puts the console encoding back afterwards — the one decoding wrapper every script here that reads git or a child pwsh shares (gh goes through `invoke-gh.ps1`); see [below](#decoding-native-output) |
| `invoke-gh.ps1` | the one way every script calls gh (ww3d/playbook#682): returns `ExitCode`, `Output` (stdout lines) and `Error` (stderr) as separate fields, so gh's advice on stderr (the multi-line `hint:` since gh 2.105) never reaches a result; decodes stdout as UTF-8 itself (`-KeepEncoding` inside a parallel block already wrapped by `invoke-utf8-output.ps1`), `-InputBody` pipes text to stdin; `$LASTEXITCODE` stays 0; the playbook's guard test turns a direct gh call in `scripts/` red — see [below](#calling-gh) |
| `resolve-git-commits.ps1` | the commit each ref names in a working copy, `''` where it names none, in one `git cat-file --batch-check` for all refs; refs go in as UTF-8 whatever `$OutputEncoding` says — shared by `test-pure-catch-up.ps1`, `test-applied-suggestions.ps1` and `test-merge-ready.ps1` |
| `get-git-version.ps1` | the first line of `git version`, asked once per process and `PATH` — shared by `test-pure-catch-up.ps1` and `test-applied-suggestions.ps1`, which the merge gate runs in one process |
| `get-audit-settings.ps1` | the fields of `CLAUDE.md` § "Test Runs and Audit" (`Audit threshold:`, `Full run:` with its platforms, `Filtered run:`, `Build:`, `Go-live:`, `Guard classes:`), the default branch, the ref to count on, the merged-PR subject test and the playbook sync pattern — shared by `get-audit-due.ps1`, `get-audit-worklist.ps1` and `test-merge-ready.ps1` |
| `get-ledger-file.ps1` | resolves files and folders to round ledger files — shared by `test-ledger.ps1` and `get-rejected-points.ps1` |
| `get-json-schema-error.ps1` | names why a JSON text fails a schema, one line per violation with the path of the offending value — `Test-Json` itself names no field from pwsh 7.6 on; shared by `test-ledger.ps1` and the playbook's consumer-manifest check |
| `get-list-points.ps1` | splits the lines of a list file (`backlog.md`, `roadmap.md`) into its points — a list item at the left margin with its follow-up lines, code fences and the head before the first `---` left out; each point with its first and last line, the heading above it (`Block`) and whether it is struck through — the one reading `get-audit-worklist.ps1` and the list converter of the playbook (ww3d/playbook#890) share |
| `find-moved-fixes.ps1` | holds every carrier line a PR adds — to the tracking issue's body, `roadmap.md`, `backlog.md` — against the files of the PR diff; each hit is a moved fix (`.agents/rules/carrier.md` § "Carrier Requirement") — see [below](#moved-fixes); reads only |
| `get-audit-worklist.ps1` | builds the work list for the state audit (`.agents/rules/audit.md` § "State Audit") — see [below](#the-audit-work-list); `-Sarif` for a SARIF 2.1.0 log of the marker, marker-comment and remaining findings |
| `close-tracking-issue.ps1` | closes the tracking issue a merged PR names, only if `find-closable-issues.ps1` says closable — see [Weitere Skripte](#weitere-skripte) |
| `get-audit-due.ps1` | says whether a full state audit is due, with the figure of each condition — see [Weitere Skripte](#weitere-skripte) |
| `get-rejected-points.ps1` | lists the points earlier rounds rejected, from the round ledgers — see [Weitere Skripte](#weitere-skripte) |
| `changelog-fragment.schema.json`, `test-changelog-fragment.ps1` | JSON Schema of a changelog fragment `changelog/<UTC stamp>-<slug>.json` (`type`, `text` per language; optional `breaking`, `short`, `issue`, `req`, `decision`, `audience`, `package`, `rollback`) and the check of file name and content against it; one line `<file>: <reason>` per finding, exit 1; no folder is no finding — held by `test-pr-form.ps1` (point `changelog`) |
| `ledger.schema.json`, `test-ledger.ps1` | JSON Schema of a round ledger line and the line-by-line check against it — see [Weitere Skripte](#weitere-skripte) |
| `test-merge-ready.ps1` | merge gate: test run lines of the PR body against the merge head, a run per platform of the full run field, a review verdict, plus the check `pr-form` (`test-pr-form.ps1` at the merge head; `-FormWaive "<reason>"` hands a waiver on; `-BeforeReview` runs every check but the verdict) — see [Weitere Skripte](#weitere-skripte) |
| `test-pr-form.ps1` | form and size of a PR before its review: comment lines over 120 characters in code files, the body (the five headings, the anchor line, a closing keyword with a number only on its own line, no diff quantities, link-only lists, `check-terminology.ps1 -BodyPath`), the run line under "How tested" naming the head, a claimed task spec (frontmatter, gapless `REQ` numbers, ticks or `not delivered:`, a `Review-Mode:` value that is a block of `review-modes.md`), the wave evidence the `Review-Mode` asks for in the body (`hard` the wave report, `soft` nothing, every other value and no declared mode the counter-wave), the anchor issue being open, `find-moved-fixes.ps1`, and size (over 1,000 changed lines or 40 files without `Size exception: <reason>` under `## Design` of the anchor issue; tests, `linguist-generated` files at the base and pure renames left out); `-Waive "<reason>"` with `Form check waived: <reason>` there turns it green; one line per finding, exit 1 on a finding, 2 when an input cannot be read; online it fetches a PR base or head the clone lacks — run by `dev-task` before the step to ready and by `pr-poll-review` on entry, held again by `test-merge-ready.ps1` |
| `test-pure-catch-up.ps1` | proves that between a reviewed commit and the head only the base branch was taken in — the PR diff's patch-id (`git patch-id --verbatim`, standard context, review ledger files left out) unchanged against its merge base, every new merge commit the conflict-free `git merge-tree --write-tree` of its parents, and the head's tree that of the reviewed change replayed onto the new base (`merge-tree --merge-base`); a conflict only in the root `VERSION` file or in `CHANGELOG.md` files at any depth passes when the head keeps both sides (`VERSION` = main's raised by the PR's level, each changelog's change against main the reviewed one), listed in `ResolvedConflicts`, and one in a `linguist-generated` file (left out of the checks, listed in `GeneratedConflicts`, proven by its generator's check at the head); for a merge and a rebase; git 2.40 or later; exit 1 when not pure — used by `test-merge-ready.ps1` and `pr-poll-review` |
| `test-applied-suggestions.ps1` | proves that between a review verdict and the head only `suggestion` blocks of the review carrying it came, each applied verbatim or left out, mixed with a pure catch-up and review ledger files — per suggestion on its range at the verdict commit (`original_commit_id`, `original_start_line..original_line`, right side, one block, no other code fence or HTML in the comment), the verdict commit plus the applied ones built as local objects, then `test-pure-catch-up.ps1` from there; reviews and review comments online over REST or offline from `-CommentsPath`; git 2.40 or later; exit 1 when not proven — used by `test-merge-ready.ps1` and `pr-poll-review` |
| `measure-review-comment.ps1` | counts the Conventional Comments on a PR — how many block, how many carry `(pre-existing)`, how many rounds (`Rounds`, every submitted review with text) and cycles (`Cycles`, a review plus its fix: the rounds with a `(blocking)` point, at least 1 once any review was submitted, one without text included) *(playbook only: not synced to the consumers, ww3d/playbook#786)* |
| `check-claudemd-remains.ps1` | proves that a sentence leaving a consumer's `CLAUDE.md` stands word for word in a local rule file `.agents/rules/local/<name>.md`, or has a row in `docs/remains/*.jsonl` saying why it is gone — see [below](#claudemd-remains) *(playbook only: not synced to the consumers, ww3d/playbook#786)* |
| `check-root.ps1`, `root-layout.json` | holds the tracked top level (`git ls-tree HEAD`) against the root list of `.agents/rules/code.md` § "Folder Conventions" — a common part plus one part per stack, the stacks from `-Stack`, else from `.agents/manifest.json` — and the repo's own deviations in `.agents/config/root-layout.json` (`{path, reason, carrier}`, carrier `owner/repo#N`, `#N` or `permanent`), both ways; findings `missing-required`, `not-allowed`, `list-entry-incomplete`, `list-entry-stale`, case-sensitive, `-Json`, exit 1 on a finding *(playbook only: not synced to the consumers, ww3d/playbook#786)* |
| `markdown-sentences.ps1` | the sentence functions of the remains check (`Split-MarkdownSentence`, `Test-SentenceInText`, `ConvertTo-NormalizedText`, `Get-MarkdownBody`), dot-sourced by `check-claudemd-remains.ps1` and by the playbook's own module — the one definition of both *(playbook only: not synced to the consumers, ww3d/playbook#786)* |
| `sweep-carriers.ps1` | finds closed tracking issues with an open checkbox and open issues referencing a carrier that has since closed — a number in an open checkbox line counts only with a carrier formula before or after it (`get-carrier-formula.ps1`), a mere mention ("Uebernommen aus #185") does not; reads issues over REST (`gh api`), `-Since` filters by `closed_at`; exit 1 on a finding and when a source is unavailable |

`forbidden-terms.txt` sits next to the script rather than inside it: the list changes far more
often than the check, and a consumer reading it should not have to read PowerShell.

`.agents/config/terminology.yml`, read from the repository `check-terminology.ps1` scans (not
from this directory), carries a consumer's own overrides — never synced (only named paths under
`.agents/` are managed). It is the script's settings file, no rule, so it does not stand in
`.agents/rules/local/`. Three top-level keys, each a list of plain strings, `#` comments and blank
lines ignored, no nesting:

```yaml
exempt_paths:
  - docs/handoffs/*
allowed_terms:
  - Grundsaetze
snapshot_paths:
  - docs/measurements/*
```

`exempt_paths` are repo-relative glob patterns excluded from the umlaut check only — for a
byte-identical mirror or a dated snapshot that keeps native umlauts on purpose, documented in that
consumer's own `CLAUDE.md` § "Project-Specific Overrides". `allowed_terms` are
whole words that stay allowed wherever they appear. `snapshot_paths` are repo-relative glob patterns
for a consumer's own dated snapshots, files that are never edited and cite the tree as it stood:
for the two path checks below they count as `docs/audit/` does, and stay subject to the umlaut and
retired-term checks. The check resolves a snapshot's paths against the tree of the commit that added
the file, followed back through its renames (one `git log` and one `git cat-file --batch-check` for
all snapshots); without a git checkout and in a shallow clone the snapshots are exempt instead, with
a warning.

The two path checks — dead relative links and quoted repository paths — leave out what is no
claim about the tree: fenced code blocks (an example, such as a PowerShell `[Type]::Member(...)`
line), `templates/`, and in a consumer the mirrored files; the dated snapshots `docs/audit/`,
`docs/handoffs/` and `snapshot_paths` are checked against the tree that added them. A consumer is a
tree with the sync manifest `manifest.json` in `.agents/`; there the files the sync manages
(`AGENTS.md`, `docs/common/`, `.agents/tech/` without the consumer's wrappers in
`.agents/tech/local/`, `scripts/common/`, the managed `.agents/` and `.claude/` files) describe a general consumer tree the consumer may not change, and
the playbook checks their paths itself against a simulated consumer tree. A consumer's own skill
folder under `.claude/skills/` counts as mirrored too, since the script cannot tell it from a
shipped one. Umlauts and retired terms are checked everywhere.

## CLAUDE.md remains

*(Playbook only: `check-claudemd-remains.ps1` and `markdown-sentences.ps1` are not synced to the consumers since ww3d/playbook#786; the section describes what the playbook runs on its own tree.)*

`check-claudemd-remains.ps1` is the consumer-side twin of the playbook's remains check, which only
reads the files the playbook mirrors. It compares the `CLAUDE.md` at the merge base of `-BaseRef`
(default `origin/main`) and `-Head` with the head, sentence by sentence (frontmatter dropped, a
re-wrapped paragraph and a bullet that became a paragraph are unchanged, no case folding). Every
sentence the head no longer holds needs a row in `docs/remains/*.jsonl` (`-TablePath`), one JSON
object per line:

| Field | Meaning |
|---|---|
| `old` | the source file, `CLAUDE.md` (`-Source` names another) |
| `sentence` | the sentence as it stood at the base |
| `new` | for `moved` a local rule file `.agents/rules/local/<name>.md` (not `README.md`, no subfolder), with frontmatter `trigger` equal to its name and a `read-before`; for `dropped` and `evidence` any place |
| `kind` | `moved` (proved: the sentence stands verbatim in `new` at the head), `dropped` (the rule is gone) or `evidence` (a provenance story moved to a record); a reworded sentence has no kind, since a script cannot prove it |
| `with` | required for `dropped` and `evidence`: the reason, or where the story went |
| `checked` | `script:<name>`, `gate:<name>`, `hook:<name>` or `-` |

Findings: `missing-row`, `bad-table-line`, `bad-row`, `new-missing` (the `moved` target does not
exist at the head), `not-a-rule` (it exists but is read as no local rule), `not-moved` (it is a
local rule, but the sentence is not in it word for word); exit 1 on any.
`-Emit` prints a skeleton row for every sentence without one.

```powershell
./scripts/common/check-claudemd-remains.ps1
./scripts/common/check-claudemd-remains.ps1 -Emit >> docs/remains/claudemd.jsonl
```

## The audit work list

`get-audit-worklist.ps1` emits one entry per point with `Source`, `Path`, `Line`, `Text`, `Note`,
`Carrier`, `Hash` and `Reference`; the last three are empty where they do not apply. Issues are
read over the REST API only (`gh api`), never GraphQL (why: `.agents/rules/pr.md` § "Forge Tooling");
the repository comes from `-Repo` or from the checkout's git remote.

| `Source` | One entry per |
|---|---|
| `marker` | applied status marker in Markdown — several on one line are several entries. A marker is a quotation, not an entry, inside a code block, inside a longer inline code span, in a file that defines the grammar, or as one link of an enumeration: a chain of markers joined by nothing but separators (whitespace, `,` `;` `/`, emphasis, `oder` / `und` / `bzw.` / `or` / `and`) that holds more than one distinct marker — another word, or the same word with another reference. `[met], [met]` stays two statements. The markers are `[met]`, `[partial]`, `[planned]` and `[unverified]` |
| `marker-comment` | `TODO` / `HACK` / `FIXME`, colon or not, with the form of its carrier reference — not in `get-audit-worklist.ps1` itself, which defines the grammar, and in a `*.md` file not inside a code block or a longer inline code span, which `marker` leaves out the same way (`quoted in code` in `source-report`); in any other file a comment is no code block |
| `tracking-issue` | open checklist line (as `get-checklist-items.ps1` reads it) or open Sub-Issue of an open tracking issue |
| `remaining` | `missing:` (lowercase) in prose outside code blocks, decision logs and the files that define the grammar: `Text` runs to the next marker — on the same line or a later one —, `present:`, the end of the paragraph or list item, or in a table row the end of its cell; a full stop does not end it; `Note` is the nearest heading above, `Hash` that of the `partial` statement it belongs to. When the nearest marker within reach before it carries another word, `Note` is `missing: without partial` and `Hash` is its own segment's |
| `backlog` | open point of `backlog.md` under `docs/`: a list item at the left margin with its continuation lines, below the rule head of the file (everything up to the first line holding only `---`, whose bullets are rules, not points; a file without such a line has no head); struck-through points are left out, also where the `~~` follows a bold ID label (`* **MK-12** — ~~text~~`). `Note` is `aged: N PRs merged since (threshold T)` once more than T PRs were merged into the default branch since the oldest commit (`git blame`) of the point's lines — an addendum or a typo fix in one line does not make an aged point young, only a rewrite of every line does — T is 30 or the `Audit threshold: <N>` line of `CLAUDE.md`, PRs counted as `get-audit-due.ps1` counts them (squash commits with `(#n)` and `Merge pull request #n` commits on `--first-parent`, playbook sync PRs left out) — or `aged: D days old (limit 30)` once that commit is more than 30 days old, whichever limit fell first; `ages: N PRs, D days` below both (`ages: D days (PRs unknown)` where the PR count is not computable); `ages: age unknown (no git history)` without one, `ages: age unknown (shallow history)` where a line's commit sits at the cut of a shallow clone — or `exempt: roadmap place` / `exempt: named trigger` for a point carrying `*(Queued … roadmap.md …)*` or `**Trigger:**`, which does not age; `Hash` over the point's text |
| `uncovered-carriers` | open tracking issue, and open point of one, that no marker reference names; `roadmap.md` / `backlog.md` lines are not listed one by one, since a reference names the file, not a line. Not computed under `-SkipIssue` |
| `source-report` | source: raw hits, discarded hits and why — `marker` and `marker-comment` end the run with exit 1 when they discard every raw hit, `remaining` and `tracking-issue` do not; `carrier` counts the markers with a reference and each `Carrier` value, `uncovered-carriers` how long that list is |

**A file declares its own quotations.** A comment line of its own — `<!-- audit-worklist: quoted … -->`
in Markdown, `# audit-worklist: quoted …` or `// audit-worklist: quoted …` elsewhere — makes every
`marker`, `remaining` and `marker-comment` hit below it a quotation, counted in `source-report` as
`declared quoted`. It holds to the end of the file or to a line `audit-worklist: end` in the same
form. The state-audit skill writes it under the title of every report; fixtures and test files
carry it for their test data. Inside a Markdown code block, or anywhere but at the start of its own
line, the words declare nothing.

**`Carrier`** — one value per `marker` entry, from the optional reference in the brackets
(`.agents/rules/audit.md` § "Status Markers"):

| Value | Meaning |
|---|---|
| `covered` | `[… roadmap]` / `[… backlog]`: the file stands under `docs/`. `[… #N]`: the issue is open **and** a carrier — label `tracking` (`-Label`), a checkbox in its body, or an open Sub-Issue of an open tracking issue. A reference qualified with this repository counts as `#N`. `[… owner/repo#N]`: the foreign issue is open; its repo decides its own carrier form |
| `not-a-carrier` | `[… #N]` is open but no carrier: no label, no checkbox, or a pull request |
| `carrier-closed` | the issue is closed, carrier or not |
| `target-missing` | the file is missing, or no issue has that number |
| `unverifiable` | no reference — or an issue reference while issues were not read (`-SkipIssue`, `gh` unavailable, the lookup failed with anything but 404). A hint for the audit, not an error |

Whether a `roadmap.md` / `backlog.md` line really carries the point stays audit work.

**`Reference`** — on a `marker` entry, the carrier reference inside that marker's own brackets, as
written (`#N`, `owner/repo#N`, `roadmap`, `backlog`), empty without one. `Text` is the whole line
and may name other numbers; the reference is what the marker points at.

**`Hash`** — the first eight hex characters of SHA-256 over the statement segment: from the previous
marker on the line (or its start) to the next one (or its end), with the marker, its reference and
the emphasis around it and around its neighbours removed and whitespace collapsed. Every marker on a
line gets its own. A changed hash at the next audit means a changed statement. A marker alone on its
line has no segment of its own: it takes the nearest preceding non-empty line of the same paragraph,
or the literal `none` when a blank line or the file start comes first.

**`undetermined`** — a `partial` marker with no `missing:` after it, up to the next marker or the end of
its paragraph or list item, carries the `Note` `partial (undetermined)`. A hint, no error exit.

## Closable issues

`find-closable-issues.ps1` runs the two checks `controller-mode` § "Schliessen des Tracking Issues"
asks for before an issue is closed, and hands the list to whoever closes. It never closes, comments
or edits.

| Mode | Issues checked | Used by |
|---|---|---|
| `-Pr <n>` | every `#N`, `owner/repo#N` and issue or pull request URL in the PR body, not in its commit messages; this repository's counts as `#N`, another one's is reported as `foreign-reference` and not checked; an anchor (`#1-overview`), an HTML entity (`&#39;`) or a file fragment (`docs/x.md#12`) is no reference; a pull request or a missing number is reported as `skipped`; a closed issue is still searched for carrier formulas | `close-tracking-issue.ps1`, run by whoever merges |
| without `-Pr` | every open issue with at least one checkbox or Sub-Issue | `state-audit`, step 3 |

Each issue gets exactly one `Result`:

| `Result` | Meaning |
|---|---|
| `no-reference` | an open issue with neither a checkbox nor a Sub-Issue and without the label `tracking` — reported only, only under `-Pr`; an open `tracking` issue without either goes on to the carrier check and can be `closable` |
| `open-boxes` | `Count` unticked checkboxes plus open Sub-Issues; checkboxes as `get-checklist-items.ps1` reads them |
| `still-carried-by` | `Location` lists `path:line` in the committed tree (`HEAD`) of the whole repository where a carrier formula names the issue in the same clause, on one line or across one line break: `carried in`, `point in`, `getragen in`, `carrier:`, `Traeger` before the number, `#N ist der (gueltige) Traeger` / `#N is the carrier` after it; a quotation without a formula does not count. Also for a closed issue under `-Pr`, whose boxes are not counted. Not searched: `docs/audit/`, `docs/decisions/`, `docs/handoffs/`, `docs/tasks/`, and `.agents/rules/carrier.md` |
| `closed-clean` | only under `-Pr`: the issue is closed and no carrier formula names it any more — the search ran, where a `skipped` entry says it did not; `Count` is the number of unticked checkboxes left in its body (closed too early) |
| `claimed-by-open-pr` | no open point and no carrier formula, but another pull request, still open, names the issue with a closing keyword (`close`, `fix`, `resolve` in any form of GitHub): its merge closes it, so it is not `closable` now and the PR under `-Pr` did not deliver its last point; `Location` is that PR, `#N`. The PR under `-Pr` is left out of the search; the open PRs are read once, only when an issue would otherwise be `closable` |
| `closable` | none of the above; `Note` carries the closing comment in German — the PR that delivered the last point (under `-Pr` that PR, otherwise the newest commit naming the issue), both checks, date and commit |

A `rehang-first` entry stands before a `closable` issue for each applied status marker whose own
reference names it (`[planned #N]`, its `Reference`, not a mention elsewhere on the line) or
`TODO` / `HACK` / `FIXME` that names it — taken from `get-audit-worklist.ps1 -SkipIssue`, so this
script needs its sibling in the same directory. When `gh`, the repository search or the marker check
is unavailable, the run says `SOURCE UNAVAILABLE` and exits 1; otherwise it exits 0.

## Moved fixes

`find-moved-fixes.ps1 -Pr <n>` reads the PR and its files over REST and collects the
carrier lines the PR adds: lines its diff adds to `roadmap.md` / `backlog.md` under `docs/`, and
lines new in the body of each tracking issue the PR body names (label `tracking`, or `-TrackingIssue`)
after the PR opened (its `created_at` timestamp). That
body history comes from the issue's edits, which GitHub serves over GraphQL only; where GraphQL is
blocked the issue is reported `unavailable`. Lines are grouped into points (list item or paragraph);
in an issue body only a point in the open-point form counts — an unticked box `- [ ]` or one of the three
fixed forms below —, so the `> [!NOTE]` glance block, decision lines and prose are never carrier lines;
a struck-through point or a ticked checkbox is delivered and left out. The exceptions in an
issue body: the lines under its `## Hand-back` and `## Order` headings, up to the next level-1 or
level-2 heading, are never new carrier lines — `## Hand-back` holds a steering session's state, no
carrier, and is replaced at every cut, `## Order` the order's own wording, which defers nothing; a
heading inside a code fence neither opens nor ends it, and every other section, Open points
included, counts as before.

A point hits when a new line of it names a file the PR adds or changes — by its path, or by a
trailing part of it that no other tracked file ends with (`git ls-files` under `-Path`; without git
only the full path counts). A point that names its file in no such form — by a class or function
name, or in prose — is not found; the reviewer's table "Verschobenes" stays the net for it.

| `Result` | Meaning |
|---|---|
| `moved-fix` | an `issue: (blocking)`, no judgement involved |
| `no-known-fix` | the point carries `**No known fix:**` and its reason — not blocking by itself, the reviewer checks the reason |
| `foreign-repo-only` | the point carries `**Foreign repo only:** <owner/repo#N>`, naming a repo other than the one under check — not blocking by itself, the reviewer checks that the fix lies only there and the line links that repo's issue |
| `own-pr` | the point carries `**Own PR:** <owner/repo#N>` — buildable work waiting for its own PR, commissioned in that open PR or tracking issue; not blocking by itself, the reviewer checks that the target exists and is open |
| `source-report` | per carrier: new lines, points, hits |
| `unavailable` | the source could not be read — `SOURCE UNAVAILABLE`, never an empty result |

A tracking-issue hit also carries `Origin`: the edit that wrote its new lines (`edited <time> by
<login>`), or the opening of an issue created after the PR opened. The body keeps no author per line, so
a point a parallel PR of the same design added shows up as well; `Origin` tells the two apart.

The foreign-repo form without an `owner/repo`, or naming the repository under check, stays a
`moved-fix`. Exit 1 on any `moved-fix` and on any `unavailable`, otherwise 0.

## Editing an issue body

Read through PowerShell as a native command's output, an issue body arrives as an array of lines; a
`[string]` parameter, a `-replace` or an interpolation joins it with spaces, and uploaded again the
body is one line — no checkbox renders, every checklist reader sees nothing open.
`edit-issue-body.ps1` is the path around that:

- reads the body as one string from the REST answer (`gh api repos/{owner}/{repo}/issues/{n}`);
- changes one place: `-Check <words>` ticks the one unticked checkbox containing them (ticked before
  is `unchanged`, exit 0), `-Section <heading> -Content <lines>` replaces what stands under one
  heading outside a code fence, up to the next heading of its level, keeping the blank lines around
  it; a line array is joined with line breaks; with `-Create`, a missing heading is appended at the
  body's end (blank line, `## <heading>`, blank line, content) and an existing one is replaced as
  without it — two or more headings still abort; `-Field <name> -Value <text>` sets the one line
  `<name>: <text>` in the head of the body (before its first level-2 heading, outside a code fence),
  inserted as a paragraph of its own before that heading when absent; two such lines abort;
- refuses before writing when the text around that place would change or the line count moves by
  anything but the lines added minus the lines removed, and when the body was edited since it was
  read;
- recomputes the status section (`get-status-block.ps1`) in the same write when the body has one, whatever the mode;
  outside the place and the section every byte stays, and the line count may move by the section's own delta only;
  `-Status` refreshes the section alone and writes nothing where only `As of` would change, `-Status -Create` adds it
  (`-Hand` the alert above it); a broken marker pair is a warning and leaves the section alone, `-Status` throws;
- refuses a body over 262,144 bytes of UTF-8 before the write, naming size and largest sections, and warns
  from 200,000 bytes on: over the limit GitHub answers success and stores nothing (ww3d/playbook#787);
- writes the body as a JSON file (`gh api --method PATCH --input`), reads the issue again and compares that with
  what it sent, exit 1 on a mismatch; the original is written back only while the stored body is still ours: one
  edited again since stays, nothing is written back.

Line endings stay per line. The footer the server sets under an agent's body is no mismatch.
`-WhatIf` shows the change without writing.

## Weitere Skripte

Alle sieben sind eigenstaendig (kein Modul-Import), brauchen nur pwsh 7.6 und, wo sie das Forge
lesen, `gh`. Jedes Skript hat Hilfe: `Get-Help ./scripts/common/<name>.ps1 -Full`.

### Ist ein voller Audit faellig? (`get-audit-due.ps1`)

Rechnet die zwei Bedingungen aus `.agents/rules/audit.md` § "State Audit" (Abschnitt "Full Audit")
und zeigt je Bedingung die Ist-Zahl: (a) kein `docs/audit/state-*.md` und mehr als Wurzel-Commit und Abgleiche; (c) mehr als N
gemergte PRs seit dem Commit der `**Commit:**`-Zeile des juengsten Audits
(gezaehlt werden Squash-Commits mit `(#n)` im Betreff und Merge-Commits `Merge pull request #n`
per `git log --first-parent`). N ist 30, je Repo ueberschreibbar durch eine Zeile
`Audit threshold: <N>` in der `CLAUDE.md`. Ist
der Commit nicht auffindbar (Shallow Clone), gilt (c) als faellig und die Zeile sagt warum. Reine Auskunft: Exit 0,
nur kaputte Eingaben enden mit Fehler. Default-Branch ohne `-Branch`: `origin/HEAD`, sonst ein lokales `main` oder
`master`, sonst das von `origin`; haelt der Checkout keinen davon (Einzel-Branch-Klon), nennt der Fehler den
`git fetch`, der ihn holt.

Gezaehlt wird das Repo des Produkts, das die Runde entwirft: `-Root` ist sein Checkout, `-Repo <owner/name>`
nennt es; das Skript prueft die Form und dass `origin` des Checkouts dieses Repo ist, sonst Exit 1, und die erste
Zeile nennt das gezaehlte Repo. Ein Playbook-Abgleich (Betreff `chore(playbook-sync):`, Muster
`SyncSubjectPattern` in `get-audit-settings.ps1`) zaehlt nie; die Zeile nennt, wie viele abgezogen wurden,
`-Json` ihre Nummern (`Excluded`). Ohne Audit ist (a) nicht faellig, solange nach dem Wurzel-Commit nur
Abgleiche liegen; die Zeile sagt dann `nothing to audit`.

```powershell
./scripts/common/get-audit-due.ps1 -Root ../product -Repo owner/product
# repo: owner/product
# a: no audit; since root a007684 only 38 playbook sync PRs -> nothing to audit -> not due
```

### Runden-Zeilen-Datei pruefen und Verworfenes auflisten (`test-ledger.ps1`, `get-rejected-points.ps1`)

Jede Design- oder Review-Runde endet mit einer Zeilen-Datei
`docs/decisions/<stempel>-<slug>-ledger.jsonl`: ein JSON-Objekt je Zeile, Pflichtfelder `id`,
`status` (`accepted`, `rejected`, `deferred`, `superseded`, `idea`), `statement`, `reason`,
`source`; optional `topic`, `reopen_only_with`, `already_at`, `depends_on`, `priority`; keine weiteren
Schluessel (`ledger.schema.json`); bei `rejected` ist `reopen_only_with` (nicht leer) Pflicht — das
neue Argument, das den Punkt wieder oeffnet. `test-ledger.ps1` prueft jede Zeile
(JSON, Schema, doppelte `id`), nennt `Datei:Zeile` je Verstoss und endet mit Exit 1; ohne `-Path` laeuft es ueber alle
Zeilen-Dateien in `docs/decisions`. `get-rejected-points.ps1` macht daraus die Liste "schon
verworfen — nur mit neuem Argument wieder aufmachen" (Gruppe `rejected`, getrennt davon
`deferred`; je Punkt Nummer, Satz, Grund, `reopen_only_with`, Quelle,
Datei), als Markdown oder mit `-Json` (Felder `Group`, `Id`, `Statement`, `Reason`,
`ReopenOnlyWith`, `Source`, `File`).

```powershell
./scripts/common/test-ledger.ps1
./scripts/common/get-rejected-points.ps1 > verworfen.md
```

### Merge-Gate (`test-merge-ready.ps1`)

Vor dem Merge (`.claude/skills/controller-mode/SKILL.md` § "Schritt 5: Merge") haelt es die Laufzeilen unter "How tested" gegen
den Merge-Head und prueft, dass ein Review-Verdikt vorliegt. "Neueste" Zeile heisst nach der
Commit-Folge, nicht nach der Stelle im Body: die Zeile zum Head, sonst die zum juengsten Vorfahren des
Heads (Reihenfolge aus `-CommitsPath`, der Arbeitskopie unter `-Root` oder der Commit-Liste des PRs);
nur bei Gleichstand gewinnt die spaetere im Body — in der Arbeitskopie auch zwischen zwei Vorfahren,
die nicht voneinander abstammen. Gruen, wenn: die neueste `filtered`- oder `full`-Zeile
den aktuellen Head nennt (voll oder als Praefix ab 7 Zeichen) — der feste gefilterte Lauf (ohne ihn: die betroffenen Tests plus Waechterklassen) am
Merge-Head (`.agents/rules/pr.md` § "Test Runs"); ein voller Lauf enthaelt sie. Ein Diff ohne Code genuegt mit
einer `format`-Zeile fuer den Head; eine `filtered`-Zeile zaehlt dort nicht, eine `full`-Zeile am Head schon. Commits, die nur die Zeilen-Datei einer Review-Runde
(`docs/decisions/*-ledger.jsonl`) beruehren, brauchen keine Laufzeile: folgen nach dem zuletzt
geprueften Commit nur solche, darf die Zeile den Commit davor nennen. Jeder andere Commit danach — Doku, Tests,
Rebase, Nachzug des Basis-Branches — braucht eine neue Zeile zum Head. Die Commits danach kommen aus
`-CommitsPath`, sonst der Arbeitskopie unter `-Root`, wenn sie beide Heads haelt, sonst dem Forge; ein Merge
von `main` in den Branch zaehlt mit seinem Diff gegen den ersten Elternteil. Ohne Code sind Markdown, `docs/`, `.gitignore` und die Einstellungen von
`check-terminology.ps1` (`.agents/config/terminology.yml`), die nur dieses Pruefskript liest, `LICENSE`, `CODEOWNERS`, die
Issue-Vorlagen und die Dependabot-Einstellungen (nur `.yml`) unter `.github/` (nicht die
Workflows) und, nur in einem Consumer (der Baum traegt das Sync-Manifest `manifest.json` in `.agents/`: online am Head des PRs,
offline unter `-Root`; ein Repo ohne es gilt als Playbook), diese Dateien einer Playbook-Welle: `.agents/rules/index.json`,
`.agents/session-kinds.json`, `.agents/state-labels.json`, `.agents/config/markers.json`, das Sync-Manifest, `scripts/common/**`, die je Consumer erzeugte
`.claude/settings.json` und die Hooks der Welle samt `.claude/hooks/tests/` (auch was die Welle nur noch loescht, etwa die frueher gespiegelte Kernregel-Datei und die Einstellung des Abhak-Werkzeugs: der Loesch-Commit ist dort kein Code); im Playbook selbst
bleiben sie Code. Den Stempel liest die Pruefung erst bei der ersten solchen Datei, die sie sieht;
`.gitattributes` und
`.editorconfig` zaehlen als Code, weil das eine die Zeilenenden beim Checkout umschreibt und das
andere Analyzer-Stufen setzt, an denen ein .NET-Build scheitert. Eine `filtered`-Zeile zaehlt nur, wenn
`<selected>` nicht 0 ist. Eine `full`-Zeile zaehlt nur, wenn
`<selected>` plus die
plattformgebunden uebersprungenen Tests (`skipped <n>` hinter der Zaehlung, `.agents/rules/pr.md`
§ "Test Runs") `<total>` ergibt und `<selected>` nicht 0 ist; sonst ist sie ein Teillauf und faellt
heraus. Alle herangezogenen Zeilen sagen `red: 0`; das `Base` jeder herangezogenen
`filtered`- oder `full`-Zeile ist der aktuelle Head des Basis-Branches, oder der Basis-Branch ist seither nur um
Dateien ohne Code weitergezogen (Diff `Base..Basis-Head` aus der Arbeitskopie unter `-Root`, sonst
online aus dem Compare des Forge); sonst "main moved since the test run" (offline mit `-BaseSha`). Ist der Basis-Branch ohne Konflikt weitergezogen, holt der Merger ihn lokal in den PR-Head und testet den Merge-Stand einmal; `-MergeSha <sha>` nimmt dessen Laufzeile als Laufzeile des Heads, wenn der Commit genau PR-Head und Basis-Head zu Eltern hat und seinen Baum gleich dem von `git merge-tree --write-tree` hat (keine eigene Konfliktaufloesung, keine Zusatzaenderung); das Approve bleibt am PR-Head.
Nur im Playbook (ein Baum ohne Sync-Marke) sind auch die Steckbriefe `consumers/*.yml` ohne Code, statt des
Testlaufs prueft der Autor sie mit `check-consumer-manifests.ps1`; in einem Consumer bleiben sie Code.
Jede Plattform, die das Feld `**Full run:**` der `CLAUDE.md` des Repos am
PR-Head oder am Head des Basis-Branches nennt (gelesen ueber `get-audit-settings.ps1`; online beide
vom Forge, offline mit `-ClaudePath` und `-BaseClaudePath`; so kann ein PR eine Plattform weder
streichen noch ohne Lauf hinzufuegen), hat ihre neueste `filtered`- oder `full`-Zeile fuer den Head, gehalten
wie oben, nach dem Plattform-Feld der Laufzeile, beide Listen
nach der einen Plattform-Regel von `get-audit-settings.ps1` getrennt (Liste bis zum ersten
Satzende, `,` `+` `/` `&` `and` `und`, erstes Wort je Eintrag, Gross- und Kleinschreibung egal);
fehlt eine, ist das Gate rot, ausser unter "How tested" steht `Not run: <platform>, <reason>` — dann
besteht es mit Warnung (`WARN`, im JSON `Warning`). Der Grund beginnt nach dem ersten Komma; mehrere
Plattformen einer `Not run:`-Zeile stehen darum mit `and`, `/`, `+` oder `&` verbunden
(`Not run: Linux and macOS, <reason>`). Die Plattform-Pruefung laeuft nur, wo eine Test-Laufzeile
traegt: auf dem Weg `format` (Diff ohne Code) entfaellt sie. Und ein APPROVED eines anderen Kontos als des Autors
liegt vor oder eine Zeile `Review-Verdict: approve <sha>` in einer Review oder einem PR-Kommentar
eines anderen Kontos; im Gleiches-Konto-Fall (`.agents/rules/review.md` § "Review Comments") zaehlt
sie mit `-SameAccount` auch in einer Review des Autorenkontos, nie in einem PR-Kommentar. Approve
und Zeile nennen den Head oder einen aelteren Commit, nach dem jeder Commit nur die Zeilen-Datei
einer Review-Runde beruehrt — die pusht im Controller-Modus der Controller nach dem Approve einer
sauberen Runde (`.claude/skills/controller-mode/SKILL.md` § "Schritt 5: Merge") — oder nach dem `test-pure-catch-up.ps1`
einen reinen Nachzug des Basis-Branches beweist, Zeilen-Dateien dazwischen und ein Konflikt nur in
`VERSION` und `CHANGELOG.md` mit beiden Seiten eingeschlossen (`.agents/rules/review.md` § "Review
Comments"); der Beweis braucht die Arbeitskopie unter `-Root`
mit diesem Commit, dem Head und dem Basis-Head, offline dazu `-BaseSha`. Der Befund nennt alte und
neue Basis und die patch-id: der Beweis ersetzt das Review, die Lauf-Pruefungen oben bleiben. Ebenso gilt ein
aelteres Verdikt, wenn danach nur `suggestion`-Blocks des Reviews mit dem Verdikt kamen, je woertlich
eingespielt oder weggelassen, gemischt mit Zeilen-Dateien und reinem Nachzug — das beweist
`test-applied-suggestions.ps1` je Konto aus dessen Reviews und den Review-Kommentaren des PRs
(online vom Forge, offline aus `-ReviewCommentsPath`; die Reviews in `-ReviewsPath` tragen dafuer ihre
`id`, sonst sagt der Befund es; ein nach dem Einreichen seines Reviews bearbeiteter Vorschlag zaehlt
nicht); der Befund nennt je Vorschlag angewandt oder weggelassen und dass die Lauf-Pruefungen
bleiben. Alles andere danach, oder unbekannte Commits, ist rot, und der Befund nennt, warum weder
Nachzug noch Vorschlaege bewiesen sind. Ein reiner Revert braucht kein Review: Titel mit `revert: `, Autor
`ww3-claude-bot` oder `ww3-claude`, ein Commit, im Body `Reverts: <owner/repo>#<n> <sha>` (voller SHA), der Commit
auf der First-Parent-Linie des Basis-Zweigs und der Diff des PRs die Umkehrung seines Diffs (`git patch-id --verbatim`
in der Arbeitskopie, sonst die Patches des Forge, offline `-Title` und `-ForgePatchesPath`); die Lauf-Pruefungen
bleiben, und bei einem `revert: `-Titel nennt der Befund die erste Bedingung, die nicht gilt.
Online faehrt es ausserdem `test-pr-form.ps1` am Merge-Head als Pruefung `pr-form`: rot bei jedem
Befund (Exit 1), Warnung, wenn das Skript seine Eingaben nicht lesen kann (Exit 2); der Reviewer
meldet Formpunkte nicht mehr, was er nach dem Approve sieht, steht im Block "Form, blockt nie" seines
Reviews, und der Dev zieht es vor dem Merge nach. Ein Verdikt gilt darum auch ueber Commits, die nur
`docs/tasks/**` oder `docs/decisions/**` beruehren.
Steht ein `CHANGES_REQUESTED` eines anderen Kontos, bleibt die Pruefung rot; die Meldung nennt
`controller-mode` Schritt 5 (wer merged, nimmt es ab) und, wo ein spaeter geschriebenes Verdikt fuer
den Head gilt, Review-ID und fertiges Kommando `gh api -X PUT .../reviews/<id>/dismissals`.
Verwirft der Ruleset das Approve beim Push, zaehlt die Zeile in dessen Body weiter. Ein PR nur aus
`docs/**` und Markdown im Wurzelordner braucht kein Verdikt (`.agents/rules/docs.md`
§ "Documentation"). Die Commits nach dem geprueften Head liest es aus dem Checkout (`-Root`, ein
`git log`), sonst vom Forge, parallel. Exit 1, wenn nicht merge-bereit.

```powershell
./scripts/common/test-merge-ready.ps1 -Repo ww3d/playbook -Pr 352
./scripts/common/test-merge-ready.ps1 -BodyPath body.md -HeadSha 4f2a1c9 -ReviewsPath reviews.json -ClaudePath CLAUDE.md -BaseClaudePath base-CLAUDE.md   # offline
./scripts/common/test-merge-ready.ps1 -Repo ww3d/playbook -Pr 352 -SameAccount                       # Gleiches-Konto-Fall
./scripts/common/test-merge-ready.ps1 -Repo ww3d/playbook -Pr 352 -BeforeReview                      # Dev vor "bereit", ohne Verdikt
```

### Tracking Issue nach dem Merge schliessen (`close-tracking-issue.ps1`)

Wer mergt, schliesst das Tracking Issue (`controller-mode` § "Schliessen des Tracking Issues"). Das Skript
nimmt die Issues, die der PR-Body per `Refs`/`Closes #N` nennt, laesst `find-closable-issues.ps1 -Pr`
urteilen und schliesst nur ein `closable` Issue (Kommentar aus dem Urteil, dann `completed`); sonst
steht dort, warum es offen bleibt (offene Checkbox oder offenes Sub-Issue, noch ein Traeger, Marker
zuerst umhaengen, ein anderer offener PR schliesst es mit seinem Merge). Ein nicht gemergter PR
wird abgelehnt (Exit 1). Liegt der Merge-Commit nicht im `HEAD` von `-Root`, holt das Skript ihn
selbst von `origin` und urteilt in einer kurzlebigen Arbeitskopie an ihm — kein
`git pull` vorher, der Checkout bleibt unberuehrt; nur wenn er auch dort nicht zu holen ist, endet es
mit NOT VERIFIED (die Traeger-Suche laese sonst einen Stand vor dem Merge). Ein offenes
Tracking Issue ohne Checkbox und ohne Sub-Issue gilt nach der Traeger-Pruefung als schliessbar.
`-WhatIf` urteilt, schreibt aber nichts.

```powershell
./scripts/common/close-tracking-issue.ps1 -Repo ww3d/playbook -Pr 352 -WhatIf
```

## Self-contained by design

These scripts import **nothing** from the playbook's own `src/PlaybookOps/` — that module is
playbook-internal and reaches no consumer. Everything they need is in the file, and PowerShell 7.6
is the only prerequisite. The exceptions call a sibling in this directory, never a module:
`close-tracking-issue.ps1` calls `find-closable-issues.ps1`, which calls `get-audit-worklist.ps1`, and
both, like `edit-issue-body.ps1`, call `get-checklist-items.ps1`, the one checkbox reading they share
— all are mirrored together. Every script reading git or a child pwsh calls
`invoke-utf8-output.ps1`, every script calling gh calls `invoke-gh.ps1`, mirrored with them. A
helper that grew a dependency on `PlaybookOps` would run here and nowhere else, which is the
opposite of why this directory exists.

## Calling gh

gh writes advice on stderr; since 2.105 a multi-line `hint:` on `gh pr view` and `gh api`. A script that
merges stderr into its result (`2>&1`) reads it as data or as a finding (ww3d/playbook#682). Every gh call
here goes through `invoke-gh.ps1`, which keeps the streams apart and hands them back as fields:

```powershell
$reply = & (Join-Path $PSScriptRoot 'invoke-gh.ps1') -Argument 'api', "repos/$repo/pulls/$pr"
if ($reply.ExitCode -ne 0) { throw "gh api failed: $($reply.Error)" }
$pull = ($reply.Output -join "`n") | ConvertFrom-Json
```

The playbook's guard test (`GhCalls`) reads every script under `scripts/` and fails on a direct gh call, whatever its
form (`gh`, `gh.exe`, `Start-Process gh`, `Invoke-Expression`, `pwsh -Command`).

## Decoding native output

pwsh decodes what git, gh or a child pwsh writes by `[Console]::OutputEncoding`, which on a Windows
console is the OEM code page (IBM437 and the like): a non-ASCII file name or issue title comes back
altered. `invoke-gh.ps1` does this for gh itself; every other native call here whose output can carry such text runs through
`invoke-utf8-output.ps1`, which sets the encoding to UTF-8 for the call and restores it in
`finally`, since the console is shared with the caller:

```powershell
$withUtf8Output = Join-Path $PSScriptRoot 'invoke-utf8-output.ps1'
$tracked = & $withUtf8Output { param($Root) & git -C $Root ls-files } $root
```

Further arguments go to the block as given, its output and `$LASTEXITCODE` come back unchanged. The
encoding is process-wide, so parallel threads are wrapped once around all of them, never per thread.

A child pwsh writes by the console code page it finds at start, and that code page belongs to the
console, shared by every process on it — another one may switch it between the caller's setting and
the child's start. So the child is started with `-Command`, which sets its own
`[Console]::OutputEncoding` to UTF-8 before it calls the script and ends with the exit code `-File`
would give — the script's own, 1 after a failed last statement, otherwise 0, never a stale one.

## Changed lines only

`check-terminology.ps1` reports a finding only on a line the checkout adds or changes against the
merge base of `HEAD` and `-BaseRef` (default `origin/main`, like `check-version-bump.ps1`) — clean
as you code, the old stock stays untouched. Committed and uncommitted changes of tracked files
count; a new file counts whole, a pure rename not at all. Two exceptions:

- The link and carrier-path checks also report an unchanged line whose target the same diff
  deletes or renames away — the defect the change itself causes. Dead links of the old stock stay
  silent.
- The closing-line check of `-BodyPath` is no repository line and always runs.

`HEAD` at the base (a run on `main`) has no changed line and is clean. Without a git checkout or a
resolvable base the run checks every line and says so in a warning (not under `-Json`/`-Sarif`);
`-AllLines` asks for that on purpose, for an audit of the old stock. The playbook's consolidated
check script hands its own `-BaseRef` through. A CI checkout needs the base ref and enough history for the merge base
(`fetch-depth: 0`); a shallow one falls back to every line.

## Running them

```powershell
./scripts/common/check-terminology.ps1                 # exit 1 on any finding
./scripts/common/check-terminology.ps1 -AllLines       # every line, not only the changed ones
./scripts/common/check-terminology.ps1 -Json           # machine-readable, for a CI step
./scripts/common/check-terminology.ps1 -Sarif > out.sarif   # SARIF 2.1.0 log
./scripts/common/check-terminology.ps1 -BodyPath body.md   # plus the PR body handed in
./scripts/common/get-audit-worklist.ps1                 # work list, grouped by source
./scripts/common/measure-review-comment.ps1 -PullRequest ww3d/playbook#178   # playbook only
./scripts/common/test-pure-catch-up.ps1 -Reviewed 4f2a1c9 -Base origin/main   # only main taken in since the review?
./scripts/common/test-applied-suggestions.ps1 -Repo ww3d/playbook -Pr 405 -Verdict 4f2a1c9 -Base origin/main   # only its suggestions since the approve?
./scripts/common/sweep-carriers.ps1 -Repo ww3d/playbook -Since 2026-08-16   # or 2026-08-16T0900Z
./scripts/common/find-closable-issues.ps1 -Repo ww3d/playbook -Pr 260   # after the merge of #260
./scripts/common/find-closable-issues.ps1 -Repo ww3d/playbook -Json     # clean-up run
./scripts/common/find-moved-fixes.ps1 -Repo ww3d/playbook -Pr 278       # every review round
./scripts/common/edit-issue-body.ps1 -Repo ww3d/playbook -Issue 325 -Check 'Hilfsskript'   # tick one box
./scripts/common/edit-issue-body.ps1 -Issue 210 -Section 'Offen' -Content (Get-Content offen.md) -WhatIf
./scripts/common/edit-issue-body.ps1 -Issue 528 -Section 'Seats' -Create -Content 'Seat: ctrl-<repo>'   # append the section if missing
```

Who triggers them in a consumer while that consumer runs no CI of its own is open — the point is
carried as a line in the playbook's own `backlog.md`.
