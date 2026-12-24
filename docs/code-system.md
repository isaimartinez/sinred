# Code system

Where each kind of file goes, and why. It is the counterpart of [`design/identity.md`](design/identity.md): that file says how the app looks, this one says how it is organized.

## The rules

1. **One door per thing.** Only `lib/mlx.ts` talks to the model. Only `lib/mac.ts` reads the Mac's processes. The benchmarks start their own engines, and the app never imports from `benches/`.
2. **Routes are thin.** They check who is asking and what was sent, call `lib` and answer.
3. **What computes does not read the clock.** `lib/metrics.ts` is given the times, so it can be tested without waiting.
4. **What draws does not fetch.** Components get everything through props. `app/page.tsx` and `lib/use-chat.ts` do the fetching.
5. **A file is named after what it does,** in kebab-case.

## The map

```
app/
  page.tsx            the screen: joins state and panels
  layout.tsx          language, typeface and title
  globals.css         the design's values and all the styles
  api/chat/           validates, calls the model and forwards the stream
  api/health/         whether there is a server, which models and which version
  api/metrics/        the process's memory and the Mac's details
components/
  chat-panel.tsx      conversation, notices, model picker and composer
  reply-metrics.tsx   the trace, its numbers and the details of a reply
  mac-status.tsx      top bar: memory, the path of a message and the Mac
  facts.tsx           a list of names and values
lib/
  mlx.ts              server: the only door to mlx_lm.server
  mac.ts              server: chip, macOS and the process's memory
  use-chat.ts         browser: turns, stream and stopwatch
  metrics.ts          pure: the arithmetic and the formats
  sse.ts              pure: reads the stream
  text.ts             pure: the minimal Markdown
  scores.json         written by the evals: what the note by the composer says
  types.ts            what crosses between server and browser
scripts/              download, serve, measure and check
tests/                one file per subject, with node --test
benches/              the tables the scripts write, and the comparison with nanoattention
  engines.ts          starts MLX, llama.cpp or nanoattention and times each token
  mlx-worker.py       mlx-lm behind the same line protocol as nanoattention
  comparison.ts       pure: medians, the first different token and the page
  run.ts              measures one engine and saves its raw result
evals/                the cases, the checker and every reply that was scored
```

The brief asked for `lib/mlx.ts` and `lib/metrics.ts`. The rest was split out because `mac.ts` uses Node modules that must not reach the browser, and because pure code is easy to test alone.

`AGENTS.md` is not edited: `next dev` writes it, and writes it again if it is missing. This repo's rules are in `CLAUDE.md`.

## Which way imports go

```mermaid
flowchart LR
    page[app/page.tsx] --> components --> pure[metrics, sse, text]
    page --> hook[lib/use-chat.ts] --> pure
    routes[app/api] --> server[lib/mlx.ts, lib/mac.ts]
    page -. fetch .-> routes
    server -. 127.0.0.1:8080 .-> mlx[mlx_lm.server]
```

Nothing on the browser's side imports `mlx.ts` or `mac.ts`. The two sides talk over HTTP, with the shapes in `types.ts`.

## Where does it go?

| Thing | Place |
| --- | --- |
| A color, or a size used more than once | `:root` in `app/globals.css`, and its row in `identity.md` |
| A new pair of colors | Also `tests/contrast.test.ts` |
| A new detail of the Mac | `lib/mac.ts`, `Mac` in `types.ts` and a row in `mac-status.tsx` |
| A new metric per reply | `replyMetrics` in `lib/metrics.ts`, with its test |
| A model parameter | `chatBody` in `lib/mlx.ts`. The chat and the evals share it, so run the evals again |
| A new eval case | Both files in `evals/cases/`, with a good and a bad reply. The tasks that are only about Spanish go in `es-MX.json` alone. Then `npm run eval:review` |
| A personal setting | `.env`, with its line in `.env.example` |
| A state of the conversation | `Turn` in `lib/use-chat.ts` |

## The three routes

| Route | Answers | Errors |
| --- | --- | --- |
| `POST /api/chat` | The stream of `mlx_lm.server`, untouched | 400 if the body or the model is not valid, 403 if another site asks, 500 if `MLX_BASE_URL` is not local, 502 and 503 if the model fails |
| `GET /api/health` | `Health`: `ready`, `server-down` or `model-missing`, with the command that fixes it | 403, 500 |
| `GET /api/metrics` | `SystemMetrics`. `memory` is `null` if there is no server | 403, 500 |

Except for the 403, which has no body, an error always has the shape `{ error, fix }`. `fix` is a command to copy, or `null`.

## Where each number comes from

| Number | How |
| --- | --- |
| First text | From sending to the first chunk with text, with `performance.now()` in the browser |
| Tokens per second | `(tokens - 1) / (end - first text)`. The first token arrives with the first text, so that time produced only the others |
| Tokens | `usage.completion_tokens` from `mlx_lm.server`. If the reply is stopped it never arrives, and it is not made up |
| Memory | `phys_footprint` from `/usr/bin/footprint`, for the process listening on the model's port |
| Peak | `phys_footprint_peak`: the highest since the process started. `mlx_lm.server` does not expose a peak per reply |

## What keeps it on this machine

| Layer | Where |
| --- | --- |
| Both servers listen on `127.0.0.1` | `package.json`, `scripts/serve.sh` |
| Only a URL on this machine is accepted | `assertLocalUrl` in `lib/mlx.ts` |
| Another page open in the browser cannot use the API | `isOwnRequest` in `lib/mlx.ts` |
| The browser cannot call another host | `connect-src 'self'` in `next.config.ts` |
| The model server does not ask Hugging Face | `HF_HUB_OFFLINE=1` in `scripts/serve.sh` |
| A model that is not on the list is not loaded | `app/api/chat/route.ts` |
