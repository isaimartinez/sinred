# Evals

Does the model do the job the README says it is good for? 20 tasks, each in English and in Mexican Spanish: 8 of extracting data, 6 of summarizing and 6 of rewriting. The scores are in [`results/`](results/README.md).

## Run them

With `./scripts/serve.sh` running:

```bash
npm run eval
```

To score another model that is already on this Mac, add its name:

```bash
npm run eval -- mlx-community/Qwen3-8B-4bit
```

## How a reply is judged

By code, with no other model giving an opinion. [`check.ts`](check.ts) looks at what can be checked:

- **Extract:** the reply is JSON and nothing else, with exactly the keys asked for and their values.
- **Summarize and rewrite:** the length asked for, the facts that must be there, the ones that must not, the language, and no number that is not in the text.
- **Two rewrites have one right answer,** and it is compared letter by letter, accents included.

Each case runs three times, with the same settings as the chat and three fixed seeds. **A case passes only if all three replies pass:** a task that works two times out of three cannot be relied on.

Each case also carries a reply that must pass and one that must fail. `tests/evals.test.ts` runs them, so a check that stops catching errors is noticed.

## What the score does not say

- Whether a text reads well. A stiff or slightly rude rewrite can pass: in the first run, a message that still opened with "your report is late again", in Spanish, counted as polite.
- Whether the Spanish sounds Mexican. One reply used a verb form from Argentina and passed.
- Anything about long documents, long conversations, code or reasoning. Every text here is a short paragraph.
- Much about small differences. With 40 cases, one or two of them between two models can be chance.

## When a check is wrong

The cases were committed before any model ran. Reading every reply of the first run then showed three checks that failed good answers: a correct percentage, a word for "interruption" that was missing from the list, and a word limit the prompt never mentioned. They were fixed for every model, the replies were kept, and the 4B model went from 35 to 37 cases.

`npm run eval:judge` judges the saved replies again without running a model. The replies that changed are tests now.
