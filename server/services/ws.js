// Serveur WebSocket minimal (RFC 6455), sans dépendance : poignée de main, trames texte masquées du client, ping/pong, fermeture, fragmentation.
// Les fonctions encode/decode sont pures et testées seules ; attach() branche le serveur HTTP.
const crypto = require('crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX = 64 * 1024;
exports.MAX = MAX;
exports.accept = (key) => crypto.createHash('sha1').update(key + GUID).digest('base64');
exports.encode = (opcode, payload = '') => {
  const p = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload)), n = p.length; let h;
  if (n < 126) h = Buffer.from([0x80 | opcode, n]);
  else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | opcode; h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | opcode; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, p]);
};
// Décode les trames complètes d'un tampon (trames client : masquage obligatoire). Retourne { frames, rest } ou { error: code de fermeture }.
exports.decode = (buf) => {
  const frames = []; let o = 0;
  for (;;) {
    if (buf.length - o < 2) break;
    const b0 = buf[o], b1 = buf[o + 1], fin = !!(b0 & 0x80), opcode = b0 & 0x0f; let len = b1 & 0x7f, p = o + 2;
    if (b0 & 0x70) return { error: 1002 };
    if (!(b1 & 0x80)) return { error: 1002 };
    if (len === 126) { if (buf.length - p < 2) break; len = buf.readUInt16BE(p); p += 2; }
    else if (len === 127) { if (buf.length - p < 8) break; const big = buf.readBigUInt64BE(p); if (big > BigInt(MAX)) return { error: 1009 }; len = Number(big); p += 8; }
    if (len > MAX) return { error: 1009 };
    if (opcode >= 8 && (!fin || len > 125)) return { error: 1002 };
    if (buf.length - p < 4 + len) break;
    const mask = buf.slice(p, p + 4), data = Buffer.from(buf.slice(p + 4, p + 4 + len)); for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
    frames.push({ fin, opcode, payload: data }); o = p + 4 + len;
  }
  return { frames, rest: buf.slice(o) };
};
// Branche le serveur HTTP : opts = { path, authenticate(ticket, req) -> contexte | null, onOpen(conn), onMessage(conn, objet), onClose(conn), pingMs }
exports.attach = (server, opts) => {
  const path = opts.path || '/ws', pingMs = opts.pingMs || 25000;
  server.on('upgrade', async (req, socket) => {
    try {
      const url = new URL(req.url, 'http://x'), key = req.headers['sec-websocket-key'];
      if (url.pathname !== path) return socket.destroy();
      if (String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') return socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      const ctx = await opts.authenticate(url.searchParams.get('ticket'), req);
      if (!ctx) return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${exports.accept(key)}\r\n\r\n`);
      let buf = Buffer.alloc(0), frag = null, alive = true, closed = false, stamps = [];
      const conn = { ctx, send: (obj) => { if (!closed && !socket.destroyed) socket.write(exports.encode(1, JSON.stringify(obj))); }, close: (code = 1000) => { if (closed) return; closed = true; const b = Buffer.alloc(2); b.writeUInt16BE(code); try { socket.write(exports.encode(8, b)); } catch {} socket.end(); } };
      const timer = setInterval(() => { if (!alive) return socket.destroy(); alive = false; try { socket.write(exports.encode(9, '')); } catch {} }, pingMs); timer.unref?.();
      const finish = () => { clearInterval(timer); if (!conn.done) { conn.done = true; closed = true; Promise.resolve(opts.onClose?.(conn)).catch(() => {}); } };
      socket.on('close', finish); socket.on('error', finish);
      await opts.onOpen?.(conn);
      socket.on('data', async (chunk) => {
        buf = Buffer.concat([buf, chunk]); const d = exports.decode(buf); if (d.error) return conn.close(d.error); buf = d.rest;
        for (const f of d.frames) {
          if (f.opcode === 8) return conn.close(1000);
          if (f.opcode === 9) { socket.write(exports.encode(10, f.payload)); continue; }
          if (f.opcode === 10) { alive = true; continue; }
          if (f.opcode === 2) return conn.close(1003);
          let text;
          if (f.opcode === 1) { if (f.fin) text = f.payload.toString('utf8'); else frag = [f.payload]; }
          else if (f.opcode === 0 && frag) { frag.push(f.payload); if (frag.reduce((a, x) => a + x.length, 0) > MAX) return conn.close(1009); if (f.fin) { text = Buffer.concat(frag).toString('utf8'); frag = null; } }
          else return conn.close(1002);
          if (text === undefined) continue;
          const now = Date.now(); stamps = stamps.filter((t) => now - t < 10000); if (stamps.push(now) > 30) return conn.close(1008);
          let obj; try { obj = JSON.parse(text); } catch { conn.send({ type: 'error', error: 'JSON invalide' }); continue; }
          try { await opts.onMessage?.(conn, obj); } catch (e) { conn.send({ type: 'error', error: 'Erreur de traitement' }); }
        }
      });
    } catch { try { socket.destroy(); } catch {} }
  });
};
