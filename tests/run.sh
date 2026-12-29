#!/usr/bin/env bash
# Full local QA: types, API, browser. Never touches Netlify.
set -e; cd "$(dirname "$0")/.."
npx tsc -p .; node tests/build.mjs
node --test --test-reporter=spec tests/api.test.mjs
python3 tests/e2e.py
