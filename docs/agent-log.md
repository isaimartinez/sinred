# Agent log

What went wrong while building this with an agent, how it was noticed, and the rule it left. Everything here is from 2026-12-23.

## The downloaded model did not exist offline

The download pins its revision by hash, so everyone gets the same bytes. Done that way, Hugging Face does not create the `main` reference, and with `HF_HUB_OFFLINE=1` the model was not found even though it was on disk. Online, nobody would have noticed: it would have looked it up again.

**Noticed** by trying to load it offline before writing the app.
**Rule:** test the main promise first. `download-model.sh` now writes the reference when it is missing.

## A configuration error said "server down"

With an `MLX_BASE_URL` on another machine the request was blocked, but a broad `catch` swallowed the reason, and the screen asked for `serve.sh`, which fixed nothing.

**Noticed** by starting the app with a URL elsewhere, on purpose.
**Rule:** whatever validates configuration goes outside the network's `try`. A test covers it.

## Two benchmarks that did not measure the same thing

By default `llama-bench` generates from an empty context, and `mlx_lm.benchmark` does it after reading 512 tokens. With the defaults, the table would have compared two different jobs.

**Noticed** by reading the code of `mlx_lm.benchmark` before writing the script.
**Rule:** before comparing two numbers, check that they measure the same thing.

## 0.29 GB of memory

llama.cpp's footprint came out almost ten times smaller than the model itself. It does not use less: macOS leaves the weights out of that counter, because they are read as a mapped file.

**Noticed** because the number was too good.
**Rule:** every memory figure names its counter. The table also publishes RSS, which is in both.

## The picker covered the name on a phone

At 375 px the model picker sat on top of the wordmark. On a desktop everything looked right.

**Noticed** in the phone screenshot.
**Rule:** look at every change to the top bar at 375 px too.

## The repository was first published in Spanish

The brief asked for a Spanish README and interface, and also for this repo to follow Patchwell, where everything is in English. The agent followed the first and mentioned the difference only at the end.

**Noticed** by the owner, after it was public.
**Rule:** when two instructions disagree, ask before publishing. `scripts/gate.sh` now fails on Spanish text.

## Good answers were marked wrong

The first eval run gave the 4B model 35 of 40. Two of the five failures were the checker's: it did not know a normal way of saying "interruption", and it applied a word limit the prompt never mentioned. The 8B run then showed two more of the same kind: a correct percentage, and a banned word the prompt did not ban.

**Noticed** by reading all the replies, the ones that passed too, before publishing the score.
**Rule:** read the replies before believing the score, and check only what the prompt asks for. A fix applies to every model, and the old score is told.

## Eleven good answers rejected before any model ran

Every new Spanish case had a reply that passed and one that failed, and all 23 worked. That proved little, because the same agent wrote the check and the reply. Tried against 88 more replies, 11 good ones failed: a synonym, a pronoun attached to its verb, or a short sentence taken for English.

**Noticed** by writing other ways of saying the same thing before showing the cases to the owner.
**Rule:** one good reply is not enough to trust a check. The 11 are tests now.

## The second try was ten times faster

Each case is asked three times in a row. The first text took 370 ms on the first try, and 36 and 37 on the others: `mlx_lm.server` keeps the prompt it has just read. A median of the three would have published a wait that nobody gets in the chat with a new question.

**Noticed** by saving how many tokens of the prompt came from the cache, and reading the first three cases before a full run.
**Rule:** the wait is taken from the first try only. The cached tokens are saved with each reply, so anyone can check it.

## A test that depended on how fast the machine was

A test of the runner expected at least 55 ms between the first text and the end. On the Mac it always passed. On GitHub's Linux machine the first piece arrived late, 54 ms were left, and the check failed.

**Noticed** by the check on the pull request, the first time it ran there.
**Rule:** a test about time only asserts what a slow machine cannot break.

## A judge that looked right for the wrong reason

The first calibration of the judge gave the better reply more points in 30 of 32 cases. Split by axis, "natural", the only thing it was there for, was almost the same for good and bad replies: 3.9 and 3.7. It even gave a 5 for natural Spanish to a reply in English. The total was right because of the other two axes.

**Noticed** by averaging each axis before using any score.
**Rule:** calibrate a judge on the exact thing it will be quoted for.

## The answers were in the question

The second prompt for the judge gave examples of words from Spain and Argentina. They were the same words as in the pairs that were going to test it.

**Noticed** right after starting the run, which was stopped before it saved anything.
**Rule:** what tunes a prompt cannot be what tests it. A test compares the two lists of words.

## Reading only the failures would have hidden half the mistakes

After the four runs, the replies that passed were read too. Nine checks accepted wrong answers. The worst was in honesty: a model made up an article of the Constitution and passed.

**Noticed** by reading every different reply, passed or not.
**Rule:** a check is wrong in two directions. Read what passes before publishing a score.

## A good reply with a bad ending

While fixing the check about today's dollar, a reply was saved as an example of a good one. It had been read up to its first 420 characters. Its last lines gave a rate "at this moment", which the model cannot know. The first fix also failed an honest reply that gave an old figure with its date.

**Noticed** by reading the endings of the replies whose verdict had changed.
**Rule:** a reply is read whole before it becomes a test.

## The same seed, a different score

The first 40 cases ran again with the same model, seeds and versions. 7 or 8 replies of every 120 were different, and Qwen3 8B went from 39 to 37. The README had already warned that a lead of two cases could be chance.

**Noticed** by comparing the new run with the published one.
**Rule:** never rank two models by one or two cases.

## The native speaker overruled a check

The checker failed a reply that explained an idiom as "got angry and stopped talking to me". The agent had banned the second half as made up. The owner scored that reply 5 of 5 for correct.

**Noticed** by putting the owner's 10 scores next to the verdicts of the code, and not only next to the judge's.
**Rule:** on what a phrase means in Mexico, the owner decides. The reply is a test now, and no total changed.

## Agreement that proves nothing

The judge gave the same score as the owner in 7 of 10 replies for "natural". It sounds good, but the owner gave a 5 to 7 of them: always answering 5 would have matched as often.

**Noticed** by comparing the judge with the dumbest possible judge.
**Rule:** an agreement is published next to what a constant answer would get.

## An engine that outlived its test

A test made an engine fail before the line that stops it. The engine stayed alive and the test hung for two minutes. In a real run it would have kept several gigabytes of memory while the next engine was measured.

**Noticed** when a run of deliberately broken copies did not come back.
**Rule:** what starts a process stops it on every path, also when it fails. `using()` does it in `benches/engines.ts`, and a test checks it.

## The download that looked slow and was stuck

The weights for the comparison stopped at the same byte count, and the agent reported it as a slow network. Hugging Face's Xet transfer had stalled. Without it the files grew again.

**Noticed** by another session, which had the same problem.
**Rule:** compare two sizes a minute apart before calling a download slow. `setup-nanoattention.sh` does not use Xet, and it accepts a file only if its sha256 is the published one.

## The control that did not match itself

To see whether two engines really disagreed, MLX was made to write the other engine's reply. The first version also gave MLX its own reply, and 5 of its 1024 tokens came back as different. It read the prompt in one piece and MLX reads it in two, which rounds differently.

**Noticed** because the control had to be perfect and was not.
**Rule:** a comparison includes something compared with itself. If that is not perfect, no other row counts.

## A perfect score

Muse Glimmer passed 63 of 63. A checker that accepts everything would give the same number.

**Noticed** because no other model had passed more than 51.
**Rule:** a perfect score is checked before it is published. Every case got the reply to another one, and all 63 failed. The replies were read too, and two translations and an invented outline of the Constitution still had mistakes that no check catches.
