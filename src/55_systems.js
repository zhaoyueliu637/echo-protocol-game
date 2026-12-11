// ================= 时滞领域（回响超载使用） =================
const SlowField = {
  list: [],
  add(o) { this.list.push(Object.assign({ t: 0 }, o)); },
  center(f) {
    if (f.follow === G.myId) return Player.pos;
    const r = G.remotes.get(f.follow); return r ? r.pos : null;
  },
  factorAt(p) {
    let k = 1;
    for (const f of this.list) { const c = this.center(f); if (c && c.distanceToSquared(p) < f.r * f.r) k = Math.min(k, f.f); }
    return k;
  },
  update(dt) { for (let i = this.list.length - 1; i >= 0; i--) { this.list[i].life -= dt; if (this.list[i].life <= 0) this.list.splice(i, 1); } },
  clearAll() { this.list.length = 0; }
};

// ================= 棱镜雷（G）：破盾 + 范围伤害 =================
const Grenade = {
  list: [], charges: 2, re: 0,
  get max() { return Player.mods.grenMax; },
  get cd() { return 8 * Player.mods.grenCd; },
  throwLocal() {
    const P = Player;
    if (!P.canAct()) return;
    if (this.charges < 1) { Toast('棱镜雷装填中'); Audio.dry(); return; }
    this.charges--;
    const eye = P.eyePos(new V3()), aim = P.aimDir(new V3());
    const pos = eye.addScaledVector(aim, 0.6), vel = aim.multiplyScalar(21).add(new V3(0, 4.5, 0)).add(_v1.set(P.vel.x, 0, P.vel.z).multiplyScalar(0.5));
    this.spawn(pos, vel, true);
    Net.send({ t: 'gren', p: [r1(pos.x), r1(pos.y), r1(pos.z)], v: [r1(vel.x), r1(vel.y), r1(vel.z)] });
    Audio.anchorThrow(); Weapons.parryAnim(); Hints.done('grenade');
  },
  spawn(pos, vel, local) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#ffe0f0', emissive: '#ff8fc0', emissiveIntensity: 3, flatShading: true }));
    m.position.copy(pos); G.scene.add(m);
    this.list.push({ pos: pos.clone(), vel: vel.clone(), local, fuse: 1.15, m, bounces: 0 });
  },
  update(dt) {
    if (this.charges < this.max) { this.re += dt; if (this.re >= this.cd) { this.re = 0; this.charges++; } } else this.re = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      g.fuse -= dt; g.vel.y -= 20 * dt;
      const prev = g.pos.clone(); g.pos.addScaledVector(g.vel, dt);
      const seg = g.pos.clone().sub(prev), L = seg.length();
      const h = L > 0 ? World.raycast(prev, seg.divideScalar(L), L + 0.16) : null;
      if (h) { g.pos.copy(h.point).addScaledVector(h.normal, 0.17); const vn = g.vel.dot(h.normal); g.vel.addScaledVector(h.normal, -1.6 * vn).multiplyScalar(0.55); g.bounces++; if (g.bounces === 1) Audio.step(true); }
      let hitEnemy = false;
      for (const e of G.enemies.values()) if (!e.dead && e.spawnT < 0.5 && e.center().distanceTo(g.pos) < (e.type === 'boss' ? 4.5 : 1.3)) { hitEnemy = true; break; }
      g.m.position.copy(g.pos); g.m.rotation.x += dt * 12; g.m.rotation.y += dt * 9;
      FX.glow.emit(g.pos, _v1.set(0, 0, 0), new THREE.Color('#ff9fd0'), 0.35, 0.22, 0.02);
      if (g.fuse <= 0 || hitEnemy || g.pos.y < -30) { this.explode(g); G.scene.remove(g.m); this.list.splice(i, 1); }
    }
  },
  explode(g) {
    const c = g.pos, R = 6.5 * (g.local ? Player.mods.explR : 1);
    FX.shatter(c, ['#ffd0e8', '#ff8fc0', '#bff8ff', '#ffffff'], 26, 9, 1);
    FX.burst(c, '#ff9fd0', 70, 12, 0.3, 0.55, 2); FX.burst(c, '#bff8ff', 30, 7, 0.2, 0.4);
    FX.ring(c, '#ff9fd0', R, 0.45, false); FX.ring(c.clone(), '#ffd0e8', R, 0.5, true); FX.light(c, '#ff8fc0', 160, 0.25);
    Audio.boom(c, 0.9); Audio.shatter(c, 0.8);
    const d0 = Player.eyePos(new V3()).distanceTo(c); if (d0 < 16) FX.shake(0.35 * (1 - d0 / 16));
    if (!g.local) return;
    let n = 0, broke = 0;
    for (const e of [...G.enemies.values()]) {
      if (e.dead) continue;
      const ec = e.center(), d = ec.distanceTo(c);
      if (d > R + (e.type === 'boss' ? 3 : 0.6)) continue;
      if (!World.los(c, ec) && d > 2) continue;
      if (e.type === 'warden' || e.shielded || e.type === 'aegis' || e.type === 'phantom') broke++;
      Enemies.damage(e, 90 * Player.mods.explMul * (1 - Math.min(1, d / R) * 0.45), { part: 'body', src: 'p:' + G.myId, rk: 'p:' + G.myId + ':g', gren: true, point: ec, dir: ec.clone().sub(c).normalize() });
      n++;
    }
    if (n) HUD.hitmarker('body');
    if (broke) { FX.number(c.clone().setY(c.y + 1), '破盾', 'rs'); Style.add('shieldBreak', broke); }
    if (Player.mods.aftershock) setTimeout(() => Explosion.blast(c, 4.5, 45 * Player.mods.aftershock, "p:" + G.myId, { tag: "as", after: true, color: "#ff9fd0", self: false }), 550);
  },
  clearAll() { for (const g of this.list) G.scene.remove(g.m); this.list.length = 0; this.charges = this.max; this.re = 0; }
};

// ================= 爆炸（陨星火箭、余震芯片共用） =================
// 爆炸无视卫士护盾与重甲正面，是对付装甲目标的正解；自身也会被冲击（火箭跳）
const Explosion = {
  blast(c, R, dmg, src, opts = {}) {
    const P = Player, mine = src === 'p:' + G.myId;
    if (mine && !opts.after) { R *= P.mods.explR; dmg *= P.mods.explMul; }
    this.visual(c, R, opts.color, opts.big || 1);
    if (mine) Net.send({ t: 'expl', p: [r1(c.x), r1(c.y), r1(c.z)], r: r1(R), b: opts.big || 1, c: opts.color || null });
    // 自身冲击与火箭跳
    if (mine && opts.self !== false && P.canAct()) {
      const fc = _v1.set(P.pos.x, P.pos.y + 0.9, P.pos.z), d = fc.distanceTo(c);
      if (d < R * 0.9) {
        P.knock(c, 17, R * 0.9);
        const self = P.char.id === 'ember' ? 0 : Math.round(dmg * 0.1 * (1 - d / R));
        if (self > 0) P.takeDamage(self, null, 'self');
        if (!P.onGround && d < R * 0.6) { Style.add('rocketJump'); Hints.done('rocketjump'); }
      }
    }
    if (!mine) return 0;
    let n = 0;
    for (const e of [...G.enemies.values()]) {
      if (e.dead || e.spawnT > 0.6) continue;
      const ec = e.center(), d = ec.distanceTo(c), rr = R + (e.type === 'boss' ? 3 : e.type === 'juggernaut' ? 1.2 : 0.6);
      if (d > rr || (d > 1.5 && !World.los(c, ec))) continue;
      const k = 1 - Math.min(1, d / rr) * 0.5, dir = ec.clone().sub(c); dir.y = Math.max(dir.y, 0) + 0.8; dir.normalize();
      const amt = dmg * k;
      Enemies.damage(e, amt, { part: 'body', src, rk: src + ':' + (opts.tag || 'x'), point: ec, dir, kb: dir.clone().multiplyScalar(opts.kb ?? 12), expl: true });
      FX.number(ec, Math.round(amt), 'big'); G.stats.dmg += amt; n++;
    }
    if (G.mode === 'pvp') for (const r of G.remotes.values()) {
      if (!r.alive || r.downed) continue;
      const d = _v1.set(r.pos.x, r.pos.y + 0.9, r.pos.z).distanceTo(c); if (d > R) continue;
      const amount = Math.round(70 * (1 - d / R * 0.6)); Net.send({ t: 'pdmg', to: r.id, dmg: amount, fp: [r1(c.x), r1(c.y), r1(c.z)] }); n++;
    }
    if (n >= 3) { Toast(`爆破 ×${n}`); Style.add('multiBlast', n - 2); }
    if (P.mods.aftershock && !opts.after) setTimeout(() => this.blast(c, R * 0.75, dmg * 0.5 * P.mods.aftershock, src, { tag: 'as', after: true, color: '#ffb36b', self: false }), 550);
    return n;
  },
  visual(c, R, color, big) {
    FX.explosion(c, R, color || '#ff7a3c', big);
    Audio.explode(c, big);
    const P = Player, ed = P.eyePos(_v1).distanceTo(c);
    if (ed < R * 4) FX.shake(0.65 * (1 - ed / (R * 4)));
    if (ed < R * 1.3 && P.alive) { P.tinnitus = 1.2; Audio.tinnitus(1 - ed / (R * 1.3)); }
  },
  onRemote(m) { this.visual(new V3(m.p[0], m.p[1], m.p[2]), m.r, m.c, m.b); }
};

// ================= 拾取物 =================
const PICK = {
  heal: { color: '#7dffb0', label: '愈合晶体', desc: '+35 生命' },
  over: { color: '#ffd27a', label: '超频核心', desc: '8 秒伤害 +35%、射速 +15%，几乎不产生热量' },
  energy: { color: '#7ff3ff', label: '超载电池', desc: '回响超载充能 +40%' },
};
const Pickups = {
  list: new Map(), spawnT: 10, n: 1,
  spots: [[25, 4, 25], [-25, 4, 25], [25, 4, -25], [-25, 4, -25], [66, 2, 2], [-66, 2, -2], [25, 0, 0], [-25, 0, 0], [0, 0, 18], [0, 0, -18]],
  hostUpdate(dt) {
    if (G.mode !== 'coop' || G.waveState !== 'active') return;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.list.size < 4) {
      this.spawnT = rand(10, 16);
      const free = this.spots.filter(s => ![...this.list.values()].some(p => p.pos.distanceTo(_v1.set(s[0], s[1], s[2])) < 2));
      if (free.length) { const s = pick(free); this.hostSpawn(pick(['heal', 'heal', 'over', 'energy']), new V3(s[0], s[1], s[2])); }
    }
  },
  hostSpawn(type, pos) {
    const id = 'k' + (this.n++);
    Net.send({ t: 'pk+', id, k: type, p: [r1(pos.x), r1(pos.y), r1(pos.z)] });
    this.spawn(id, type, pos);
  },
  spawn(id, type, pos) {
    if (this.list.has(id)) return;
    const c = PICK[type].color, g = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, flatShading: true, roughness: 0.1 }));
    gem.scale.y = 1.5; g.add(gem);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 6, 32), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })); ring.rotation.x = Math.PI / 2; g.add(ring);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 14, 12, 1, true).translate(0, 7, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    g.add(col);
    g.position.copy(pos); G.scene.add(g);
    this.list.set(id, { id, type, pos: pos.clone(), g, gem, ring, claimed: false, t: 0 });
    FX.ring(pos.clone().setY(pos.y + 0.1), c, 2, 0.5);
    Hints.show('pickup');
  },
  update(dt) {
    const P = Player;
    for (const p of this.list.values()) {
      p.t += dt;
      p.gem.position.y = 1 + Math.sin(p.t * 2.5) * 0.15; p.gem.rotation.y += dt * 2; p.ring.position.y = 0.15; p.ring.scale.setScalar(1 + Math.sin(p.t * 4) * 0.08);
      if (p.t > 45 && G.isHost) { this.take(p.id, null); continue; }
      p.g.visible = p.t < 40 || Math.sin(p.t * 14) > 0;
      if (!p.claimed && P.canAct() && G.state === 'playing' && Math.hypot(P.pos.x - p.pos.x, P.pos.z - p.pos.z) < 1.5 && Math.abs(P.pos.y - p.pos.y) < 1.6) {
        if (p.type === 'heal' && P.hp >= P.maxHp) continue;
        p.claimed = true;
        if (G.isHost) this.take(p.id, G.myId); else Net.send({ t: 'pkc', id: p.id });
      }
    }
  },
  take(id, by) {
    if (!this.list.has(id)) return;
    const m = { t: 'pk-', id, by }; Net.send(m); this.onTaken(m);
  },
  onTaken(m) {
    const p = this.list.get(m.id); if (!p) return;
    G.scene.remove(p.g); this.list.delete(m.id);
    FX.burst(p.pos.clone().setY(p.pos.y + 1), PICK[p.type].color, 30, 5, 0.2, 0.5);
    if (m.by === G.myId) {
      const P = Player;
      if (p.type === 'heal') P.hp = Math.min(P.maxHp, P.hp + 35);
      else if (p.type === 'over') P.overT = 8;
      else P.gainEnergy(40, true);
      Audio.pickup(p.type); Toast(`${PICK[p.type].label} · ${PICK[p.type].desc}`); FX.flash(0.25, PICK[p.type].color);
      Style.add('pickup');
    }
  },
  clearAll() { for (const p of this.list.values()) G.scene.remove(p.g); this.list.clear(); this.spawnT = 10; }
};

// ================= 节律评级（风格系统） =================
const RANKS = [
  { n: 'D', min: 0, c: '#8fa0b4', t: '平淡' }, { n: 'C', min: 60, c: '#cfe8ff', t: '冷静' }, { n: 'B', min: 140, c: '#7ff3ff', t: '共鸣' },
  { n: 'A', min: 240, c: '#b7f08a', t: '华彩' }, { n: 'S', min: 360, c: '#ffd27a', t: '辉煌' }, { n: 'SS', min: 500, c: '#ff8fa3', t: '回响神域' }
];
const STYLE_PTS = {
  perfect: [6, '完美射击'], weak: [5, '弱点命中'], kill: [14, '击碎'], airKill: [12, '空中击杀'], slideKill: [10, '滑铲击杀'], odKill: [12, '超载击杀'],
  multi: [20, '连杀'], deflect: [12, '偏转'], pdeflect: [24, '完美偏转'], parry: [30, '格挡反击'], reso: [20, '共鸣'],
  bat: [18, '击飞'], pickup: [4, '拾取'], charged: [16, '贯穿'], mantle: [3, '攀越'], shieldBreak: [14, "破盾"], odBoom: [26, "回响爆破"],
  rocketJump: [10, "火箭跳"], guided: [14, "制导命中"], abyss: [28, "坠入深渊"], dodge: [14, "闪避"], multiBlast: [12, "群爆"], hazard: [16, "环境击杀"]
};
const Style = {
  pts: 0, rank: 0, lastKind: null, rep: 0, log: [], peak: 0,
  add(kind, mult = 1) {
    const def = STYLE_PTS[kind]; if (!def) return;
    if (kind === this.lastKind) this.rep++; else { this.rep = 0; this.lastKind = kind; }
    const v = def[0] * mult * Math.pow(0.62, Math.min(this.rep, 4));
    this.pts = Math.min(620, this.pts + v);
    this.log.unshift({ txt: def[1], v: Math.round(v), t: 2.2 }); if (this.log.length > 4) this.log.pop();
  },
  hurt(dmg) { this.pts = Math.max(0, this.pts - dmg * 1.2); },
  update(dt) {
    const r = this.rank;
    this.pts = Math.max(0, this.pts - dt * (3 + r * 2.4));
    let nr = 0; for (let i = 0; i < RANKS.length; i++) if (this.pts >= RANKS[i].min) nr = i;
    if (nr > r) { Audio.styleUp(nr); HUD.rankPop = true; if (nr >= 4) Toast(`节律评级 ${RANKS[nr].n} · ${RANKS[nr].t}`); }
    this.rank = nr; this.peak = Math.max(this.peak, nr);
    for (const l of this.log) l.t -= dt;
    this.log = this.log.filter(l => l.t > 0);
    if (G.waveState === 'active') Audio.musicIntensity = clamp(0.45 + nr * 0.12 + (Overdrive.active ? 0.3 : 0), 0, 1);
  },
  get chargeMul() { return 1 + this.rank * 0.12; },
  reset() { this.pts = 0; this.rank = 0; this.log = []; this.peak = 0; this.lastKind = null; }
};

// ================= 波次变异 =================
const MUTATORS = [
  { id: 'lowg', name: '低重力', desc: '重力降低 45%，跳得更高、滞空更久。' },
  { id: 'frenzy', name: '狂热', desc: '敌人移动与攻击速度 +30%。' },
  { id: 'mirror', name: '镜面共鸣', desc: '共鸣判定窗口翻倍，连锁范围 +3 米。' },
  { id: 'tide', name: '能量潮汐', desc: '回响超载充能 ×2。' },
  { id: 'dusk', name: '暮色', desc: '天色骤暗，视野受限——但敌人的光芒会暴露它们。' },
  { id: 'meteor', name: '晶雨', desc: '晶体陨石不断坠落，注意地面的预警圈（敌我皆伤）。' },
];
const Mutator = {
  cur: null, metT: 3, mets: [],
  is(id) { return this.cur === id; },
  set(id) {
    this.cur = id || null;
    World.duskTarget = id === 'dusk' ? 1 : 0;
    const chip = $('mutChip');
    if (id) { const m = MUTATORS.find(m => m.id === id); chip.textContent = `变异 · ${m.name}`; chip.classList.remove('hidden'); }
    else chip.classList.add('hidden');
  },
  hostUpdate(dt) {
    if (!this.is('meteor') || G.waveState !== 'active') return;
    this.metT -= dt;
    if (this.metT <= 0) {
      this.metT = rand(1.6, 3);
      const tg = Enemies.targets().filter(t => t.kind === 'player');
      const base = tg.length ? pick(tg).eye : new V3(rand(-30, 30), 0, rand(-30, 30));
      const x = base.x + rand(-7, 7), z = base.z + rand(-7, 7), gh = World.groundHeight(x, z, 20);
      if (gh < -50) return;
      const m = { t: 'met', p: [r1(x), r1(gh), r1(z)] }; Net.send(m); this.onMeteor(m);
    }
  },
  onMeteor(m) {
    const p = new V3(m.p[0], m.p[1], m.p[2]);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 3.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff6a8a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    ring.position.copy(p).setY(p.y + 0.06); G.scene.add(ring);
    const edge = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    edge.position.copy(ring.position).setY(p.y + 0.08); G.scene.add(edge);
    const rock = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: '#ffd0e0', emissive: '#ff5f8a', emissiveIntensity: 3, flatShading: true }));
    rock.scale.y = 2; G.scene.add(rock);
    this.mets.push({ p, ring, edge, rock, t: 0 });
    Audio.meteorWarn(p);
  },
  update(dt) {
    for (let i = this.mets.length - 1; i >= 0; i--) {
      const m = this.mets[i]; m.t += dt;
      const k = m.t / 1.6;
      m.ring.scale.setScalar(Math.min(1, k)); m.ring.material.opacity = 0.15 + k * 0.25; m.edge.material.opacity = 0.5 + Math.sin(m.t * 20) * 0.3;
      m.rock.position.set(m.p.x + (1 - k) * 18, m.p.y + (1 - k) * 60, m.p.z - (1 - k) * 10); m.rock.rotation.x += dt * 5;
      if (Math.random() < 0.9) FX.glow.emit(m.rock.position, _v1.set(rand(-1, 1), 3, rand(-1, 1)), new THREE.Color('#ff7fa0'), 0.5, 0.6, 0.05);
      if (k >= 1) {
        G.scene.remove(m.ring); G.scene.remove(m.edge); G.scene.remove(m.rock); this.mets.splice(i, 1);
        FX.shatter(m.p.clone().setY(m.p.y + 0.5), ['#ffd0e0', '#ff7fa0', '#ffffff'], 20, 9, 1.2); FX.burst(m.p, '#ff7fa0', 50, 10, 0.3, 0.6, 4); FX.ring(m.p.clone().setY(m.p.y + 0.2), '#ff8fa3', 4.5, 0.4);
        FX.light(m.p, '#ff7fa0', 120, 0.25); Audio.boom(m.p, 0.8);
        const P = Player, d = Math.hypot(P.pos.x - m.p.x, P.pos.z - m.p.z);
        if (d < 4 && Math.abs(P.pos.y - m.p.y) < 3) { P.takeDamage(30, m.p, 'meteor'); P.vel.y = 7; }
        if (d < 14) FX.shake(0.35 * (1 - d / 14));
        if (G.isHost) for (const e of [...G.enemies.values()]) if (!e.dead && e.type !== 'boss' && e.pos.distanceTo(m.p) < 4.5) Enemies.apply(e, 70, { part: 'body', src: null });
      }
    }
  },
  clearAll() { for (const m of this.mets) { G.scene.remove(m.ring); G.scene.remove(m.edge); G.scene.remove(m.rock); } this.mets.length = 0; this.set(null); }
};

// ================= 单人：难度、分数、纪录 =================
const DIFFS = [
  { n: '轻松', en: 'EASY', hp: 0.75, dmg: 0.6, lives: 3, score: 0.8 },
  { n: '标准', en: 'NORMAL', hp: 1, dmg: 1, lives: 2, score: 1 },
  { n: '困难', en: 'HARD', hp: 1.3, dmg: 1.35, lives: 1, score: 1.4 },
];
const KILL_SCORE = { shard: 100, bomber: 80, warden: 320, weaver: 240, phantom: 260, aegis: 300, boss: 3000, skitter: 60, spire: 340, juggernaut: 600 };
const Score = {
  add(v) { G.score = Math.round((G.score || 0) + v * DIFFS[G.diff].score); },
  kill(e) { this.add(KILL_SCORE[e.type] * (e.elite >= 0 ? 1.5 : 1) * (1 + Style.rank * 0.2)); },
  key(diff = G.diff, endless = G.endless) { return (endless ? "E" : "") + diff; },
  records() { try { return JSON.parse(localStorage.getItem('echo_records') || '{}'); } catch (e) { return {}; } },
  save(grade) {
    if (G.online || G.mode !== 'coop') return false;
    const all = this.records(), k = this.key(), r = all[k] || {};
    const better = !r.score || G.score > r.score;
    all[k] = { score: Math.max(r.score || 0, G.score), wave: Math.max(r.wave || 0, G.wave), grade: better ? grade : (r.grade || grade), win: r.win || G.won };
    try { localStorage.setItem('echo_records', JSON.stringify(all)); } catch (e) {}
    return better;
  }
};

// ================= 新手引导（每条只出现一次） =================
const HINTS = {
  move: () => G.touch ? '左半屏拖动移动 · 右半屏滑动瞄准 · ✦ 开火' : 'WASD 移动 · 空格跳跃（可二段跳）· Shift 冲刺 · C 滑铲',
  cadence: () => '准星外圈收拢变成金色时开火 = 完美射击：伤害 +60%、不散布、热量减半。连续完美还会叠加伤害。',
  deflect: () => `敌方光弹是实体——在命中前一刻按 ${G.touch ? '「F 偏转」' : 'F'} 把它反弹回去，伤害 ×3。`,
  heat: () => `热量满了会过热锁枪。按 ${G.touch ? '「R 散热」' : 'R'} 快速散热，或切换武器（每把枪热量独立）。`,
  od: () => `回响超载已就绪！按 ${G.touch ? '「Q」' : 'Q'}：时间减缓、所有射击都是完美射击，结束时引爆期间命中的所有敌人。`,
  reso: () => `共鸣：用两把不同的武器在 1.5 秒内命中同一敌人 → 伤害 ×2 并连锁周围敌人。${G.touch ? '⇄' : '1/2/3 或滚轮'} 快速换枪。`,
  grenade: () => `按 ${G.touch ? '「G 棱镜雷」' : 'G'} 投掷棱镜雷：范围伤害，并能击碎护盾、显形刺客。`,
  warden: () => '棱镜卫士正面护盾免疫：绕到背后打发光晶体，或用棱镜雷 / 偏转它的重炮破盾。',
  bomber: () => `爆裂蜂会冲过来自爆——靠近时按 ${G.touch ? '「F」' : 'F'} 把它击飞回敌群，或在敌群中打爆它。`,
  weaver: () => '织光者的红线锁定 1.5 秒后发射激光：躲到掩体后、蹲下，或在发射瞬间偏转。',
  phantom: () => `相位刺客会隐身闪现，现形变红时要冲刺斩击——这一刻按 ${G.touch ? '「F」' : 'F'} 格挡反击。`,
  aegis: () => '护盾祭司让周围敌人减伤 70%（蓝色连线）。优先击杀它，或用棱镜雷切断护盾。',
  pickup: () => '场上出现了补给：绿色回血、金色超频、青色超载电池。',
  swap: () => `每个武器槽有不同定位：主武器持续输出、副武器精准点杀、重武器（陨星 / 弧链）对付装甲与群敌。${G.touch ? "⇄" : "1/2/3"} 切换，配合共鸣。`,
  skitter: () => `裂隙蛛成群出现、伏低后扑咬——扑过来时按 ${G.touch ? "「F」" : "F"} 格挡直接击飞；弧链、疾风、弧光震波清群最快。`,
  spire: () => "棱晶塔塔身是重甲（伤害 -65%）：打顶部晶体，或用陨星 / 棱镜雷的爆炸——爆炸无视装甲。",
  juggernaut: () => "重锤巨像正面重甲。蓄力冲锋时侧向冲刺躲开；它撞上墙会眩晕 2.6 秒，背后晶核暴露。近身跃击的地震波可以跳起躲过。",
  lava: () => "熔岩会持续灼烧（敌人也一样）。把重锤巨像引进熔岩池，它受到双倍灼烧。",
  rocketjump: () => "火箭跳！对脚下开火可以把自己炸上高处（炎核角色不会自伤）。",
  skip: () => G.touch ? '休整阶段：点「开始下一波」可跳过等待。' : '休整阶段：按 Enter 可立即开始下一波。',
};
const Hints = {
  seen: new Set(), queue: [], cur: null, t: 0,
  load() { try { this.seen = new Set(JSON.parse(localStorage.getItem('echo_hints') || '[]')); } catch (e) {} },
  save() { try { localStorage.setItem('echo_hints', JSON.stringify([...this.seen])); } catch (e) {} },
  show(id) {
    if (this.seen.has(id) || this.queue.includes(id) || this.cur === id || !HINTS[id] || G.state !== 'playing') return;
    this.queue.push(id);
  },
  done(id) { if (!this.seen.has(id)) { this.seen.add(id); this.save(); } this.queue = this.queue.filter(q => q !== id); if (this.cur === id) this.t = Math.min(this.t, 0.4); },
  reset() { this.seen.clear(); this.save(); },
  update(dt) {
    const el = $('hint');
    if (this.cur) { this.t -= dt; if (this.t <= 0) { this.cur = null; el.classList.remove('show'); } return; }
    if (!this.queue.length || G.state !== 'playing' || Perks.open) return;
    const id = this.queue.shift();
    if (this.seen.has(id)) return;
    this.cur = id; this.t = 7.5; this.seen.add(id); this.save();
    $('hintTxt').textContent = HINTS[id]();
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    Audio.ui(true);
  }
};
