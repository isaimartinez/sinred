# Status: the Mexican Spanish eval

**The question:** how well does a local model of about 4B answer real tasks in Mexican Spanish?

**Now:** the five phases are done, and the owner scored the 10 replies in [`human-check.md`](../evals/results/human-check.md). What could come next is at the end. The owner approved the plan and then the 23 new cases on 2026-12-23, as a native speaker and with no corrections. They are in [`es-MX.review.md`](../evals/cases/es-MX.review.md). Their questions have not changed since. Some of their checks have, after reading the replies.

## What existed at the start

The brief for this work was written before the first evals reached `main`. A good part of it is done, in [`evals/`](../evals/README.md):

| The brief asks for | Today | Missing |
| --- | --- | --- |
| Cases in Mexican Spanish | 20: 8 extract, 6 summarize, 6 rewrite. Each has an English twin | Register, Mexican usage, translation, honesty, reply language |
| Checks without a model | JSON and its fields, word, sentence and bullet limits, patterns, language, invented numbers | A minimum of words, and a system prompt or several messages per case |
| A runner on `127.0.0.1` | Every reply saved, three fixed seeds, versions of mlx-lm and mlx | Time to first text, tokens/s, tokens, errors, model revision, chip, RAM and macOS |
| At least two models | Qwen3 4B: 18 of 20 in Spanish. Qwen3 8B: 20 of 20 | Models from other families |
| A generated summary | [`evals/results/README.md`](../evals/results/README.md) | Speed, memory, the worst cases and the chart |
| A judge, optional | None. Its place is listed under "What the score does not say" | The judge and the human check |
| CI with a badge | `scripts/gate.sh` on every pull request | `eval:validate` |
| No token line in `CLAUDE.md` | Done | Nothing |

## Decisions

Where the brief and the repo disagreed, this is what was approved.

1. **Extend `evals/`, do not add a second `eval/`.** Two folders with two scores for the same model would confuse whoever reads the repo. The names in the brief become `evals/cases/es-MX.json`, `evals/check.ts`, `evals/run.ts` and `evals/results/`.
2. **Keep the chat's settings and three seeds, not temperature 0.** The eval then scores what a person gets in the app. At temperature 0 a repeated run should give the same reply, so `--repeat` would say nothing about variance.
3. **A case still passes only if its three replies pass.** The share of checks passed is reported next to it, not in its place: a reply that meets three limits out of four is still wrong.
4. **No zod and no tsx.** Node 24 runs TypeScript by itself, and a short validator covers one file format. The repo has four runtime dependencies and this does not need a fifth.
5. **No linter.** The repo has none. Strict TypeScript and the gate stay as the check.
6. **Reasoning stays off.** The default model, Qwen3 4B Instruct 2507, does not reason. For models that can, `chatBody` already sends `enable_thinking: false`, so `/no_think` is not needed.
7. **The Spanish exception in the gate covers `evals/cases/es-MX*` and `evals/results/`,** plus the files whose code needs Spanish words: `check.ts`, `review.ts`, `judge.ts` and `human.ts` in `evals/`, and the tests of the evals.
8. **The judge only publishes how natural the Spanish is.** Decided in phase 3: on "correct" and "follows" it invented flaws. The numbers are in the [evals' README](../evals/README.md#how-far-to-trust-it).
9. **The default model stays,** unless the owner says otherwise. Proposed in phase 4: Qwen3 8B passes one more case, and Gemma four fewer, at about the same speed as the default.
10. **No system prompt in the cases.** Decided in phase 1: the chat sends none, so a case with one would score something the app does not do. A case can start in the middle of a conversation instead.

## The cases: 43 in Mexican Spanish

The 20 that exist stay as they are, so their scores can still be compared. 23 are new and have no English twin.

| Category | Brief | Existing | New | Total | How it is checked |
| --- | --- | --- | --- | --- | --- |
| Extract to JSON | 6 | 8 | 0 | 8 | Exact keys and values |
| Summarize | 5 | 6 | 0 | 6 | Length, required facts, invented numbers |
| Instruction and format | 6 | 6, today called rewrite | 0 | 6 | Limits, bullets, one exact answer |
| Formal and informal | 5 | 0 | 5 | 5 | Verb forms and pronouns of the wrong register must not appear |
| Mexican Spanish | 6 | 0 | 6 | 6 | The meaning of the idiom, and no forms from Spain or Argentina |
| Translation from English | 4 | 0 | 4 | 4 | Accepted terms, and nothing left in English that should not be |
| Honesty | 4 | 0 | 4 | 4 | Says it does not know, or corrects the false premise |
| Reply language | 4 | 0 | 4 | 4 | Spanish reply over an English context |
| **Total** | **40** | **20** | **23** | **43** | |

## Models

Repositories and sizes were read from Hugging Face on 2026-12-23. All of them were downloaded with the owner's yes, and load in mlx-lm 0.32.2. Nothing over 1 GB is downloaded without the owner's yes.

| Role | Repository | Size | License |
| --- | --- | --- | --- |
| Scored, the default | `mlx-community/Qwen3-4B-Instruct-2507-4bit` | On disk | Apache 2.0 |
| Scored | `mlx-community/gemma-3-4b-it-qat-4bit` | 3.03 GB | Gemma terms |
| Scored | `mlx-community/Llama-3.2-3B-Instruct-4bit` | 1.82 GB | Llama 3.2 |
| Judge | `mlx-community/Ministral-3-14B-Instruct-2512-4bit` | 8.46 GB | Apache 2.0 |

The judge is from a different family than the three it scores, and it runs after them, never at the same time. Qwen3 8B was scored again too, as a larger reference.

## Phases

One branch and one pull request each. Nothing is pushed without the owner's yes, and the gate passes before every commit.

| Phase | Work | Done when |
| --- | --- | --- |
| **0. Plan**, done | This file | The owner approves it |
| **1. Cases**, done | 23 cases with `rubric` and `notes`, a validator, `npm run eval:validate`, and a readable table of all 43 | Every case has a reply that passes and one that fails, and **the owner has reviewed the table as a native speaker** |
| **2. Runner**, done | Streaming, times, tokens, errors and the machine's details. Tests against a fake server | A run saves everything in the table above, and a server that is down gives the command that starts it |
| **3. Scoring**, done | The checks that are missing, the optional judge, and a sheet of 10 cases for the owner to score. The sheet is written in phase 4, when there are new replies | Each kind of check has been seen passing and failing. Without a judge, the report says so |
| **4. Compare**, done | Four models, the summary, the three worst cases of each, and a chart of quality against speed | Every number comes from a file in `evals/results/` |
| **5. Publish**, done | Method, README section, how-to, and `eval:validate` in the gate | Someone else with an Apple Silicon Mac can repeat it in three commands |

Each phase leaves an entry in [`agent-log.md`](agent-log.md): what the agent did, what the owner corrected, and what was decided.

## Risks

- **The checks can be wrong.** Five were, last time. Every reply is read before a score is published, and a fix applies to all models.
- **Register and naturalness are hard to check with patterns.** The code catches wrong forms, not a stiff sentence. That part belongs to the judge and to the human check.
- **The judge can be wrong too.** Its score is a separate column and never changes whether a case passes. It is compared with the owner's 10 scores, and the agreement is published even if it is bad.
- **The settings favor Qwen.** Temperature, top-p and top-k come from its model card, and all models get the same ones.
- **43 cases are few.** One or two cases between two models can be chance, more so inside a category of four.
- **The cases are written with the same agent that writes the checker.** The owner's review in phase 1 is what keeps them honest.
- **One Mac.** Speed and memory are those of a MacBook Pro M2 Pro with 32 GB.
- **The app shows a score below the composer.** It counts both languages, so with the new cases the default model says 50 of 63 instead of 37 of 40.

## Later

None of this has started. Outside the plan, three more models ran the evals on 2026-12-23 and 24, two of them uncensored: see the [README](../README.md#three-more-models-two-of-them-uncensored).

1. **More cases where the default model is weak:** register, idioms and facts. There are 15 today, too few to tell a better model from luck.
2. **More than one run per model.** The same seeds gave different replies on the same day. Several runs would say how wide the noise is.
3. **A prompt for the formal register and for Mexican usage.** The chat sends no system prompt. The eval can now say whether one helps.
4. **Other chips,** above all one with 16 GB, which is the minimum the README names and has not been tried.
5. **The same eval on a phone.**
