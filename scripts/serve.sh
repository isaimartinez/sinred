#!/usr/bin/env bash
# Starts the model server, on this machine only.
# HF_HUB_OFFLINE=1: it uses what is already in the cache and asks Hugging Face nothing.
# mlx_lm.server is not meant for production. Do not change the host.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env ]]; then
  set -a; source .env; set +a
fi

MODEL="${MODEL_ID:-mlx-community/Qwen3-4B-Instruct-2507-4bit}"
HOST="127.0.0.1"
PORT="8080"

if [[ ! -x .venv/bin/mlx_lm.server ]]; then
  echo "There is no .venv. Create the environment first:" >&2
  echo "  python3 -m venv .venv && .venv/bin/pip install -r requirements.txt" >&2
  exit 1
fi

if ! HF_HUB_OFFLINE=1 .venv/bin/hf download "$MODEL" --quiet > /dev/null 2>&1; then
  echo "The model $MODEL is not downloaded. Run ./scripts/download-model.sh" >&2
  exit 1
fi

if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN > /dev/null 2>&1; then
  echo "Port $PORT is already in use:" >&2
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >&2
  exit 1
fi

echo "Serving $MODEL at http://$HOST:$PORT (Ctrl+C to stop)"
HF_HUB_OFFLINE=1 exec .venv/bin/mlx_lm.server \
  --model "$MODEL" \
  --host "$HOST" \
  --port "$PORT" \
  --allowed-origins "http://127.0.0.1:4317"
