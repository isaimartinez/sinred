# Evals

Does the model do the job the README says it is good for? 20 tasks, each in English and in Mexican Spanish: 8 of extracting data, 6 of summarizing and 6 of rewriting. The scores are in [`results/`](results/README.md).

## Run them

With `./scripts/serve.sh` running:

```bash
npm run eval
```

To score another model that is already on this Mac, start the server with it, and then add its name:

```bash
MODEL_ID=mlx-community/Qwen3-8B-4bit ./scripts/serve.sh
```

```bash
npm run eval -- mlx-community/Qwen3-8B-4bit
```

## What a run saves

Each reply, its verdict and its times: first text, total, tokens and tokens per second, measured like the chat does. Also the model's revision, the settings, the versions, the Mac and the memory of the server's process. The two runs in `results/` are from before this and only have the replies.

- **The first text only counts on the first try.** The server remembers the prompt, so the other two start about ten times sooner: 37 ms against 370 in the first case tried.
- **The memory peak is the highest since the server started.** That is why each model gets its own.
- A request that fails is saved with its reason and does not pass. If the server goes down, the run stops and saves nothing.

## The cases on their way

23 more cases, only in Mexican Spanish, are written and were reviewed by a native speaker: register, Mexican usage, translation, honesty and the language of the reply. **No model has been scored on them yet,** so every score here is about the first 40. `npm run eval` already runs all 63. The plan is in [`docs/STATUS.md`](../docs/STATUS.md).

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

The other check is a person. `npm run eval:human` writes a sheet with 10 replies for a person to score, without saying who wrote them or what the judge thought, and then compares.

## What the score does not say

- Whether every detail is true. An invented number is caught, but an invented reason is not: one passing reply added "as the deadline is approaching", which the text never said.
- Whether a text reads well. A stiff or slightly rude rewrite can pass: both models have a passing "polite" message that still opens with "your report is late again".
- Whether the Spanish sounds Mexican. One reply used a verb form from Argentina and passed.
- Anything about long documents, long conversations, code or reasoning. Every text here is a short paragraph.
- Much about small differences. With 40 cases, one or two of them between two models can be chance.

## When a check is wrong

The cases were committed before any model ran. Reading every reply then showed five checks that failed good answers:

- Two correct percentages, 62% and 27%, were called invented numbers.
- A Spanish word for "interruption" was missing from the list.
- A word limit, and a ban on the word "unexpected", were never mentioned in the prompt.

Each fix applies to both models, and the replies were kept. **The 4B model went from 35 to 37 and the 8B one from 37 to 39.** The fixes were made after seeing the replies, so take the scores with that in mind.

`npm run eval:score` checks the saved replies again without running a model. The replies that changed are tests now.
