import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
globalThis.window = {};
const B = await import('../docs/botc/brain.js'), T = await import('../docs/botc/table.js');
test('what the speaking voice is given has no secrets', () => { for (let g = 0; g < 100; g++) { const t = T.create(['Ann', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus']); T.deal(t); const a = JSON.stringify(B.open(t, ['hi'])); t.s.players.forEach(p => { assert.ok(!a.includes(`"${p.role}"`)); }); assert.deepEqual(Object.keys(B.open(t, [])), ['announced', 'moment', 'day_or_night', 'players', 'table_talk']); assert.deepEqual(Object.keys(B.open(t, []).players[0]), ['name', 'alive']); } });
test('only a clean number counts as a reading', () => { assert.equal(B.number('62'), .62); assert.equal(B.number('About 40%.'), .4); assert.equal(B.number('between 40 and 60'), null); assert.equal(B.number('900'), null); assert.equal(B.number(null), null); });
test('the bridge answers only the blog, uses no API key and gives Claude no tools', async () => {
  const f = mkdtempSync(tmpdir() + '/bell-') + '/claude'; writeFileSync(f, '#!/usr/bin/env node\nlet s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.stringify({is_error:false,result:JSON.stringify({key:process.env.ANTHROPIC_API_KEY||null,args:process.argv.slice(2),s})})))', { mode: 0o755 });
  const p = spawn(process.execPath, ['docs/botc/bridge.mjs'], { env: { ...process.env, BELL_PORT: '8799', BELL_CLAUDE: f, ANTHROPIC_API_KEY: 'x' } }); await new Promise(r => p.stdout.once('data', r));
  try { const go = (path, origin, o = {}) => fetch('http://127.0.0.1:8799' + path, { ...o, headers: { ...(origin && { origin }), 'content-type': 'application/json' } }), me = 'https://honestafblog.com';
    assert.equal((await go('/health', 'https://evil.example')).status, 403); assert.equal((await go('/health')).status, 403); assert.equal((await go('/health', me)).status, 200); assert.equal((await go('/constructor', me, { method: 'POST', body: '{}' })).status, 404);
    const a = JSON.parse((await (await go('/answer', me, { method: 'POST', body: '{"q":"hello"}' })).json()).text); assert.equal(a.key, null); assert.equal(a.args[a.args.indexOf('--tools') + 1], ''); assert.ok(a.s.includes('hello')); } finally { p.kill(); } });
