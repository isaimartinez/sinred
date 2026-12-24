# Visual identity

How Sinred looks and sounds. How the code is organized is in [`code-system.md`](../code-system.md). The values live in [`app/globals.css`](../../app/globals.css), and if this file says otherwise, the CSS wins.

## Idea

**The conversation takes everything.** There is no side panel. The numbers live under the reply they measure, and the model is chosen where you write.

- **One signature: the trace.** The bar under each reply separates waiting time, striped, from writing time, solid. All traces share one scale, and the longest takes the full width. It is only for measured time, never decoration and never a loading bar.
- **One color, blue, and it only means writing time.** Never a button, a link or a highlight. Everything else is black, white and grey.
- **Space instead of lines.** The only outlines are the composer and the open panel. Dividers separate rows of data and nothing else.
- **Detail on demand.** Speed, wait and total are always visible. Tapping them opens the rest.

Avoid: gradients, shadows, sparkles or robots, and "thinking" animations. The trace already says how long it has been.

This is the second identity. The first one, in petrol and amber with a metrics panel, is in the git history. Three directions were drawn on the same screen before choosing this one.

## What comes first

| Rule | What it means |
| --- | --- |
| **1. What blocks the app goes on top** | If the server or the model is missing, that is the first thing in the conversation, with the exact command and a button to copy it |
| **2. Every reply shows its three times** | Speed, first text and total, under the reply and without opening anything. The memory in use is in the top bar |
| **3. A missing value is never zero** | It is left out, or drawn as "–" in a list. A stopped reply says that its tokens were not counted |
| **4. A limit is stated where it matters** | The model's score in the evals is right below where you write |

To check it, open the app at 375 × 812, send a message, and answer: can I write? Do I see how long it took? Do I know what is missing?

## Colors

Two themes with the same roles. The app follows the system.

| Role | Day | Night | Use |
| --- | --- | --- | --- |
| `background` | `#FFFFFF` | `#121215` | Page |
| `surface` | `#F3F3F6` | `#1F1F24` | Your messages, code, quiet buttons |
| `text` | `#111114` | `#F4F4F6` | Text |
| `text-muted` | `#5F5F69` | `#A6A6B0` | Secondary text and units |
| `primary` | `#111114` | `#F4F4F6` | Main action |
| `primary-pressed` | `#3A3A42` | `#CFCFD8` | Main action while pressed |
| `on-primary` | `#FFFFFF` | `#121215` | Text on `primary` |
| `border` | `#8A8A94` | `#777782` | Edge of the composer and the open panel |
| `divider` | `#E3E3E8` | `#2E2E35` | Between rows of data, and behind a disabled button |
| `wait` | `#85858F` | `#8E8E99` | Waiting time |
| `write` | `#2F4BFF` | `#8E9DFF` | Writing time |
| `error` | `#B3261E` | `#FFB1A8` | Text of a problem |
| `error-soft` | `#FCECEA` | `#3B1D1B` | Behind a problem |
| `focus` | `#111114` | `#F4F4F6` | Focus ring |

### Measured contrast

[`tests/contrast.test.ts`](../../tests/contrast.test.ts) computes it with the WCAG 2.x formula from the colors in the CSS, and fails if a pair drops below its minimum. The tightest ones:

| Pair | Day | Night | Needs |
| --- | --- | --- | --- |
| `text-muted` on `divider` | 4.93 | 5.58 | 4.5 |
| `text-muted` on `surface` | 5.69 | 6.80 | 4.5 |
| `error` on `error-soft` | 5.70 | 8.78 | 4.5 |
| `border` on `surface` | 3.08 | 3.70 | 3 |
| `wait` on `surface` | 3.29 | 5.06 | 3 |
| `write` on `surface` | 5.30 | 6.57 | 3 |

Waiting and writing never differ by color alone: one is striped, and both are written out below the bar.

## Typography

One family, **Geist**, in three weights: 400, 500 and 600. It comes from an npm package and not from Google Fonts, because the app has to open offline. Code uses the system's monospace.

| Use | Size | Weight |
| --- | --- | --- |
| Title of the empty screen | 34 to 48, tracking -0.045em | 600 |
| Title of the panel | 20 | 600 |
| Wordmark | 19 | 600 |
| Text | 17 / 1.6 | 400 |
| Main button | 15 | 600 |
| Numbers of a reply | 14, tabular | 600, and 400 for the units |
| Secondary | 14. Only the path's addresses on a phone are smaller, 13 | 400 to 500 |

Sentence case everywhere, buttons included.

## Sizes

| Group | Values |
| --- | --- |
| Touch targets | 44 minimum |
| Radius | 22 for buttons and messages, 26 for the composer and the panel, 14 for blocks inside them |
| Reading width | 720 |
| Trace | 6 high |

## Motion

The only thing that moves by itself is the trace while a reply arrives, because it is measuring. Everything else changes when pressed, in 150 ms. With "reduce motion" on there are no transitions.

## Voice

- Speaks to "you", in short sentences, without apologies.
- An error says what is happening and what to do: "The model server is not running. Start it in another terminal, from the repo's folder."
- Buttons say what they do: Send, Stop, Copy.
- It does not brag about the model. No "smart", "powerful" or "instant": that is what the numbers are for.
