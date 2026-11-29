#!/usr/bin/env bash
# Hook suite section: the gaps of save and restore (ww3d/playbook#672) - the read parts of a large restore file and the
# truth receipt after a restore.
# Run alone: bash .claude/hooks/tests/cases/save-restore-gaps-parts.sh
#   all sections: bash .claude/hooks/tests/run-tests.sh
# shellcheck disable=SC2016 # jq text and commands as text, not shell
# shellcheck source=SCRIPTDIR/../harness.sh
. "$(dirname "${BASH_SOURCE[0]}")/../harness.sh"
# shellcheck source=SCRIPTDIR/../save-restore-gaps-setup.sh
. "$(dirname "${BASH_SOURCE[0]}")/../save-restore-gaps-setup.sh"

# The restore marks and the project's state folder the cases write into.
mkdir -p "$cs_gate" "$cs_proj/.agent/state"

echo "== restore: the read parts of a file above 25,000 tokens (ww3d/playbook#672) =="
# Four inputs of 300 lines: one argument stays under the 32 KB of a Windows command line.
big="$(printf 'Satz Nummer %s ueber den Stand der Arbeit, lang genug fuer viele Zeilen.\n' $(seq 1 300))"
fresh; { human 'Kurz.'; } > "$g/p-small.jsonl"
fresh; { human "$big"; human "$big"; said 'Ich melde den Stand Kranichzug.'; human "$big"; human "$big"; } > "$g/p-big.jsonl"
printf 'instructed=1\n' > "$cs_gate/p1-compact-rules"; out="$(cs_restore p1 "$g/p-small.jsonl" 2>&1)"
check_not_contains 'parts: under 25,000 tokens no part hint' 'in these parts' "$out"
printf 'instructed=1\n' > "$cs_gate/p2-compact-rules"; out="$(cs_restore p2 "$g/p-big.jsonl" 2>&1)"
f="$(cs_rfile p2)"; total="$(wc -l < "$f" | tr -d ' ')"
parts="$(printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext' | grep -o 'offset=[0-9]* limit=[0-9]*')"
gapless="$(printf '%s\n' "$parts" | awk -v t="$total" '{ split($1, o, "="); split($2, l, "="); if (o[2] != next_) bad = 1; next_ = o[2] + l[2] }
  BEGIN { next_ = 1 } END { print (bad || next_ - 1 != t) ? "gap" : "gapless" }')"
expect 'parts: over 25,000 tokens the parts close up from line 1 to the last line' gapless "$gapless"
over="$(printf '%s\n' "$parts" | while read -r o l; do sed -n "${o#offset=},$(( ${o#offset=} + ${l#limit=} - 1 ))p" "$f" \
  | LC_ALL=C awk '{ c += length($0) + 8 } END { if (c > 27000) print "over" }'; done)"
expect 'parts: each part under 15,000 tokens' '' "$over"
expect 'parts: more than one part' yes "$([ "$(printf '%s\n' "$parts" | grep -c .)" -ge 2 ] && echo yes || echo no)"
while read -r o l; do lk_read p2 "$f" "${o#offset=} ${l#limit=} $total" "$cs_proj"; done <<< "$parts"
present_file 'parts: reading the named parts lifts the read duty' "$cs_gate/p2-read-main-compact.restore"
# Between 25,000 tokens and 60 KB: too large for one read already, so it gets parts too.
fresh; { human "$big"; said 'Ich melde den Stand Kranichzug.'; human "$big"; } > "$g/p-mid.jsonl"
printf 'instructed=1\n' > "$cs_gate/p3-compact-rules"; out="$(cs_restore p3 "$g/p-mid.jsonl" 2>&1)"
mid="$(wc -c < "$(cs_rfile p3)" | tr -d ' ')"
expect 'parts: the mid file lies under 60 KB' yes "$([ "$mid" -lt 61440 ] && echo yes || echo "$mid")"
check_contains 'parts: over 25,000 tokens and under 60 KB it gets parts' 'in these parts' "$out"

echo "== restore: the open boxes of the carriers against the state of their references (ww3d/playbook#672) =="
new_world
fresh; { human 'Weiter.'; said 'Gut.'; } > "$g/r.jsonl"
rst() { # session, transcript
  jq -n '{cursor: {line: 1, uuid: "x"}, checked: "2026-11-21T0900Z", checkedAt: "2026-11-21T09:00:00Z", carriers: ["o/r#1"]}' \
    > "$cs_proj/.agent/state/$1.json"
  printf 'instructed=1\n' > "$cs_gate/$1-compact-rules"
  cs_restore "$1" "$2" "$g/bin:$PATH" > /dev/null 2>&1
}
changed() { cs_sect 'Carriers changed since checked' "$(cs_rfile "$1")"; }
PLAYBOOK_CARRIER_TEXT_CMD="bash $g/channel.sh" rst t1 "$g/r.jsonl"
check_contains 'receipt: a box "offen" beside a merged pull request' '- [ ] stale: Draft o/r#3 offen, wartet auf Review — o/r#3 ist MERGED' "$(changed t1)"
check_not_contains 'receipt: a matching state is no box' 'o/r#2 ist offen —' "$(changed t1)"
printf 'graphql' > "$GH_DOUBLE_WORLD.down-path"; echo '{}' > "$g/channel.json"
PLAYBOOK_CARRIER_TEXT_CMD="bash $g/channel.sh" rst t2 "$g/r.jsonl"
check_contains 'receipt: the forge down is "not checked"' 'stale check: 3 not checked (' "$(changed t2)"
check_not_contains 'receipt: the forge down gives no stale box' '- [ ] stale:' "$(changed t2)"

finish
