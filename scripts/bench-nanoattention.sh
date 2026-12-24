#!/usr/bin/env bash
# The comparison of MLX, llama.cpp and nanoattention with one model all three can run.
# One engine at a time, five runs, the same token ids for all. The chat does not use any of this.
# Needs ./scripts/setup-nanoattention.sh build, and then 4bit, bf16 or both.
# Usage: ./scripts/bench-nanoattention.sh           (both formats)
#        ./scripts/bench-nanoattention.sh 4bit      (one format)
#        ./scripts/bench-nanoattention.sh 4bit nano (one engine)
set -euo pipefail
cd "$(dirname "$0")/.."

formats=("${1:-bf16}")
[[ $# -eq 0 ]] && formats=(bf16 4bit)
engines=(mlx llama nano)
[[ $# -ge 2 ]] && engines=("$2")

if ! command -v llama-server > /dev/null; then
  echo "llama-server is missing. Install it with: brew install llama.cpp" >&2
  exit 1
fi
if lsof -nP -iTCP:8080 -sTCP:LISTEN > /dev/null 2>&1; then
  echo "Stop the chat's server first (Ctrl+C in its terminal): it uses the same memory and GPU." >&2
  exit 1
fi

for format in "${formats[@]}"; do
  for engine in "${engines[@]}"; do
    node benches/run.ts "$format" "$engine"
  done
  node benches/run.ts "$format" follow
done
node benches/run.ts report
