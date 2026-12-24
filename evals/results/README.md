# Eval results

Written by `npm run eval`. Every reply is in the JSON files next to this one. What the cases ask and what they leave out is in [the evals' README](../README.md).

|  | Qwen3-4B-Instruct-2507-4bit | Qwen3-8B-4bit |
| --- | --- | --- |
| **Cases passed, all three tries** | **37 of 40** | **39 of 40** |
| en | 19 of 20 | 19 of 20 |
| es-MX | 18 of 20 | 20 of 20 |
| extract, en | 8 of 8 | 8 of 8 |
| extract, es-MX | 7 of 8 | 8 of 8 |
| summarize, en | 5 of 6 | 5 of 6 |
| summarize, es-MX | 5 of 6 | 6 of 6 |
| rewrite, en | 6 of 6 | 6 of 6 |
| rewrite, es-MX | 6 of 6 | 6 of 6 |
| Replies passed | 112 of 120 | 117 of 120 |
| Natural Spanish, by the judge | no judge | no judge |
| Tokens per second, median | not measured | not measured |
| First text, median of the first tries | not measured | not measured |
| Peak footprint | not measured | not measured |
| Date | 2026-12-23 | 2026-12-23 |
| mlx-lm, mlx | 0.32.2, 0.33.0 | 0.32.2, 0.33.0 |

## What failed

### Qwen3-4B-Instruct-2507-4bit

| Language | Case | Failed | Why | One of the replies |
| --- | --- | --- | --- | --- |
| es-MX | extract-trip | 3 of 3 | anden: got nothing; extra keys: andén | {   "origen": "Río Seco",   "destino": "Valle Alto",   "salida": "07:45",   "andén": 6 } |
| es-MX | summarize-meeting | 3 of 3 | 30 words, the limit is 25; 2 sentences, the limit is 1; should not say: comida; 28 words, the limit is 25 | Retrasamos el lanzamiento del 28 de abril al 12 de mayo porque los pagos fallaban con algunas tarjetas y el equipo no quería salir sin resol... |
| en | summarize-survey | 2 of 3 | numbers that are not in the text: 139 | 93% of employees (139 out of 150) preferred working at home. |

### Qwen3-8B-4bit

| Language | Case | Failed | Why | One of the replies |
| --- | --- | --- | --- | --- |
| en | summarize-incident | 3 of 3 | 38 words, the limit is 35; 3 sentences, the limit is 2 | The site was down for 40 minutes due to an expired security certificate, which was renewed to restore service. No data was lost, and the iss... |
