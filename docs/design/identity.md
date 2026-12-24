# Visual identity

How Sinred looks and sounds. How the code is organized is in [`code-system.md`](../code-system.md). The values live in [`app/globals.css`](../../app/globals.css), and if this file says otherwise, the CSS wins.

## Idea

A measuring instrument on the desk, not a console. The conversation comes first, and the numbers stay in view without competing with it.

- **One signature: the trace.** The bar under each reply separates waiting time, striped, from writing time, solid. All traces share one scale, and the longest takes the full width. It is only for measured time, never decoration and never a loading bar.
- **One brand color, petrol.** Amber means waiting and nothing else.
- **Flat.** No shadows, no gradients, no cards. Areas are separated by a line or by the tone of the background.
- **Big numbers only where they are compared:** speed, first text and memory. The rest goes in a list.

Avoid: neon green on black, text that imitates a terminal, sparkles or robots, and "thinking" animations. The trace already says how long it has been.

## What comes first

| Rule | What it means |
| --- | --- |
| **1. What blocks the app goes on top** | If the server or the model is missing, that is the first thing in the conversation, with the exact command and a button to copy it |
| **2. The three metrics are always visible** | On a narrow screen they sit in one row above the conversation, and the rest opens with "Show details" |
| **3. A missing value is drawn as "–"** | Never as zero. A stopped reply says that its tokens were not counted |
| **4. A limit is stated where it matters** | The note about answer quality is next to where you write |

To check it, open the app at 375 × 812, scroll nothing, and answer: can I write? Do I see the three numbers? Do I know what is missing?

## Colors

Two themes with the same roles. The app follows the system.

| Role | Day | Night | Use |
| --- | --- | --- | --- |
| `background` | `#EDF1EE` | `#16201D` | Page |
| `surface` | `#FFFFFF` | `#202C28` | Controls, code, the selected trace |
| `text` | `#16211E` | `#EAF1EE` | Text |
| `text-muted` | `#4C5B56` | `#A3B3AD` | Secondary text and units |
| `primary` | `#0F4C45` | `#8ED6C8` | Main action and wordmark |
| `primary-pressed` | `#0A3731` | `#78C2B3` | Main action while pressed |
| `on-primary` | `#FFFFFF` | `#0C2B26` | Text on `primary` |
| `primary-soft` | `#D9E7E2` | `#2A3F39` | Your messages and open buttons |
| `border` | `#6B7C76` | `#7C8F88` | Edge of anything you tap or type in |
| `divider` | `#D3DCD7` | `#31403B` | Lines between areas. Never the edge of a control |
| `wait` | `#B86E0B` | `#F0B252` | Waiting time |
| `write` | `#1B7F72` | `#5CC2B1` | Writing time |
| `error` | `#A12A1E` | `#FFA79A` | Text of a problem |
| `error-soft` | `#F8E3DF` | `#43241F` | Behind a problem |
| `focus` | `#5B3FB0` | `#C9B6FF` | Focus ring only: 3 px, 3 px away from the control |

### Measured contrast

[`tests/contrast.test.ts`](../../tests/contrast.test.ts) computes it with the WCAG 2.x formula from the colors in the CSS, and fails if a pair drops below its minimum. The tightest ones:

| Pair | Day | Night | Needs |
| --- | --- | --- | --- |
| `text-muted` on `divider` | 5.10 | 4.98 | 4.5 |
| `error` on `error-soft` | 5.94 | 7.44 | 4.5 |
| `text-muted` on `background` | 6.26 | 7.63 | 4.5 |
| `wait` on `background` | 3.49 | 8.89 | 3 |
| `border` on `background` | 3.86 | 4.88 | 3 |
| `write` on `background` | 4.25 | 7.79 | 3 |

Waiting and writing never differ by color alone: one is striped, and both are written out below the bar.

## Typography

One family, **Bricolage Grotesque**, with its optical size axis: open in small text and tight in the numbers. It comes from an npm package and not from Google Fonts, because the app has to open offline. Code uses the system's monospace.

| Use | Size | Weight |
| --- | --- | --- |
| Title of the empty screen | 34 to 52 | 700 |
| Number | 46, and 26 on a narrow screen | 700 |
| Wordmark | 26 | 750 |
| Text | 17 / 1.55 | 400 |
| Buttons | 17 | 600 to 650 |
| Secondary | 15. Nothing is smaller | 400 |

Sentence case everywhere, buttons included.

## Sizes

| Group | Values |
| --- | --- |
| Touch targets | 44 minimum, 52 to write and send |
| Radius | 10 for controls, 16 for messages and notices |
| Reading width | 720 |
| Metrics panel | 340. Under 860 it moves to the top, in a row |

## Motion

The only thing that moves by itself is the trace while a reply arrives, because it is measuring. Everything else changes when pressed, in 150 ms. With "reduce motion" on there are no transitions.

## Voice

- Speaks to "you", in short sentences, without apologies.
- An error says what is happening and what to do: "The model server is not running. Start it in another terminal, from the repo's folder."
- Buttons say what they do: Send, Stop, Copy.
- It does not brag about the model. No "smart", "powerful" or "instant": that is what the numbers are for.
