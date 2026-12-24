# Benchmarks

| File | Written by | What it measures |
| --- | --- | --- |
| [`mlx.md`](mlx.md) | `scripts/bench-mlx.sh` | `mlx_lm.benchmark`, the chat's runtime |
| [`mlx-8b.md`](mlx-8b.md) | `scripts/bench-mlx.sh mlx-community/Qwen3-8B-4bit benches/mlx-8b.md` | The same, with the 8B model of the [evals](../evals/README.md) |
| [`llama.md`](llama.md) | `scripts/bench-llama.sh` | llama.cpp's `llama-bench`, the comparison |
| [`nanoattention.md`](nanoattention.md) | `scripts/bench-nanoattention.sh` | MLX, llama.cpp and nanoattention with one model |

These files are an example, measured on 2026-12-23 and 2026-12-24 on a MacBook Pro M2 Pro with 32 GB. Running the scripts replaces them with your Mac's.

**How it is measured.** A 512-token prompt, 128 generated tokens and five runs. The median is published. The chat's server has to be off, and the scripts check that.

**So the two can be compared.** `mlx_lm.benchmark` generates after reading the prompt. By default `llama-bench` generates from an empty context, so here it is told to do it with 512 tokens already read (`-d 512`).

**Memory.** Each table names its counter. RSS is in both. llama.cpp's footprint leaves out the weights, because it reads them as a mapped file, so it is not comparable with MLX's.

**Three engines, one model.** `scripts/bench-nanoattention.sh` compares MLX, llama.cpp and [nanoattention](https://github.com/justrach/nanoattention). nanoattention cannot run the chat's Qwen3 4B, so all three run [Nanbeige4.3-3B](https://huggingface.co/Nanbeige/Nanbeige4.3-3B). Each one gets the same token ids, always picks the most likely token, and is timed from outside by the same clock. In BF16 the three have the same weights. In 4 bits, MLX and nanoattention read the same file and llama.cpp another quantization.

**Is nanoattention "token-identical"?** The phrase was not found in its repository, which claims parity for its own drafted decoding and for each model against its reference. So it was measured here, with 4 prompts of 256 greedy tokens:

- **Against llama.cpp, with the same weights (BF16): three of the four replies are identical** to the end. The other one parts at position 193.
- **Against MLX, none is.** In BF16 they part at positions 6 to 128 and in 4 bits at 68 to 98. llama.cpp in BF16 parts from MLX at the same four positions.
- **Every one of those differences is a tie.** The two tokens had exactly the same score in MLX. How each engine breaks a tie was not investigated.
- MLX was also made to write nanoattention's replies. In 4 bits, none of the 1024 tokens scored below its own first choice. In BF16, 3 did, by 0.25 at most.

In 4 bits, llama.cpp cannot be used for this: its weights are others.

**Are its speeds a fault of this harness?** nanoattention's own `nano bench` agrees, with a 512-token prompt and two repeats, tried by hand. In 4 bits it generated 15.3 tokens/s, and four other settings of its own gave 14.1 to 15.3. In BF16 it generated 12.1 tokens/s and read the prompt at 60, which is why the first token of the long prompt takes 9 seconds. Its other settings were not measured in BF16: another model was loaded during that check.

**Memory, again.** llama.cpp's footprint, and both of nanoattention's counters, are smaller than the weights they read. Do not compare them with MLX's.

```bash
./scripts/setup-nanoattention.sh build
```

```bash
./scripts/setup-nanoattention.sh 4bit
```

```bash
./scripts/setup-nanoattention.sh bf16
```

```bash
./scripts/bench-nanoattention.sh
```

**What these tables do not say.** Anything about quality, which is in [`evals/`](../evals/README.md), or about what happens after several minutes of work.
