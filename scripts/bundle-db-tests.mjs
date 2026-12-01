#!/usr/bin/env node
// Bundles a pgTAP test file from supabase/tests into one SQL script that can be
// run where psql is unavailable (Supabase MCP execute_sql or the dashboard SQL
// editor), which return only the LAST result set of a script.
//
// - Inlines `\ir` includes.
// - Captures every TAP line into a temporary table and returns them all in a
//   single final result set (one row per line), followed by ROLLBACK.
//
// The test files themselves stay standard pgTAP and also run unchanged with
// `supabase test db` (psql + pg_prove) on a local stack.
//
// Usage: node scripts/bundle-db-tests.mjs supabase/tests/01_public_content.sql > bundle.sql

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const TAP_FUNCTIONS = ['ok', 'is', 'isnt', 'is_empty', 'isnt_empty', 'throws_ok', 'lives_ok', 'results_eq']
const tapCall = new RegExp(`^select (${TAP_FUNCTIONS.join('|')})\\(`)

function inline(file) {
  return readFileSync(file, 'utf8').replace(/^\\ir (.+)$/gm, (_, rel) => inline(resolve(dirname(file), rel.trim())))
}

const file = process.argv[2]
if (!file) {
  console.error('Usage: node scripts/bundle-db-tests.mjs <test file>')
  process.exit(1)
}

const capture = [
  'create temp table tap_out (n serial primary key, line text);',
  'grant all on table tap_out to public;',
  'grant all on sequence tap_out_n_seq to public;',
].join('\n')

const bundled = inline(resolve(file))
  .replace(/^begin;$/m, `begin;\n${capture}`)
  .split('\n')
  .map((line) => (tapCall.test(line) ? `insert into tap_out (line) ${line}` : line))
  .join('\n')
  .replace(
    /^select \* from finish\(\);$/m,
    'insert into tap_out (line) select * from finish();\nselect n, line from tap_out order by n;',
  )

process.stdout.write(bundled)
