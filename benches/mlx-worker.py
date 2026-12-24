"""mlx-lm behind the same line protocol as `nano session`, so that one stopwatch serves both.

One JSON object per line. {"id", "tokens", "max_tokens", "margins"} answers with a
{"id", "delta"} line per token and then {"id", "tokens", "eos", "margins"}.
{"encode": text} answers with the ids of the chat prompt, and {"decode": [[ids]]} with text.
"""

import json
import sys
from pathlib import Path

import mlx.core as mx
from mlx_lm import load
from mlx_lm.generate import generate_step, generation_stream, wired_limit


def say(value):
    sys.stdout.write(json.dumps(value) + "\n")
    sys.stdout.flush()


def generate(model, stops, request):
    tokens, margins, eos = [], [], False
    # No sampler: generate_step then takes the most likely token.
    for token, logprobs in generate_step(mx.array(request["tokens"]), model, max_tokens=request["max_tokens"]):
        token = int(token)
        tokens.append(token)
        if request.get("margins"):
            second, first = mx.sort(mx.topk(logprobs.astype(mx.float32), 2)).tolist()
            margins.append(round(first - second, 4))
        say({"id": request["id"], "delta": token})
        if token in stops:
            eos = True
            break
    say({"id": request["id"], "tokens": tokens, "eos": eos, "margins": margins})


def main():
    # Without this, a config that names its own code asks on standard input whether to run it.
    model, tokenizer = load(sys.argv[1], tokenizer_config={"trust_remote_code": False})
    config = json.loads((Path(sys.argv[1]) / "config.json").read_text())
    stops = config["eos_token_id"]
    stops = {stops} if isinstance(stops, int) else set(stops)
    say({"ready": True, "stops": sorted(stops)})
    with wired_limit(model, [generation_stream]):
        for line in sys.stdin:
            request = json.loads(line)
            if "encode" in request:
                messages = [{"role": "user", "content": request["encode"]}]
                ids = tokenizer.apply_chat_template(messages, add_generation_prompt=True, tokenize=True)
                say({"ids": list(ids)})
            elif "decode" in request:
                say({"texts": [tokenizer.decode(ids) for ids in request["decode"]]})
            else:
                generate(model, stops, request)


main()
