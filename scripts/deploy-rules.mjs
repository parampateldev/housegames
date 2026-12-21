#!/usr/bin/env node
// The database is shared with other apps (Taboo, Finder), and a rules deploy
// replaces the rules for all of them. So: read what is live, swap in only this
// repo's own sections, deploy the merge, then check nothing else changed.
//   node scripts/deploy-rules.mjs            shows what would change
//   node scripts/deploy-rules.mjs --deploy   deploys it
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROJECT = 'housegames-parampatel';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, '.rules');
const firebase = (args, stdio = ['ignore', 'pipe', 'inherit']) => execFileSync('npx', ['firebase-tools', ...args, '--project', PROJECT], { stdio, cwd: root });
const live = () => JSON.parse(firebase(['database:get', '/.settings/rules']).toString());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const own = JSON.parse(readFileSync(path.join(root, 'database.rules.json'), 'utf8')).rules;
delete own.finder; // Finder's section belongs to Finder, the live one stands
const before = live();
if (!before.rules?.empire) throw new Error('Live rules look wrong, stopping');

mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, `live-${Date.now()}.json`), JSON.stringify(before, null, 2));
const merged = { ...before, rules: { ...before.rules, ...own } };
writeFileSync(path.join(dir, 'merged.json'), JSON.stringify(merged, null, 2));
writeFileSync(path.join(dir, 'firebase.json'), '{"database":{"rules":"merged.json"}}');

const others = Object.keys(before.rules).filter((k) => !(k in own));
console.log('Added:  ', Object.keys(own).filter((k) => !(k in before.rules)).join(', ') || 'none');
console.log('Changed:', Object.keys(own).filter((k) => k in before.rules && !same(own[k], before.rules[k])).join(', ') || 'none');
console.log('Kept:   ', others.join(', '));

if (process.argv.includes('--deploy')) {
  firebase(['deploy', '--only', 'database', '--config', path.join(dir, 'firebase.json')], 'inherit');
  const after = live().rules;
  if (others.some((k) => !same(after[k], before.rules[k]))) throw new Error('Another app\'s section changed. The backup is in .rules/');
  if (Object.keys(own).some((k) => !same(after[k], own[k]))) throw new Error('Our rules did not land');
  console.log('Verified: only this repo\'s sections changed.');
}
