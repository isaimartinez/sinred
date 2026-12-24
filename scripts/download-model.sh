#!/usr/bin/env bash
# Downloads the two formats of the same model, Qwen3 4B Instruct 2507 (Apache 2.0):
#   1. The 4-bit MLX checkpoint, to the Hugging Face cache. The chat uses this one.
#   2. The Q4_K_M GGUF, to models/. Only scripts/bench-llama.sh uses it.
# The revisions are pinned: two clones download the same bytes.
# Usage: ./scripts/download-model.sh            (both)
#        ./scripts/download-model.sh mlx        (only the chat's)
#        ./scripts/download-model.sh 8b         (only Qwen3 8B in MLX, for comparing the evals)
#        ./scripts/download-model.sh gemma      (only Gemma 3 4B in MLX, under Google's Gemma terms)
#        ./scripts/download-model.sh llama      (only Llama 3.2 3B in MLX, under Meta's Llama 3.2 license)
#        ./scripts/download-model.sh deepseek   (DeepSeek V4 Pro Qwen3.5 4B in MLX, the original and an uncensored copy)
#        ./scripts/download-model.sh glimmer    (only an uncensored Muse Glimmer 1.5 30B in MLX, 16.5 GB)
#        ./scripts/download-model.sh judge      (only Ministral 3 14B in MLX, the evals' judge)
set -euo pipefail
cd "$(dirname "$0")/.."

MLX_REPO="mlx-community/Qwen3-4B-Instruct-2507-4bit"
MLX_REVISION="50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b"
MLX_8B_REPO="mlx-community/Qwen3-8B-4bit"
MLX_8B_REVISION="545dc4251c05440727734bcd94334791f6ab0192"
GEMMA_REPO="mlx-community/gemma-3-4b-it-qat-4bit"
GEMMA_REVISION="3d9ef289111449933c22761961f16a5df237ce2a"
LLAMA_REPO="mlx-community/Llama-3.2-3B-Instruct-4bit"
LLAMA_REVISION="7f0dc925e0d0afb0322d96f9255cfddf2ba5636e"
DEEPSEEK_REPO="mlx-community/DeepSeek-V4-Pro-Qwen3.5-4B-4bit"
DEEPSEEK_REVISION="eeabede3fa0f7d6a84917883bdc0468af01908ff"
DEEPSEEK_UNCENSORED_REPO="Efe2626/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic-mlx-4Bit"
DEEPSEEK_UNCENSORED_REVISION="0f5d5f2c3317c0530717eceaeaa76ec9d6f53306"
GLIMMER_REPO="jongstra/Muse-Glimmer-1.5-30B-Uncensored-QAD-Q4-MLX"
GLIMMER_REVISION="f35404be66281f852c1c43f45b31891456e8f6b7"
JUDGE_REPO="mlx-community/Ministral-3-14B-Instruct-2512-4bit"
JUDGE_REVISION="95b6f345475c8c8c92b7959d02f4ad86d3ba8384"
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
case "$what" in all | mlx | 8b | gemma | llama | deepseek | glimmer | judge) ;; *) echo "Unknown option: $what. Use mlx, 8b, gemma, llama, deepseek, glimmer, judge or nothing." >&2; exit 1 ;; esac

# download_mlx <repo> <revision>
download_mlx() {
  local repo="$1" revision="$2" dir main_ref file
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
  # The larger models come in several files.
  for file in "$dir"/*.safetensors; do
    echo "file:     $(basename "$file")"
    echo "sha256:   $(shasum -a 256 "$file" | cut -d' ' -f1)"
  done
  echo "size:     $(du -shL "$dir" | cut -f1)"
}

if [[ "$what" == "8b" ]]; then
  echo "== MLX 8B, for comparing the evals"
  download_mlx "$MLX_8B_REPO" "$MLX_8B_REVISION"
  exit 0
fi

if [[ "$what" == "gemma" ]]; then
  echo "== Gemma 3 4B, for comparing the evals"
  download_mlx "$GEMMA_REPO" "$GEMMA_REVISION"
  exit 0
fi

if [[ "$what" == "llama" ]]; then
  echo "== Llama 3.2 3B, for comparing the evals"
  download_mlx "$LLAMA_REPO" "$LLAMA_REVISION"
  exit 0
fi

if [[ "$what" == "deepseek" ]]; then
  echo "== DeepSeek V4 Pro Qwen3.5 4B, the original and an uncensored copy, for comparing the evals"
  download_mlx "$DEEPSEEK_REPO" "$DEEPSEEK_REVISION"
  download_mlx "$DEEPSEEK_UNCENSORED_REPO" "$DEEPSEEK_UNCENSORED_REVISION"
  exit 0
fi

if [[ "$what" == "glimmer" ]]; then
  echo "== Muse Glimmer 1.5 30B, uncensored, for comparing the evals"
  download_mlx "$GLIMMER_REPO" "$GLIMMER_REVISION"
  exit 0
fi

if [[ "$what" == "judge" ]]; then
  echo "== Ministral 3 14B, the evals' judge"
  download_mlx "$JUDGE_REPO" "$JUDGE_REVISION"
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
