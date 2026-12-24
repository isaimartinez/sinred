# Benchmarks

| File | Written by | What it measures |
| --- | --- | --- |
| [`mlx.md`](mlx.md) | `scripts/bench-mlx.sh` | `mlx_lm.benchmark`, the chat's runtime |
| [`mlx-8b.md`](mlx-8b.md) | `scripts/bench-mlx.sh mlx-community/Qwen3-8B-4bit benches/mlx-8b.md` | The same, with the 8B model of the [evals](../evals/README.md) |
| [`llama.md`](llama.md) | `scripts/bench-llama.sh` | llama.cpp's `llama-bench`, the comparison |

The three files in the repo are an example, measured on 2026-12-23 on a MacBook Pro M2 Pro with 32 GB. Running the scripts replaces them with your Mac's.

**How it is measured.** A 512-token prompt, 128 generated tokens and five runs. The median is published. The chat's server has to be off, and the scripts check that.

**So the two can be compared.** `mlx_lm.benchmark` generates after reading the prompt. By default `llama-bench` generates from an empty context, so here it is told to do it with 512 tokens already read (`-d 512`).

**Memory.** Each table names its counter. RSS is in both. llama.cpp's footprint leaves out the weights, because it reads them as a mapped file, so it is not comparable with MLX's.

**What these tables do not say.** Anything about quality, which is in [`evals/`](../evals/README.md), or about what happens after several minutes of work.
