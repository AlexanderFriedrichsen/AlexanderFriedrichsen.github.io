// node --test tests/*.mjs  Plays whole games through the phone Storyteller.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as G from '../docs/botc/game.js';
import * as T from '../docs/botc/table.js';
const R = a => a[Math.floor(Math.random() * a.length)], names = n => Array.from({ length: n }, (_, i) => 'P' + i);
function play(n, skill = .25) { const t = T.create(names(n)); T.deal(t); let guard = 0; const bad = i => G.evil(t.s.players[i].role);
  while (t.stage !== 'over') { assert.ok(guard++ < 2000, 'stuck in ' + t.stage);
    if (t.stage === 'nom') { T.callVote(t); continue; }
    if (t.stage === 'day') { const a = G.alive(t.s).filter(i => T.canNominate(t, i)), can = G.canBeNominated(t.s).filter(j => !t.s.players[j].dead);
      if (!t.s.ended && a.length && can.length && t.s.nominees.length < 3) { const i = R(a), f = can.filter(j => bad(j) !== bad(i)); assert.ok(T.submit(t, i, t.turn, { do: Math.random() < .05 && T.canSlay(t, i) ? 'slay' : 'nominate', on: Math.random() < (bad(i) ? .9 : skill) && f.length ? R(f) : R(can) })); } else T.endDay(t); continue; }
    const i = R(T.waiting(t)), turn = t.turn, q = T.questions(t, i); JSON.stringify(T.view(t, i));
    const v = q ? q.map((x, k) => { let of = x.of; if (t.stage === 'vote') { const e = bad(t.nom.on); return [Math.random() < (bad(i) ? (e ? .15 : .7) : e ? .5 + skill / 2 : .5 - skill / 4) ? 1 : 0]; }
      if (k === 1 || t.s.players[i].role === 'imp') { const f = of.filter(o => bad(o.id) !== bad(i) && !t.s.players[o.id].dead); if (f.length && (bad(i) || Math.random() < skill)) of = f; } return G.shuffle(of).slice(0, x.n).map(o => o.id); }) : true;
    assert.ok(T.submit(t, i, turn, v)); }
  assert.ok(t.s.winner); return t; }
test('phone games finish at every size', () => { let good = 0, n = 0, calls = 0, yes = 0; for (let k = 5; k <= 15; k++) for (let g = 0; g < 40; g++) { const t = play(k); n++; good += t.s.winner === 'good'; calls += t.calls.length; yes += t.calls.filter(c => c.chose === 'true').length; }
  console.log(`good won ${(100 * good / n).toFixed(0)}%, ${(calls / n).toFixed(1)} judgement calls a game, ${(100 * yes / calls).toFixed(0)}% plainly true`); assert.ok(good > n * .15 && good < n * .85); });
test('a drunk player gets the truth when good is losing, and a lie when good is winning', () => { for (const [night, sus, want] of [['bad', 0, 'yes'], ['good', 40, 'no']]) { let hit = 0; for (let g = 0; g < 40; g++) {
  const t = T.create(names(7)); T.deal(t); ['drunk', 'imp', 'baron', 'chef', 'monk', 'soldier', 'saint'].forEach((r, i) => Object.assign(t.s.players[i], { role: r, shown: r === 'drunk' ? 'fortuneteller' : r })); t.s.herring = null; G.startNight(t.s); t.s.night = 2; T.nightfall(t); t.sus = [0, sus, 0, sus ? 0 : 40, 0, 0, 0];
  t.s.players[4].dead = t.s.players[6].dead = true;
  for (const i of T.waiting(t)) T.submit(t, i, t.turn, T.questions(t, i).map((x, k) => i === 0 && k === 0 ? [1, 2] : i === 1 && k === 0 ? [5] : [x.of.find(o => o.id === (sus ? 1 : 3) && o.id !== i)?.id ?? x.of[0].id]));
  hit += t.res[0].includes(want === 'yes' ? 'yes,' : 'no,'); } assert.ok(hit >= 36, `${night}: ${hit}/40`); } });
test('phones never carry another player’s secrets, or tell the Drunk', () => { for (let g = 0; g < 300; g++) { const t = T.create(names(9)); T.deal(t); t.s.players.forEach((p, i) => { const v = JSON.stringify(T.view(t, i)); assert.ok(!v.includes('Drunk')); t.toks.forEach(k => assert.ok(!v.includes(k))); assert.equal(T.view(t, i).role, G.name(p.shown)); }); } });
test('bad or stale answers are refused', () => { const t = T.create(names(7)); T.deal(t); assert.equal(T.submit(t, 0, t.turn - 1, true), false); for (let i = 0; i < 7; i++) T.submit(t, i, t.turn, true); assert.equal(t.stage, 'night'); assert.equal(T.submit(t, 0, t.turn, [[0], [99]]), false); assert.equal(T.submit(t, 0, t.turn, null), false); });
