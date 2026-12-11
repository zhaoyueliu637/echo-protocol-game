// ================= 联机（PeerJS / WebRTC，主机权威星型拓扑） =================
const PCOLORS = ['#7ff3ff', '#ffd27a', '#ff8fa3', '#b7f08a', '#c9a6ff', '#ffb36b'];
const RELAY = new Set(['st', 'fx', 'fxd', 'prm', 'pclr', 'defl', 'pdmg', 'died', 'revive', 'leave', 'beamfx', 'arcfx', 'od', 'gren', "expl", "heal"]);

class Remote {
  constructor(id, name, color) {
    this.id = id; this.name = name; this.color = color;
    this.pos = new V3(0, -100, 0); this.tpos = new V3(0, -100, 0); this.yaw = 0; this.tyaw = 0; this.pitch = 0;
    this.flags = 0; this.w = 0; this.hp = 100; this.hpEst = 100; this.alive = true; this.downed = false; this.flashT = 0; this.fresh = false;
    this.av = makeAvatar({ color, name }); this.av.visible = false; G.scene.add(this.av);
  }
  apply(m) {
    this.tpos.set(m.p[0], m.p[1], m.p[2]); this.tyaw = m.y; this.pitch = m.pi; this.flags = m.f; this.w = m.w; this.hp = this.hpEst = m.hp;
    this.downed = !!(m.f & 4); this.alive = !(m.f & 8);
    if (!this.fresh || this.tpos.distanceTo(this.pos) > 8) { this.pos.copy(this.tpos); this.yaw = this.tyaw; }
    this.fresh = true;
  }
  update(dt) {
    const prev = _v1.copy(this.pos);
    this.pos.lerp(this.tpos, 1 - Math.exp(-14 * dt));
    let dy = this.tyaw - this.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; this.yaw += dy * (1 - Math.exp(-14 * dt));
    const sp = prev.distanceTo(this.pos) / Math.max(dt, 1e-4);
    this.av.visible = this.fresh && this.alive && G.state === 'playing';
    this.av.position.copy(this.pos); this.av.rotation.y = this.yaw;
    animateAvatar(this.av, dt, Math.min(sp, 12), this.pitch, (this.flags & 3) | (this.downed ? 4 : 0));
    this.flashT = Math.max(0, this.flashT - dt);
  }
  hitTest(o, d, maxT) { return avatarHitTest(this.pos, this.flags & 3, o, d, maxT); }
  destroy() { G.scene.remove(this.av); }
}

const Net = {
  peer: null, conns: new Map(), hostConn: null, code: '', roster: [], stT: 0, esT: 0, onLobby: null,
  selfHost: undefined, turn: [],
  config() {
    const ice = { iceServers: [
      ...this.turn,
      { urls: 'stun:stun.miwifi.com:3478' }, { urls: 'stun:stun.chat.bilibili.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }
    ] };
    if (this.selfHost) {
      const https = location.protocol === 'https:';
      return { host: location.hostname, port: +(location.port || (https ? 443 : 80)), path: '/peerjs/echo', secure: https, debug: 1, config: ice };
    }
    return { debug: 1, config: ice };
  },
  // 页面由游戏服务器提供时，使用服务器自带的信令（国内更稳定）
  async detect() {
    if (this.selfHost !== undefined) return this.selfHost;
    this.selfHost = false;
    if (location.protocol.startsWith('http')) {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3000);
        const r = await fetch('./peerjs/echo/peerjs/id?ts=' + Date.now(), { signal: ctl.signal, cache: 'no-store' });
        clearTimeout(t); this.selfHost = r.ok;
      } catch (e) {}
      if (this.selfHost) {
        try { const j = await (await fetch('./turn', { cache: 'no-store' })).json(); this.turn = j.iceServers || []; } catch (e) {}
      }
    }
    return this.selfHost;
  },
  async lib() {
    const ok = await window.__peerReady;
    if (!ok || !window.Peer) throw new Error('联机组件 PeerJS 加载失败，请检查网络');
    await this.detect();
  },
  genCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[randi(0, A.length - 1)]; return s; },

  async host(mode) {
    await this.lib();
    return new Promise((resolve, reject) => {
      const tryOpen = (attempt) => {
        this.code = this.genCode();
        const peer = this.peer = new Peer('echoproto-' + this.code, this.config());
        peer.on('open', () => {
          G.online = true; G.isHost = true; G.myId = 'host'; G.mode = mode;
          this.roster = [{ id: "host", name: settings.name, color: PCOLORS[0], ch: settings.char }];
          resolve(this.code);
        });
        peer.on('error', e => {
          if (e.type === 'unavailable-id' && attempt < 4) { peer.destroy(); tryOpen(attempt + 1); }
          else if (!G.online) reject(new Error(this.errText(e)));
          else console.warn('peer error', e);
        });
        peer.on('connection', conn => this.setupHostConn(conn));
        peer.on('disconnected', () => { if (G.online && !peer.destroyed) peer.reconnect(); });
      };
      tryOpen(0);
    });
  },
  setupHostConn(conn) {
    conn.on('data', m => {
      if (!m || typeof m !== 'object') return;
      m.from = conn.peer;
      if (m.t === 'hello') {
        if (this.roster.length >= (G.mode === 'pvp' ? 6 : 4)) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
        this.conns.set(conn.peer, conn);
        const color = PCOLORS[this.roster.length % PCOLORS.length];
        this.roster.push({ id: conn.peer, name: String(m.name || "玩家").slice(0, 12), color, ch: charById(m.ch).id });
        conn.send({ t: "welcome", id: conn.peer, mode: G.mode, code: this.code });
        this.broadcastRoster(); conn.send(Menu.lobbyCfg());
        if (G.state === 'playing') conn.send(Game.startMsg(true));
        return;
      }
      this.handle(m);
      if (RELAY.has(m.t)) for (const [id, c] of this.conns) if (id !== conn.peer && c.open) c.send(m);
    });
    conn.on('close', () => this.dropPeer(conn.peer));
    conn.on('error', () => this.dropPeer(conn.peer));
  },
  dropPeer(id) {
    if (!this.conns.has(id)) return;
    this.conns.delete(id);
    const r = this.roster.find(r => r.id === id);
    this.roster = this.roster.filter(r => r.id !== id);
    const rem = G.remotes.get(id); if (rem) { rem.destroy(); G.remotes.delete(id); }
    if (r && G.state === 'playing') HUD.feed(`${esc(r.name)} 离开了房间`);
    this.broadcastRoster();
    this.send({ t: 'leave', id });
  },
  setChar() { if (G.isHost) { const r = this.roster.find(r => r.id === "host"); if (r) r.ch = settings.char; this.broadcastRoster(); } else this.send({ t: "ch", ch: settings.char }); },
  broadcastRoster() { this.send({ t: 'roster', l: this.roster }); this.onRoster(); },
  onRoster() {
    for (const r of this.roster) if (r.id !== G.myId && !G.remotes.has(r.id)) G.remotes.set(r.id, new Remote(r.id, r.name, r.color));
    if (this.onLobby) this.onLobby(this.roster);
  },

  async join(code) {
    await this.lib();
    code = code.trim().toUpperCase();
    return new Promise((resolve, reject) => {
      const peer = this.peer = new Peer(this.config());
      const to = setTimeout(() => reject(new Error('连接超时：房间不存在，或网络 NAT 无法穿透（可尝试同一局域网 / 热点）')), 15000);
      peer.on('error', e => { clearTimeout(to); if (!G.online) reject(new Error(this.errText(e))); });
      peer.on('open', () => {
        const conn = this.hostConn = peer.connect('echoproto-' + code, { reliable: true, serialization: 'json' });
        conn.on("open", () => conn.send({ t: "hello", name: settings.name, ch: settings.char }));
        conn.on('data', m => {
          if (!m || typeof m !== 'object') return;
          if (m.t === 'welcome') { clearTimeout(to); G.online = true; G.isHost = false; G.myId = m.id; G.mode = m.mode; this.code = m.code; resolve(m); return; }
          if (m.t === 'full') { clearTimeout(to); reject(new Error('房间已满')); return; }
          if (!m.from) m.from = 'host';
          this.handle(m);
        });
        conn.on('close', () => { if (G.online) { G.online = false; Game.quitToMenu('与房主的连接已断开'); } });
      });
    });
  },
  errText(e) {
    const map = { 'peer-unavailable': '找不到该房间', 'network': '无法连接信令服务器，请检查网络', 'server-error': '信令服务器错误', 'browser-incompatible': '浏览器不支持 WebRTC', 'unavailable-id': '房间码冲突，请重试' };
    return map[e.type] || ('联机错误：' + (e.type || e.message || e));
  },
  leave() {
    try { if (G.online && !G.isHost) this.send({ t: 'leave', id: G.myId }); } catch (e) {}
    G.online = false;
    for (const c of this.conns.values()) try { c.close(); } catch (e) {}
    this.conns.clear(); this.hostConn = null;
    if (this.peer) { try { this.peer.destroy(); } catch (e) {} this.peer = null; }
    for (const r of G.remotes.values()) r.destroy(); G.remotes.clear();
    this.roster = []; G.isHost = true; G.myId = 'host';
  },
  send(m) {
    if (!G.online) return;
    if (!m.from) m.from = G.myId;
    if (G.isHost) { for (const c of this.conns.values()) if (c.open) c.send(m); }
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(m);
  },
  sendState(force) {
    if (!G.online || G.state !== 'playing') return;
    const P = Player;
    this.send({ t: 'st', p: [r1(P.pos.x), r1(P.pos.y), r1(P.pos.z)], y: r1(P.yaw), pi: r1(P.pitch), f: (P.sliding ? 1 : 0) | (P.crouch ? 2 : 0) | (P.downed ? 4 : 0) | (!P.alive ? 8 : 0), w: Weapons.cur, hp: Math.round(P.hp) });
  },
  update(dt) {
    for (const r of G.remotes.values()) r.update(dt);
    if (!G.online || G.state !== 'playing') return;
    this.stT -= dt; if (this.stT <= 0) { this.stT = 1 / 20; this.sendState(); }
    if (G.isHost && G.mode === 'coop') { this.esT -= dt; if (this.esT <= 0) { this.esT = 1 / 15; this.send({ t: 'es', l: Enemies.snapshot(), c: Math.round(G.core.hp), hm: Waves.hpMul() }); } }
  },

  handle(m) {
    const from = m.from;
    switch (m.t) {
      case 'roster': this.roster = m.l; this.onRoster(); break;
      case 'leave': { const r = G.remotes.get(m.id); if (r) { HUD.feed(`${esc(r.name)} 离开了房间`); r.destroy(); G.remotes.delete(m.id); } break; }
      case 'start': Game.startMatch(m); break;
      case 'st': { let r = G.remotes.get(from); if (!r) { const ro = this.roster.find(x => x.id === from); if (!ro) break; r = new Remote(from, ro.name, ro.color); G.remotes.set(from, r); } r.apply(m); break; }
      case "fx": {
        const d = WEAPON_DEFS[m.w]; if (!d) break;
        const col = m.pf ? d.pcolor : d.color;
        if (m.w === "tesla") { for (let i = 1; i < m.pts.length; i++) FX.bolt(new V3(...m.pts[i - 1]), new V3(...m.pts[i]), col); Audio.shot("tesla", false, new V3(...m.pts[0]), 0.7); break; }
        const o = new V3(m.o[0], m.o[1], m.o[2]);
        if (m.w === "rpg") { const dir = new V3(m.d[0], m.d[1], m.d[2]).normalize(), op = new V3(m.op[0], m.op[1], m.op[2]); Proj.spawn({ kind: "rocket", pos: op.addScaledVector(dir, 0.6), vel: dir.multiplyScalar(d.speed), owner: "p:" + from, dmg: 0, local: false, vis: o, life: 5 }); }
        else if (m.ends) for (const e of m.ends) { const p = new V3(e[0], e[1], e[2]); FX.tracer(o, p, col, m.w === "sniper" ? 0.05 : 0.02, m.w === "sniper" ? 0.25 : 0.07); FX.spark(p, o.clone().sub(p).normalize(), col, 5, 6); }
        else if (m.d) { const dir = new V3(m.d[0], m.d[1], m.d[2]).normalize(), op = new V3(m.op[0], m.op[1], m.op[2]); Proj.spawn({ kind: "prism", pos: op, vel: dir.multiplyScalar(d.speed), owner: "p:" + from, dmg: 0, local: false, color: col, vis: o }); }
        Audio.shot(m.w, !!m.pf, o, 0.8); FX.light(o, col, 20, 0.05);
        break;
      }
      case 'fxd': FX.burst(new V3(m.p[0], m.p[1], m.p[2]), '#9ff6ff', 14, 4, 0.18, 0.35, 0, 3); break;
      case 'hit': if (G.isHost) { const e = G.enemies.get(m.id); if (e) { e.flash(0.6); e.react(null, m.a); Enemies.apply(e, m.a, { part: m.pt, src: m.s, sub: m.sub, kb: m.kb, rr: m.rr, rc: m.rc, bx: m.bx, defl: !!m.df, perfect: !!m.pf, rk: m.rk, rw: m.rw, gren: !!m.gr, stun: m.st || 0, expl: !!m.ex }); } } break;
      case "expl": Explosion.onRemote(m); break;
      case "vent": World.ventPhase(m.i, 1); break;
      case "slam": Enemies.onSlam(m); break;
      case "land": Enemies.onLand(m); break;
      case "heal": if (m.to === G.myId && Player.canAct()) { Player.heal(m.v); if (Math.random() < 0.3) FX.burst(Player.eyePos(new V3()).add(_v1.set(0, -0.8, 0)), "#c9a6ff", 6, 1.5, 0.12, 0.5, -1); } break;
      case "lobby": Menu.onLobbyCfg(m); break;
      case "ch": if (G.isHost) { const r = this.roster.find(r => r.id === from); if (r) { r.ch = charById(m.ch).id; this.broadcastRoster(); } } break;
      case 'orb': Proj.spawn({ kind: m.k, id: m.id, pos: new V3(m.p[0], m.p[1], m.p[2]), vel: new V3(m.v[0], m.v[1], m.v[2]), owner: 'enemy', dmg: m.dm, big: !!m.bg }); break;
      case 'prm': { const p = Proj.byId(m.id); if (p) Proj.remove(p, true); break; }
      case 'pclr': for (const id of m.ids) { const p = Proj.byId(id); if (p) Proj.remove(p, true); } break;
      case 'defl': Proj.remoteDeflect(m, from); break;
      case 'kill': Enemies.onKill(m); break;
      case 'reso': Enemies.onReso(m.p, m.a, m.b, m.to); break;
      case 'beam': Enemies.onBeam(m); break;
      case 'bdef': if (G.isHost) Enemies.beamDeflected(m.id, from); break;
      case 'shock': Enemies.onShock(m); break;
      case 'bcore': Enemies.onBossCore(m); break;
      case 'bph': HUD.bossPhase(m.ph); break;
      case 'sip': FX.beam(new V3(m.p[0], m.p[1], m.p[2]), G.core.pos, '#ff7a3c', 0.08, 0.3); break;
      case 'es': Enemies.applySnapshot(m.l, m.hm); G.core.hp = m.c; break;
      case 'beamfx': { const a = new V3(m.a[0], m.a[1], m.a[2]), b = new V3(m.b[0], m.b[1], m.b[2]); FX.beam(a, b, '#ff9fd0', 0.16 * (0.5 + m.k), 0.45); FX.beam(a, b, '#ffffff', 0.05, 0.3); Audio.altFire("prism", a); break; }
      case 'arcfx': { const p = new V3(m.p[0], m.p[1], m.p[2]), d = new V3(m.d[0], m.d[1], m.d[2]); if (m.s) { FX.ring(p, "#8fd8ff", 7, 0.4, true); FX.burst(p, "#bff8ff", 60, 12, 0.2, 0.4); Audio.altFire("tesla", p); break; } for (let i = 0; i < 40; i++) FX.glow.emit(p, randCone(d, 0.6, new V3()).multiplyScalar(rand(8, 20)), new THREE.Color("#ffb36b"), 0.3, 0.12, 0.01, 0, 5); Audio.altFire("shotgun", p); break; }
      case 'od': Overdrive.onRemote(m, from); break;
      case 'gren': Grenade.spawn(new V3(m.p[0], m.p[1], m.p[2]), new V3(m.v[0], m.v[1], m.v[2]), false); break;
      case 'pk+': Pickups.spawn(m.id, m.k, new V3(m.p[0], m.p[1], m.p[2])); break;
      case 'pk-': Pickups.onTaken(m); break;
      case 'pkc': if (G.isHost) Pickups.take(m.id, from); break;
      case 'met': Mutator.onMeteor(m); break;
      case 'boom': Enemies.onBoom(m); break;
      case 'bat': if (G.isHost) { const e = G.enemies.get(m.id); if (e && !e.dead) Enemies.bat(e, new V3(m.d[0], m.d[1], m.d[2]), from); } break;
      case 'blink': Enemies.onBlink(m); break;
      case 'pwarn': Enemies.onPWarn(m); break;
      case 'slash': Enemies.onSlash(m); break;
      case 'parry': if (G.isHost) Enemies.parried(m.id, from); break;
      case 'sec': Audio.setSection(m.s); break;
      case 'wave': Game.onWave(m); break;
      case 'over': Game.showOver(m); break;
      case 'revive': if (m.to === G.myId && Player.downed) { Player.revive(50); Toast('已被队友救起'); } break;
      case 'pdmg': if (m.to === G.myId) { const r = G.remotes.get(from); Player.takeDamage(m.dmg, new V3(m.fp[0], m.fp[1], m.fp[2]), 'p:' + from); if (r) r.lastHitMe = G.time; } break;
      case 'died': PvP.onDeath(from, m.by); break;
      case 'score': PvP.scores = new Map(m.s); break;
    }
  }
};

// ================= 对决模式计分 =================
const PvP = {
  scores: new Map(),
  name(id) { if (id === G.myId) return settings.name; const r = Net.roster.find(r => r.id === id); return r ? r.name : '?'; },
  get(id) { if (!this.scores.has(id)) this.scores.set(id, [0, 0]); return this.scores.get(id); },
  onDeath(victim, by) {
    const killer = by && (by.startsWith('p:') || by.startsWith('e:')) ? by.slice(2) : null;
    this.get(victim)[1]++;
    if (killer && killer !== victim) {
      this.get(killer)[0]++;
      HUD.feed(`${esc(this.name(killer))} ${by[0] === "e" ? "◐" : "✦"} ${esc(this.name(victim))}`);
      if (killer === G.myId) { G.stats.kills++; Audio.killConfirm(); HUD.hitmarker('kill'); Player.energy = Math.min(100, Player.energy + 25); }
    } else HUD.feed(`${esc(this.name(victim))} 坠入云海`);
    if (G.isHost) {
      Net.send({ t: 'score', s: [...this.scores] });
      if (killer && this.get(killer)[0] >= G.pvpTarget) Game.endMatch(true, `${this.name(killer)} 率先拿下 ${G.pvpTarget} 杀`);
    }
  }
};
