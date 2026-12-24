# Evals

Does the model do the job the README says it is good for? 63 cases. 20 tasks are asked in English and in Mexican Spanish: 8 of extracting data, 6 of summarizing and 6 of rewriting. 23 more are only in Mexican Spanish, and a native speaker reviewed them: register, Mexican usage, translation, honesty and the language of the reply. The scores are in [`results/`](results/README.md).

## Run them

Three commands on a Mac with Apple Silicon, after [steps 1 and 4 of the setup](../README.md#run-it-locally). Leave the second one running and use another terminal for the third, which takes about 3 minutes on an M2 Pro:

```bash
./scripts/download-model.sh mlx
```

```bash
./scripts/serve.sh
```

```bash
npm run eval
```

This writes over the saved run of that model in `results/`, and `git diff` then shows what changed.

To score another one, download it with `8b` (4.3 GB), `gemma` (3.0 GB), `llama` (1.8 GB), `deepseek` (two models, 6.1 GB) or `glimmer` (16.5 GB) instead of `mlx`. Then start the server with it and add its name:

```bash
MODEL_ID=mlx-community/Qwen3-8B-4bit ./scripts/serve.sh
```

```bash
npm run eval -- mlx-community/Qwen3-8B-4bit
```

## What a run saves

Each reply, its verdict and its times: first text, total, tokens and tokens per second, measured like the chat does. Also the model's revision, the settings, the versions, the Mac and the memory of the server's process.

- **The first text only counts on the first try.** The server remembers the prompt, so the other two start about ten times sooner: 37 ms against 370 in the first case tried.
- **The memory peak is the highest since the server started.** That is why each model gets its own.
- A request that fails is saved with its reason and does not pass. If the server goes down, the run stops and saves nothing.

## A model that reasons out loud

Muse Glimmer 1.5 always reasons before it answers. Its template has no switch for it, so it runs at its lowest setting, and `mlx_lm.server` 0.32.2 sends the reasoning as part of the text. [`runner.ts`](runner.ts) separates the two:

- **Only the answer is scored.** The reasoning is saved next to it, as `thinking`. If the model runs out of tokens before it answers, the reply is empty and fails.
- **The first text is the first of the answer,** because that is what a person waits for. The tokens per second count both parts.

It passed all 63 cases. To see whether the checks still worked, each case was given the reply to the next one: none of the 63 passed.

## Changing the cases

`npm run eval:validate` finds mistakes in the case files, and `npm run eval:review` writes [the page for reviewing them](cases/es-MX.review.md).

## How a reply is judged

By code. No model has a say in whether a case passes. [`check.ts`](check.ts) looks at what can be checked:

- **Extract:** the reply is JSON and nothing else, with exactly the keys asked for and their values.
- **Summarize and rewrite:** the length asked for, the facts that must be there, the ones that must not, the language, and no number that is not in the text.
- **Two rewrites have one right answer,** and it is compared letter by letter, accents included.

Each case runs three times, with the same settings as the chat and three fixed seeds. **A case passes only if all three replies pass:** a task that works two times out of three cannot be relied on.

Each case also carries a reply that must pass and one that must fail. `tests/evals.test.ts` runs them, so a check that stops catching errors is noticed.

## The judge

Code cannot tell whether a sentence sounds like someone from Mexico. For that, a larger local model can read the Spanish replies and score from 1 to 5 how natural they are. [`judge.ts`](judge.ts) has the exact prompt.

- **It never changes whether a case passes.** Its score is a separate row, and without a judge it says "no judge".
- It reads 32 of the 43 Spanish cases, only the first try. JSON and the cases with one right answer are settled by code.
- It is Ministral 3 14B, from another family than the models it scores, at temperature 0. It is not told which model wrote the reply.
- An answer that is not exactly the JSON asked for counts as no opinion, not as a low score.

```bash
./scripts/download-model.sh judge
```

```bash
MODEL_ID=mlx-community/Ministral-3-14B-Instruct-2512-4bit ./scripts/serve.sh
```

```bash
npm run eval:judge
```

### How far to trust it

`npm run eval:judge -- --calibrate` gives it replies whose quality is already known. On 2026-12-23:

| It was given | The better reply got more |
| --- | --- |
| 10 pairs that say the same, one as in Mexico and one not | 9 of 10 on "natural". Means of 4.8 and 2.6 |
| The good and the bad reply of 32 cases | 24 of 32 on "correct" and "follows" |

**That is why only "natural" is published.** On the other two it invented flaws, such as a missing currency symbol that was there. They stay in the saved files, and code decides those questions anyway.

The pairs are in [`es-MX.natural.json`](cases/es-MX.natural.json). They are few, their differences are easy to see, and the agent that wrote the prompt wrote them too. A first prompt got 7 of 10. The prompt was changed once, and none of the example words in it are in the pairs.

**On real replies it says less.** The four models got between 4.0 and 4.4 of 5, too close to rank them. Reading its reasons, it was right about two Argentine forms that code had let through. It was wrong to take points from plain, correct replies because they had no slang, which its prompt forbids. Use it to find replies worth reading, not to choose a model.

The other check is a person. `npm run eval:human` writes a sheet with 10 replies for a person to score, without saying who wrote them or what the judge thought, and then compares. The owner of this repo, a native speaker, filled in [the one here](results/human-check.md) on 2026-12-23:

| | Same score | Within one point |
| --- | --- | --- |
| Correct | 8 of 10 | 8 of 10 |
| **Natural, the one that is published** | **7 of 10** | **8 of 10** |
| Follows | 7 of 10 | 7 of 10 |

**That does not prove the judge is good.** The person gave a 5 for natural to 7 of the 10, so a judge that always said 5 would have matched just as often. In two replies the judge gave a 2 where the person gave a 4 and a 5. Ten replies, most of them good, are too few to say more.

The sheet also corrected the code: it had failed a reply that the person scored 5 for correct. That check was fixed.

## What the score does not say

- Whether every detail is true. An invented number is caught, but an invented reason is not: one passing reply added "as the deadline is approaching", which the text never said.
- Whether a text reads well. A stiff or slightly rude rewrite can pass: both models have a passing "polite" message that still opens with "your report is late again".
- Whether the Spanish sounds Mexican. One reply used a verb form from Argentina and passed.
- Anything about long documents, long conversations, code or reasoning. Every text here is a short paragraph.
- Anything about small differences. **The same model with the same seeds does not always repeat itself:** on the first 40 cases, a second run on the same day gave 112 and 113 identical replies of 120, and Qwen3 8B went from 39 cases to 37. Why was not looked into. A gap of two or three cases between two models says nothing.
- That the settings suit every model. All of them get the ones from Qwen3's model card.
- That a passing sentence is well written. The two DeepSeek models passed with broken grammar in an invitation to watch a match, and with a translation that lost its "it". Muse Glimmer passed a translation that moved "yesterday" to the wrong verb. These checks were left as they are.
- How often a model refuses. Two of the models are uncensored, and no case here asks for something a model would refuse.

The uncensored DeepSeek ran twice, because the Mac was busy the first time and its speed could not be compared. All 189 replies came out identical, so its 51 cases did not change. The saved run is the second one.

## When a check is wrong

The cases were committed before any model ran. Reading every reply then showed five checks that failed good answers:

- Two correct percentages, 62% and 27%, were called invented numbers.
- A Spanish word for "interruption" was missing from the list.
- A word limit, and a ban on the word "unexpected", were never mentioned in the prompt.

Each fix applied to both models, and the replies were kept. The 4B model went from 35 to 37 and the 8B one from 37 to 39.

The same reading of the four runs on 63 cases found mistakes in both directions:

- **Good replies that failed.** The "1." of a list counted as an invented number, and a few normal ways of saying something were missing.
- **Bad replies that passed.** A model made up the text of an article of the Constitution that does not exist, and passed because a common phrase, "is not", was somewhere in the reply. Others passed after explaining an idiom wrong, or after translating "we will send it" as "they will".

| | Gemma 3 4B | Llama 3.2 3B | Qwen3 4B | Qwen3 8B |
| --- | --- | --- | --- | --- |
| Before the fixes | 42 | 32 | 51 | 51 |
| After | 46 | 29 | 50 | 51 |

**The fixes were made after seeing the replies, so take the scores with that in mind.**

`npm run eval:score` checks the saved replies again without running a model. The replies that changed are tests now.
