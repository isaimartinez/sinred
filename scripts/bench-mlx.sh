#!/usr/bin/env bash
# Five runs of mlx_lm.benchmark: a 512-token prompt and 128 generated tokens.
# Writes the median to benches/mlx.md, over the previous measurement.
set -euo pipefail
cd "$(dirname "$0")/.."

MODEL="${1:-mlx-community/Qwen3-4B-Instruct-2507-4bit}"
OUT="${2:-benches/mlx.md}"
PROMPT=512
GENERATION=128
TRIALS=5

if [[ ! -x .venv/bin/mlx_lm.benchmark ]]; then
  echo "There is no .venv. See step 1 of the README." >&2
  exit 1
fi
if lsof -nP -iTCP:8080 -sTCP:LISTEN > /dev/null 2>&1; then
  echo "Stop the chat's server first (Ctrl+C in its terminal): it uses the same memory and GPU." >&2
  exit 1
fi

log="$(mktemp)"
trap 'rm -f "$log"' EXIT
HF_HUB_OFFLINE=1 /usr/bin/time -l .venv/bin/mlx_lm.benchmark \
  --model "$MODEL" --prompt-tokens "$PROMPT" --generation-tokens "$GENERATION" \
  --num-trials "$TRIALS" 2>&1 | tee "$log"

.venv/bin/python - "$log" "$OUT" "$MODEL" "$PROMPT" "$GENERATION" "$TRIALS" <<'PY'
import platform, re, subprocess, sys
from datetime import date
from importlib.metadata import version
from statistics import median

log, out, model, prompt, generation, trials = sys.argv[1:]
text = open(log).read()
rows = re.findall(r"Trial \d+:\s+prompt_tps=([\d.]+), generation_tps=([\d.]+), peak_memory=([\d.]+)", text)
if len(rows) != int(trials):
    sys.exit(f"Expected {trials} runs and read {len(rows)}. Nothing was written.")
prompt_tps, generation_tps, peak = ([float(r[i]) for r in rows] for i in range(3))
footprint = int(re.search(r"(\d+)\s+peak memory footprint", text)[1])
rss = int(re.search(r"(\d+)\s+maximum resident set size", text)[1])
sysctl = lambda key: subprocess.check_output(["sysctl", "-n", key], text=True).strip()
runs = "\n".join(f"| {i} | {p:.1f} | {g:.1f} |" for i, (p, g) in enumerate(zip(prompt_tps, generation_tps), 1))

open(out, "w").write(f"""# mlx_lm.benchmark

Measured on this machine on {date.today()}. Written by `scripts/bench-mlx.sh`.

| What | Value |
| --- | --- |
| Generation, median | **{median(generation_tps):.1f} tokens/s** |
| Prompt reading, median | {median(prompt_tps):.1f} tokens/s |
| MLX peak (`mx.get_peak_memory`) | {max(peak):.2f} GB (base 1000) |
| Process peak (`/usr/bin/time -l`, peak memory footprint) | {footprint / 1024**3:.2f} GB (base 1024) |
| Peak resident memory (`/usr/bin/time -l`, maximum RSS) | {rss / 1024**3:.2f} GB (base 1024) |
| Prompt and generation | {prompt} and {generation} tokens, {trials} runs |
| Model | `{model}` |
| Versions | mlx-lm {version("mlx-lm")}, mlx {version("mlx")} |
| Mac | {sysctl("machdep.cpu.brand_string")}, {int(sysctl("hw.memsize")) // 1024**3} GB, macOS {platform.mac_ver()[0]} |

| Run | Prompt, tokens/s | Generation, tokens/s |
| --- | --- | --- |
{runs}
""")
print(f"\nMedian: {median(generation_tps):.1f} tokens/s. Written to {out}")
PY
