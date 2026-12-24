#!/usr/bin/env bash
# Downloads the two formats of the same model, Qwen3 4B Instruct 2507 (Apache 2.0):
#   1. The 4-bit MLX checkpoint, to the Hugging Face cache. The chat uses this one.
#   2. The Q4_K_M GGUF, to models/. Only scripts/bench-llama.sh uses it.
# The revisions are pinned: two clones download the same bytes.
# Usage: ./scripts/download-model.sh            (both)
#        ./scripts/download-model.sh mlx        (only the chat's)
#        ./scripts/download-model.sh 8b         (only Qwen3 8B in MLX, for comparing the evals)
set -euo pipefail
cd "$(dirname "$0")/.."

MLX_REPO="mlx-community/Qwen3-4B-Instruct-2507-4bit"
MLX_REVISION="50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b"
MLX_8B_REPO="mlx-community/Qwen3-8B-4bit"
MLX_8B_REVISION="545dc4251c05440727734bcd94334791f6ab0192"
GGUF_REPO="unsloth/Qwen3-4B-Instruct-2507-GGUF"
GGUF_REVISION="a06e946bb6b655725eafa393f4a9745d460374c9"
GGUF_FILE="Qwen3-4B-Instruct-2507-Q4_K_M.gguf"

HF=".venv/bin/hf"
if [[ ! -x "$HF" ]]; then
  echo "There is no .venv. Create the environment first:" >&2
  echo "  python3 -m venv .venv && .venv/bin/pip install -r requirements.txt" >&2
  exit 1
fi

what="${1:-all}"
case "$what" in all | mlx | 8b) ;; *) echo "Unknown option: $what. Use mlx, 8b or nothing." >&2; exit 1 ;; esac

# download_mlx <repo> <revision>
download_mlx() {
  local repo="$1" revision="$2" dir main_ref
  echo "repo:     $repo"
  echo "revision: $revision"
  dir="$("$HF" download "$repo" --revision "$revision" --quiet)"

  # Downloading by hash does not create the "main" reference, and without it neither
  # mlx_lm.server nor its model list finds the download offline. If it exists, it is left alone.
  main_ref="$(dirname "$(dirname "$dir")")/refs/main"
  if [[ ! -f "$main_ref" ]]; then
    mkdir -p "$(dirname "$main_ref")"
    printf '%s' "$revision" > "$main_ref"
  elif [[ "$(cat "$main_ref")" != "$revision" ]]; then
    echo "warning: your cache already had another revision as main: $(cat "$main_ref")" >&2
  fi

  echo "folder:   $dir"
  echo "file:     model.safetensors"
  echo "sha256:   $(shasum -a 256 "$dir/model.safetensors" | cut -d' ' -f1)"
  echo "size:     $(du -shL "$dir" | cut -f1)"
}

if [[ "$what" == "8b" ]]; then
  echo "== MLX 8B, for comparing the evals"
  download_mlx "$MLX_8B_REPO" "$MLX_8B_REVISION"
  exit 0
fi

echo "== MLX, for the chat"
download_mlx "$MLX_REPO" "$MLX_REVISION"

if [[ "$what" == "mlx" ]]; then
  exit 0
fi

echo
echo "== GGUF Q4_K_M, for llama-bench"
echo "repo:     $GGUF_REPO"
echo "revision: $GGUF_REVISION"
mkdir -p models
"$HF" download "$GGUF_REPO" "$GGUF_FILE" --revision "$GGUF_REVISION" --local-dir models --quiet > /dev/null
echo "file:     models/$GGUF_FILE"
echo "sha256:   $(shasum -a 256 "models/$GGUF_FILE" | cut -d' ' -f1)"
echo "size:     $(du -sh "models/$GGUF_FILE" | cut -f1)"
