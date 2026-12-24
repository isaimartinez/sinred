# Benchmarks

| File | Written by | What it measures |
| --- | --- | --- |
| [`mlx.md`](mlx.md) | `scripts/bench-mlx.sh` | `mlx_lm.benchmark`, the chat's runtime |
| [`mlx-8b.md`](mlx-8b.md) | `scripts/bench-mlx.sh mlx-community/Qwen3-8B-4bit benches/mlx-8b.md` | The same, with the 8B model of the [evals](../evals/README.md) |
| [`llama.md`](llama.md) | `scripts/bench-llama.sh` | llama.cpp's `llama-bench`, the comparison |
| [`nanoattention.md`](nanoattention.md) | `scripts/bench-nanoattention.sh` | MLX, llama.cpp and nanoattention with one model |

These files are an example, measured on 2026-12-23 on a MacBook Pro M2 Pro with 32 GB. Running the scripts replaces them with your Mac's.

**How it is measured.** A 512-token prompt, 128 generated tokens and five runs. The median is published. The chat's server has to be off, and the scripts check that.

**So the two can be compared.** `mlx_lm.benchmark` generates after reading the prompt. By default `llama-bench` generates from an empty context, so here it is told to do it with 512 tokens already read (`-d 512`).

**Memory.** Each table names its counter. RSS is in both. llama.cpp's footprint leaves out the weights, because it reads them as a mapped file, so it is not comparable with MLX's.

**Three engines, one model.** `scripts/bench-nanoattention.sh` compares MLX, llama.cpp and [nanoattention](https://github.com/justrach/nanoattention). nanoattention cannot run the chat's Qwen3 4B, so all three run [Nanbeige4.3-3B](https://huggingface.co/Nanbeige/Nanbeige4.3-3B). Each one gets the same token ids, always picks the most likely token, and is timed from outside by the same clock. In BF16 the three have the same weights. In 4 bits, MLX and nanoattention read the same file and llama.cpp another quantization. **BF16 has not been measured yet.**

**Is nanoattention "token-identical"?** The phrase was not found in its repository, which claims parity for its own drafted decoding and for each model against its reference. So it was measured here, with 4 prompts of 256 greedy tokens in 4 bits. All four replies part from MLX's, at positions 68 to 98, always where two tokens had exactly the same score in MLX. When MLX is made to write nanoattention's replies, 1002 of the 1024 tokens are its own first choice, 22 are tied with it and none is behind. So the text is not identical, and no token was one that MLX scored lower. How each engine breaks a tie was not investigated.

**Is its speed a fault of this harness?** nanoattention's own `nano bench` gave 15.3 tokens/s with a 512-token prompt, the same as here. Four other settings of its own, tried by hand with two repeats each, gave 14.1 to 15.3.

**Memory, again.** llama.cpp's footprint, and both of nanoattention's counters, are smaller than the weights they read. Do not compare them with MLX's.

```bash
./scripts/setup-nanoattention.sh build
```

```bash
./scripts/setup-nanoattention.sh 4bit
```

```bash
./scripts/bench-nanoattention.sh 4bit
```

**What these tables do not say.** Anything about quality, which is in [`evals/`](../evals/README.md), or about what happens after several minutes of work.
