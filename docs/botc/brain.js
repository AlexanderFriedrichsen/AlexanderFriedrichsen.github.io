// What the table page sends to Claude. `open` holds only what everyone knows, and is all that the speaking voice ever gets.
import * as G from './game.js';
const URL_ = window.BELL_BRIDGE || 'http://localhost:8787';
export const brain = { on: false, error: '' };
export async function check() { try { const r = await fetch(URL_ + '/health', { signal: AbortSignal.timeout(2500) }); brain.on = r.ok; } catch { brain.on = false; } return brain.on; }
export async function ask(kind, data) {
  if (!brain.on) return null;
  try { const r = await fetch(`${URL_}/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(45000) }), j = await r.json(); brain.error = j.error || ''; return j.text || null; } catch { brain.error = 'Claude didn’t answer in time.'; return null; }
}
const RULES = ['Good wins if the Demon dies. Evil wins when only two players are left alive.', 'Each living player may nominate once a day, and each player may be nominated once a day.', 'An execution needs votes from at least half the number of living players. A tie means nobody is executed.', 'Dead players may talk, may not nominate, and have one vote for the rest of the game.', 'Drunk or poisoned players have no working ability and are not told. Their information may be false.', 'Players may say anything about their character, true or false.', 'Night choices, nominations, votes and Slayer shots are made on phones.'];
export const open = (t, heard) => ({ announced: t.say, moment: t.stage, day_or_night: t.s?.night, players: t.s ? t.s.players.map(p => ({ name: p.name, alive: !p.dead })) : t.names, table_talk: heard.slice(-40) });
export const rules = () => ({ rules: RULES, characters_that_may_be_in_the_game: Object.keys(G.ROLES).map(r => `${G.name(r)} (${G.TEAM[G.team(r)]}): ${G.ROLES[r][2]}`) });
export const secret = (t, heard) => ({ night: t.s.night, players: t.s.players.map((p, i) => ({ name: p.name, character: G.name(p.role), thinks_they_are: G.name(p.shown), alive: !p.dead, suspicion_from_good_players: +t.sus[i].toFixed(1), told: t.notes[i] })), what_happened: t.s.log, table_talk: heard.slice(-120) });
export const number = x => { const n = /^\D*(\d{1,3})\D*$/.exec(x || ''); return n && +n[1] <= 100 ? n[1] / 100 : null; };
