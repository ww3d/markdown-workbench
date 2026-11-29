# shellcheck shell=bash
# Shared setup of the compact-state-restore-carriers sections under cases/, sourced after harness.sh: the project and
# forge, the restore call, the carrier ww3d/demo#7 and the transcript of a session that only read it.
# shellcheck disable=SC2154 # fix, forge, forge_bin, cs_tmp and restore_cs come from harness.sh
# shellcheck disable=SC2034 # the variables below are read by the section files that source this one

proj="$fix/cr-proj"; mkdir -p "$proj"
use_forge "$fix/cr-forge"
cr_run() { # session, transcript -> the restore file's path in global f
  restore_event "$1" "$2" | PATH="$forge_bin:$PATH" SS_FORGE="$forge" TMPDIR="$cs_tmp" CLAUDE_PROJECT_DIR="$proj" \
    "$BASH" "$restore_cs" >/dev/null 2>&1
  f="$(cs_rfile "$1" "$proj")"
}
since() { printf '%s\n' "$2" > "$forge/since-$1.json"; }       # owner_repo, JSON array of issues
comments() { printf '%s\n' "$2" > "$forge/comments-$1.json"; } # owner_repo_N, JSON array of comments

body ww3d_demo_7 '## Open points
- [ ] Bitte trage den Export Seidenreiher in den Traeger ein.
- [ ] Ich trage den Export Seidenreiher heute ein.'
tr_="$fix/cr3.jsonl"; fresh
{
  said 'Gesichert.'
  TX_TS=2026-11-12T11:40:00.000Z call toolu_r1 mcp__github__issue_read '{"owner":"ww3d","repo":"demo","issue_number":7}'
  TX_TS=2026-11-12T11:40:00.000Z result toolu_r1 'body'
} > "$tr_"
