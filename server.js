#!/usr/bin/env node
'use strict';
/*
 * Северный лес — онлайн-сервер (без внешних зависимостей).
 * Раздаёт файлы игры по HTTP и держит комнаты WebSocket (/ws):
 * до 8 игроков, общий сид трассы, синхронизация машин, чат, финиш.
 *
 * Запуск:  node server.js [--port 34134] [--host 0.0.0.0] [--root папка_игры]
 * Или как модуль:  const { startServer } = require('./server.js');
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PLAYERS = 8;
const PREP_MS = 10000;
const GRACE_MS = 25000;
const EMPTY_ROOM_MS = 90000;
const MAX_FRAME = 262144;
const CODES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CARS = ['bmw', 'evo', 'subaru', 'audi', 'lancia'];
const TRACKS = ['forest', 'ice', 'mountain'];
const WEATHERS = ['winter', 'dusk', 'fog', 'blizzard'];
const RECORD_MAX = 10;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream'
};

function encodeFrame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
  else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  head[0] = 0x80 | opcode;
  return Buffer.concat([head, payload]);
}

function lanAddresses() {
  const out = [];
  try {
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
      for (const a of ifs[name] || []) {
        if (a && a.family === 'IPv4' && !a.internal) out.push(a.address);
      }
    }
  } catch {}
  return out;
}

function sanitizeName(v) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return s || 'Игрок';
}
function sanitizeCar(v) { return CARS.includes(v) ? v : 'bmw'; }
function sanitizeTrack(v) { return TRACKS.includes(v) ? v : 'forest'; }
function sanitizeWeather(v) { return WEATHERS.includes(v) ? v : 'winter'; }
function sanitizeColor(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : '#8a8f98'; }
function sanitizeId(v) { const s = String(v || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40); return s.length >= 6 ? s : crypto.randomBytes(8).toString('hex'); }
function sanitizeCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); }
function num(v, fallback) { const n = +v; return Number.isFinite(n) ? Math.max(-1e7, Math.min(1e7, n)) : fallback; }

function defaultRoot() {
  if (fs.existsSync(path.join(__dirname, 'minus-34.html'))) return __dirname;
  const up = path.join(__dirname, '..', '..', 'repo');
  if (fs.existsSync(path.join(up, 'minus-34.html'))) return up;
  return process.cwd();
}

function startServer(options = {}) {
  const root = path.resolve(options.root || defaultRoot());
  const host = options.host || '0.0.0.0';
  const quiet = options.log === false || options.quiet === true;
  const log = quiet ? () => {} : (...a) => console.log('[sever-online]', ...a);

  const rooms = new Map();
  const conns = new Set();
  const recordsFile = path.resolve(options.recordsFile || process.env.SEVER_RECORDS || path.join(__dirname, 'records.json'));
  const records = loadRecords();

  function emptyRecords() { return { sprint: { forest: [], ice: [], mountain: [] }, rally: [] }; }
  function loadRecords() {
    const out = emptyRecords();
    try {
      const raw = JSON.parse(fs.readFileSync(recordsFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const tr of TRACKS) {
          const list = raw.sprint && Array.isArray(raw.sprint[tr]) ? raw.sprint[tr] : [];
          out.sprint[tr] = list.filter((e) => e && typeof e === 'object' && Number.isFinite(+e.time) && +e.time > 0.5)
            .map((e) => ({ name: sanitizeName(e.name), car: sanitizeCar(e.car), time: Math.round(+e.time * 1000) / 1000, weather: sanitizeWeather(e.weather), at: Number.isFinite(+e.at) ? +e.at : Date.now() }))
            .sort((a, b) => a.time - b.time).slice(0, RECORD_MAX);
        }
        const rally = Array.isArray(raw.rally) ? raw.rally : [];
        out.rally = rally.filter((e) => e && typeof e === 'object' && Number.isFinite(+e.dist) && +e.dist > 20)
          .map((e) => ({ name: sanitizeName(e.name), car: sanitizeCar(e.car), dist: Math.round(+e.dist * 10) / 10, weather: sanitizeWeather(e.weather), at: Number.isFinite(+e.at) ? +e.at : Date.now() }))
          .sort((a, b) => b.dist - a.dist).slice(0, RECORD_MAX);
      }
    } catch {}
    return out;
  }
  function saveRecords() {
    try { fs.writeFileSync(recordsFile, JSON.stringify(records, null, 1)); } catch (e) { log('records save failed', e && e.message); }
  }
  function publicRecords() {
    return {
      sprint: TRACKS.reduce((acc, tr) => { acc[tr] = records.sprint[tr].map((e) => Object.assign({}, e)); return acc; }, {}),
      rally: records.rally.map((e) => Object.assign({}, e))
    };
  }
  function insertSprint(track, entry) {
    const list = records.sprint[track];
    list.push(entry);
    list.sort((a, b) => a.time - b.time);
    if (list.length > RECORD_MAX) list.length = RECORD_MAX;
    const rank = list.indexOf(entry) + 1;
    return rank;
  }
  function insertRally(entry) {
    const list = records.rally;
    list.push(entry);
    list.sort((a, b) => b.dist - a.dist);
    if (list.length > RECORD_MAX) list.length = RECORD_MAX;
    return list.indexOf(entry) + 1;
  }
  function flushRecord(room, p) {
    const r = room && room.race;
    if (!r || !p || p.recRace === r.raceId) return;
    if (r.mode === 'sprint') {
      if (!p.finish || !(p.finish.time > 0.5)) return;
      p.recRace = r.raceId;
      const entry = { name: sanitizeName(p.name), car: sanitizeCar(p.car), time: Math.round(p.finish.time * 1000) / 1000, weather: r.weather || 'winter', at: Date.now() };
      const rank = insertSprint(r.track || 'forest', entry);
      if (rank > 0) { saveRecords(); if (rank === 1) broadcast(room, { t: 'record', kind: 'sprint', track: r.track || 'forest', entry, rank }); }
      return;
    }
    const dist = Math.max(p.finish && p.finish.dist ? p.finish.dist : 0, p.bestDist || 0);
    if (!(dist > 20)) return;
    p.recRace = r.raceId;
    const entry = { name: sanitizeName(p.name), car: sanitizeCar(p.car), dist: Math.round(dist * 10) / 10, weather: r.weather || 'winter', at: Date.now() };
    const rank = insertRally(entry);
    if (rank > 0) { saveRecords(); if (rank === 1) broadcast(room, { t: 'record', kind: 'rally', track: r.track || 'forest', entry, rank }); }
  }

  function totalPlayers() {
    let n = 0;
    for (const r of rooms.values()) n += r.players.length;
    return n;
  }

  const server = http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', 'Allow': 'GET, HEAD' });
        res.end('Method Not Allowed');
        return;
      }
      const u = new URL(req.url || '/', 'http://localhost');
      if (u.pathname === '/health') {
        const body = JSON.stringify({ ok: true, rooms: rooms.size, players: totalPlayers(), game: fs.existsSync(path.join(root, 'minus-34.html')) });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }
      if (u.pathname === '/records') {
        const body = JSON.stringify({ records: publicRecords(), tracks: TRACKS, weathers: WEATHERS });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }
      let rel;
      try { rel = decodeURIComponent(u.pathname); } catch { res.writeHead(400); res.end('Bad Request'); return; }
      if (rel === '/' || rel === '') rel = '/minus-34.html';
      const file = path.normalize(path.join(root, rel));
      if (file !== root && !file.startsWith(root + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }
        const ext = path.extname(file).toLowerCase();
        const headers = {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Content-Length': st.size,
          'Cache-Control': ext === '.html' ? 'no-cache' : (ext === '.json' ? 'no-store' : (ext === '.js' ? 'max-age=300' : 'public, max-age=3600')),
          'Access-Control-Allow-Origin': '*'
        };
        res.writeHead(200, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        const stream = fs.createReadStream(file);
        stream.on('error', () => { try { res.destroy(); } catch {} });
        stream.pipe(res);
      });
    } catch (e) {
      try { res.writeHead(500); res.end('Server error'); } catch {}
    }
  });

  // ───────────────────────── WebSocket ─────────────────────────
  function sendRaw(conn, opcode, payload) {
    if (!conn || conn.dead || !conn.socket.writable) return;
    try { conn.socket.write(encodeFrame(opcode, payload)); } catch { conn.dead = true; }
  }
  function sendObj(conn, obj) {
    sendRaw(conn, 0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
  }

  function onData(conn, chunk) {
    if (conn.dead) return;
    conn.buf = conn.buf.length ? Buffer.concat([conn.buf, chunk]) : chunk;
    if (conn.buf.length > MAX_FRAME * 2) { conn.dead = true; try { conn.socket.destroy(); } catch {} return; }
    while (!conn.dead) {
      const b = conn.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > BigInt(MAX_FRAME)) { conn.dead = true; try { conn.socket.destroy(); } catch {} return; } len = Number(big); off = 10; }
      if (len > MAX_FRAME) { conn.dead = true; try { conn.socket.destroy(); } catch {} return; }
      if (!masked) { conn.dead = true; try { conn.socket.destroy(); } catch {} return; }
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4);
      const payload = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) payload[i] = b[off + 4 + i] ^ mask[i & 3];
      conn.buf = b.subarray(off + 4 + len);
      conn.last = Date.now();

      if (op === 0x8) { sendRaw(conn, 0x8, Buffer.alloc(0)); conn.dead = true; try { conn.socket.end(); } catch {} return; }
      if (op === 0x9) { sendRaw(conn, 0xA, payload); continue; }
      if (op === 0xA) { continue; }
      if (op === 0x1 || op === 0x2) { conn.frags = [payload]; conn.fragOp = op; }
      else if (op === 0x0) { if (!conn.fragOp) continue; conn.frags.push(payload); }
      else { continue; }
      let total = 0;
      for (const f of conn.frags) total += f.length;
      if (total > MAX_FRAME) { conn.dead = true; try { conn.socket.destroy(); } catch {} return; }
      if (!fin) continue;
      const text = Buffer.concat(conn.frags).toString('utf8');
      const isText = conn.fragOp === 0x1;
      conn.frags = []; conn.fragOp = 0;
      if (!isText) continue;
      let msg = null;
      try { msg = JSON.parse(text); } catch { continue; }
      try { handleMessage(conn, msg); } catch (e) { log('msg error', e && e.message); }
    }
  }

  // ───────────────────────── комнаты ─────────────────────────
  function pubPlayer(p) {
    return { id: p.id, name: p.name, car: p.car, color: p.color, online: p.online, finish: p.finish || null };
  }
  function newCode() {
    for (let tries = 0; tries < 500; tries++) {
      let c = '';
      for (let i = 0; i < 5; i++) c += CODES[crypto.randomInt(CODES.length)];
      if (!rooms.has(c)) return c;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  }
  function newSeed() { return crypto.randomBytes(4).toString('hex').toUpperCase(); }
  function broadcast(room, obj, exceptId) {
    for (const p of room.players) {
      if (!p.online || !p.ws) continue;
      if (exceptId && p.id === exceptId) continue;
      sendObj(p.ws, obj);
    }
  }
  function sendRoom(room) {
    const base = { t: 'room', code: room.code, host: room.host, phase: room.phase, players: room.players.map(pubPlayer), race: room.race || null };
    for (const p of room.players) {
      if (!p.online || !p.ws) continue;
      sendObj(p.ws, Object.assign({}, base, { you: p.id }));
    }
  }
  function findPlayer(room, id) { return room.players.find((p) => p.id === id) || null; }

  function startRace(room, endless, track, weather) {
    for (const p of room.players) flushRecord(room, p);
    const race = {
      raceId: crypto.randomBytes(6).toString('hex'),
      endless: !!endless,
      mode: endless ? 'rally' : 'sprint',
      track: sanitizeTrack(track),
      weather: sanitizeWeather(weather),
      seed: newSeed(),
      startAt: Date.now() + PREP_MS
    };
    room.race = race;
    room.phase = 'racing';
    for (const p of room.players) { p.finish = null; p.state = null; p.bestDist = 0; }
    broadcast(room, { t: 'race', code: room.code, race });
    sendRoom(room);
    log('room', room.code, 'race start', race.mode, race.seed, 'in', room.players.length);
  }

  function leaveRoom(conn, notifySelf) {
    const room = conn.room, pid = conn.playerId;
    if (!room) return;
    conn.room = null; conn.playerId = null;
    const idx = room.players.findIndex((p) => p.id === pid);
    if (idx >= 0) {
      const p = room.players[idx];
      flushRecord(room, p);
      if (p.ws === conn) p.ws = null;
      room.players.splice(idx, 1);
      if (room.players.length === 0) {
        rooms.delete(room.code);
        log('room', room.code, 'closed');
      } else {
        if (room.host === pid) {
          const next = room.players.find((q) => q.online) || room.players[0];
          room.host = next.id;
          log('room', room.code, 'new host', next.name);
        }
        sendRoom(room);
      }
    }
    if (notifySelf) sendObj(conn, { t: 'left' });
  }

  function attach(conn, room, player) {
    room.players.push(player);
    conn.room = room; conn.playerId = player.id;
    player.ws = conn; player.online = true; player.offlineAt = 0;
  }

  function handleMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const t = msg.t;
    if (t === 'ping') { sendObj(conn, { t: 'pong' }); return; }
    if (t === 'pong') return;
    if (t === 'records') { sendObj(conn, { t: 'records', records: publicRecords() }); return; }
    // простая защита от флуда: не больше 400 сообщений в секунду с одного сокета
    const now = Date.now();
    if (now - (conn.secAt || 0) > 1000) { conn.secAt = now; conn.secCount = 0; }
    if (++conn.secCount > 400) return;

    if (t === 'create') {
      if (conn.room) leaveRoom(conn, false);
      const clientId = sanitizeId(msg.clientId);
      conn.clientId = clientId;
      const code = newCode();
      const room = { code, host: clientId, phase: 'lobby', race: null, players: [], created: now };
      rooms.set(code, room);
      const player = { id: clientId, name: sanitizeName(msg.name), car: sanitizeCar(msg.car), color: sanitizeColor(msg.color), ws: conn, online: true, offlineAt: 0, state: null, finish: null };
      attach(conn, room, player);
      sendRoom(room);
      log('room', code, 'created by', player.name, '[' + player.car + ']');
      return;
    }

    if (t === 'join') {
      const code = sanitizeCode(msg.code);
      const room = rooms.get(code);
      if (!room) { sendObj(conn, { t: 'err', msg: 'noRoom', code }); return; }
      const clientId = sanitizeId(msg.clientId);
      conn.clientId = clientId;
      if (conn.room && conn.room !== room) leaveRoom(conn, false);
      let player = findPlayer(room, clientId);
      if (player) {
        if (player.ws && player.ws !== conn) {
          // старая вкладка/сокет с тем же id: отключаем старый
          const old = player.ws; old.room = null; old.playerId = null; try { old.socket.end(); } catch {}
        }
        player.name = sanitizeName(msg.name != null ? msg.name : player.name);
        if (msg.car != null) player.car = sanitizeCar(msg.car);
        if (msg.color != null) player.color = sanitizeColor(msg.color);
        player.ws = conn; player.online = true; player.offlineAt = 0;
        conn.room = room; conn.playerId = player.id;
        log('room', code, 'rejoin', player.name);
      } else {
        if (room.players.length >= MAX_PLAYERS) { sendObj(conn, { t: 'err', msg: 'full', code }); return; }
        player = { id: clientId, name: sanitizeName(msg.name), car: sanitizeCar(msg.car), color: sanitizeColor(msg.color), ws: conn, online: true, offlineAt: 0, state: null, finish: null };
        attach(conn, room, player);
        log('room', code, 'join', player.name, '[' + player.car + ']', '(' + room.players.length + '/' + MAX_PLAYERS + ')');
      }
      sendRoom(room);
      if (room.phase === 'racing' && room.race) {
        // догнавшему в гонке сообщаем актуальный заезд и финиши
        for (const p of room.players) if (p.finish) sendObj(conn, { t: 'fin', id: p.id, finish: p.finish });
      }
      return;
    }

    const room = conn.room, me = room ? findPlayer(room, conn.playerId) : null;
    if (!room || !me) return;

    if (t === 'leave') { leaveRoom(conn, true); return; }

    if (t === 'profile') {
      if (msg.name != null) me.name = sanitizeName(msg.name);
      if (msg.car != null) me.car = sanitizeCar(msg.car);
      if (msg.color != null) me.color = sanitizeColor(msg.color);
      sendRoom(room);
      return;
    }

    if (t === 'start') {
      if (room.host !== me.id) { sendObj(conn, { t: 'err', msg: 'notHost' }); return; }
      startRace(room, msg.endless !== false, msg.track, msg.weather);
      return;
    }

    if (t === 'state') {
      const d = msg.d;
      if (!room.race || !d || typeof d !== 'object') return;
      me.state = {
        raceId: room.race.raceId,
        s: num(d.s, 0), x: num(d.x, 0), body: num(d.body, 0), speed: num(d.speed, 0),
        t: num(d.t, 0), dist: num(d.dist, 0), mode: String(d.mode || 'run').slice(0, 8),
        brk: Math.max(0, Math.min(1, num(d.brk, 0))), hb: d.hb ? 1 : 0
      };
      if (room.race.mode === 'rally' && me.state.dist > (me.bestDist || 0)) me.bestDist = me.state.dist;
      return;
    }

    if (t === 'finish') {
      if (!room.race) return;
      if (me.finish) return;
      me.finish = { time: Math.max(0, num(msg.time, 0)), dist: Math.max(0, num(msg.dist, 0)), at: Date.now() };
      broadcast(room, { t: 'fin', id: me.id, finish: me.finish });
      sendRoom(room);
      flushRecord(room, me);
      log('room', room.code, 'finish', me.name, me.finish.time.toFixed(2));
      return;
    }

    if (t === 'chat') {
      const text = String(msg.text == null ? '' : msg.text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!text) return;
      broadcast(room, { t: 'chat', id: me.id, name: me.name, text });
      return;
    }
  }

  function cleanupConn(conn) {
    conns.delete(conn);
    conn.dead = true;
    const room = conn.room, pid = conn.playerId;
    conn.room = null; conn.playerId = null;
    if (!room) return;
    const p = findPlayer(room, pid);
    if (!p || p.ws !== conn) return;
    p.ws = null; p.online = false; p.offlineAt = Date.now();
    p.state = null;
    flushRecord(room, p);
    sendRoom(room);
  }

  server.on('upgrade', (req, socket) => {
    let ok = false;
    try {
      const u = new URL(req.url || '/', 'http://localhost');
      const key = req.headers['sec-websocket-key'];
      ok = u.pathname === '/ws' && String(req.headers.upgrade || '').toLowerCase() === 'websocket' && typeof key === 'string' && key.length >= 16;
      if (!ok) { socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
      const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
      socket.setNoDelay(true);
      const conn = { socket, buf: Buffer.alloc(0), frags: [], fragOp: 0, last: Date.now(), room: null, playerId: null, clientId: '', dead: false, secAt: 0, secCount: 0 };
      conns.add(conn);
      socket.on('data', (chunk) => onData(conn, chunk));
      socket.on('close', () => cleanupConn(conn));
      socket.on('error', () => { conn.dead = true; try { socket.destroy(); } catch {} cleanupConn(conn); });
    } catch {
      try { socket.destroy(); } catch {}
    }
  });

  const stateTimer = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.phase !== 'racing' || !room.race) continue;
      const rid = room.race.raceId;
      const list = [];
      for (const p of room.players) {
        if (!p.online || !p.ws || !p.state || p.state.raceId !== rid) continue;
        list.push({ id: p.id, s: p.state.s, x: p.state.x, body: p.state.body, speed: p.state.speed, t: p.state.t, dist: p.state.dist, mode: p.state.mode, brk: p.state.brk, hb: p.state.hb });
      }
      const msg = { t: 'states', raceId: rid, list };
      broadcast(room, msg);
    }
  }, 66);
  if (stateTimer.unref) stateTimer.unref();

  const sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      let changed = false;
      for (let i = room.players.length - 1; i >= 0; i--) {
        const p = room.players[i];
        if (!p.online && now - (p.offlineAt || 0) > GRACE_MS) {
          flushRecord(room, p);
          room.players.splice(i, 1);
          changed = true;
          log('room', room.code, 'drop offline', p.name);
        }
      }
      if (room.players.length === 0) { rooms.delete(room.code); log('room', room.code, 'closed (empty)'); continue; }
      if (changed) {
        if (!room.players.some((p) => p.id === room.host)) {
          const next = room.players.find((p) => p.online) || room.players[0];
          room.host = next.id;
        }
        sendRoom(room);
      }
      const anyOnline = room.players.some((p) => p.online);
      if (!anyOnline && now - Math.max(room.created, ...room.players.map((p) => p.offlineAt || 0)) > EMPTY_ROOM_MS) {
        rooms.delete(room.code);
        log('room', room.code, 'closed (abandoned)');
      }
    }
    // мёртвые сокеты (без pong/данных дольше 45 с)
    for (const conn of conns) {
      if (Date.now() - conn.last > 45000) {
        try { conn.socket.destroy(); } catch {}
        cleanupConn(conn);
      }
    }
  }, 4000);
  if (sweepTimer.unref) sweepTimer.unref();

  const pingTimer = setInterval(() => {
    for (const conn of conns) sendObj(conn, { t: 'ping' });
  }, 10000);
  if (pingTimer.unref) pingTimer.unref();

  function listen(port, cb) {
    let done = false;
    const onErr = (err) => {
      if (done) return;
      done = true;
      server.removeListener('listening', onOk);
      cb(err);
    };
    const onOk = () => {
      if (done) return;
      done = true;
      server.removeListener('error', onErr);
      cb(null);
    };
    server.once('error', onErr);
    server.once('listening', onOk);
    server.listen(port, host);
  }

  const api = {
    server, rooms, root, host,
    get port() { const a = server.address(); return a && typeof a === 'object' ? a.port : 0; },
    get url() { return 'http://127.0.0.1:' + api.port + '/minus-34.html'; },
    wsUrl: () => 'ws://127.0.0.1:' + api.port + '/ws',
    lan: () => lanAddresses(),
    listen,
    close() {
      clearInterval(stateTimer); clearInterval(sweepTimer); clearInterval(pingTimer);
      for (const c of conns) { try { c.socket.destroy(); } catch {} }
      conns.clear(); rooms.clear();
      return new Promise((resolve) => { try { server.close(() => resolve()); } catch { resolve(); } setTimeout(resolve, 600); });
    }
  };
  return api;
}

module.exports = { startServer, lanAddresses };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = { port: +(process.env.PORT || 34134), host: '0.0.0.0', root: '' };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--port' && args[i + 1]) opt.port = +args[++i];
    else if (a.startsWith('--port=')) opt.port = +a.slice(7);
    else if (a === '--host' && args[i + 1]) opt.host = args[++i];
    else if (a.startsWith('--host=')) opt.host = a.slice(7);
    else if (a === '--root' && args[i + 1]) opt.root = args[++i];
    else if (a.startsWith('--root=')) opt.root = a.slice(7);
    else if (a === '--quiet' || a === '-q') opt.log = false;
    else if (a === '--help' || a === '-h') { console.log('Использование: node server.js [--port 34134] [--host 0.0.0.0] [--root папка_игры] [--quiet]'); process.exit(0); }
  }
  if (!fs.existsSync(path.join(path.resolve(opt.root || defaultRoot()), 'minus-34.html'))) {
    console.error('[sever-online] В папке игры не найден minus-34.html: ' + path.resolve(opt.root || defaultRoot()));
    process.exit(1);
  }
  const srv = startServer(opt);
  srv.listen(opt.port, (err) => {
    if (err) {
      console.error('[sever-online] Не удалось занять порт ' + opt.port + ': ' + (err.code || err.message));
      process.exit(1);
    }
    const p = srv.port;
    console.log(' Северный лес — онлайн-сервер запущен');
    console.log('  Игра в браузере:   http://127.0.0.1:' + p + '/');
    console.log('  WebSocket:         ws://127.0.0.1:' + p + '/ws');
    for (const ip of srv.lan()) {
      console.log('  Для друзей в сети: http://' + ip + ':' + p + '/   (сервер: ws://' + ip + ':' + p + '/ws)');
    }
    console.log('  Папка игры:        ' + srv.root);
    console.log('  Остановить: Ctrl+C');
  });
  const stop = () => { srv.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 900); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
