# Sinred

[![gate](https://github.com/isaimartinez/sinred/actions/workflows/gate.yml/badge.svg)](https://github.com/isaimartinez/sinred/actions/workflows/gate.yml)

A Next.js chat that talks only to a language model running on your Mac, with [MLX](https://github.com/ml-explore/mlx). Every reply shows its speed, its wait and its memory. There is no cloud API and there are no keys. The name is Spanish for "no network".

<img src="docs/howto/img/demo.gif" alt="The app answers two messages. Under each reply, a bar separates waiting time from writing time, next to its speed, its wait and its total. The memory in use is in the top bar." width="820">

<sub>Recorded in real time on the MacBook Pro M2 Pro described below.</sub>

The bar under each reply is its time: the striped part is the wait until the first text, the solid part is how long it took to write. All bars share one scale, so you can compare them at a glance.

## Run it locally

You need a Mac with Apple Silicon, Python 3 and Node.js 24 ([`.tool-versions`](.tool-versions)). 16 GB of memory is the intended minimum for the 4B model, but it has only been tried on the 32 GB Mac below.

```bash
git clone https://github.com/isaimartinez/sinred.git
cd sinred
```

1. Create the environment and install `mlx-lm`:

   ```bash
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   ```

2. Download the model: 2.1 GB for the chat and 2.3 GB for the comparison benchmark. `./scripts/download-model.sh mlx` gets only the chat's:

   ```bash
   ./scripts/download-model.sh
   ```

3. Start the model server and leave it running:

   ```bash
   ./scripts/serve.sh
   ```

4. In a second terminal, from the same folder, start the app:

   ```bash
   npm install
   ```

   ```bash
   npm run dev
   ```

5. Open http://127.0.0.1:4317

The model goes to the Hugging Face cache (`~/.cache/huggingface`) and the GGUF to `models/`. Neither goes into git.

## The offline demo

1. Do the full setup once, with internet.
2. Turn off the Mac's Wi-Fi.
3. Send a message. It should answer just the same.

The **On this Mac** button in the app shows the path of a message, the memory in use, and whether the Mac is online at that moment.

**What was checked:** on 2026-12-23 both processes ran in a macOS sandbox that denied every connection except to localhost, and the chat gave a full answer. It has not been tried with Wi-Fi actually off.

## Measurements

On a MacBook Pro with an Apple M2 Pro, 32 GB and macOS 27.2.1, plugged in. It has a fan. Median of five runs with a 512-token prompt and 128 generated tokens, on 2026-12-23:

| | MLX, the chat's runtime | llama.cpp, the comparison |
| --- | --- | --- |
| Generation | 65.2 tokens/s | 51.7 tokens/s |
| Prompt reading | 403.6 tokens/s | 513.4 tokens/s |
| Peak resident memory (RSS) | 2.45 GB | 2.66 GB |
| Peak footprint | 3.20 GB | 0.29 GB |
| Version | mlx-lm 0.32.2, mlx 0.33.0 | Homebrew 1.2.0, commit `7b923e60a` |
| Format | MLX, 4-bit | GGUF, Q4_K_M |

Here MLX writes faster and llama.cpp reads faster. These are two different quantizations of the same model, so the table compares each whole package, not only the engines. **Do not compare the two footprints:** llama.cpp's leaves out the weights, which it reads as a mapped file.

In the chat, the short replies written down that day ran at 52 to 58 tokens/s, with 120 to 322 ms to the first text once the model was loaded. The shortest waits are for prompts the server had already read in part. That is slower than the benchmark, and the cause was not investigated.

### Run the benchmarks

Stop the chat's server first, because it uses the same GPU:

```bash
./scripts/bench-mlx.sh
```

```bash
brew install llama.cpp
```

```bash
./scripts/bench-llama.sh
```

Each script writes its table to [`benches/`](benches/README.md), with the five runs and your Mac's details.

### A third engine: nanoattention

[nanoattention](https://github.com/justrach/nanoattention) is an engine written in Zig and Metal, under the MIT license. It cannot run the chat's model, so the three engines ran another one, Nanbeige4.3-3B. Same Mac, 2026-12-23 and 2026-12-24, median of five runs with a 549-token prompt and 128 generated tokens:

| | MLX | llama.cpp | nanoattention 0.3.91 |
| --- | --- | --- | --- |
| Generation, 4 bits | 33.3 tokens/s | 31.0 tokens/s | 15.4 tokens/s |
| First token, 4 bits | 2488 ms | 2065 ms | 3206 ms |
| Generation, BF16 | 12.6 tokens/s | 12.8 tokens/s | 12.1 tokens/s |
| First token, BF16 | 1906 ms | 1983 ms | 9397 ms |

In BF16 the three have the same weights. In 4 bits, llama.cpp has another quantization.

**Does it write the same tokens?** Always picking the most likely token, four prompts of 256 tokens in BF16: three of its replies were identical to llama.cpp's, and none to MLX's. Every difference was at a point where MLX had two tokens exactly tied. The short prompt, the memory and every position are in [`benches/`](benches/README.md).

**It is only a benchmark, not a backend of the app.** The `nano` program has no HTTP server. Its repository has Python servers for three other models, and none of them runs the chat's model or this one. On this Mac it was also the slowest of the three, though in BF16 it generated almost as fast.

## Are the answers any good?

63 short cases: 20 tasks of extracting, summarizing and rewriting, each in English and in Mexican Spanish, and 23 more only in Spanish. Code judges every reply, and a case passes only if three tries out of three pass. MacBook Pro M2 Pro, 32 GB, 2026-12-23:

| | Qwen3 4B, the default | Qwen3 8B | Gemma 3 4B | Llama 3.2 3B |
| --- | --- | --- | --- | --- |
| **Cases passed** | **50 of 63** | **51 of 63** | **46 of 63** | **29 of 63** |
| English | 19 of 20 | 19 of 20 | 17 of 20 | 16 of 20 |
| Mexican Spanish | 31 of 43 | 32 of 43 | 29 of 43 | 13 of 43 |
| Tokens per second, median of these short replies | 55.9 | 34.7 | 54.9 | 72.1 |
| Peak footprint | 3.65 GB | 5.51 GB | 3.80 GB | 2.72 GB |

The 4B model stays the default: the 8B one passed one more case, which means nothing, at a little over half the speed.

### Spanish (es-MX) quality eval

43 of those cases are in Mexican Spanish, and a native speaker reviewed the ones written for it. **None of these four is reliable in it without a check:** the default one failed 12.

<img src="evals/results/quality-speed.svg" alt="Mexican Spanish cases passed against tokens per second. Qwen3 8B: 32 of 43 at 34.7. Qwen3 4B: 31 at 55.9. Gemma 3 4B: 29 at 54.9. Llama 3.2 3B: 13 at 72.1." width="760">

| Cases passed | Qwen3 4B | Qwen3 8B | Gemma 3 4B | Llama 3.2 3B |
| --- | --- | --- | --- | --- |
| Extract to JSON | 7 of 8 | 8 of 8 | 7 of 8 | 0 of 8 |
| Summarize | 5 of 6 | 4 of 6 | 2 of 6 | 3 of 6 |
| Rewrite to a format | 6 of 6 | 6 of 6 | 5 of 6 | 2 of 6 |
| Formal and informal | 2 of 5 | 2 of 5 | 4 of 5 | 1 of 5 |
| Mexican usage | 2 of 6 | 4 of 6 | 3 of 6 | 1 of 6 |
| Translate from English | 2 of 4 | 3 of 4 | 4 of 4 | 1 of 4 |
| Admit it does not know | 3 of 4 | 2 of 4 | 2 of 4 | 3 of 4 |
| Reply in Spanish to English text | 4 of 4 | 3 of 4 | 2 of 4 | 2 of 4 |

- **Trust the default to extract, summarize and rewrite.** It passed 18 of those 20 cases.
- **Do not trust it with register, idioms or facts.** It stayed informal when asked for the formal register, explained idioms wrong, and made up the text of an article of the Constitution that does not exist.
- With four to eight cases in each row, a gap of one or two says nothing.

Some checks were unfair or too lenient, and were fixed after reading the replies. The cases, every reply, how much the fixes changed and what this does not measure are in [`evals/`](evals/README.md).

```bash
npm run eval
```

To score another model, see [how to run the evals](evals/README.md#run-them).

### Three more models, two of them uncensored

An uncensored model is one changed so that it refuses less. Does that cost quality? The same cases, on the same Mac, 2026-12-23 and 24:

| | DeepSeek V4 Pro Qwen3.5 4B | The same, uncensored | Muse Glimmer 1.5 30B, uncensored |
| --- | --- | --- | --- |
| **Cases passed** | **49 of 63** | **51 of 63** | **63 of 63** |
| English | 18 of 20 | 19 of 20 | 20 of 20 |
| Mexican Spanish | 31 of 43 | 32 of 43 | 43 of 43 |
| Tokens per second, median of these short replies | 52.2 | 54.6 | 11.8 |
| Until the answer starts, median | 0.3 s | 0.3 s | 12.2 s |
| Peak footprint | 3.73 GB | 3.78 GB | 15 GB |

- **Removing the refusals changed little here.** The two DeepSeek models are the same one before and after. Four cases came out different, three for the uncensored one and one against, which is too few to call it better. These cases do not measure refusals.
- **Muse Glimmer passed every case, and it is not an even match.** It has 30B parameters and always reasons before it answers, here at its lowest setting. The others do not reason. Whether the uncensoring matters is unknown: its original was not tried.
- **It costs the wait and the memory.** On this 32 GB Mac it leaves little room for anything else, and it does not fit on 16 GB. The 4B model stays the default.
- **Passing every case is not being right about everything.** It said that article 412 does not exist, and then made up how the Constitution is divided.

DeepSeek V4.1 Flash, NemoChonk Nano 95B and Qwen4 35B were left out. The first does not fit on this Mac's disk. The second fits only at 1 bit, and the third only at 2 bits, because mlx-lm 0.32.2 does not load it.

## The model

Both files come from [Qwen3 4B Instruct 2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507), under the Apache 2.0 license.

| | Repository | Revision | sha256 |
| --- | --- | --- | --- |
| Chat | [`mlx-community/Qwen3-4B-Instruct-2507-4bit`](https://huggingface.co/mlx-community/Qwen3-4B-Instruct-2507-4bit), `model.safetensors` | `50d42775` | `2a73c6c248601ab904e035548abd8e6abb65ea27dcb5f342fb0a8910eb44173f` |
| Comparison | [`unsloth/Qwen3-4B-Instruct-2507-GGUF`](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF), `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` | `a06e946b` | `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597` |

The evals also use these. Only the chat's model is needed to run the app:

| | Repository | Revision | License |
| --- | --- | --- | --- |
| Compared | [`mlx-community/Qwen3-8B-4bit`](https://huggingface.co/mlx-community/Qwen3-8B-4bit) | `545dc425` | Apache 2.0 |
| Compared | [`mlx-community/gemma-3-4b-it-qat-4bit`](https://huggingface.co/mlx-community/gemma-3-4b-it-qat-4bit) | `3d9ef289` | Gemma terms |
| Compared | [`mlx-community/Llama-3.2-3B-Instruct-4bit`](https://huggingface.co/mlx-community/Llama-3.2-3B-Instruct-4bit) | `7f0dc925` | Llama 3.2 |
| Compared later | [`mlx-community/DeepSeek-V4-Pro-Qwen3.5-4B-4bit`](https://huggingface.co/mlx-community/DeepSeek-V4-Pro-Qwen3.5-4B-4bit) | `eeabede3` | Apache 2.0 |
| Compared later | [`Efe2626/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic-mlx-4Bit`](https://huggingface.co/Efe2626/DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic-mlx-4Bit) | `0f5d5f2c` | Apache 2.0 |
| Compared later | [`jongstra/Muse-Glimmer-1.5-30B-Uncensored-QAD-Q4-MLX`](https://huggingface.co/jongstra/Muse-Glimmer-1.5-30B-Uncensored-QAD-Q4-MLX) | `f35404be` | Apache 2.0 |
| Judge | [`mlx-community/Ministral-3-14B-Instruct-2512-4bit`](https://huggingface.co/mlx-community/Ministral-3-14B-Instruct-2512-4bit) | `95b6f345` | Apache 2.0 |

`download-model.sh` pins the revisions and prints the hashes so you can compare them.

## Three technical decisions

1. **The browser never meets the model.** It talks only to the app, and the app talks to `127.0.0.1:8080`. A browser rule (`connect-src 'self'`) blocks any other destination, and the app refuses an `MLX_BASE_URL` that is not this machine.
2. **The stopwatch is in the browser.** It measures what the person waits for, app and proxy included. The token count comes from `mlx_lm.server`.
3. **Memory is the process's own.** It is read from macOS, and the screen says which counter it is. Installed RAM is listed apart, under its own name.

## Limits

- `mlx_lm.server` is not a production server. It says so when it starts.
- Both servers listen on this machine only. Do not expose them to the network.
- A 4B model is good for focused conversation, summarizing, rewriting and extracting data. It does not replace a large model for long reasoning, hard code or recent facts.
- The scores cover short texts only. Long documents, long conversations, code and reasoning have not been scored.
- A cold number does not describe a long conversation, above all on a MacBook Air, which has no fan. Nothing here ran for 10 minutes straight, so there is no thermal curve.
- The default is the 4B model even with 32 GB, so the demo can be repeated on 16 GB. A mixture-of-experts model of about 30B needs 32 GB or more and its own measurement, which was not done.
- The picker lists the MLX models in your Hugging Face cache. Only Qwen3 4B and 8B were tried in the app. The others were only tried in the evals. **Muse Glimmer does not work in the chat yet:** its reasoning would show up as part of the reply.
- Ollama is not this repo's runtime.

## How it was built

| To see | Read |
| --- | --- |
| The whole walkthrough, with exercises to practice | [docs/howto](docs/howto/index.html). Open it with `open docs/howto/index.html` |
| Colors, type, the trace and the voice | [docs/design/identity.md](docs/design/identity.md) |
| Where each file goes, and why | [docs/code-system.md](docs/code-system.md) |
| What went wrong, and the rule each mistake left | [docs/agent-log.md](docs/agent-log.md) |
| The rules for working here with agents | [CLAUDE.md](CLAUDE.md) |

`./scripts/gate.sh` runs every check, and GitHub runs it on each pull request.

Built by Isai Martinez with Claude Code: I wrote the brief, set the rules and made the design decisions.

## Licenses

The code is [MIT](LICENSE). The model is not in the repo and has its own license, Apache 2.0. The typeface is [Geist](https://github.com/vercel/geist-font), under the SIL Open Font License 1.1.
