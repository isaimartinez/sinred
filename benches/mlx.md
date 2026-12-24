# mlx_lm.benchmark

Measured on this machine on 2026-12-23. Written by `scripts/bench-mlx.sh`.

| What | Value |
| --- | --- |
| Generation, median | **65.2 tokens/s** |
| Prompt reading, median | 403.6 tokens/s |
| MLX peak (`mx.get_peak_memory`) | 2.99 GB (base 1000) |
| Process peak (`/usr/bin/time -l`, peak memory footprint) | 3.20 GB (base 1024) |
| Peak resident memory (`/usr/bin/time -l`, maximum RSS) | 2.45 GB (base 1024) |
| Prompt and generation | 512 and 128 tokens, 5 runs |
| Model | `mlx-community/Qwen3-4B-Instruct-2507-4bit` |
| Versions | mlx-lm 0.32.2, mlx 0.33.0 |
| Mac | Apple M2 Pro, 32 GB, macOS 27.2.1 |

| Run | Prompt, tokens/s | Generation, tokens/s |
| --- | --- | --- |
| 1 | 402.2 | 65.3 |
| 2 | 404.4 | 65.2 |
| 3 | 403.6 | 65.2 |
| 4 | 403.2 | 65.2 |
| 5 | 404.1 | 65.2 |
