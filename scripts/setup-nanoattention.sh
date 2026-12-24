#!/usr/bin/env bash
# Prepares the comparison with nanoattention, which the chat does not use:
#   1. Builds the `nano` executable from a pinned commit, with a pinned Zig.
#   2. Downloads Nanbeige4.3-3B (Apache 2.0) in the formats the three engines read, to models/.
# nanoattention is third-party code (MIT). It is built and run without network access.
# Nothing is installed on the system: everything goes to NANO_HOME and models/.
# Usage: ./scripts/setup-nanoattention.sh build    (54 MB of Zig and 8 MB of source)
#        ./scripts/setup-nanoattention.sh 4bit     (6.0 GB)
#        ./scripts/setup-nanoattention.sh bf16     (16.7 GB)
set -euo pipefail
cd "$(dirname "$0")/.."

NANO_HOME="${NANO_HOME:-.cache/nanoattention}"
VENV="${VENV:-.venv}"

NANO_REPO="https://github.com/justrach/nanoattention.git"
NANO_COMMIT="2b1311744eb85564013780fbeaa6c3e253bd0bd4" # v0.3.91
ZIG_VERSION="0.17.0"
ZIG_SHA256="b607e9b9234790a008116ae5bdb71c6243b84b9fb42a53a9e70fde41c06c536a"

MLX_4BIT_REPO="barozp/Nanbeige4.3-3B-MLX-4bit"
MLX_4BIT_REVISION="f7affb30904f89c90c3ec23e0412761af680acde"
BF16_REPO="Nanbeige/Nanbeige4.3-3B"
BF16_REVISION="1839e48bbb22c1991b1b7ff53122a26d981fc82d"
GGUF_REPO="Nanbeige/Nanbeige4.3-3B-GGUF"
GGUF_REVISION="fe50591c889c2beeb957f0bc39a9bec23783846f"
# The sha256 that Hugging Face publishes for each file at those revisions.
WEIGHTS_SHA256="
32da42edef653818658ad467bc916c675c33f0f6a78b57a8970ef51fe89babaa  models/nanbeige-4bit/model.safetensors
13e6af49c47760a4f05cb438ca6d0828ff351f937e9f3fd78ae87a54b23c67d8  models/nanbeige-q4-gguf/Nanbeige4.3-3B-Q4_K_M.gguf
77c7bb12fccd97c6a8df862029a2433519b4d183222450f8f0627dcd7420fe5f  models/nanbeige-bf16/model-00001-of-00002.safetensors
eb7d0fdba95d4491c6da9473099b5143964d398a0c68510def3ac0c3027b2405  models/nanbeige-bf16/model-00002-of-00002.safetensors
dabbb25b4fb947d991e4a2071fe89216ac7784f0bd6f4058ea75ca8874db350b  models/nanbeige-bf16-gguf/Nanbeige4.3-3B-BF16.gguf
"

build() {
  mkdir -p "$NANO_HOME"
  local home zig archive
  home="$(cd "$NANO_HOME" && pwd)"
  zig="$home/zig-aarch64-macos-$ZIG_VERSION/zig"
  if [[ ! -x "$zig" ]]; then
    archive="$home/zig.tar.xz"
    curl -fsSL "https://ziglang.org/download/$ZIG_VERSION/zig-aarch64-macos-$ZIG_VERSION.tar.xz" -o "$archive"
    echo "$ZIG_SHA256  $archive" | shasum -a 256 -c - || { rm -f "$archive"; exit 1; }
    tar -xJf "$archive" -C "$home"
    rm -f "$archive"
  fi
  if [[ ! -d "$home/src/.git" ]]; then
    git init --quiet "$home/src"
    git -C "$home/src" remote add origin "$NANO_REPO"
  fi
  # The commit is the hash of its content, so there is no archive to check apart.
  git -C "$home/src" fetch --quiet --depth 1 origin "$NANO_COMMIT"
  git -C "$home/src" -c advice.detachedHead=false checkout --quiet "$NANO_COMMIT"
  # skip-proofs: its Lean proofs need another toolchain, and they do not change the executable.
  (cd "$home/src" && ZIG_GLOBAL_CACHE_DIR="$home/zig-cache" sandbox-exec -p '(version 1)(allow default)(deny network*)' \
    "$zig" build nano -Doptimize=ReleaseFast -Dskip-proofs=true "-j${ZIG_JOBS:-4}")
  "$home/src/zig-out/bin/nano" --version
  echo "sha256:   $(shasum -a 256 "$home/src/zig-out/bin/nano" | cut -d' ' -f1)"
}

# download <repo> <revision> <folder> [file]
download() {
  if [[ ! -x "$VENV/bin/hf" ]]; then
    echo "There is no $VENV. See step 1 of the README." >&2
    exit 1
  fi
  local repo="$1" revision="$2" folder="$3"
  shift 3
  echo "repo:     $repo"
  echo "revision: $revision"
  # Over Hugging Face's own protocol, Xet, two downloads stopped for minutes without an error.
  HF_HUB_DISABLE_XET=1 "$VENV/bin/hf" download "$repo" "$@" --revision "$revision" --local-dir "$folder" --quiet > /dev/null
  grep -F "  $folder/" <<< "$WEIGHTS_SHA256" | shasum -a 256 -c -
}

case "${1:-}" in
  build) build ;;
  4bit)
    download "$MLX_4BIT_REPO" "$MLX_4BIT_REVISION" models/nanbeige-4bit &
    first=$!
    download "$GGUF_REPO" "$GGUF_REVISION" models/nanbeige-q4-gguf Nanbeige4.3-3B-Q4_K_M.gguf
    wait "$first"
    ;;
  bf16)
    # Without the repo's Python files: no engine here runs a model's own code.
    download "$BF16_REPO" "$BF16_REVISION" models/nanbeige-bf16 --include '*.json' --include '*.safetensors' --include tokenizer.model &
    first=$!
    download "$GGUF_REPO" "$GGUF_REVISION" models/nanbeige-bf16-gguf Nanbeige4.3-3B-BF16.gguf
    wait "$first"
    ;;
  *) echo "Usage: $0 build | 4bit | bf16" >&2; exit 1 ;;
esac
