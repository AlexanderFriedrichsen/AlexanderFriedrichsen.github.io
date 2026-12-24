// A direct connection between two browsers (WebRTC through PeerJS's free public broker, which only
// introduces them). It reconnects by itself; after each hello, both sides send what the other lacks.
/* global Peer */
const V = 1, BEAT = 5000, DEAD = 16000, RETRY = 3000;

/** status(s): waiting | connecting | open | lost | absent | full | version | broker */
export function connect({ room, seat, token, guest, log, receive, status, joined }) {
  const id = `glasshand-${room}`, opts = window.GLASSHAND_PEER || {};
  let peer, conn, seen = 0, met = !!guest || log().length > 1, stopped = false, timer = 0, state = '';
  const tell = s => { if (s !== state) status(state = s); };
  const put = m => { if (conn?.open) conn.send(m); };
  const stop = s => { stopped = true; clearTimeout(timer); tell(s); setTimeout(() => peer?.destroy(), 500); };
  const retry = f => { if (!stopped) { clearTimeout(timer); timer = setTimeout(f, RETRY); } };

  function use(c) {
    c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        if (m.v !== V) { c.send({ t: 'version' }); return tell('version'); }
        if (seat === 0) {
          if (guest && m.token !== guest) { c.send({ t: 'full' }); return setTimeout(() => c.close(), 500); }
          if (!guest) joined(guest = String(m.token));
          if (conn && conn !== c) conn.close();
          conn = c; put({ t: 'hello', v: V, n: log().length });
        }
        met = true; seen = Date.now(); tell('open');
        const all = log(); for (let i = Math.max(0, m.n | 0); i < all.length; i++) put({ t: 'msg', i, m: all[i] });
        return;
      }
      if (c !== conn) return; // Not introduced yet, or replaced by a newer connection.
      seen = Date.now();
      if (m.t === 'msg') receive(m.i, m.m);
      else if (m.t === 'full' || m.t === 'version') stop(m.t);
    });
    c.on('close', () => lost(c)); c.on('error', () => lost(c));
  }
  function lost(c) { if (stopped || c !== conn) return; conn = null; tell('lost'); if (seat === 1) retry(call); }
  function call() { // The guest dials the host.
    if (stopped || conn?.open) return;
    if (!peer || peer.destroyed) return start();
    if (peer.disconnected) { peer.reconnect(); return retry(call); }
    conn?.close(); const c = conn = peer.connect(id, { reliable: true, serialization: 'json' }); use(c);
    c.on('open', () => { seen = Date.now(); c.send({ t: 'hello', v: V, token, n: log().length }); });
    clearTimeout(timer); timer = setTimeout(() => { if (!c.open) { if (conn === c) conn = null; c.close(); call(); } }, 12000);
  }
  function start() {
    if (stopped) return;
    const p = peer = seat === 0 ? new Peer(id, opts) : new Peer(opts);
    p.on('open', () => { if (seat === 1) call(); else if (!conn) tell(met ? 'lost' : 'waiting'); });
    p.on('connection', c => { if (seat === 0) use(c); else c.close(); });
    // Losing the broker doesn't end a running game, but the host must be findable for a reconnect.
    p.on('disconnected', () => { if (!p.destroyed && !stopped) setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed && !stopped) p.reconnect(); }, RETRY); });
    p.on('error', e => {
      if (p !== peer || stopped) return;
      if (e.type === 'peer-unavailable') { conn = null; tell(met ? 'lost' : 'absent'); return retry(call); }
      if (conn?.open) return;
      // 'unavailable-id' after a reload: the broker still remembers our old tab for a while.
      if (e.type !== 'unavailable-id') tell('broker');
      p.destroy(); retry(start);
    });
  }
  setInterval(() => {
    if (!conn?.open) return;
    put({ t: 'ping' });
    if (Date.now() - seen > DEAD) { const c = conn; lost(c); c.close(); }
  }, BEAT);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && seat === 1 && !conn?.open) call(); });
  tell('connecting'); start();
  return { send: (i, m) => put({ t: 'msg', i, m }) };
}
