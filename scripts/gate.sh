#!/usr/bin/env bash
# Every check, in parallel. Ends with an error if one fails.
# Usage: ./scripts/gate.sh
set -uo pipefail
cd "$(dirname "$0")/.."

logs="$(mktemp -d)"
trap 'rm -rf "$logs"' EXIT

files() { git ls-files -co --exclude-standard "$@"; }

types_and_build() { npm run --silent typecheck && npm run --silent build; }
tests() { npm test --silent; }
eval_cases() { npm run --silent eval:validate; }
shell_syntax() { for file in scripts/*.sh; do bash -n "$file" || return 1; done; }

# Each of these looks for something that must not be there, and prints where it found it.
colors() { ! grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(' app components lib --include='*.tsx' --include='*.ts'; }
only_local() { ! grep -rnE 'https?://' app components lib package.json --include='*.ts*' --include='package.json' | grep -vE 'http://(127\.0\.0\.1|localhost|\$\{host\})'; }
no_open_port() { ! grep -rnE '0\.0\.0\.0' app lib components next.config.ts package.json scripts/serve.sh; }
no_weights() {
  ! files | grep -E '\.(safetensors|gguf|npz|bin)$|^\.env$|^models/' &&
    ! files -z | xargs -0 -I{} find {} -size +2M 2> /dev/null | grep .
}
# The repository is in English. Accents and a few very common Spanish words give it away.
# The evals' Spanish cases, the code that reads them and the replies are the exception.
english_only() {
  ! files -z ':!package-lock.json' ':!docs/howto/font' ':!scripts/gate.sh' ':!evals/cases/es-MX*' ':!evals/review.ts' ':!evals/human.ts' ':!evals/judge.ts' ':!tests/evals-judge.test.ts' ':!evals/results' ':!evals/check.ts' ':!tests/evals.test.ts' |
    xargs -0 grep -nIiE 'á|é|í|ó|ú|ñ|¿|¡|(^|[^[:alnum:]_])(el|los|las|del|una|para|que|con|este|esta|como|pero|sin|modelo|respuesta)([^[:alnum:]_]|$)'
}

checks=(types_and_build tests eval_cases shell_syntax colors only_local no_open_port no_weights english_only)
pids=()
for check in "${checks[@]}"; do
  "$check" > "$logs/$check" 2>&1 &
  pids+=($!)
done

failed=0
for i in "${!checks[@]}"; do
  if wait "${pids[$i]}"; then
    echo "ok     ${checks[$i]}"
  else
    echo "FAIL   ${checks[$i]}"
    sed 's/^/       /' "$logs/${checks[$i]}" | tail -40
    failed=1
  fi
done
exit "$failed"
