#!/usr/bin/env node
// Bundles every pgTAP suite in supabase/tests into ONE script for the Supabase
// SQL Editor (development project only). Each suite runs inside a savepoint
// that is rolled back; pass/fail counts are kept in temporary sequences (not
// transactional) and returned as the final result set, one row per suite.
//
// Usage: node scripts/bundle-all-db-tests.mjs "Phase 012" > ALL_SUITES.sql

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const TAP_FUNCTIONS = ['ok', 'is', 'isnt', 'is_empty', 'isnt_empty', 'throws_ok', 'lives_ok', 'results_eq']
const tapCall = new RegExp(`^select (${TAP_FUNCTIONS.join('|')})\\(`)
const dir = resolve('supabase/tests')
const files = readdirSync(dir).filter((f) => /^\d\d_.*\.sql$/.test(f)).sort()
const label = process.argv[2] ?? 'Current phase'

const inline = (file) => readFileSync(file, 'utf8').replace(/^\\ir (.+)$/gm, (_, rel) => inline(resolve(dirname(file), rel.trim())))

const out = [
  `-- ${label}: all database test suites (${files.map((f) => f.slice(0, 2)).join(', ')}) in one run, DEVELOPMENT project njrhqkhmeipbuqptesyx only.`,
  '-- Paste into the dev SQL Editor and Run ("Run without RLS" if offered). Nothing is kept:',
  '-- every suite runs inside savepoints that are rolled back before the results are shown.',
  '-- The final table lists each suite with passed and failed assertion counts.',
]
const ids = files.map((f) => f.slice(0, 2))
for (const id of ids) {
  out.push(`drop sequence if exists pg_temp.pass_${id};`, `create temp sequence pass_${id} minvalue 1 start 1;`)
  out.push(`drop sequence if exists pg_temp.fail_${id};`, `create temp sequence fail_${id} minvalue 1 start 1;`)
}
out.push('begin;', 'savepoint all_suites;', '')
for (const [i, file] of files.entries()) {
  const id = ids[i]
  const body = inline(join(dir, file))
    .replace(/^begin;$/m, '')
    .replace(/^rollback;\s*$/m, '')
    .split('\n')
    .map((line) => (tapCall.test(line) ? `insert into tap_out (line) ${line}` : line))
    .join('\n')
    .replace(
      /^select \* from finish\(\);$/m,
      [
        'reset role;',
        'insert into tap_out (line) select * from finish();',
        `select count(nextval('pass_${id}')) from tap_out where line like 'ok %';`,
        `select count(nextval('fail_${id}')) from tap_out where line like 'not ok%' or line like '# Looks like%';`,
      ].join('\n'),
    )
  out.push(
    `-- ======================= Suite ${id} =======================`,
    `savepoint suite_${id};`,
    'create temp table tap_out (n serial primary key, line text);',
    'grant all on table tap_out to public;',
    'grant all on sequence tap_out_n_seq to public;',
    body.trim(),
    `rollback to savepoint suite_${id};`,
    '',
  )
}
out.push(
  'rollback to savepoint all_suites;',
  '',
  `select s.suite, coalesce(p.last_value, 0) as passed, coalesce(f.last_value, 0) as failed from (values ${ids.map((id) => `('${id}')`).join(', ')}) s(suite)`,
  "  left join pg_sequences p on p.schemaname like 'pg_temp%' and p.sequencename = 'pass_' || s.suite",
  "  left join pg_sequences f on f.schemaname like 'pg_temp%' and f.sequencename = 'fail_' || s.suite order by s.suite;",
  '',
)
process.stdout.write(out.join('\n'))
