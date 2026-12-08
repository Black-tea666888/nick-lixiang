// 廢墟回收隊的連線配對伺服器（PeerJS 協定），跑在 Cloudflare Workers + Durable Objects。
// 只負責轉送 OFFER / ANSWER / CANDIDATE 等握手訊息，遊戲資料仍然走玩家之間的 WebRTC。
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' };

function randId() {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return Array.from(a, function (b) { return (b % 36).toString(36); }).join('');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    // PeerJS 先用 GET /peerjs/id 拿一個隨機 ID
    if (/\/peerjs\/id$/.test(url.pathname)) return new Response(randId(), { headers: Object.assign({ 'Content-Type': 'text/plain' }, CORS) });
    if (/\/peerjs$/.test(url.pathname) && req.headers.get('Upgrade') === 'websocket') {
      const hub = env.HUB.get(env.HUB.idFromName('main'));
      return hub.fetch(req);
    }
    if (url.pathname === '/' || url.pathname === '') return new Response('{"name":"ruins-peer","ok":true}', { headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
    return new Response('not found', { status: 404, headers: CORS });
  }
};

export class Hub {
  constructor(state) { this.state = state; }

  async fetch(req) {
    const url = new URL(req.url), id = url.searchParams.get('id') || '', token = url.searchParams.get('token') || '';
    const pair = new WebSocketPair(), client = pair[0], server = pair[1];
    if (!id || id.length > 200 || !/^[A-Za-z0-9_-]+$/.test(id)) {
      this.state.acceptWebSocket(server, ['_bad']);
      server.send(JSON.stringify({ type: 'ERROR', payload: { msg: 'Invalid id' } })); server.close(1008, 'bad id');
      return new Response(null, { status: 101, webSocket: client });
    }
    const old = this.state.getWebSockets(id);
    if (old.length) {
      const prev = old[0].deserializeAttachment() || {};
      if (prev.token !== token) {
        this.state.acceptWebSocket(server, ['_taken']);
        server.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } })); server.close(1008, 'taken');
        return new Response(null, { status: 101, webSocket: client });
      }
      old.forEach(function (w) { try { w.close(1000, 'replaced'); } catch (e) {} });
    }
    this.state.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id: id, token: token });
    server.send(JSON.stringify({ type: 'OPEN' }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const me = ws.deserializeAttachment(); if (!me) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || m.type === 'HEARTBEAT' || !m.dst) return;
    const out = { type: m.type, src: me.id, dst: m.dst, payload: m.payload };
    const to = this.state.getWebSockets(String(m.dst));
    if (to.length) { try { to[0].send(JSON.stringify(out)); } catch (e) {} return; }
    // 對方不在線：除了 LEAVE / EXPIRE 以外，告訴發送者對方已不在
    if (m.type !== 'LEAVE' && m.type !== 'EXPIRE') ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: me.id }));
  }

  async webSocketClose(ws) { try { ws.close(); } catch (e) {} }
  async webSocketError(ws) { try { ws.close(); } catch (e) {} }
}
