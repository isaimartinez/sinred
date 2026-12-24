# mlx_lm.benchmark

Measured on this machine on 2026-12-23. Written by `scripts/bench-mlx.sh`.

| What | Value |
| --- | --- |
| Generation, median | **36.2 tokens/s** |
| Prompt reading, median | 207.1 tokens/s |
| MLX peak (`mx.get_peak_memory`) | 5.22 GB (base 1000) |
| Process peak (`/usr/bin/time -l`, peak memory footprint) | 5.27 GB (base 1024) |
| Peak resident memory (`/usr/bin/time -l`, maximum RSS) | 4.64 GB (base 1024) |
| Prompt and generation | 512 and 128 tokens, 5 runs |
| Model | `mlx-community/Qwen3-8B-4bit` |
| Versions | mlx-lm 0.32.2, mlx 0.33.0 |
| Mac | Apple M2 Pro, 32 GB, macOS 27.2.1 |

| Run | Prompt, tokens/s | Generation, tokens/s |
| --- | --- | --- |
| 1 | 207.6 | 36.2 |
| 2 | 206.8 | 36.2 |
| 3 | 206.3 | 36.1 |
| 4 | 207.6 | 36.2 |
| 5 | 207.1 | 36.2 |
