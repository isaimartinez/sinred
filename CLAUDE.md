# Sinred

A local Next.js chat on top of `mlx_lm.server`. Start every session by reading this file.

| Where | What |
| --- | --- |
| `README.md` | Setup, measurements and limits |
| `docs/code-system.md` | Where each file goes, and which way imports go. Read it before adding one |
| `docs/design/identity.md` | Colors, type, the trace and the voice |
| `evals/README.md` | How the answers are scored |
| `docs/agent-log.md` | What went wrong |

## What does not change

- Everything runs on `127.0.0.1`: the app on 4317 and the model on 8080. Nothing listens on every interface.
- No Ollama, no LM Studio, no cloud API, no keys.
- The weights never go into git.
- No sign-in, no database and no second chat runtime.

## Rules

- Everything in the repository and on GitHub is in English: docs, comments, the interface and commits. `scripts/gate.sh` checks it. The evals' Spanish cases and the replies to them are the only exception.
- Never invent a result. If something was not checked, say so: "not measured", "not tried".
- A number comes with its Mac, its date and its counter. Never copy one from another machine.
- A check is not trusted until it has been seen failing.
- Strict TypeScript, no `any`.
- Colors are written only in the `:root` block of `app/globals.css`. The contrast test reads that block.
- `lib/mlx.ts` is the only door to the model, and `lib/mac.ts` the only one that reads processes.
- Every state has its screen: empty, no server, no model, writing, stopped and failed.
- Commits follow Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `ci:`. Changes go in small pull requests, and `main` only gets what passes the gate.
- When something goes wrong, add it to `docs/agent-log.md` with the rule it leaves.

## Commands

```bash
npm run dev          # the app, at http://127.0.0.1:4317
./scripts/serve.sh   # the model, at http://127.0.0.1:8080
npm run eval         # score the model's answers
./scripts/gate.sh    # every check
```
