#!/usr/bin/env bash
# Live monitor for a Doyen benchmark run. Run it in a second terminal:
#   bash bench/scripts/watch.sh          (refreshes every 2 s, Ctrl-C to quit)
# Reads ~/.cache/doyen-bench/status.json, and falls back to live.log for runs
# started before the status file existed.
ROOT="${DOYEN_BENCH_HOME:-$HOME/.cache/doyen-bench}"
STATUS="$ROOT/status.json"
LOG="$ROOT/live.log"
RUNS="$ROOT/runs"
WIDTH=30

B=$'\033[1m'; D=$'\033[2m'; R=$'\033[0m'
CYAN=$'\033[38;5;51m'; AMBER=$'\033[38;5;214m'; RED=$'\033[38;5;203m'; GREEN=$'\033[38;5;114m'

span() {
  local s="$1"; [ "$s" -lt 0 ] && s=0
  if [ "$s" -ge 3600 ]; then printf '%dh%02dm' $(( s / 3600 )) $(( s % 3600 / 60 ))
  else printf '%dm%02ds' $(( s / 60 )) $(( s % 60 )); fi
}

bar() {
  local done_n="$1" total="$2" fill=0
  [ "$total" -gt 0 ] && fill=$(( done_n * WIDTH / total ))
  printf '%s%s%s%s%s' "$CYAN" "$(printf '%*s' "$fill" '' | tr ' ' '#')" "$D" \
    "$(printf '%*s' $(( WIDTH - fill )) '' | tr ' ' '-')" "$R"
}

while true; do
  now=$(date +%s)
  runner_pid=$(pgrep -f 'src/cli.ts run' | head -1)
  total=0; done_n=0; current=""; stage=""; spent="0"; cap="?"; started=""; finished=false

  # Prefer the status file when it belongs to the run that is alive (or no run is alive).
  if [ -f "$STATUS" ]; then
    IFS=$'\x1f' read -r s_pid s_start s_total s_done s_current s_stage s_spent s_cap s_finished < <(
      jq -r '[.pid, .startedAt, .total, .done, .current, .stage, .spentUsd, .capUsd, .finished]
             | map(tostring) | join("\u001f")' "$STATUS" 2>/dev/null)
    if [ -z "$runner_pid" ] || [ "$s_pid" = "$runner_pid" ]; then
      total=$s_total; done_n=$s_done; current=$s_current; stage=$s_stage
      spent=$s_spent; cap=$s_cap; started=$(( s_start / 1000 )); finished=$s_finished
    fi
  fi
  if [ "$total" = 0 ] && [ -f "$LOG" ]; then
    total=$(grep -oE '^[0-9]+ agent runs' "$LOG" | head -1 | grep -oE '^[0-9]+'); total=${total:-0}
    done_n=$(grep -cE '^  (quality|not measured)' "$LOG")
    current=$(grep -E '^▸ ' "$LOG" | tail -1 | sed 's/^▸ //')
    stage=$(grep -vE '^\||^$|^#' "$LOG" | tail -1 | sed 's/^ *//; s/…$//')
    spent=$(awk -F'\\$' '/^  quality /{s+=$2} END{printf "%.2f", s}' "$LOG")
    cap=$(grep -oE 'at most \$[0-9.]+' "$LOG" | grep -oE '[0-9]+(\.[0-9]+)?' | head -1)
    [ -n "$runner_pid" ] && started=$(( now - $(ps -o etimes= -p "$runner_pid" | tr -d ' ') ))
    [ -z "$runner_pid" ] && finished=true
  fi

  printf '\033[2J\033[H'
  printf '%sDoyen benchmark monitor%s  %s%s%s\n\n' "$B" "$R" "$D" "$(date +%H:%M:%S)" "$R"

  if [ "$total" = 0 ]; then
    printf '%sNo benchmark run found.%s\n' "$D" "$R"
  else
    if [ -n "$runner_pid" ]; then state="${AMBER}● running${R}  pid $runner_pid"
    elif [ "$finished" = true ]; then state="${GREEN}✓ finished${R}"
    else state="${RED}● died before finishing${R}"; fi
    pct=$(( done_n * 100 / total ))
    printf '%b\n' "$state"
    printf '[%s] %3d%%  %s/%s runs\n\n' "$(bar "$done_n" "$total")" "$pct" "$done_n" "$total"
    printf 'Now      %s\n' "${current:-—}"
    printf 'Stage    %s\n' "${stage:-—}"
    printf 'Spent    $%.2f of $%s cap\n' "${spent:-0}" "${cap:-?}"
    [ -n "$started" ] && printf 'Elapsed  %s\n' "$(span $(( now - started )))"

    # The agent currently working, how long on this task, and what it has touched.
    agent=$(pgrep -f 'claude --print --output-format stream-json' | head -1)
    if [ -n "$agent" ]; then
      printf 'Agent    working %s on this task\n' "$(span "$(ps -o etimes= -p "$agent" | tr -d ' ')")"
      ws=$(ls -dt "$RUNS"/*/*/ws 2>/dev/null | head -1)
      if [ -n "$ws" ]; then
        changed=$(git -C "$ws" status --short 2>/dev/null | grep -v node_modules)
        printf '\n%sFiles changed so far (%s)%s\n' "$B" "$(printf '%s\n' "$changed" | grep -c .)" "$R"
        printf '%s\n' "$changed" | head -12 | sed 's/^/  /'
      fi
    fi

    if [ -f "$LOG" ] && { [ -z "$runner_pid" ] || grep -q '^▸ ' "$LOG"; }; then
      printf '\n%sFinished runs%s\n' "$B" "$R"
      awk '/^▸ /{t=$0; sub(/^▸ /,"",t)}
           /^  (quality|not measured)/{printf "  %-34s %s\n", t, substr($0,3)}' "$LOG" | tail -15
    fi
  fi

  printf '\n%sCtrl-C to quit · refreshes every 2 s%s\n' "$D" "$R"
  sleep 2
done
