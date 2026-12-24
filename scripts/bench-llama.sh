#!/usr/bin/env bash
# The comparison: llama.cpp's llama-bench with the Q4_K_M GGUF of the same model.
# Five runs, a 512-token prompt and 128 generated tokens. This is not the chat's server.
# Generation is measured with 512 tokens already in context (-d 512). Without that,
# llama-bench generates from an empty context, and mlx_lm.benchmark does it after the prompt.
# Writes the median to benches/llama.md, over the previous measurement.
set -euo pipefail
cd "$(dirname "$0")/.."

MODEL="models/Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
OUT="benches/llama.md"
PROMPT=512
GENERATION=128
TRIALS=5

if ! command -v llama-bench > /dev/null; then
  echo "llama-bench is missing. Install it with: brew install llama.cpp" >&2
  exit 1
fi
if [[ ! -f "$MODEL" ]]; then
  echo "$MODEL is missing. Run ./scripts/download-model.sh" >&2
  exit 1
fi
if lsof -nP -iTCP:8080 -sTCP:LISTEN > /dev/null 2>&1; then
  echo "Stop the chat's server first (Ctrl+C in its terminal): it uses the same memory and GPU." >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
echo "Reading the prompt, $TRIALS runs"
llama-bench -m "$MODEL" -p "$PROMPT" -n 0 -r "$TRIALS" -o json > "$work/prompt.json" 2> /dev/null
echo "Generating, $TRIALS runs"
/usr/bin/time -l llama-bench -m "$MODEL" -p 0 -n "$GENERATION" -d "$PROMPT" -r "$TRIALS" -o json \
  > "$work/generation.json" 2> "$work/time.txt"

python3 -I - "$work" "$OUT" "$MODEL" "$PROMPT" "$GENERATION" "$TRIALS" <<'PY'
import json, platform, re, subprocess, sys
from datetime import date
from statistics import median

work, out, model, prompt, generation, trials = sys.argv[1:]
read = lambda name: json.load(open(f"{work}/{name}.json"))[0]
first, second = read("prompt"), read("generation")
prompt_tps, generation_tps = first["samples_ts"], second["samples_ts"]
if len(prompt_tps) != int(trials) or len(generation_tps) != int(trials):
    sys.exit(f"Expected {trials} runs of each. Nothing was written.")
usage = open(f"{work}/time.txt").read()
footprint = int(re.search(r"(\d+)\s+peak memory footprint", usage)[1])
rss = int(re.search(r"(\d+)\s+maximum resident set size", usage)[1])
sysctl = lambda key: subprocess.check_output(["sysctl", "-n", key], text=True).strip()
runs = "\n".join(f"| {i} | {p:.1f} | {g:.1f} |" for i, (p, g) in enumerate(zip(prompt_tps, generation_tps), 1))

open(out, "w").write(f"""# llama-bench

Measured on this machine on {date.today()}. Written by `scripts/bench-llama.sh`.

| What | Value |
| --- | --- |
| Generation, median | **{median(generation_tps):.1f} tokens/s** |
| Prompt reading, median | {median(prompt_tps):.1f} tokens/s |
| Process peak (`/usr/bin/time -l`, peak memory footprint) | {footprint / 1024**3:.2f} GB (base 1024) |
| Peak resident memory (`/usr/bin/time -l`, maximum RSS) | {rss / 1024**3:.2f} GB (base 1024) |
| Prompt and generation | {prompt} and {generation} tokens, {trials} runs |
| Model | `{model.split("/")[-1]}` |
| Versions | llama.cpp build {first["build_number"]}, commit {first["build_commit"]} |
| Mac | {sysctl("machdep.cpu.brand_string")}, {int(sysctl("hw.memsize")) // 1024**3} GB, macOS {platform.mac_ver()[0]} |

| Run | Prompt, tokens/s | Generation, tokens/s |
| --- | --- | --- |
{runs}
""")
print(f"\nMedian: {median(generation_tps):.1f} tokens/s. Written to {out}")
PY
