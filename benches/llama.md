# llama-bench

Measured on this machine on 2026-12-23. Written by `scripts/bench-llama.sh`.

| What | Value |
| --- | --- |
| Generation, median | **51.7 tokens/s** |
| Prompt reading, median | 513.4 tokens/s |
| Process peak (`/usr/bin/time -l`, peak memory footprint) | 0.29 GB (base 1024) |
| Peak resident memory (`/usr/bin/time -l`, maximum RSS) | 2.66 GB (base 1024) |
| Prompt and generation | 512 and 128 tokens, 5 runs |
| Model | `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` |
| Versions | llama.cpp build 13368, commit 7b923e60a |
| Mac | Apple M2 Pro, 32 GB, macOS 27.2.1 |

| Run | Prompt, tokens/s | Generation, tokens/s |
| --- | --- | --- |
| 1 | 513.4 | 51.7 |
| 2 | 513.2 | 51.7 |
| 3 | 512.8 | 51.7 |
| 4 | 513.5 | 51.7 |
| 5 | 513.6 | 51.6 |
