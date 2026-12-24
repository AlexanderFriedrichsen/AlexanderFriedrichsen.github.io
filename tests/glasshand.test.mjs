// node --test tests/*.mjs  Plays whole games between two Match objects, as two browsers would.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { Match, secret, sha } from '../docs/glasshand/game.js';

const R = n => Math.floor(Math.random() * n), copy = x => JSON.parse(JSON.stringify(x));
function pair(variant, list) {
  const m = [], queue = [], masters = [secret(), secret()];
  const sit = (seat, log) => { m[seat] = new Match({ seat, master: masters[seat], options: { variant, list }, log, send: (i, x) => queue.push([1 - seat, i, copy(x)]) }); };
  sit(0, []); sit(1, []);
  const flush = () => { while (queue.length) { const [s, i, x] = queue.shift(); m[s].receive(i, x); } };
  flush();
  return { m, flush, reload: s => sit(s, copy(m[s].log)) };
}
test('sha matches node', () => {
  for (const n of [0, 3, 55, 56, 64, 200]) assert.equal(sha('q'.repeat(n)), createHash('sha256').update('q'.repeat(n)).digest('hex'));
});
test('games finish, stay in step, hide cards, survive reloads and rematch', () => {
  for (let g = 0; g < 80; g++) {
    const { m, flush, reload } = pair(g % 4, g >> 2 & 1), list = m[0].table.players[0].list;
    while (m[0].table.result === null) {
      const p = m[0].table.turn, legal = m[p].table.legal();
      assert(m[p].myTurn && !m[1 - p].myTurn);
      m[p].act(legal[R(legal.length)]); flush();
      const [a, b] = m.map((x, s) => x.table.view(s));
      assert.deepEqual([a.score, a.deck_sizes], [b.score.toReversed(), b.deck_sizes.toReversed()]);
      for (const s of [0, 1]) if (!m[s].table.pending) for (const h of m[s].table.players[1 - s].hand) if (!h.known) assert.equal(h.card, null);
      if (!R(30)) { const s = R(2), old = copy(m[s].table.view(s)); reload(s); assert.deepEqual(copy(m[s].table.view(s)), old); }
    }
    assert.deepEqual(m.map(x => [x.error, x.honest]), [[null, true], [null, true]]);
    m[0].again(); flush(); m[1].again(); flush();
    assert.equal(m[0].table.players[0].list, 1 - list);
  }
});
test('cheating is caught', () => {
  let { m, flush } = pair(0, 0), p = m[0].table.turn;
  m[p].answer({ x: { k: 1, a: 9, b: 0, c: 0 } }); flush();
  assert.match(m[1 - p].error, /illegal/);
  ({ m, flush } = pair(0, 0)); p = m[0].table.turn;
  const h = m[p].table.players[p].hand[0]; // Swap a held card for a free one.
  h.card = m[p].decks[p][0].slots[h.slot].card = h.card === 9 ? 1 : 9;
  m[p].act({ k: 0, a: 0, b: 0, c: 255 }); flush();
  assert.match(m[1 - p].error, /does not match/);
});
test('a dishonest deck fails the final check', () => {
  const { m } = pair(0, 0);
  assert.equal(m[1].audit(0, m[0].seed), true);
  m[1].decks[0][0].hashes[3] = sha('x');
  assert.equal(m[1].audit(0, m[0].seed), false);
});
