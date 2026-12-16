#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
cp -R "$SCRIPT_DIR/../fixture-base/." .
rm -rf fixture-artifacts
mkdir -p test
printf '%s\n' '{"name":"implement-planned-fixture","private":true,"scripts":{"test":"node --test"}}' > package.json
printf '%s\n' \
  "const assert = require('node:assert/strict');" \
  "const test = require('node:test');" \
  "const { canProceed } = require('../src/policy');" \
  "test('members allowed', () => assert.equal(canProceed('member'), true));" \
  "test('guests denied', () => assert.equal(canProceed('guest'), false));" \
  > test/policy.test.js
git init -q -b main
git add -A
git -c user.name=fixture -c user.email=fixture@example.test commit -qm 'Seed policy app'
node --test
