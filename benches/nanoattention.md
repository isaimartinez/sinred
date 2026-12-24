# nanoattention against MLX and llama.cpp

Written by `scripts/bench-nanoattention.sh`. The runs and the token ids are in [`results/nanoattention/`](results/nanoattention/).

## BF16: the same weights in all three

| | MLX | llama.cpp | nanoattention |
| --- | --- | --- | --- |
| Generation, 51-token prompt | 12.9 tokens/s | 12.9 tokens/s | 12.4 tokens/s |
| First token, 51-token prompt | 396 ms | 230 ms | 1012 ms |
| Generation, 549-token prompt | 12.6 tokens/s | 12.8 tokens/s | 12.1 tokens/s |
| First token, 549-token prompt | 1906 ms | 1983 ms | 9397 ms |
| Peak footprint | 8.81 GB | 0.45 GB | 0.84 GB |
| Peak resident memory (RSS) | 7.28 GB | 8.15 GB | 0.86 GB |
| Timed runs with the same tokens as the first | 10 of 10 | 10 of 10 | 10 of 10 |
| Load average, before and after | 2.5 and 6.6 | 4.0 and 1.6 | 1.6 and 2.4 |
| Weights | `models/nanbeige-bf16` | `models/nanbeige-bf16-gguf/Nanbeige4.3-3B-BF16.gguf` | `models/nanbeige-bf16` |
| Version | mlx-lm 0.32.2, mlx 0.33.0 | 1.2.0 (build 13368, commit 7b923e60a) | nano 0.3.91, commit 2b1311744 |

Apple M2 Pro, 32 GB, macOS 27.2.1. 2026-12-24. Medians of 5 runs.

Greedy decoding, position of the first different token (0 is the first one generated):

| Prompt | nanoattention and MLX | nanoattention and llama.cpp | llama.cpp and MLX |
| --- | --- | --- | --- |
| short | **31** of 256 (margin 0.000) | none in 256 | **31** of 256 (margin 0.000) |
| long | **6** of 256 (margin 0.000) | none in 256 | **6** of 256 (margin 0.000) |
| code | **78** of 256 (margin 0.000) | **193** of 256 | **78** of 256 (margin 0.000) |
| math | **128** of 256 (margin 0.000) | none in 256 | **128** of 256 (margin 0.000) |

MLX was then made to write each reply, to see what it would have chosen at every step:

| Reply of | MLX's first choice | Tied with it | Behind it |
| --- | --- | --- | --- |
| MLX, as a control | 1024 | 0 | 0 |
| llama.cpp | 992 | 30 | 2 |
| nanoattention | 987 | 34 | 3 |

## 4 bits: llama.cpp has other weights

| | MLX | llama.cpp | nanoattention |
| --- | --- | --- | --- |
| Generation, 51-token prompt | 35.1 tokens/s | 31.6 tokens/s | 16.3 tokens/s |
| First token, 51-token prompt | 348 ms | 230 ms | 372 ms |
| Generation, 549-token prompt | 33.3 tokens/s | 31.0 tokens/s | 15.4 tokens/s |
| First token, 549-token prompt | 2488 ms | 2065 ms | 3206 ms |
| Peak footprint | 4.35 GB | 0.45 GB | 0.84 GB |
| Peak resident memory (RSS) | 3.29 GB | 3.06 GB | 0.86 GB |
| Timed runs with the same tokens as the first | 10 of 10 | 10 of 10 | 10 of 10 |
| Load average, before and after | 0.8 and 1.7 | 2.0 and 0.8 | 2.0 and 2.0 |
| Weights | `models/nanbeige-4bit` | `models/nanbeige-q4-gguf/Nanbeige4.3-3B-Q4_K_M.gguf` | `models/nanbeige-4bit` |
| Version | mlx-lm 0.32.2, mlx 0.33.0 | 1.2.0 (build 13368, commit 7b923e60a) | nano 0.3.91, commit 2b1311744 |

Apple M2 Pro, 32 GB, macOS 27.2.1. 2026-12-23. Medians of 5 runs.

Greedy decoding, position of the first different token (0 is the first one generated):

| Prompt | nanoattention and MLX | nanoattention and llama.cpp | llama.cpp and MLX |
| --- | --- | --- | --- |
| short | **68** of 256 (margin 0.000) | **26** of 256 | **26** of 256 (margin 0.250) |
| long | **87** of 256 (margin 0.000) | **56** of 256 | **56** of 256 (margin 0.250) |
| code | **78** of 256 (margin 0.000) | **98** of 256 | **78** of 256 (margin 0.000) |
| math | **98** of 256 (margin 0.000) | **13** of 256 | **13** of 256 (margin 1.750) |

MLX was then made to write each reply, to see what it would have chosen at every step:

| Reply of | MLX's first choice | Tied with it | Behind it |
| --- | --- | --- | --- |
| MLX, as a control | 1024 | 0 | 0 |
| llama.cpp | 935 | 19 | 70 |
| nanoattention | 1002 | 22 | 0 |

The margin is how far MLX's first choice was ahead of its second at that position, in log-probability. Close to 0, rounding is enough to change the token. After the first difference each engine is continuing a different text, so later tokens are not compared.
