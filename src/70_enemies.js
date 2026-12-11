// ================= 弹体系统 =================
const PROJ_STYLE = {
  orb: { r: 0.22, color: '#ff4f8b', size: 0.9 }, big: { r: 0.45, color: '#ff7a3c', size: 1.9 },
  boss: { r: 0.32, color: '#c27bff', size: 1.3 }, prism: { r: 0.06, color: "#ffc6e0", size: 0.55 }, defl: { r: 0.3, color: "#ffd27a", size: 1.4 }, rocket: { r: 0.22, color: "#ffb36b", size: 1.5 }
};
const Proj = {
  list: [], pool: [], nextId: 1,
  init() {
    const tex = makeCanvasTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const coreGeo = new THREE.IcosahedronGeometry(1, 1), coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    for (let i = 0; i < 180; i++) {
      const core = new THREE.Mesh(coreGeo, coreMat);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
      core.visible = halo.visible = false; G.scene.add(core); G.scene.add(halo);
      this.pool.push({ core, halo, used: false });
    }
  },
  spawn(o) {
    const st = PROJ_STYLE[o.kind];
    const slot = this.pool.find(s => !s.used); if (!slot) return null;
    slot.used = true;
    const p = Object.assign({ id: o.id || ('l' + this.nextId++), r: st.r, life: 6, color: st.color, slot, whiz: false, t: 0 }, o);
    p.pos = o.pos.clone(); p.vel = o.vel.clone(); p.prev = o.pos.clone();
    if (o.vis) p.visOff = o.vis.clone().sub(o.pos);
    if (o.big) p.r *= 1.4;
    slot.core.visible = slot.halo.visible = true;
    slot.core.scale.setScalar(p.r * (o.kind === "prism" ? 0.6 : o.kind === "rocket" ? 0.9 : 0.55));
    if (o.kind === "rocket") slot.core.scale.z *= 2.4;
    slot.halo.scale.setScalar(st.size * (o.big ? 1.4 : 1)); slot.halo.material.color.set(p.color);
    this.list.push(p);
    return p;
  },
  remove(p, fx) {
    p.dead = true; p.slot.used = false; p.slot.core.visible = p.slot.halo.visible = false;
    if (fx) { FX.burst(p.pos, p.color, p.kind === 'big' ? 24 : 10, p.kind === 'big' ? 6 : 4, 0.18, 0.4, 4, 3); FX.light(p.pos, p.color, p.kind === 'big' ? 40 : 15, 0.1); }
  },
  byId(id) { return this.list.find(p => p.id === id && !p.dead); },
  clearNear(pos, r) {
    const ids = [];
    for (const p of this.list) if (!p.dead && p.owner === 'enemy' && p.pos.distanceTo(pos) < r) { ids.push(p.id); this.remove(p, true); }
    if (ids.length) Net.send({ t: 'pclr', ids });
  },
  clearAll() { for (const p of this.list) if (!p.dead) this.remove(p); this.list.length = 0; },

  update(dt) {
    const P = Player, myEye = P.eyePos(new V3()), feet = new V3(P.pos.x, P.pos.y + 0.25, P.pos.z), head = new V3(P.pos.x, P.pos.y + P.height - 0.15, P.pos.z);
    for (const p of this.list) {
      if (p.dead) continue;
      const k = p.owner === 'enemy' ? SlowField.factorAt(p.pos) : 1;
      p.t += dt; p.life -= dt * k;
      if (p.life <= 0) { if (p.kind === 'rocket') this.detonate(p, { kind: 'world', point: p.pos.clone(), normal: UP }, null); else this.remove(p); continue; }
      p.prev.copy(p.pos); p.pos.addScaledVector(p.vel, dt * k);
      const seg = _v4.subVectors(p.pos, p.prev), segLen = seg.length(), dir = seg.clone().divideScalar(segLen || 1);
      const vo = p.visOff ? p.visOff.multiplyScalar(Math.exp(-dt * 18)) : null;
      const vp = vo ? _v2.copy(p.pos).add(vo) : p.pos;
      p.slot.core.position.copy(vp); p.slot.halo.position.copy(vp);
      if (p.kind === "rocket") this.rocketFly(p, vp, dt);
      else if (Math.random() < 0.8) FX.glow.emit(vp, _v1.set(rand(-.3, .3), rand(-.3, .3), rand(-.3, .3)), new THREE.Color(p.color), 0.25, PROJ_STYLE[p.kind].size * 0.35, 0.02);
      const wh = World.raycast(p.prev, dir, segLen + p.r * 0.5);
      const endT = wh ? wh.t : Infinity;
      if (p.owner === 'enemy') {
        if (P.canAct() && G.state === 'playing') {
          const dEye = p.pos.distanceTo(myEye);
          if (P.deflectT > 0 && dEye < 3.2 && _v3.subVectors(p.pos, myEye).dot(P.aimDir(_v1)) > -0.5) { this.deflect(p); continue; }
          const d2 = segSegDist2(p.prev, p.pos, feet, head);
          if (d2 < (p.r + PLAYER_R) * (p.r + PLAYER_R)) {
            if (P.deflectT > 0) { this.deflect(p); continue; }
            if (P.takeDamage(p.dmg, p.prev, 'enemy')) { this.remove(p, true); Net.send({ t: 'prm', id: p.id }); continue; }
          }
          if (!p.whiz && dEye < 2.6 && p.t > 0.15) { p.whiz = true; Audio.whiz(p.pos); }
          if (dEye < 9) Hints.show('deflect');
        }
        let gone = false;
        for (const e of G.echoes) {
          if (!e.local || !e.alive) continue;
          const ef = _v1.set(e.pos.x, e.pos.y + 0.3, e.pos.z), eh = _v2.set(e.pos.x, e.pos.y + 1.6, e.pos.z);
          if (distPointSeg2(p.pos, ef, eh) < (p.r + 0.4) ** 2) { e.hit(); this.remove(p, true); Net.send({ t: 'prm', id: p.id }); gone = true; break; }
        }
        if (gone) continue;
        if (G.mode === 'coop' && G.core.alive && p.pos.distanceTo(G.core.pos) < 1.9 + p.r) {
          if (G.isHost) Game.damageCore(p.dmg * 0.8);
          this.remove(p, true); continue;
        }
      } else if (p.kind === 'rocket') {
        const h = traceShot(p.prev, dir, Math.min(segLen + p.r, endT + 0.01), p.owner);
        if (h.kind === 'enemy' || h.kind === 'player' || (wh && wh.t <= segLen + p.r * 0.5)) { this.detonate(p, h.kind ? h : { kind: 'world', point: wh.point, normal: wh.normal }, dir); continue; }
      } else {
        const h = traceShot(p.prev, dir, Math.min(segLen + p.r, endT + 0.01), p.owner);
        if (h.kind === 'enemy' || h.kind === 'player') {
          if (p.kind === 'defl' && h.part === 'shield') { h.part = 'body'; h.defl = true; }
          if (p.local) {
            const r = applyShotHit(h, dir, p.dmg, p.head || 1.5, p.perfect, p.owner, null, 'prism', p.kind === 'defl' ? 'd' : 'prism');
            if (r && p.owner === 'p:' + G.myId) HUD.hitmarker(r);
            if (p.kind === 'prism' && p.perfect && h.kind === 'enemy' && !p.bounced) this.refract(p, h);
          } else impactFX(h, p.color);
          p.pos.copy(h.point); this.remove(p, true); continue;
        }
      }
      if (wh && wh.t <= segLen + p.r * 0.5) {
        FX.spark(wh.point, wh.normal, p.color, 8, 6); if (p.owner !== 'enemy') FX.decal(wh.point, wh.normal);
        p.pos.copy(wh.point); this.remove(p, true);
      }
    }
    this.list = this.list.filter(p => !p.dead);
  },
  // 火箭：尾焰 + 激光制导
  rocketFly(p, vp, dt) {
    p.slot.core.lookAt(_v1.copy(vp).add(p.vel));
    if (p.local && p.guide && Weapons.guiding && Weapons.id === 'rpg') {
      const want = _v1.subVectors(Weapons.guidePoint, p.pos); if (want.lengthSq() > 1) {
        want.normalize(); const sp = p.vel.length(), cur = _v2.copy(p.vel).divideScalar(sp);
        cur.lerp(want, 1 - Math.exp(-4.5 * dt)).normalize(); p.vel.copy(cur).multiplyScalar(sp);
        p.guidedT = (p.guidedT || 0) + dt;
      }
    }
    const back = _v3.copy(p.vel).normalize().multiplyScalar(-0.5).add(vp);
    FX.glow.emit(back, _v1.set(rand(-.5, .5), rand(-.5, .5), rand(-.5, .5)), new THREE.Color(Math.random() < 0.5 ? '#ffb36b' : '#ffe7a8'), 0.18, 0.35, 0.05);
    if (Math.random() < 0.7) FX.dust.emit(back, _v1.set(rand(-.4, .4), rand(0, .5), rand(-.4, .4)), new THREE.Color('#cfc6c0'), rand(0.7, 1.2), 0.2, 0.9, -0.3, 1.5);
    if (!p.whizzed && p.owner !== 'p:' + G.myId && p.pos.distanceTo(Player.eyePos(_v1)) < 4) { p.whizzed = true; Audio.whiz(p.pos); }
  },
  detonate(p, h, dir) {
    const pt = h.point.clone(); if (h.normal && h.kind === 'world') pt.addScaledVector(h.normal, 0.3);
    if (p.local) {
      let direct = null;
      if (h.kind === 'enemy' || h.kind === 'player') direct = applyShotHit(h, dir || p.vel.clone().normalize(), p.dmg, 1.3, p.perfect, p.owner, 8, 'rpg');
      const n = Explosion.blast(pt, p.radius || 5.5, p.splash || 100, p.owner, { tag: 'rpg', big: 1.2, kb: 14, guided: (p.guidedT || 0) > 0.25 });
      if (direct || n) HUD.hitmarker(direct === 'kill' ? 'kill' : 'body');
      if (direct && direct !== 'shield') { FX.number(pt.clone().setY(pt.y + 0.6), '直击', 'wk'); Style.add('weak'); }
      if ((p.guidedT || 0) > 0.25 && n) Style.add('guided');
    }
    this.remove(p);
  },
  refract(p, h) {
    let best = null, bd = 22;
    for (const e of G.enemies.values()) { if (e.dead || e === h.target) continue; const d = e.pos.distanceTo(h.point); if (d < bd && World.los(h.point, e.center())) { bd = d; best = e; } }
    if (!best) return;
    const v = best.center().sub(h.point).normalize().multiplyScalar(120);
    const np = this.spawn({ kind: 'prism', pos: h.point.clone().addScaledVector(v, 0.004), vel: v, owner: p.owner, dmg: p.dmg * 0.6, perfect: false, head: 1.5, color: '#ffd27a', local: true });
    if (np) np.bounced = true;
    FX.tracer(h.point, best.center(), '#ffd27a', 0.02, 0.15);
  },
  deflect(p) {
    const P = Player, perfect = G.time - P.deflectAt <= 0.11;
    const eye = P.eyePos(new V3()), aim = P.aimDir(new V3());
    let tgt = null, bestA = 0.985;
    for (const e of G.enemies.values()) { if (e.dead) continue; const c = e.weakPoint(); const a = _v1.subVectors(c, eye).normalize().dot(aim); if (a > bestA) { bestA = a; tgt = c; } }
    const dir = tgt ? tgt.clone().sub(eye).normalize() : aim;
    p.owner = 'p:' + G.myId; p.kind = 'defl'; p.local = true; p.perfect = perfect; p.head = 1.5;
    p.dmg = p.dmg * P.mods.deflectMul * (perfect ? 1.5 : 1) + 20; p.color = '#ffd27a'; p.life = 3;
    p.vel.copy(dir).multiplyScalar(52); p.slot.halo.material.color.set(p.color); p.slot.halo.scale.setScalar(1.4);
    p.pos.copy(eye).addScaledVector(aim, 1.1);
    P.deflectT = 0; P.deflectCD = 0.15; G.stats.deflects++;
    Net.send({ t: 'defl', id: p.id, p: [r1(p.pos.x), r1(p.pos.y), r1(p.pos.z)], v: [r1(p.vel.x), r1(p.vel.y), r1(p.vel.z)] });
    Audio.deflect(perfect); FX.shake(0.12); FX.aberr = 1;
    FX.burst(p.pos, '#ffd27a', 30, 7, 0.16, 0.4, 0, 3); FX.ring(p.pos, '#ffd27a', 1.6, 0.3, false);
    Hints.done('deflect');
    if (perfect) { P.gainEnergy(14 + P.mods.deflectCharge); Toast('完美偏转'); FX.flash(0.3, '#ffd27a'); FX.zoom(0.4); Style.add('pdeflect'); if (!G.online) G.slowmo = 0.32; }
    else { P.gainEnergy(7 + P.mods.deflectCharge); Toast('偏转'); Style.add('deflect'); }
  },
  remoteDeflect(m, from) {
    const p = this.byId(m.id); if (!p) return;
    p.owner = 'p:' + from; p.kind = 'defl'; p.local = false; p.color = '#ffd27a';
    p.pos.set(m.p[0], m.p[1], m.p[2]); p.vel.set(m.v[0], m.v[1], m.v[2]); p.slot.halo.material.color.set(p.color);
  }
};

// ================= 敌人 =================
const ETYPES = ["shard", "warden", "weaver", "boss", "bomber", "phantom", "aegis", "skitter", "spire", "juggernaut"];
const ENAME = { shard: '碎片蜂', warden: '棱镜卫士', weaver: '织光者', boss: '棱镜巨像', bomber: '爆裂蜂', phantom: '相位刺客', aegis: "护盾祭司", skitter: "裂隙蛛", spire: "棱晶塔", juggernaut: "重锤巨像" };
const WALKERS = new Set(["warden", "skitter", "juggernaut"]);
const ELITES = [{ id: 'swift', name: '迅捷', col: '#7ff3ff' }, { id: 'armor', name: '坚甲', col: '#ffd27a' }, { id: 'split', name: '分裂', col: '#b7f08a' }, { id: 'blaze', name: '灼热', col: '#ff8f6a' }];
const EMat = {
  crystal: (c, op = 0.92) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, metalness: 0.15, flatShading: true, transparent: op < 1, opacity: op, emissive: c, emissiveIntensity: 0.12 }),
  glow: (c, i = 2.5) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i }),
  dark: () => new THREE.MeshStandardMaterial({ color: '#3a3f58', metalness: 0.6, roughness: 0.35 }),
  gold: () => new THREE.MeshStandardMaterial({ color: '#e7b25a', metalness: 0.95, roughness: 0.28 }),
};

class Enemy {
  constructor(type, id, pos, hpMul = 1, elite = -1) {
    this.type = type; this.id = id; this.pos = pos.clone(); this.vel = new V3(); this.yaw = 0; this.state = 0; this.t = 0; this.cd = rand(1, 2.5);
    this.dead = false; this.flashV = 0; this.target = null; this.retarget = 0; this.lastSrc = null; this.lastHitT = -9;
    this.netPos = this.pos.clone(); this.netYaw = 0; this.aim = new V3(); this.stun = 0; this.spawnT = 1; this.elite = elite;
    this.punch = 0; this.kick = new V3(); this.barT = -9; this.aegisUntil = 0; this.revealT = 0; this.shielded = false;
    const base = { shard: 45, warden: 280, weaver: 120, boss: 2400, bomber: 30, phantom: 100, aegis: 170, skitter: 34, spire: 380, juggernaut: 950 }[type];
    this.walker = WALKERS.has(type); this.pv = new V3(); this.vy = 0; this.leapN = 0; this._ps = 0; this.lastPlayer = null;
    this.maxHp = this.hp = base * hpMul * (elite === 1 ? 2.2 : 1); this.hpEst = this.hp; this.hpMul = hpMul;
    this.color = { shard: '#bfe9ff', warden: '#e8dcff', weaver: '#ffd27a', boss: '#e6d6ff', bomber: '#ff9f6e', phantom: '#c9a6ff', aegis: "#9ff4ff", skitter: "#b7f08a", spire: "#ffd0a0", juggernaut: "#d6c4ff" }[type];
    this.build();
    if (elite >= 0) this.buildElite();
    G.scene.add(this.mesh);
  }
  build() {
    const g = this.mesh = new THREE.Group(), T = this.type; this.mats = [];
    const reg = m => { this.mats.push(m); m.userData.e0 = m.emissiveIntensity; return m; };
    const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    if (T === 'shard') {
      const body = add(new THREE.OctahedronGeometry(0.5, 0), reg(EMat.crystal('#cdeeff')));
      body.scale.set(0.8, 1.35, 0.8); this.body = body;
      this.eye = add(new THREE.IcosahedronGeometry(0.17, 1), reg(EMat.glow('#7ff3ff', 3)), 0, 0, -0.38);
      this.fins = new THREE.Group(); g.add(this.fins);
      for (let i = 0; i < 4; i++) { const f = add(new THREE.TetrahedronGeometry(0.16, 0), reg(EMat.crystal('#a8d8ff')), Math.cos(i / 4 * TAU) * 0.72, 0, Math.sin(i / 4 * TAU) * 0.72, this.fins); f.scale.y = 1.8; }
      this.ring = add(new THREE.TorusGeometry(0.62, 0.025, 6, 32), reg(EMat.glow('#7ff3ff', 2))); this.ring.rotation.x = Math.PI / 2;
    } else if (T === 'warden') {
      add(new THREE.CylinderGeometry(0.75, 0.95, 0.35, 8), EMat.dark(), 0, 0.45, 0);
      this.thr = add(new THREE.TorusGeometry(0.75, 0.06, 6, 32), reg(EMat.glow('#7ff3ff', 3)), 0, 0.25, 0); this.thr.rotation.x = Math.PI / 2;
      const body = add(new THREE.OctahedronGeometry(0.9, 0), reg(EMat.crystal('#e9ddff', 0.95)), 0, 1.45, 0); body.scale.set(1, 1.15, 0.8); this.body = body;
      add(new THREE.BoxGeometry(1.5, 0.14, 0.5), EMat.gold(), 0, 1.0, 0);
      this.shield = add(new THREE.SphereGeometry(1.25, 28, 14, -Math.PI * 0.42 - Math.PI / 2, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.62),
        reg(new THREE.MeshStandardMaterial({ color: '#7fdcff', emissive: '#5fd0ff', emissiveIntensity: 1.4, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })), 0, 1.25, 0);
      this.shield.castShadow = false;
      this.weak = add(new THREE.OctahedronGeometry(0.3, 0), reg(EMat.glow('#ffb347', 3)), 0, 1.6, 0.75);
      add(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 10).rotateX(Math.PI / 2), EMat.dark(), 0.7, 1.35, -0.5);
      this.cannonGlow = add(new THREE.SphereGeometry(0.13, 12, 8), reg(EMat.glow('#ff7a3c', 1)), 0.7, 1.35, -0.88);
    } else if (T === 'weaver') {
      this.ring = add(new THREE.TorusGeometry(0.75, 0.09, 8, 40), EMat.gold());
      this.ring2 = add(new THREE.TorusGeometry(0.55, 0.04, 6, 36), reg(EMat.glow('#ff8fa3', 2)));
      this.eye = add(new THREE.SphereGeometry(0.3, 20, 14), reg(new THREE.MeshStandardMaterial({ color: '#fff0f3', roughness: 0.1, emissive: '#ff5f7e', emissiveIntensity: 1.2 })));
      this.iris = add(new THREE.CircleGeometry(0.14, 20), reg(EMat.glow('#ff2f5f', 4)), 0, 0, -0.305); this.iris.rotation.y = Math.PI;
      this.tend = [];
      for (let i = 0; i < 3; i++) { const t = add(new THREE.ConeGeometry(0.09, 1.2, 5), reg(EMat.crystal('#e4c8ff')), Math.cos(i / 3 * TAU) * 0.4, -0.9, Math.sin(i / 3 * TAU) * 0.4); t.rotation.x = Math.PI; this.tend.push(t); }
      this.laser = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3355', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      this.laser.visible = false; this.laser.frustumCulled = false; G.scene.add(this.laser);
    } else if (T === 'boss') {
      const body = add(new THREE.DodecahedronGeometry(2.6, 0), reg(new THREE.MeshStandardMaterial({ color: '#8f74d8', roughness: 0.18, metalness: 0.35, flatShading: true, emissive: '#5a3cb0', emissiveIntensity: 0.35 })), 0, 0, 0);
      body.scale.y = 1.5; this.body = body;
      this.heart = add(new THREE.IcosahedronGeometry(0.9, 1), reg(EMat.glow('#c27bff', 2)), 0, 0, 0);
      this.crown = [];
      for (let i = 0; i < 3; i++) { const r = add(new THREE.TorusGeometry(3.6 + i * 0.5, 0.08, 6, 64), i === 1 ? EMat.gold() : reg(EMat.glow('#c27bff', 1.5))); this.crown.push(r); }
      this.cores = [];
      for (let i = 0; i < 3; i++) {
        const c = add(new THREE.IcosahedronGeometry(0.75, 0), reg(new THREE.MeshStandardMaterial({ color: '#ffe6b0', emissive: '#ffb347', emissiveIntensity: 0.5, flatShading: true, metalness: 0.3, roughness: 0.2 })));
        this.cores.push({ m: c, hp: 360 * this.hpMul, max: 360 * this.hpMul, alive: true, pos: new V3() });
      }
      this.phase = 'barrage'; this.phaseT = 4;
    } else if (T === 'bomber') {
      this.body = add(new THREE.IcosahedronGeometry(0.38, 0), reg(new THREE.MeshStandardMaterial({ color: '#4a2f3a', metalness: 0.6, roughness: 0.3, emissive: '#ff5a2a', emissiveIntensity: 0.4, flatShading: true })));
      this.spikes = new THREE.Group(); g.add(this.spikes);
      const sm = reg(EMat.glow('#ff9f6e', 2));
      for (let i = 0; i < 8; i++) { const d = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const s = add(new THREE.ConeGeometry(0.07, 0.35, 4), sm, d.x * 0.42, d.y * 0.42, d.z * 0.42, this.spikes); s.quaternion.setFromUnitVectors(UP, d); }
      this.core = add(new THREE.SphereGeometry(0.16, 12, 8), reg(EMat.glow('#ffd27a', 3)));
    } else if (T === 'phantom') {
      this.cloakMats = [];
      const cm = c => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.4, flatShading: true, transparent: true, opacity: 0.15, emissive: '#7a4cff', emissiveIntensity: 0.6 }); this.cloakMats.push(m); return reg(m); };
      this.body = add(new THREE.OctahedronGeometry(0.42, 0), cm('#cbb6ff'), 0, 1.1, 0); this.body.scale.set(0.8, 1.7, 0.6);
      this.head = add(new THREE.ConeGeometry(0.2, 0.5, 4), cm('#e7dcff'), 0, 1.95, 0);
      this.blades = [];
      for (const s of [-1, 1]) { const b = add(new THREE.TetrahedronGeometry(0.25, 0), cm('#f0e8ff'), s * 0.55, 1.0, -0.2); b.scale.set(0.4, 3.2, 0.4); b.rotation.z = s * 0.4; this.blades.push(b); }
      this.pcore = add(new THREE.SphereGeometry(0.13, 12, 8), reg(EMat.glow('#ff4f8b', 3)), 0, 1.25, -0.22);
      this.blinkT = rand(1, 2); this.blinks = 0;
    } else if (T === 'aegis') {
      this.halo = add(new THREE.TorusGeometry(1.0, 0.07, 8, 48), EMat.gold());
      this.gem = add(new THREE.OctahedronGeometry(0.42, 0), reg(EMat.crystal('#bff8ff', 0.95)), 0, 0, 0); this.gem.scale.y = 1.6;
      this.crownGem = add(new THREE.OctahedronGeometry(0.2, 0), reg(EMat.glow('#7ff3ff', 3.5)), 0, 0.95, 0);
      this.plates = new THREE.Group(); g.add(this.plates);
      for (let i = 0; i < 6; i++) { const p = add(new THREE.CircleGeometry(0.3, 6), reg(new THREE.MeshStandardMaterial({ color: '#9ff4ff', emissive: '#3fd8ee', emissiveIntensity: 1.5, transparent: true, opacity: 0.6, side: THREE.DoubleSide })), Math.cos(i / 6 * TAU) * 1.4, 0, Math.sin(i / 6 * TAU) * 1.4, this.plates); p.lookAt(0, 0, 0); }
      this.shieldT = 0;
    } else if (T === 'skitter') {
      this.body = add(new THREE.OctahedronGeometry(0.38, 0), reg(EMat.crystal('#cfeeb0')), 0, 0.42, 0); this.body.scale.set(1, 0.55, 1.35);
      this.eye = add(new THREE.IcosahedronGeometry(0.11, 0), reg(EMat.glow('#d6ff7a', 3)), 0, 0.5, -0.42);
      this.legs = [];
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1, k = (i % 3) - 1, piv = new THREE.Group(); piv.position.set(side * 0.22, 0.42, k * 0.25); g.add(piv);
        const leg = add(new THREE.ConeGeometry(0.045, 0.7, 4).translate(0, -0.35, 0), reg(EMat.crystal('#9fd86a')), 0, 0, 0, piv); leg.rotation.z = side * 0.9;
        this.legs.push({ piv, side, k });
      }
    } else if (T === 'spire') {
      add(new THREE.CylinderGeometry(1.1, 1.35, 0.5, 8), EMat.dark(), 0, 0.25, 0);
      this.body = add(new THREE.CylinderGeometry(0.55, 0.85, 2.6, 6), reg(new THREE.MeshStandardMaterial({ color: '#5a4a5e', metalness: 0.75, roughness: 0.3, flatShading: true, emissive: '#ff8a4a', emissiveIntensity: 0.15 })), 0, 1.8, 0);
      for (let i = 0; i < 3; i++) { const fin = add(new THREE.BoxGeometry(0.12, 2.2, 0.9), EMat.gold(), Math.cos(i / 3 * TAU) * 0.8, 1.6, Math.sin(i / 3 * TAU) * 0.8); fin.rotation.y = -i / 3 * TAU; }
      this.ring = add(new THREE.TorusGeometry(0.95, 0.06, 6, 36), reg(EMat.glow('#ffb36b', 2.5)), 0, 3.15, 0); this.ring.rotation.x = Math.PI / 2;
      this.top = add(new THREE.OctahedronGeometry(0.42, 0), reg(EMat.glow('#ffd27a', 3)), 0, 3.6, 0); this.top.scale.y = 1.6;
    } else if (T === 'juggernaut') {
      const plate = new THREE.MeshStandardMaterial({ color: '#4c4a66', metalness: 0.8, roughness: 0.32, flatShading: true });
      this.torso = new THREE.Group(); this.torso.position.y = 1.55; g.add(this.torso);
      this.body = add(new THREE.DodecahedronGeometry(1.05, 0), reg(EMat.crystal('#d9ccff', 0.96)), 0, 0, 0, this.torso); this.body.scale.set(1.15, 0.95, 0.9);
      this.armor = add(new THREE.SphereGeometry(1.25, 18, 10, -Math.PI * 0.4 - Math.PI / 2, Math.PI * 0.8, Math.PI * 0.12, Math.PI * 0.62), plate, 0, 0.05, -0.08, this.torso);
      for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 1.25, 0.25, -0.1); this.torso.add(arm);
        add(new THREE.BoxGeometry(0.55, 1.35, 0.6).translate(0, -0.55, 0), plate, 0, 0, 0, arm);
        add(new THREE.DodecahedronGeometry(0.5, 0), reg(EMat.crystal('#bfa6ff')), 0, -1.35, 0, arm);
        (this.arms || (this.arms = [])).push(arm);
      }
      this.legsJ = [];
      for (const s of [-1, 1]) { const l = add(new THREE.CylinderGeometry(0.28, 0.38, 1.1, 6), plate, s * 0.55, 0.55, 0); this.legsJ.push(l); }
      this.backCore = add(new THREE.IcosahedronGeometry(0.36, 0), reg(EMat.glow('#ffb347', 3.2)), 0, 0.2, 0.85, this.torso);
      this.visor = add(new THREE.BoxGeometry(0.7, 0.12, 0.1), reg(EMat.glow('#ff5a6a', 2)), 0, 0.35, -1.0, this.torso);
    }
    this.mesh.position.copy(this.pos);
  }
  buildElite() {
    const el = ELITES[this.elite], r = { shard: 0.9, warden: 1.5, weaver: 1.1, bomber: 0.7, phantom: 0.9, aegis: 1.6, skitter: 0.7, spire: 1.5, juggernaut: 2 }[this.type] || 1;
    this.aura = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: el.col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    this.aura.rotation.x = Math.PI / 2; this.mesh.add(this.aura);
    const tex = makeCanvasTex(256, 64, g => { g.font = 'bold 30px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 6; g.fillStyle = el.col; g.fillText(`精英 · ${el.name}`, 128, 32); });
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    this.tag.scale.set(1.8, 0.45, 1); this.tag.position.y = { warden: 3, phantom: 2.6, aegis: 1.9, spire: 4.6, juggernaut: 3.6, skitter: 1.2 }[this.type] || 1.3; this.tag.renderOrder = 5; this.mesh.add(this.tag);
  }
  center() { const y = { warden: 1.3, phantom: 1.1, skitter: 0.42, spire: 2, juggernaut: 1.55 }[this.type] || 0; return new V3(this.pos.x, this.pos.y + y, this.pos.z); }
  fwd(out) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  weakPoint() {
    if (this.type === 'warden') return this.weak.getWorldPosition(new V3());
    if (this.type === 'boss') { const c = this.cores.find(c => c.alive); return c ? c.pos.clone() : this.center(); }
    if (this.type === 'aegis') return this.crownGem.getWorldPosition(new V3());
    if (this.type === "phantom") return this.pcore.getWorldPosition(new V3());
    if (this.type === "spire") return this.top.getWorldPosition(new V3());
    if (this.type === "juggernaut") return this.backCore.getWorldPosition(new V3());
    return this.center();
  }
  timeMul() { return (this.elite === 0 ? 1.35 : 1) * (Mutator.is('frenzy') ? 1.3 : 1) * SlowField.factorAt(this.pos); }
  hitTest(o, d, maxT) {
    const T = this.type, c = this.center();
    if (this.spawnT > 0.6) return null;
    if (T === 'boss') {
      let best = null;
      this.cores.forEach((k, i) => { if (!k.alive) return; const t = raySphere(o, d, k.pos, 1.25); if (t >= 0 && t < maxT && (!best || t < best.t)) best = { t, part: this.exposed ? 'weak' : 'shield', sub: i, c: k.pos }; });
      const tb = raySphere(o, d, c, 4.0);
      if (tb >= 0 && tb < maxT && (!best || tb < best.t)) best = { t: tb, part: this.cores.some(k => k.alive) ? 'shield' : 'weak', sub: -1, c };
      if (best) best.normal = o.clone().addScaledVector(d, best.t).sub(best.c).normalize();
      return best;
    }
    const sc = this.elite === 1 ? 1.2 : 1;
    const R = { shard: 0.55, warden: 1.05, weaver: 0.78, bomber: 0.55, phantom: 0.55, aegis: 0.85, skitter: 0.55, spire: 0.95, juggernaut: 1.4 }[T] * sc;
    let t = raySphere(o, d, c, R), part = 'body', cc = c;
    if (T === "warden" || T === "phantom" || T === "spire" || T === "juggernaut") {
      const lc = _v3.set(this.pos.x, this.pos.y + (T === "spire" ? 0.9 : 0.5), this.pos.z), tl = raySphere(o, d, lc, ({ warden: 0.75, phantom: 0.45, spire: 1.0, juggernaut: 0.9 }[T]) * sc);
      if (tl >= 0 && (t < 0 || tl < t)) { t = tl; cc = lc.clone(); }
    }
    if (T === "warden" || T === "aegis" || T === "phantom" || T === "spire" || T === "juggernaut") {
      const wp = this.weakPoint(), tw = raySphere(o, d, wp, ({ warden: 0.38, spire: 0.5, juggernaut: this.state === 3 ? 0.7 : 0.45 }[T] || 0.3) * sc);
      if (tw >= 0 && (t < 0 || tw <= t + 0.3)) { t = tw; part = 'weak'; cc = wp; }
    }
    if (t < 0 || t >= maxT) return null;
    const hp = o.clone().addScaledVector(d, t), n = hp.clone().sub(cc).normalize();
    if (T === 'shard') { const ep = this.eye.getWorldPosition(new V3()); if (raySphere(o, d, ep, 0.24 * sc) >= 0) part = 'weak'; }
    if (T === 'weaver') { if (raySphere(o, d, c, 0.34 * sc) >= 0) part = 'weak'; }
    if (T === 'bomber') part = 'weak';
    if (T === "warden" && part === "body" && n.dot(this.fwd(_v1)) > 0.2 && this.stun <= 0) part = "shield";
    if (T === "spire" && part === "body") part = "armor";
    if (T === "juggernaut" && part === "body" && this.state !== 3 && this.stun <= 0 && n.dot(this.fwd(_v1)) > -0.25) part = "armor";
    if (T === "skitter") part = "weak";
    return { t, part, normal: n };
  }
  flash(v = 1) { this.flashV = Math.max(this.flashV, v); }
  react(dir, amount) {
    this.punch = Math.min(1, this.punch + 0.35 + amount / 120);
    if (dir) this.kick.addScaledVector(dir, Math.min(0.35, 0.06 + amount / 300));
    this.barT = G.time;
  }

  // —— 视觉（所有端） ——
  updateVisual(dt) {
    this.t += dt; this.spawnT = Math.max(0, this.spawnT - dt);
    this.flashV = Math.max(0, this.flashV - dt * 6); this.punch = Math.max(0, this.punch - dt * 7); this.kick.multiplyScalar(Math.exp(-dt * 12));
    this.revealT = Math.max(0, this.revealT - dt);
    if (!G.isHost) {
      this.pos.lerp(this.netPos, 1 - Math.exp(-12 * dt));
      let dy = this.netYaw - this.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; this.yaw += dy * (1 - Math.exp(-10 * dt));
    } else this.shielded = this.aegisUntil > G.time;
    const m = this.mesh; m.position.copy(this.pos).add(this.kick); m.rotation.y = this.yaw;
    const sp = 1 - this.spawnT, base = this.type === 'boss' ? 1.4 : Math.min(1, sp * 1.2) * (this.elite === 1 ? 1.2 : 1);
    m.scale.setScalar(base * (1 + this.punch * 0.16));
    for (const mt of this.mats) mt.emissiveIntensity = mt.userData.e0 + this.flashV * 4;
    if (this.aura) { this.aura.rotation.z += dt * 2; this.aura.position.y = Math.sin(this.t * 2) * 0.1 + (this.type === 'warden' ? 0.3 : 0); }
    if (this.shielded && !this.bubble) {
      this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(this.type === 'warden' ? 1.8 : 1.1, 2), new THREE.MeshBasicMaterial({ color: '#7ff3ff', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }));
      G.scene.add(this.bubble);
      this.tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), new THREE.LineBasicMaterial({ color: '#7ff3ff', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }));
      this.tether.frustumCulled = false; G.scene.add(this.tether);
    }
    if (this.bubble) {
      this.bubble.visible = this.tether.visible = this.shielded && !this.dead;
      if (this.shielded) {
        this.bubble.position.copy(this.center()); this.bubble.rotation.y += dt;
        let src = null, bd = 30; for (const o of G.enemies.values()) if (o.type === 'aegis' && !o.dead) { const d = o.pos.distanceTo(this.pos); if (d < bd) { bd = d; src = o; } }
        if (src) { const pa = this.tether.geometry.attributes.position; const a = this.center(), b = src.pos; pa.setXYZ(0, a.x, a.y, a.z); pa.setXYZ(1, b.x, b.y, b.z); pa.needsUpdate = true; } else this.tether.visible = false;
      }
    }
    const T = this.type;
    if (T === 'shard') {
      this.body.rotation.y = this.t * 1.5; this.fins.rotation.y = -this.t * 2.5; this.ring.rotation.z = this.t;
      this.eye.material.emissive.set(this.state === 1 ? '#ff9f6e' : '#7ff3ff'); this.eye.scale.setScalar(this.state === 1 ? 1.3 + Math.sin(this.t * 30) * 0.2 : 1);
    } else if (T === 'warden') {
      this.thr.scale.setScalar(1 + Math.sin(this.t * 8) * 0.05);
      this.body.position.y = 1.45 + Math.sin(this.t * 2) * 0.06;
      const ch = this.state === 1; this.cannonGlow.material.emissiveIntensity = ch ? 3 + Math.sin(this.t * 25) * 2 : 1; this.cannonGlow.scale.setScalar(ch ? 1.6 : 1);
      this.shield.material.opacity = this.stun > 0 ? 0.06 : 0.32 + this.flashV * 0.4;
      this.weak.rotation.y = this.t * 2;
      if (Math.random() < 0.3) FX.glow.emit(_v1.set(this.pos.x + rand(-.5, .5), this.pos.y + 0.2, this.pos.z + rand(-.5, .5)), _v2.set(0, -1.5, 0), new THREE.Color('#7ff3ff'), 0.4, 0.2, 0.02);
    } else if (T === 'weaver') {
      this.ring.rotation.z = this.t * 0.8; this.ring2.rotation.z = -this.t * 1.6;
      this.tend.forEach((t, i) => { t.rotation.z = Math.sin(this.t * 2 + i) * 0.3; });
      const look = this.state >= 2 ? this.aim : (this.target ? this.target.eye : null);
      if (look) { const q = new THREE.Matrix4().lookAt(this.pos, look, UP); this.mesh.quaternion.setFromRotationMatrix(q); }
      const L = this.laser;
      if (this.state === 2 || this.state === 3) {
        L.visible = true; L.position.copy(this.pos); L.lookAt(this.aim);
        const len = this.pos.distanceTo(this.aim) + 30; L.scale.set(this.state === 3 ? 2.5 : 1, this.state === 3 ? 2.5 : 1, len);
        L.material.opacity = this.state === 3 ? 0.6 + Math.sin(this.t * 60) * 0.4 : 0.35 + Math.sin(this.t * 10) * 0.15;
      } else L.visible = false;
    } else if (T === 'boss') {
      this.body.rotation.y = this.t * 0.25; this.heart.rotation.x = this.t;
      this.crown.forEach((r, i) => { r.rotation.x = Math.PI / 2 + Math.sin(this.t * 0.5 + i) * 0.3; r.rotation.y = this.t * (0.2 + i * 0.1); });
      const exposed = this.exposed;
      this.cores.forEach((k, i) => {
        const a = this.t * (exposed ? 0.35 : 0.9) + i / 3 * TAU;
        k.m.position.set(Math.cos(a) * 4.4, Math.sin(this.t * 1.3 + i) * 0.8, Math.sin(a) * 4.4);
        k.m.visible = k.alive; k.m.getWorldPosition(k.pos);
        k.m.material.emissiveIntensity = exposed ? 3 + Math.sin(this.t * 10) + this.flashV * 3 : 0.5;
        k.m.rotation.y = this.t * 2;
      });
      this.heart.material.emissiveIntensity = this.cores.every(k => !k.alive) ? 4 + Math.sin(this.t * 8) * 2 : 2;
    } else if (T === 'bomber') {
      this.spikes.rotation.y += dt * 4; this.spikes.rotation.x += dt * 2.5;
      const armed = this.state >= 1, f = armed ? 22 : 5;
      const blink = Math.sin(this.t * f) > 0;
      this.core.material.emissiveIntensity = (armed ? (blink ? 8 : 1) : 2.5 + Math.sin(this.t * 5)) + this.flashV * 4;
      this.core.material.emissive.set(armed ? '#ff3a2a' : '#ffd27a');
      const bp = Math.floor(this.t * f / Math.PI);
      if (armed && bp !== this._bp) { this._bp = bp; if (blink) Audio.beep(this.pos, this.state === 2); }
      if (Math.random() < 0.5) FX.glow.emit(this.pos, _v1.set(rand(-.5, .5), rand(-.5, .5), rand(-.5, .5)), new THREE.Color('#ff7a3c'), 0.3, 0.18, 0.02);
    } else if (T === 'phantom') {
      const vis = this.state >= 1 || this.revealT > 0 || this.stun > 0 || this.visFlag;
      const op = vis ? 0.92 : 0.1 + Math.sin(this.t * 7) * 0.04;
      for (const mt of this.cloakMats) { mt.opacity = damp(mt.opacity, op, 10, dt); mt.emissive.set(this.state === 1 ? '#ff3a6a' : '#7a4cff'); }
      this.pcore.visible = vis;
      this.blades.forEach((b, i) => { b.rotation.x = this.state === 1 ? -0.9 : Math.sin(this.t * 2 + i) * 0.2; });
      this.mesh.position.y = this.pos.y + 0.2 + Math.sin(this.t * 2.2) * 0.08;
      if (this.state === 1 && Math.random() < 0.8) FX.glow.emit(_v1.set(this.pos.x + rand(-.4, .4), this.pos.y + rand(0.5, 2), this.pos.z + rand(-.4, .4)), _v2.set(0, 1, 0), new THREE.Color('#ff4f8b'), 0.4, 0.15, 0.02);
    } else if (T === 'aegis') {
      this.halo.rotation.x = Math.PI / 2 + Math.sin(this.t) * 0.3; this.halo.rotation.y = this.t * 0.7;
      this.plates.rotation.y = this.t * 0.9; this.gem.rotation.y = -this.t;
      this.crownGem.position.y = 0.95 + Math.sin(this.t * 3) * 0.08;
    } else if (T === 'skitter') {
      const run = Math.hypot(this.vel.x, this.vel.z) > 1 || !G.isHost, crouch = this.state === 1, air = this.state === 2;
      this.legs.forEach((l, i) => { const ph = this.t * 22 + (i % 2) * Math.PI + l.k; l.piv.rotation.x = air ? -0.6 : run ? Math.sin(ph) * 0.6 : 0; l.piv.rotation.z = (air ? 0.5 : crouch ? -0.35 : 0) * l.side; });
      this.body.position.y = crouch ? 0.28 : 0.42 + (run && !air ? Math.abs(Math.sin(this.t * 22)) * 0.05 : 0);
      this.eye.material.emissive.set(crouch || air ? '#ff5a3a' : '#d6ff7a'); this.eye.scale.setScalar(crouch ? 1.6 + Math.sin(this.t * 40) * 0.3 : 1);
      this.mesh.rotation.x = air ? -0.4 : 0;
    } else if (T === 'spire') {
      this.ring.rotation.z = this.t * (this.state >= 1 ? 6 : 1.2); this.ring.position.y = 3.15 + Math.sin(this.t * 2) * 0.1;
      this.top.rotation.y = this.t * 1.5; this.top.material.emissiveIntensity = (this.state === 1 ? 6 + Math.sin(this.t * 30) * 3 : 3) + this.flashV * 4;
      if (this.dropping) this.mesh.rotation.y = this.t * 4;
    } else if (T === 'juggernaut') {
      const st = this.state, walk = st === 0 && (Math.hypot(this.vel.x, this.vel.z) > 0.5 || !G.isHost), chg = st === 2;
      const sw = walk ? Math.sin(this.t * 5) : chg ? Math.sin(this.t * 12) : 0;
      this.legsJ[0].rotation.x = sw * 0.45; this.legsJ[1].rotation.x = -sw * 0.45;
      this.torso.rotation.x = st === 1 ? -0.25 : chg ? 0.35 : st === 4 ? -0.45 : st === 5 && this.stT > 0.6 ? 0.4 : 0;
      this.torso.position.y = 1.55 + (walk ? Math.abs(sw) * 0.08 : 0) + (st === 4 ? 0.3 : 0);
      this.arms.forEach((a, i) => { a.rotation.x = st === 4 ? -2.6 : st === 5 && this.stT > 0.6 ? 0.3 : chg ? -1.2 : (i ? -sw : sw) * 0.35; });
      this.visor.material.emissiveIntensity = (st === 1 || st === 4 ? 6 + Math.sin(this.t * 30) * 3 : 2) + this.flashV * 4;
      this.backCore.material.emissiveIntensity = (st === 3 ? 7 + Math.sin(this.t * 14) * 2 : 3) + this.flashV * 4; this.backCore.scale.setScalar(st === 3 ? 1.5 : 1);
      if (st === 3) this.mesh.rotation.z = Math.sin(this.t * 6) * 0.05; else this.mesh.rotation.z = 0;
      if (chg && Math.random() < 0.8) FX.dust.emit(_v1.set(this.pos.x + rand(-1, 1), this.pos.y + 0.1, this.pos.z + rand(-1, 1)), _v2.set(rand(-1, 1), rand(0.5, 2), rand(-1, 1)), new THREE.Color(World.theme.dust), 0.7, 0.5, 1.4, -0.5, 2);
    }
    // 状态切换时的提示音效 / 视觉（所有端）
    if (this.state !== this._ps) {
      const ns = this.state; this._ps = ns;
      if (T === 'skitter' && ns === 1) Audio.chitter(this.pos);
      if (T === 'skitter' && ns === 2) this.leapN++;
      if (T === 'juggernaut' && ns === 1) { Audio.roar(this.center()); FX.ring(this.pos.clone().setY(this.pos.y + 0.2), '#ff5a6a', 3, 0.5); }
      if (T === 'juggernaut' && ns === 2) this.leapN++;
      if (T === 'juggernaut' && ns === 3) { Audio.slam(this.center(), 0.6); FX.spark(this.center(), this.fwd(new V3()).negate(), '#ffffff', 20, 10); FX.number(this.center().add(_v1.set(0, 1.2, 0)), '撞墙眩晕', 'rs'); }
      if (T === 'juggernaut' && ns === 4) Audio.slashWarn(this.center());
      if (T === 'spire' && ns === 1) Audio.charge(this.center().add(_v1.set(0, 1.6, 0)), 0.8);
    }
  }

  // —— AI（主机） ——
  think(dt, targets) {
    if (this.spawnT > 0.3 && this.type !== 'boss') {
      if (this.type === 'shard' || this.type === 'bomber') this.pos.y += dt * 14;
      if (this.type === 'aegis') this.pos.y += dt * 10;
      return;
    }
    this.stun = Math.max(0, this.stun - dt);
    this.retarget -= dt;
    if (this.retarget <= 0 || !this.target || !this.target.alive()) { this.retarget = rand(0.6, 1.2); this.target = this.chooseTarget(targets); }
    const T = this.type;
    if (T === 'shard') this.thinkShard(dt);
    else if (T === 'warden') this.thinkWarden(dt);
    else if (T === 'weaver') this.thinkWeaver(dt);
    else if (T === 'bomber') this.thinkBomber(dt);
    else if (T === 'phantom') this.thinkPhantom(dt);
    else if (T === "aegis") this.thinkAegis(dt);
    else if (T === "skitter") this.thinkSkitter(dt);
    else if (T === "spire") this.thinkSpire(dt);
    else if (T === "juggernaut") this.thinkJuggernaut(dt);
    else this.thinkBoss(dt, targets);
    if (this.walker) World.hazardEnemy(this, dt);
  }
  chooseTarget(targets) {
    let best = null, bs = Infinity;
    const c = this.center();
    for (const t of targets) {
      if (t.kind === "core" && this.type !== "warden" && this.type !== "juggernaut") continue;
      let d = t.eye.distanceTo(c);
      if (t.kind === "core") d = this.type === "warden" ? 14 : this.type === "juggernaut" ? 30 : 999;
      if (t.kind === 'echo') d *= 0.75;
      if (!World.los(c, t.eye)) d += 15;
      d += rand(0, 4);
      if (d < bs) { bs = d; best = t; }
    }
    return best;
  }
  faceTo(p, rate, dt) {
    const ty = Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z));
    let dy = ty - this.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
    this.yaw += clamp(dy, -rate * dt, rate * dt);
    return Math.abs(dy);
  }
  fire(kind, from, to, speed, dmg) {
    const blaze = this.elite === 3;
    const v = to.clone().sub(from).normalize().multiplyScalar(speed);
    const id = 'h' + (Proj.nextId++);
    dmg *= blaze ? 1.5 : 1;
    Proj.spawn({ kind, id, pos: from, vel: v, owner: 'enemy', dmg, big: blaze });
    Net.send({ t: 'orb', id, k: kind, p: [r1(from.x), r1(from.y), r1(from.z)], v: [r1(v.x), r1(v.y), r1(v.z)], dm: dmg, bg: blaze ? 1 : 0 });
    Audio.enemyShot(from, kind !== 'orb');
  }
  separate(dt, r) {
    for (const o of G.enemies.values()) {
      if (o === this || o.dead) continue;
      const d = _v1.subVectors(this.pos, o.pos); const L = d.length();
      if (L < r && L > 0.01) this.vel.addScaledVector(d, (r - L) / L * 8 * dt);
    }
  }
  avoidWorld() {
    const gh = World.groundHeight(this.pos.x, this.pos.z, this.pos.y, 0.6); if (this.pos.y < gh + 1.2) { this.pos.y = gh + 1.2; this.vel.y = Math.abs(this.vel.y); }
    for (const c of World.colliders) if (this.pos.x > c.min.x - .5 && this.pos.x < c.max.x + .5 && this.pos.z > c.min.z - .5 && this.pos.z < c.max.z + .5 && this.pos.y < c.max.y + .5 && this.pos.y > c.min.y - .5) { this.pos.y = c.max.y + 0.6; this.vel.y = 2; }
  }
  thinkShard(dt) {
    const tg = this.target; if (!tg) return;
    this.orbitA = (this.orbitA ?? rand(0, TAU)) + dt * (this.orbitDir ??= pick([-1, 1])) * 0.5;
    const R = this.orbitR ??= rand(9, 15), H = this.orbitH ??= rand(3, 7);
    const goal = _v2.set(tg.eye.x + Math.cos(this.orbitA) * R, Math.max(tg.eye.y + H, 2.5), tg.eye.z + Math.sin(this.orbitA) * R);
    const want = goal.sub(this.pos); const L = want.length();
    want.multiplyScalar(Math.min(L, 9) / Math.max(L, 0.01));
    this.vel.lerp(want, 1 - Math.exp(-2.2 * dt));
    this.separate(dt, 2.2);
    this.pos.addScaledVector(this.vel, dt);
    this.avoidWorld();
    this.faceTo(tg.eye, 6, dt);
    this.cd -= dt;
    if (this.state === 0 && this.cd <= 0 && World.los(this.center(), tg.eye)) { this.state = 1; this.chargeT = 0.45; }
    if (this.state === 1) {
      this.chargeT -= dt;
      if (this.chargeT <= 0) { this.state = 0; this.cd = rand(2.4, 3.6); this.fire('orb', this.eye.getWorldPosition(new V3()), tg.eye, 21, G.wave <= 1 ? 5 : 7); }
    }
  }
  // —— 地面单位通用移动：绕开障碍与裂谷、爆炸击退、坠落 ——
  blockedAt(px, pz) {
    return World.colliders.some(c => c.max.y > this.pos.y + 0.6 && c.min.y < this.pos.y + 2 && px > c.min.x - 0.7 && px < c.max.x + 0.7 && pz > c.min.z - 0.7 && pz < c.max.z + 0.7) || World.insideRampBlock(px, pz, this.pos.y);
  }
  holeAt(px, pz) { return World.groundHeight(px, pz, this.pos.y + 0.4, 0.3) < this.pos.y - 2.5; }
  // 跨裂谷寻路：直线被裂谷阻断时，经由最近的冰桥（portal）绕行；每 0.5 秒重算一次
  navGoal(goal) {
    if (!World.portals.length) return goal;
    // 已踏上桥头：锁定对岸桥头，直到抵达对岸
    if (this.navCommit) { if (G.time < this.navCommit.until && World.regionOf(this.pos) !== World.regionOf(this.navCommit.q)) return this.navCommit.q; this.navCommit = null; }
    this.navT = (this.navT || 0) - 1 / 60;
    if (this.navT > 0 && this.navWp && this.navTo && this.navTo.distanceToSquared(goal) < 9) return this.navWp;
    this.navT = 0.5; this.navTo = goal.clone();
    const from = this.pos, rf = World.regionOf(from), rg = World.regionOf(goal);
    if (rg < 0 || rf === rg) { this.navWp = goal; return goal; }
    let best = null, bc = Infinity;
    for (const [a, b] of World.portals) for (const [p, q] of [[a, b], [b, a]]) {
      if (rf >= 0 && World.regionOf(p) !== rf) continue;
      if (World.regionOf(q) !== rg) continue;
      const c = (rf >= 0 ? from.distanceTo(p) : 0) + p.distanceTo(q) + q.distanceTo(goal);
      if (c < bc) { bc = c; best = rf < 0 || Math.hypot(from.x - p.x, from.z - p.z) < 2.2 ? q : p; }
    }
    if (best && World.regionOf(best) === rg) this.navCommit = { q: best.clone().setY(goal.y), until: G.time + 8 };
    this.navWp = best ? best.clone().setY(goal.y) : goal;
    return this.navWp;
  }
  steer(goal, look = 1.8) {
    const fd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    goal = this.navGoal(goal);
    let dx = goal.x - this.pos.x, dz = goal.z - this.pos.z; const dn = Math.hypot(dx, dz) || 1; dx /= dn; dz /= dn; const dl = fd;
    const bad = (ax, az) => { const px = this.pos.x + ax * look, pz = this.pos.z + az * look; return this.blockedAt(px, pz) || this.holeAt(px, pz); };
    if (bad(dx, dz)) {
      for (const a of [0.7, -0.7, 1.3, -1.3, 2, -2, 2.8]) { const b = a + (this.avoidBias || 0), ca = Math.cos(b), sa = Math.sin(b), nx = dx * ca - dz * sa, nz = dx * sa + dz * ca; if (!bad(nx, nz)) return [nx, nz, dl]; }
      const a = (this.t * 0.7 + this.id.length) % TAU; return [Math.cos(a), Math.sin(a), dl];
    }
    return [dx, dz, dl];
  }
  moveGround(dt) {
    const mx = (this.vel.x + this.pv.x) * dt, mz = (this.vel.z + this.pv.z) * dt, x = this.pos.x, z = this.pos.z;
    this.pv.multiplyScalar(Math.exp(-3.5 * dt));
    // 贴墙滑动：整步受阻时分别尝试单轴移动
    this.wallHit = false;
    if (!this.blockedAt(x + mx, z + mz)) { this.pos.x += mx; this.pos.z += mz; }
    else if (Math.abs(mx) > 1e-4 && !this.blockedAt(x + mx, z)) this.pos.x += mx;
    else if (Math.abs(mz) > 1e-4 && !this.blockedAt(x, z + mz)) this.pos.z += mz;
    else this.wallHit = true;
    this.vy -= 22 * dt;
    const gh = World.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.3, 0.45);
    if (gh > -100 && this.pos.y + this.vy * dt <= gh) { this.pos.y = gh; this.vy = 0; } else this.pos.y += this.vy * dt;
    if (this.pos.y < -30) { this.hp = 0; Enemies.kill(this, this.lastPlayer, 0, true); return false; }
    return true;
  }
  thinkWarden(dt) {
    const tg = this.target;
    const core = G.core.pos, toCore = Math.hypot(this.pos.x - core.x, this.pos.z - core.z);
    const goal = tg && tg.kind !== 'core' && tg.eye.distanceTo(this.pos) < 16 ? tg.eye : core;
    const [dx, dz, dist] = this.steer(goal);
    const stopAt = goal === core ? 6.8 : 7;
    const speed = this.state === 1 || this.stun > 0 ? 0 : (dist > stopAt ? 3.2 : 0);
    this.vel.x = damp(this.vel.x, dx * speed, 4, dt); this.vel.z = damp(this.vel.z, dz * speed, 4, dt);
    this.separate(dt, 2.6);
    if (!this.moveGround(dt)) return;
    const off = this.faceTo(tg ? tg.eye : core, this.stun > 0 ? 0 : 1.5, dt);
    if (G.mode === 'coop' && toCore < 7.5 && (!tg || tg.kind === 'core' || tg.eye.distanceTo(this.pos) > 16)) {
      this.siphonT = (this.siphonT || 0) - dt;
      if (this.siphonT <= 0) { this.siphonT = 0.3; Game.damageCore(4.5); const from = this.center(); Net.send({ t: 'sip', p: [r1(from.x), r1(from.y), r1(from.z)] }); FX.beam(from, G.core.pos, '#ff7a3c', 0.08, 0.3); }
    }
    this.cd -= dt;
    if (tg && tg.kind !== 'core' && this.state === 0 && this.cd <= 0 && this.stun <= 0 && off < 0.35 && tg.eye.distanceTo(this.pos) < 28 && World.los(this.center(), tg.eye)) { this.state = 1; this.chargeT = 1.15; Audio.charge(this.center(), 1.15); }
    if (this.state === 1) {
      this.chargeT -= dt;
      if (this.chargeT <= 0) { this.state = 0; this.cd = rand(3.2, 4.2); if (tg) this.fire('big', this.cannonGlow.getWorldPosition(new V3()), tg.eye, 15, 24); }
    }
  }
  // 裂隙蛛：成群冲锋，近身伏低后扑咬（扑跃途中可被 F 格挡击飞）
  thinkSkitter(dt) {
    const tg = this.target;
    if (this.state === 2) {
      this.vel.x *= Math.exp(-0.4 * dt); this.vel.z *= Math.exp(-0.4 * dt);
      if (!this.moveGround(dt)) return;
      if (this.vy === 0) { this.state = 3; this.stT = 0.55; this.vel.set(0, 0, 0); }
      return;
    }
    if (this.stun > 0) { this.vel.multiplyScalar(0.8); this.moveGround(dt); return; }
    if (!tg) { this.moveGround(dt); return; }
    const d = Math.hypot(tg.eye.x - this.pos.x, tg.eye.z - this.pos.z);
    this.cd -= dt;
    if (this.state === 0) {
      const [dx, dz] = this.steer(tg.eye, 1.2);
      const zig = Math.sin(this.t * 6 + this.id.length) * 0.5, sp = 7.2 * (this.elite === 0 ? 1.25 : 1);
      this.vel.x = damp(this.vel.x, (dx - dz * zig) * sp, 6, dt); this.vel.z = damp(this.vel.z, (dz + dx * zig) * sp, 6, dt);
      this.separate(dt, 1.3);
      if (!this.moveGround(dt)) return;
      this.faceTo(tg.eye, 10, dt);
      if (d < 7 && this.cd <= 0 && Math.abs(tg.eye.y - 1.6 - this.pos.y) < 3.5 && World.los(this.center(), tg.eye)) { this.state = 1; this.stT = 0.42; this.vel.set(0, 0, 0); }
    } else if (this.state === 1) {
      this.faceTo(tg.eye, 12, dt); this.stT -= dt; this.moveGround(dt);
      if (this.stT <= 0) {
        const to = _v1.set(tg.eye.x - this.pos.x, 0, tg.eye.z - this.pos.z), L = to.length() || 1;
        const sp = Math.min(15, L / 0.5);
        this.vel.set(to.x / L * sp, 0, to.z / L * sp); this.vy = 4 + Math.max(0, tg.eye.y - 1.6 - this.pos.y) * 2.2; this.state = 2;
      }
    } else if (this.state === 3) { this.stT -= dt; this.moveGround(dt); if (this.stT <= 0) { this.state = 0; this.cd = rand(1.2, 2); } }
  }
  // 棱晶塔：从天而降的固定炮台；塔身全是重甲，顶部晶体是弱点，爆炸无视装甲
  thinkSpire(dt) {
    if (this.dropping) {
      this.vy -= 40 * dt; this.pos.y += this.vy * dt;
      const gh = World.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.6);
      if (this.pos.y <= gh) {
        this.pos.y = gh; this.dropping = false; this.vy = 0;
        const m = { t: 'land', id: this.id, p: [r1(this.pos.x), r1(this.pos.y), r1(this.pos.z)] }; Net.send(m); Enemies.onLand(m);
      } else if (this.pos.y < -30) { this.hp = 0; Enemies.kill(this, null); }
      return;
    }
    const tg = this.target; this.cd -= dt;
    if (this.stun > 0) { this.state = 0; return; }
    if (this.state === 0 && tg && this.cd <= 0 && World.los(this.weakPoint(), tg.eye)) { this.state = 1; this.stT = 0.8; }
    else if (this.state === 1) { this.stT -= dt; if (this.stT <= 0) { this.state = 2; this.shots = 0; this.stT = 0; } }
    else if (this.state === 2) {
      this.stT -= dt;
      if (this.stT <= 0 && tg) {
        const from = this.weakPoint().add(_v1.set(0, 0.3, 0)), aim = tg.eye.clone().add(_v2.set(rand(-0.6, 0.6), rand(-0.3, 0.3), rand(-0.6, 0.6)));
        this.fire('orb', from, aim, 20, 8);
        this.shots++; this.stT = 0.2;
        if (this.shots >= 3) { this.state = 0; this.cd = rand(3, 4); }
      } else if (!tg) this.state = 0;
    }
  }
  // 重锤巨像：正面重甲、背部晶核；蓄力冲锋（侧闪躲开，撞墙会眩晕并暴露弱点），近身跃击产生地震波（跳起躲开）
  thinkJuggernaut(dt) {
    const tg = this.target, core = G.core.pos;
    this.chargeCd = (this.chargeCd ?? 3) - dt; this.slamCd = (this.slamCd ?? 2) - dt;
    const st = this.state;
    if (this.stun > 0 && st !== 3) { this.vel.multiplyScalar(0.85); this.moveGround(dt); return; }
    const goal = tg ? tg.eye : core, d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    if (st === 0) {
      const [dx, dz] = this.steer(goal, 2.4), sp = d > (tg && tg.kind === 'core' ? 6.5 : 2.5) ? 2.5 * (this.elite === 0 ? 1.3 : 1) : 0;
      this.vel.x = damp(this.vel.x, dx * sp, 3, dt); this.vel.z = damp(this.vel.z, dz * sp, 3, dt);
      this.separate(dt, 3);
      if (!this.moveGround(dt)) return;
      const off = this.faceTo(goal, 1.6, dt);
      if (tg && tg.kind === 'core' && d < 7.5) { this.siphonT = (this.siphonT || 0) - dt; if (this.siphonT <= 0) { this.siphonT = 0.5; Game.damageCore(10); FX.beam(this.center(), core, '#ff5a6a', 0.1, 0.3); } }
      if (tg && tg.kind !== 'core') {
        if (d < 5 && this.slamCd <= 0) { this.state = 4; this.stT = 0.75; this.vel.set(0, 0, 0); }
        else if (d > 7 && d < 26 && this.chargeCd <= 0 && off < 0.4 && World.los(this.center(), tg.eye)) { this.state = 1; this.stT = 0.95; this.vel.set(0, 0, 0); }
      }
    } else if (st === 1) {
      if (tg) this.faceTo(tg.eye, 2.6, dt);
      this.stT -= dt; this.moveGround(dt);
      if (this.stT <= 0) { this.state = 2; this.stT = 1.5; this.chargeDir = this.fwd(new V3()); }
    } else if (st === 2) {
      const cd = this.chargeDir; this.vel.set(cd.x * 17, 0, cd.z * 17);
      const px = this.pos.x + cd.x * 1.6, pz = this.pos.z + cd.z * 1.6;
      if (this.blockedAt(px, pz)) { this.state = 3; this.stT = 2.6; this.vel.set(0, 0, 0); return; }
      if (this.holeAt(px, pz)) { this.state = 5; this.stT = 0.9; this.vel.set(0, 0, 0); return; }
      this.moveGround(dt); this.stT -= dt;
      if (this.stT <= 0) { this.state = 5; this.stT = 0.9; this.vel.multiplyScalar(0.2); this.chargeCd = rand(5, 7); }
    } else if (st === 3) { this.stT -= dt; this.moveGround(dt); if (this.stT <= 0) { this.state = 0; this.chargeCd = rand(5, 7); } }
    else if (st === 4) {
      if (tg) this.faceTo(tg.eye, 3, dt);
      this.stT -= dt; this.moveGround(dt);
      if (this.stT <= 0) { const m = { t: 'slam', id: this.id, p: [r1(this.pos.x), r1(this.pos.y), r1(this.pos.z)] }; Net.send(m); Enemies.onSlam(m); this.state = 5; this.stT = 1.0; this.slamCd = rand(4.5, 6); }
    } else if (st === 5) { this.stT -= dt; this.vel.multiplyScalar(Math.exp(-4 * dt)); this.moveGround(dt); if (this.stT <= 0) this.state = 0; }
  }
  thinkWeaver(dt) {
    if (!this.home || (this.state === 0 && this.moveT <= 0)) { this.home = (this.hunt && this.target ? this.target.eye.clone().add(new V3(rand(-8, 8), 5, rand(-8, 8))) : pick(World.perches).clone()).add(new V3(rand(-3, 3), rand(-1, 2), rand(-3, 3))); this.moveT = 99; this.cd = Math.max(this.cd, 0.5); }
    const tg = this.target;
    const want = _v2.subVectors(this.home, this.pos); const L = want.length();
    this.vel.lerp(want.multiplyScalar(Math.min(L, 7) / Math.max(L, 0.01)), 1 - Math.exp(-2 * dt));
    this.pos.addScaledVector(this.vel, dt);
    if (this.stun > 0) { this.state = 0; return; }
    this.cd -= dt;
    if (this.state === 0 && this.cd <= 0 && L < 2 && tg && World.los(this.pos, tg.eye)) { this.state = 2; this.stT = 1.5; this.aim.copy(tg.eye); Audio.charge(this.pos, 1.7); }
    if (this.state === 0 && this.cd < -4) this.moveT = 0;
    if (this.state === 2) {
      this.stT -= dt;
      if (tg) this.aim.lerp(tg.eye, 1 - Math.exp(-3.2 * dt));
      if (this.stT <= 0) { this.state = 3; this.stT = 0.3; }
    } else if (this.state === 3) {
      this.stT -= dt;
      if (this.stT <= 0) {
        this.state = 0; this.cd = rand(3.5, 5); this.moveT = 0;
        const dir = this.aim.clone().sub(this.pos).normalize();
        const w = World.raycast(this.pos, dir, 120);
        const end = this.pos.clone().addScaledVector(dir, w ? w.t : 120);
        const msg = { t: 'beam', id: this.id, a: [r1(this.pos.x), r1(this.pos.y), r1(this.pos.z)], b: [r1(end.x), r1(end.y), r1(end.z)] };
        Net.send(msg); Enemies.onBeam(msg);
      }
    }
  }
  thinkBomber(dt) {
    if (this.state === 2) {
      this.vel.y -= 6 * dt; const prev = this.pos.clone(); this.pos.addScaledVector(this.vel, dt); this.fuse -= dt;
      const seg = this.pos.clone().sub(prev), L = seg.length();
      const hitW = L > 0 && World.raycast(prev, seg.divideScalar(L), L + 0.4);
      const hitE = [...G.enemies.values()].some(o => o !== this && !o.dead && o.center().distanceTo(this.pos) < 1.4);
      if (this.fuse <= 0 || hitW || hitE) Enemies.kill(this, this.boomSrc);
      return;
    }
    const tg = this.target; if (!tg) return;
    const to = _v2.subVectors(tg.eye, this.pos), d = to.length();
    if (this.state === 0) {
      const sp = 10 + Math.sin(this.t * 3) * 1.5;
      to.normalize().multiplyScalar(sp); to.y += Math.sin(this.t * 4 + this.id.length) * 1.5;
      this.vel.lerp(to, 1 - Math.exp(-2.6 * dt));
      this.separate(dt, 1.4);
      this.pos.addScaledVector(this.vel, dt);
      this.avoidWorld();
      if (d < 2.4) { this.state = 1; this.armT = 0.5; }
    } else if (this.state === 1) {
      this.vel.multiplyScalar(Math.exp(-6 * dt)); this.pos.addScaledVector(this.vel, dt);
      this.armT -= dt; if (this.armT <= 0) Enemies.kill(this, null);
    }
  }
  thinkPhantom(dt) {
    const tg = this.target;
    const gh = World.groundHeight(this.pos.x, this.pos.z, this.pos.y + 1, 0.4);
    if (gh > -50) this.pos.y = damp(this.pos.y, gh, 8, dt);
    if (this.stun > 0) { this.state = 0; return; }
    if (!tg || tg.kind === 'core') return;
    const d = Math.hypot(tg.eye.x - this.pos.x, tg.eye.z - this.pos.z);
    if (this.state === 0) {
      this.faceTo(tg.eye, 4, dt);
      this.blinkT -= dt;
      if (this.blinkT <= 0) {
        if (this.blinks >= 2 && d < 12 && World.los(this.center(), tg.eye)) { this.state = 1; this.stT = 0.7; const m = { t: 'pwarn', id: this.id }; Net.send(m); Audio.slashWarn(this.center()); return; }
        for (let k = 0; k < 8; k++) {
          const a = rand(0, TAU), r = rand(6, 10), x = tg.eye.x + Math.cos(a) * r, z = tg.eye.z + Math.sin(a) * r;
          const g2 = World.groundHeight(x, z, tg.eye.y + 2, 0.4);
          if (g2 < -50 || Math.abs(g2 - (tg.eye.y - 1.6)) > 4.5) continue;
          if (World.colliders.some(c => x > c.min.x - 0.6 && x < c.max.x + 0.6 && z > c.min.z - 0.6 && z < c.max.z + 0.6 && c.max.y > g2 + 0.3 && c.min.y < g2 + 2)) continue;
          const np = new V3(x, g2, z);
          const msg = { t: 'blink', id: this.id, a: [r1(this.pos.x), r1(this.pos.y), r1(this.pos.z)], b: [r1(np.x), r1(np.y), r1(np.z)] };
          Net.send(msg); Enemies.onBlink(msg);
          this.pos.copy(np); this.netPos.copy(np); this.blinks++;
          break;
        }
        this.blinkT = rand(1.0, 1.7);
      }
    } else if (this.state === 1) {
      this.faceTo(tg.eye, 10, dt);
      this.stT -= dt;
      if (this.stT <= 0) {
        const a = this.center(), dir = _v2.subVectors(tg.eye, a); dir.y *= 0.4; dir.normalize();
        const len = Math.min(d + 4, 16), w = World.raycast(a, dir, len);
        const b = a.clone().addScaledVector(dir, w ? Math.max(0, w.t - 0.6) : len);
        const msg = { t: 'slash', id: this.id, a: [r1(a.x), r1(a.y), r1(a.z)], b: [r1(b.x), r1(b.y), r1(b.z)] };
        Net.send(msg); Enemies.onSlash(msg);
        this.pos.set(b.x, b.y - 1.1, b.z); this.state = 3; this.stT = 1.3; this.blinks = 0;
      }
    } else if (this.state === 3) { this.stT -= dt; if (this.stT <= 0) { this.state = 0; this.blinkT = 0.8; } }
  }
  thinkAegis(dt) {
    const tg = this.target;
    if (tg) {
      const away = _v2.subVectors(this.pos, tg.eye); away.y = 0; if (away.lengthSq() < 0.01) away.set(1, 0, 0); away.normalize();
      const goal = tg.eye.clone().addScaledVector(away, this.hunt ? 7 : 20); goal.y = (this.hunt ? tg.eye.y + 3.5 : 8) + Math.sin(this.t * 0.7) * 1.5;
      const gr = Math.hypot(goal.x, goal.z); if (gr > 50) { goal.x *= 50 / gr; goal.z *= 50 / gr; }
      const want = goal.sub(this.pos); const L = want.length(); want.multiplyScalar(Math.min(L, 4) / Math.max(L, 0.01));
      this.vel.lerp(want, 1 - Math.exp(-1.5 * dt));
      this.faceTo(tg.eye, 2, dt);
    }
    this.separate(dt, 3); this.pos.addScaledVector(this.vel, dt); this.avoidWorld();
    this.shieldT -= dt;
    if (this.shieldT <= 0 && this.stun <= 0) {
      this.shieldT = 0.5;
      const list = [...G.enemies.values()].filter(o => o !== this && !o.dead && o.type !== 'aegis' && o.type !== 'boss' && o.pos.distanceTo(this.pos) < 16).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos)).slice(0, 3);
      for (const o of list) o.aegisUntil = G.time + 0.75;
    }
    this.cd -= dt;
    if (tg && this.cd <= 0 && World.los(this.pos, tg.eye)) { this.cd = rand(3, 4.2); this.fire('orb', this.crownGem.getWorldPosition(new V3()), tg.eye, 15, 9); }
  }
  thinkBoss(dt, targets) {
    this.orbitA = (this.orbitA || 0) + dt * 0.08;
    const goal = _v2.set(Math.cos(this.orbitA) * 16, 9 + Math.sin(this.t * 0.6) * 1.2, Math.sin(this.orbitA) * 16);
    this.pos.lerp(goal, 1 - Math.exp(-0.8 * dt));
    const players = targets.filter(t => t.kind !== 'core');
    const tg = this.target && this.target.kind !== 'core' ? this.target : players[0];
    if (tg) this.faceTo(tg.eye, 0.8, dt);
    const rage = this.cores.every(k => !k.alive);
    this.phaseT -= dt * (rage ? 1.4 : 1);
    this.exposed = this.phase === 'exposed';
    if (this.phase === 'barrage') {
      this.volT = (this.volT || 0) - dt;
      if (this.volT <= 0) {
        this.volT = rage ? 0.55 : 0.8;
        const n = 14, off = rand(0, TAU), c = this.center();
        for (let i = 0; i < n; i++) { const a = off + i / n * TAU; this.fire('boss', c.clone().add(new V3(Math.cos(a) * 3, -1, Math.sin(a) * 3)), c.clone().add(new V3(Math.cos(a) * 30, -7 + rand(-2, 2), Math.sin(a) * 30)), 13, 10); }
        for (const p of players) this.fire('boss', c, p.eye, 17, 12);
      }
      if (this.phaseT <= 0) { this.phase = 'exposed'; this.phaseT = 5.5; Net.send({ t: 'bph', ph: 'exposed' }); HUD.bossPhase('exposed'); }
    } else if (this.phase === 'exposed') {
      if (this.phaseT <= 0) { this.phase = 'shock'; this.phaseT = 3.2; this.shockN = 0; this.shockT = 0; }
    } else if (this.phase === 'shock') {
      this.shockT -= dt;
      if (this.shockT <= 0 && this.shockN < 2) {
        this.shockT = 1.4; this.shockN++;
        const msg = { t: 'shock', p: [r1(this.pos.x), 0, r1(this.pos.z)] }; Net.send(msg); Enemies.onShock(msg);
      }
      if (this.phaseT <= 0) {
        this.phase = 'summon'; this.phaseT = 1.5;
        for (let i = 0; i < (rage ? 3 : 2); i++) Waves.spawnOne('shard', this.center().add(new V3(rand(-3, 3), rand(-2, 2), rand(-3, 3))), true);
        for (let i = 0; i < (rage ? 3 : 2); i++) Waves.spawnOne('bomber', this.center().add(new V3(rand(-3, 3), rand(-2, 2), rand(-3, 3))), true);
      }
    } else if (this.phase === 'summon') {
      if (this.phaseT <= 0) { this.phase = 'barrage'; this.phaseT = 4; }
    }
  }
  destroy() {
    G.scene.remove(this.mesh); if (this.laser) G.scene.remove(this.laser);
    if (this.bubble) { G.scene.remove(this.bubble); G.scene.remove(this.tether); }
  }
}

const Enemies = {
  idN: 1, shocks: [],
  targets() {
    const list = [];
    const P = Player;
    if (P.alive && !P.downed) list.push({ kind: 'player', id: G.myId, eye: P.eyePos(new V3()), alive: () => P.alive && !P.downed });
    for (const r of G.remotes.values()) if (r.alive && !r.downed) list.push({ kind: 'player', id: r.id, eye: new V3(r.pos.x, r.pos.y + 1.5, r.pos.z), alive: () => r.alive && !r.downed && G.remotes.has(r.id) });
    for (const e of G.echoes) if (e.alive) list.push({ kind: 'echo', id: e.id, eye: e.eye(new V3()), alive: () => e.alive });
    if (G.mode === 'coop' && G.core.alive) list.push({ kind: 'core', id: 'core', eye: G.core.pos, alive: () => G.core.alive });
    return list;
  },
  update(dt) {
    if (G.isHost && G.state === 'playing') {
      const tg = this.targets();
      for (const e of G.enemies.values()) {
        if (e.dead) continue;
        if (e.target) { const fresh = tg.find(t => t.id === e.target.id); e.target = fresh || null; }
        e.think(dt * e.timeMul(), tg);
      }
    }
    for (const e of G.enemies.values()) e.updateVisual(dt * SlowField.factorAt(e.pos));
    if (G.state === "playing") this.victimChecks();
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i]; s.r += dt * 15;
      const P = Player, d = Math.hypot(P.pos.x - s.p.x, P.pos.z - s.p.z);
      if (!s.hit && P.canAct() && P.onGround && Math.abs(d - s.r) < 1.1 && P.pos.y < 4.5) { s.hit = true; P.takeDamage(28, s.p, 'shock'); P.vel.y = 6; }
      if (s.r > 48) this.shocks.splice(i, 1);
    }
  },
  // 本地玩家被近战类攻击的判定（各端自行判定自己，与光弹一致）
  victimChecks() {
    const P = Player; if (!P.canAct()) return;
    const pc = _v3.set(P.pos.x, P.pos.y + 0.9, P.pos.z);
    for (const e of G.enemies.values()) {
      if (e.dead) continue;
      if (e.type === "skitter" && e.state === 2 && e._bit !== e.leapN) {
        const d = _v1.set(e.pos.x, e.pos.y + 0.4, e.pos.z).distanceTo(pc);
        if (d < 1.25) {
          e._bit = e.leapN;
          if (P.deflectT > 0) { P.deflectT = 0; G.stats.deflects++; Toast("格挡 · 击飞"); Audio.deflect(true); Style.add("parry"); P.gainEnergy(10); FX.burst(e.center(), "#ffd27a", 20, 6, 0.15, 0.35); if (G.isHost) this.parried(e.id, G.myId); else Net.send({ t: "parry", id: e.id }); }
          else P.takeDamage(11, e.pos, "bite");
        }
      }
      if (e.type === "juggernaut" && e.state === 2 && e._bit !== e.leapN) {
        const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
        if (dx * dx + dz * dz < 2.1 * 2.1 && Math.abs(P.pos.y - e.pos.y) < 2) {
          e._bit = e.leapN;
          if (P.takeDamage(30, e.center(), "charge")) { const f = e.fwd(_v2); P.vel.x += f.x * 15; P.vel.z += f.z * 15; P.vel.y = 7; P.onGround = false; P.padT = 0.5; FX.shake(0.5); Audio.slam(e.center(), 0.5); }
        }
      }
    }
  },
  onSlam(m) {
    const p = new V3(m.p[0], m.p[1], m.p[2]);
    Audio.slam(p, 1); FX.ring(p.clone().setY(p.y + 0.2), "#d6c4ff", 8, 0.55, true); FX.ring(p.clone().setY(p.y + 0.2), "#ffffff", 5, 0.35, true);
    FX.burst(p, World.theme.dust, 40, 9, 0.6, 0.9, -1, 2, false); FX.burst(p, "#d6c4ff", 30, 8, 0.2, 0.4, 2);
    const P = Player, d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z), ed = P.eyePos(_v1).distanceTo(p);
    if (ed < 22) FX.shake(0.5 * (1 - ed / 22));
    if (P.canAct() && d < 7.5 && Math.abs(P.pos.y - p.y) < 1.4) {
      if (P.onGround) { P.takeDamage(24, p, "slam"); P.vel.y = 7; P.onGround = false; }
      else { Toast("跃过冲击波"); Style.add("dodge"); }
    }
  },
  onLand(m) {
    const p = new V3(m.p[0], m.p[1], m.p[2]), e = G.enemies.get(m.id);
    if (e && !G.isHost) { e.dropping = false; e.netPos.copy(p); e.pos.copy(p); }
    FX.ring(p.clone().setY(p.y + 0.15), "#ffb36b", 5, 0.5, true); FX.burst(p, World.theme.dust, 40, 7, 0.6, 1, -1, 2, false); FX.burst(p, "#ffd27a", 30, 6, 0.2, 0.4);
    Audio.slam(p, 0.8);
    const P = Player, ed = P.eyePos(_v1).distanceTo(p); if (ed < 25) FX.shake(0.35 * (1 - ed / 25));
    if (P.canAct() && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 2.4 && Math.abs(P.pos.y - p.y) < 2) P.takeDamage(30, p, "crush");
  },
  spawn(type, pos, id, hpMul, elite = -1) {
    const e = new Enemy(type, id || ('e' + this.idN++), pos, hpMul, elite);
    G.enemies.set(e.id, e);
    if (HINTS[type]) Hints.show(type);
    if (type === 'phantom') FX.burst(pos.clone().setY(pos.y + 1), '#c9a6ff', 20, 4, 0.2, 0.5);
    else FX.ring(pos.clone(), type === 'boss' ? '#c27bff' : elite >= 0 ? ELITES[elite].col : '#7ff3ff', type === 'boss' ? 9 : 2.5, 0.8, false);
    return e;
  },
  damage(e, amount, info) {
    if (e.dead) return false;
    e.flash(info.part === 'weak' ? 1 : 0.6); e.react(info.dir, amount);
    if (e.type === 'phantom') e.revealT = 2;
    if (info.src === 'p:' + G.myId && info.rk !== 'od') { Player.gainEnergy(amount * 0.05); Overdrive.mark(e, amount); }
    if (G.isHost) return this.apply(e, amount, info);
    const eff = amount * (e.shielded ? 0.3 : 1);
    const pred = e.hpEst - eff <= 0; e.hpEst -= eff; e.lastEst = G.time;
    Net.send({ t: 'hit', id: e.id, a: Math.round(amount * 10) / 10, pt: info.part, s: info.src, sub: info.sub ?? this.subOf(e, info), kb: info.kb ? [r1(info.kb.x), r1(info.kb.y), r1(info.kb.z)] : null, rr: Player.mods.resoRange, rc: Player.mods.resoChain, bx: Player.mods.burst ? 1 : 0, df: info.defl ? 1 : 0, pf: info.perfect ? 1 : 0, rk: info.rk, rw: Player.mods.resoWin, gr: info.gren ? 1 : 0, st: info.stun || 0, ex: info.expl ? 1 : 0 });
    return pred;
  },
  subOf(e, info) {
    if (e.type !== 'boss' || !info.point) return -1;
    let bi = -1, bd = 1.7;
    e.cores.forEach((k, i) => { if (k.alive) { const d = k.pos.distanceTo(info.point); if (d < bd) { bd = d; bi = i; } } });
    return bi;
  },
  apply(e, amount, info, chainDepth = 0) {
    if (e.dead) return false;
    e.barT = G.time; if (e.type === 'phantom') e.revealT = 2;
    const key = info.rk || info.src, win = (info.rw || 1.5) * (Mutator.is('mirror') ? 2 : 1);
    if (key && key !== 'od' && e.lastSrc && e.lastSrc !== key && G.time - e.lastHitT < win && chainDepth === 0) {
      amount *= 2;
      const rr = (info.rr || 6) + (Mutator.is('mirror') ? 3 : 0), rc = info.rc || 1;
      const others = [...G.enemies.values()].filter(o => o !== e && !o.dead && o.pos.distanceTo(e.pos) < rr).slice(0, 3 * rc);
      const cpos = e.center();
      Net.send({ t: 'reso', p: [r1(cpos.x), r1(cpos.y), r1(cpos.z)], a: info.src, b: e.lastSrc, to: others.map(o => o.id) });
      this.onReso(cpos, info.src, e.lastSrc, others.map(o => o.id));
      for (const o of others) this.apply(o, amount * 0.45, { part: 'body', src: null }, 1);
    }
    if (key && key !== "od") { e.lastSrc = key; e.lastHitT = G.time; }
    if (info.src && info.src.startsWith("p:")) e.lastPlayer = info.src;
    if (info.gren) {
      if (e.type === 'warden' || e.type === 'aegis') e.stun = Math.max(e.stun, 3);
      if (e.type === 'aegis') for (const o of G.enemies.values()) o.aegisUntil = 0;
      if (e.type === 'phantom') e.revealT = 4;
      e.aegisUntil = 0;
    }
    if (e.type === 'boss') {
      const sub = info.sub ?? this.subOf(e, info);
      if (sub >= 0 && e.cores[sub].alive) {
        if (!e.exposed) return false;
        const k = e.cores[sub]; k.hp -= amount;
        if (k.hp <= 0) { k.alive = false; const msg = { t: 'bcore', i: sub }; Net.send(msg); this.onBossCore(msg); }
        return false;
      }
      if (e.cores.some(k => k.alive)) return false;
    } else if (info.part === 'shield') return false;
    if (e.aegisUntil > G.time) amount *= 0.3;
    e.hp -= amount; e.hpEst = e.hp;
    if (info.kb) {
      const kb = new V3(info.kb.x ?? info.kb[0], info.kb.y ?? info.kb[1], info.kb.z ?? info.kb[2]);
      if (e.type === "shard" || e.type === "bomber" || e.type === "aegis") e.vel.add(kb.multiplyScalar(e.type === "aegis" ? 0.5 : 1.5));
      else if (e.walker) { const k = { warden: 0.45, skitter: 1.1, juggernaut: 0.15 }[e.type]; e.pv.addScaledVector(kb, k); if (kb.y > 4 && e.type !== "juggernaut") e.vy = Math.max(e.vy, kb.y * k * 0.6); }
    }
    if (info.stun && e.type !== "boss") e.stun = Math.max(e.stun, info.stun);
    if (e.type === 'weaver' && info.part === 'weak' && info.perfect) e.stun = Math.max(e.stun, 0.6);
    if (info.defl && e.type === 'warden') e.stun = Math.max(e.stun, 2.5);
    if (e.hp <= 0) { this.kill(e, info.src, info.bx); return true; }
    return false;
  },
  kill(e, src, bx, abyss) {
    if (e.dead) return;
    const c = e.center();
    const msg = { t: "kill", id: e.id, s: src, p: [r1(c.x), r1(c.y), r1(c.z)], ab: abyss ? 1 : 0 };
    Net.send(msg); this.onKill(msg);
    if (!G.isHost) return;
    if (e.type === 'bomber') { const bm = { t: 'boom', p: [r1(c.x), r1(c.y), r1(c.z)], s: src || e.boomSrc || null, big: e.state === 2 ? 1 : 0 }; Net.send(bm); this.onBoom(bm); }
    if (bx) { for (const o of [...G.enemies.values()]) if (!o.dead && o.pos.distanceTo(c) < 5.5) this.apply(o, 45, { part: 'body', src: null }, 1); FX.ring(c, '#ffd27a', 5.5, 0.5, false); FX.burst(c, '#ffd27a', 40, 9, 0.25, 0.5); }
    if (e.elite >= 0) { const gh = World.groundHeight(c.x, c.z, c.y + 1); if (gh > -50) Pickups.hostSpawn(pick(['heal', 'heal', 'energy', 'over']), new V3(c.x, gh, c.z)); }
    if (e.elite === 2) for (let i = 0; i < 2; i++) Waves.spawnOne('shard', c.clone().add(new V3(rand(-1, 1), 1, rand(-1, 1))), true);
  },
  onKill(m) {
    const e = G.enemies.get(m.id); if (!e || e.dead) return;
    G.lastKillT = G.time;
    e.dead = true;
    const c = new V3(m.p[0], m.p[1], m.p[2]);
    const cols = { shard: ['#cdeeff', '#a8d8ff', '#7ff3ff', '#ffffff'], warden: ['#e9ddff', '#d6c4ff', '#ffb347', '#7fdcff'], weaver: ['#e7b25a', '#ff8fa3', '#fff0f3', '#e4c8ff'], boss: ['#e6d6ff', '#c27bff', '#ffd27a', '#ffffff'],
      bomber: ['#4a2f3a', '#ff9f6e', '#ffd27a', '#ff5a2a'], phantom: ['#cbb6ff', '#f0e8ff', '#ff4f8b', '#7a4cff'], aegis: ["#bff8ff", "#9ff4ff", "#7ff3ff", "#e7b25a"], skitter: ["#cfeeb0", "#9fd86a", "#d6ff7a", "#ffffff"], spire: ["#5a4a5e", "#e7b25a", "#ffd27a", "#ffb36b"], juggernaut: ["#4c4a66", "#d9ccff", "#ffb347", "#bfa6ff"] }[e.type];
    const big = e.type === "boss" ? 4 : e.type === "juggernaut" ? 2.4 : e.type === "warden" || e.type === "aegis" || e.type === "spire" ? 1.6 : e.type === "skitter" ? 0.7 : 1;
    FX.shatter(c, cols, Math.round(26 * big), 7 * Math.sqrt(big), Math.sqrt(big));
    FX.burst(c, cols[2], Math.round(40 * big), 8 * big, 0.25, 0.6, 2, 2.5);
    FX.ring(c, cols[2], 3 * big, 0.45, false);
    FX.light(c, cols[2], 80 * big, 0.25);
    if (e.type !== 'bomber') Audio.shatter(c, big > 1 ? 1.5 : 1);
    if (e.type === 'boss') { FX.shake(0.8); FX.flash(0.8, '#ffe6ff'); FX.zoom(1.4); for (let i = 0; i < 6; i++) setTimeout(() => { FX.burst(c.clone().add(new V3(rand(-4, 4), rand(-4, 4), rand(-4, 4))), '#ffd27a', 60, 12, 0.35, 0.8); Audio.shatter(c, 1.5); }, i * 160); }
    const owner = m.s ? m.s.slice(2) : null;
    if (owner === G.myId) {
      const P = Player;
      G.stats.kills++; P.gainEnergy(6); Score.kill(e); if (P.mods.vamp) P.hp = Math.min(P.maxHp, P.hp + P.mods.vamp); if (P.mods.frenzy) P.frenzyT = 3;
      P.multi = G.time - P.lastKillT < 1.6 ? P.multi + 1 : 1; P.lastKillT = G.time;
      HUD.hitmarker('kill'); Audio.killConfirm(P.multi);
      if (!G.online) G.hitstop = e.type === 'boss' ? 0.4 : 0.06;
      FX.aberr = Math.max(FX.aberr, 0.8); FX.zoom(0.22 + (P.multi > 1 ? 0.2 : 0));
      Style.add(Overdrive.active ? 'odKill' : 'kill');
      if (!P.onGround) Style.add('airKill');
      if (P.sliding) Style.add('slideKill');
      if (m.ab) { Toast("坠入深渊"); Style.add("abyss"); }
      if (P.multi >= 2) { Style.add("multi", P.multi - 1); Toast(['', '', '双杀', '三连杀', '四连杀', '五连杀'][Math.min(P.multi, 5)]); }
      HUD.feed(`✦ 击碎 <b>${e.elite >= 0 ? '精英' + ELITES[e.elite].name + '·' : ''}${ENAME[e.type]}</b>`);
    }
    setTimeout(() => { e.destroy(); G.enemies.delete(e.id); }, 30);
  },
  onBoom(m) {
    const c = new V3(m.p[0], m.p[1], m.p[2]), R = m.big ? 5.5 : 4.6;
    FX.burst(c, '#ff7a3c', 80, 14, 0.4, 0.7, 2); FX.burst(c, '#ffd27a', 40, 8, 0.3, 0.5); FX.burst(c, '#6a5060', 20, 3, 0.8, 1.6, -1, 1.2, false);
    FX.ring(c, '#ffb36b', R, 0.4, false); FX.ring(c.clone(), '#ff7a3c', R + 1, 0.5, true); FX.light(c, '#ff7a3c', 200, 0.3);
    Audio.boom(c, m.big ? 1.2 : 1);
    const P = Player, d = P.eyePos(new V3()).distanceTo(c);
    if (d < 18) FX.shake(0.5 * (1 - d / 18));
    if (P.canAct() && d < R && !(m.big && m.s === 'p:' + G.myId)) P.takeDamage(Math.round(32 * (1 - d / R * 0.5)), c, 'boom');
    for (const ec of G.echoes) if (ec.local && ec.alive && ec.pos.distanceTo(c) < R) ec.hit();
    if (G.isHost) for (const o of [...G.enemies.values()]) {
      if (o.dead || o.center().distanceTo(c) > R + 0.5) continue;
      if (o.type === 'bomber') setTimeout(() => this.kill(o, m.s), 120);
      else this.apply(o, m.big ? 95 : 70, { part: 'body', src: m.s || null }, 1);
    }
  },
  tryBat() {
    const P = Player, eye = P.eyePos(new V3()), aim = P.aimDir(new V3());
    for (const e of G.enemies.values()) {
      if (e.dead || e.type !== 'bomber' || e.state === 2) continue;
      const v = e.center().sub(eye), d = v.length();
      if (d < 3.8 && v.normalize().dot(aim) > 0.2) this.bat(e, aim.clone());
    }
  },
  bat(e, dir, by = G.myId) {
    if (by === G.myId) { Toast('击飞'); Style.add('bat'); Audio.deflect(false); FX.burst(e.center(), '#ffd27a', 24, 7, 0.16, 0.35); FX.ring(e.center(), '#ffd27a', 1.5, 0.3, false); }
    if (!G.isHost) { Net.send({ t: 'bat', id: e.id, d: [r1(dir.x), r1(dir.y), r1(dir.z)] }); return; }
    e.state = 2; e.vel.copy(dir).multiplyScalar(25).add(new V3(0, 2, 0)); e.fuse = 0.7; e.boomSrc = 'p:' + by;
  },
  onReso(p, a, b, toIds) {
    const c = p.isVector3 ? p : new V3(p[0], p[1], p[2]);
    FX.ring(c, '#7ff3ff', 7, 0.6, false); FX.ring(c, '#ffffff', 3, 0.3, false);
    FX.burst(c, '#7ff3ff', 60, 10, 0.25, 0.6);
    for (const id of toIds || []) { const o = G.enemies.get(id); if (o) FX.beam(c, o.center(), '#7ff3ff', 0.05, 0.3); }
    Audio.reso(c); FX.number(c, '共鸣', 'rs');
    const mine = [a, b].some(s => s && s.split(':')[1] === G.myId);
    if (mine) { G.stats.resos++; Player.gainEnergy(8); Score.add(50); Hints.done('reso'); Toast('共鸣 ×2'); Style.add('reso'); FX.zoom(0.25); }
    G.combo++; G.comboT = 4;
  },
  onBeam(m) {
    const a = new V3(m.a[0], m.a[1], m.a[2]), b = new V3(m.b[0], m.b[1], m.b[2]);
    const e = G.enemies.get(m.id); if (e) e.state = 0;
    FX.beam(a, b, '#ff3355', 0.12, 0.35); FX.beam(a, b, '#ffffff', 0.04, 0.2);
    FX.spark(b, a.clone().sub(b).normalize(), '#ff3355', 14, 9);
    Audio.beam(a);
    const P = Player;
    if (P.canAct() && G.state === 'playing') {
      const f = new V3(P.pos.x, P.pos.y + 0.3, P.pos.z), h = new V3(P.pos.x, P.pos.y + P.height - 0.1, P.pos.z);
      if (segSegDist2(a, b, f, h) < 0.55 * 0.55) {
        if (P.deflectT > 0) {
          P.deflectT = 0; G.stats.deflects++;
          const perfect = G.time - P.deflectAt <= 0.15;
          FX.beam(P.eyePos(new V3()), a, '#ffd27a', 0.14, 0.4); Audio.deflect(true); Toast(perfect ? '完美偏转 · 激光反射' : '激光反射');
          P.gainEnergy(25); Style.add('pdeflect'); FX.flash(0.3, '#ffd27a');
          if (G.isHost) this.beamDeflected(m.id, G.myId); else Net.send({ t: 'bdef', id: m.id });
          if (perfect && !G.online) G.slowmo = 0.32;
        } else P.takeDamage(32, a, 'beam');
      }
    }
    for (const ec of G.echoes) if (ec.local && ec.alive && distPointSeg2(_v1.set(ec.pos.x, ec.pos.y + 1, ec.pos.z), a, b) < 0.5) ec.hit();
  },
  beamDeflected(id, by) {
    const e = G.enemies.get(id); if (!e || e.dead) return;
    e.stun = 2.2; this.apply(e, 160, { part: 'weak', src: 'p:' + by });
  },
  onBlink(m) {
    const a = new V3(m.a[0], m.a[1] + 1, m.a[2]), b = new V3(m.b[0], m.b[1] + 1, m.b[2]);
    FX.burst(a, '#c9a6ff', 16, 3, 0.2, 0.4); FX.burst(b, '#c9a6ff', 12, 2, 0.15, 0.35);
    Audio.blink(b);
    const e = G.enemies.get(m.id); if (e && !G.isHost) { e.netPos.set(m.b[0], m.b[1], m.b[2]); e.pos.copy(e.netPos); }
  },
  onPWarn(m) { const e = G.enemies.get(m.id); if (e) { e.state = 1; Audio.slashWarn(e.center()); } },
  onSlash(m) {
    const a = new V3(m.a[0], m.a[1], m.a[2]), b = new V3(m.b[0], m.b[1], m.b[2]);
    FX.beam(a, b, '#ff4f8b', 0.18, 0.3); FX.beam(a, b, '#ffffff', 0.05, 0.2);
    for (let i = 0; i < 20; i++) FX.glow.emit(_v1.lerpVectors(a, b, Math.random()), _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), new THREE.Color('#ff8fc0'), 0.4, 0.15, 0.02);
    Audio.slash(b);
    const e = G.enemies.get(m.id); if (e && !G.isHost) { e.netPos.set(b.x, b.y - 1.1, b.z); e.pos.copy(e.netPos); e.state = 3; }
    const P = Player;
    if (P.canAct() && G.state === 'playing') {
      const f = new V3(P.pos.x, P.pos.y + 0.3, P.pos.z), h = new V3(P.pos.x, P.pos.y + P.height - 0.1, P.pos.z);
      if (segSegDist2(a, b, f, h) < 0.8 * 0.8) {
        if (P.deflectT > 0) {
          P.deflectT = 0; G.stats.deflects++;
          Toast('格挡反击'); Audio.deflect(true); FX.flash(0.4, '#ff8fc0'); FX.zoom(0.5); FX.shake(0.3); Style.add('parry'); P.gainEnergy(30);
          if (!G.online) G.slowmo = 0.35;
          if (G.isHost) this.parried(m.id, G.myId); else Net.send({ t: 'parry', id: m.id });
        } else { P.takeDamage(26, a, 'slash'); P.vel.addScaledVector(b.clone().sub(a).normalize(), 6); }
      }
    }
    for (const ec of G.echoes) if (ec.local && ec.alive && distPointSeg2(_v1.set(ec.pos.x, ec.pos.y + 1, ec.pos.z), a, b) < 0.8) ec.hit();
  },
  parried(id, by) {
    const e = G.enemies.get(id); if (!e || e.dead) return;
    e.stun = 2.5; e.revealT = 3; this.apply(e, 70, { part: 'weak', src: 'p:' + by });
  },
  onShock(m) {
    const p = new V3(m.p[0], 0, m.p[2]);
    this.shocks.push({ p, r: 0, hit: false });
    Audio.shock(p); FX.shake(0.4);
    const ringFx = () => { FX.ring(p.clone().setY(0.3), '#c27bff', 46, 46 / 15, true); };
    ringFx(); setTimeout(ringFx, 60);
  },
  onBossCore(m) {
    for (const e of G.enemies.values()) if (e.type === 'boss') {
      const k = e.cores[m.i]; if (!k.alive && !G.isHost) continue; k.alive = false;
      FX.shatter(k.pos, ['#ffe6b0', '#ffb347', '#ffffff'], 30, 8, 1.4); FX.burst(k.pos, '#ffd27a', 60, 10, 0.3, 0.6); Audio.shatter(k.pos, 1.5); FX.light(k.pos, '#ffd27a', 120, 0.3);
      FX.flash(0.45, '#ffd27a'); FX.zoom(0.8); FX.shake(0.4); Audio.duck(0.3, 1);
      const all = e.cores.every(c => !c.alive);
      HUD.banner(all ? '晶核全灭' : '晶核破碎', all ? '巨像本体已暴露 · 全力输出' : `剩余 ${e.cores.filter(c => c.alive).length} 枚`, 'CORE SHATTERED');
    }
  },
  clearAll() { for (const e of G.enemies.values()) e.destroy(); G.enemies.clear(); this.shocks.length = 0; },
  snapshot() {
    const l = [];
    for (const e of G.enemies.values()) {
      if (e.dead) continue;
      const fl = (e.stun > 0 ? 1 : 0) | (e.aegisUntil > G.time ? 2 : 0) | (e.revealT > 0 ? 4 : 0);
      const row = [e.id, ETYPES.indexOf(e.type), r1(e.pos.x), r1(e.pos.y), r1(e.pos.z), r1(e.yaw), Math.round(e.hp / e.maxHp * 1000) / 1000, e.state, fl, e.elite];
      if (e.type === 'weaver') row.push(r1(e.aim.x), r1(e.aim.y), r1(e.aim.z));
      if (e.type === 'boss') row.push(e.exposed ? 1 : 0, ...e.cores.map(k => k.alive ? 1 : 0));
      l.push(row);
    }
    return l;
  },
  applySnapshot(l, hpMul) {
    const seen = new Set();
    for (const row of l) {
      const [id, ti, x, y, z, yaw, hpf, st, fl, el] = row;
      seen.add(id);
      let e = G.enemies.get(id);
      if (!e) { e = this.spawn(ETYPES[ti], new V3(x, y, z), id, hpMul, el); e.yaw = e.netYaw = yaw; }
      if (e.dead) continue;
      e.netPos.set(x, y, z); e.netYaw = yaw; e.state = st; e.stun = fl & 1 ? 1 : 0; e.shielded = !!(fl & 2); e.visFlag = !!(fl & 4);
      const nhp = hpf * e.maxHp; if (nhp < e.hp - 0.5) e.barT = G.time; e.hp = nhp;
      if (e.hpEst > e.hp || G.time - (e.lastEst || 0) > 0.5) e.hpEst = e.hp;
      if (e.type === 'weaver' && row.length > 10) e.aim.set(row[10], row[11], row[12]);
      if (e.type === 'boss') { e.exposed = !!row[10]; e.cores.forEach((k, i) => k.alive = !!row[11 + i]); }
      e.missing = 0;
    }
    for (const e of G.enemies.values()) if (!seen.has(e.id) && !e.dead) { e.missing = (e.missing || 0) + 1; if (e.missing > 8) { e.destroy(); G.enemies.delete(e.id); } }
  }
};

// ================= 波次（主机） =================
// 战役 10 波：每一波引入一个新威胁，教会玩家一种打法
const WAVES = [
  { shard: 5 },
  { shard: 6, bomber: 3, skitter: 4 },
  { shard: 6, warden: 2, weaver: 1, bomber: 2 },
  { shard: 6, warden: 2, spire: 1, phantom: 1, skitter: 5 },
  { shard: 7, warden: 2, weaver: 2, juggernaut: 1, bomber: 3 },
  { shard: 8, warden: 2, aegis: 1, phantom: 2, skitter: 6, spire: 1 },
  { shard: 8, warden: 3, weaver: 2, aegis: 1, bomber: 4, juggernaut: 1 },
  { shard: 9, warden: 3, weaver: 2, aegis: 2, phantom: 2, spire: 2, skitter: 6 },
  { shard: 10, warden: 3, juggernaut: 2, aegis: 2, phantom: 3, bomber: 4, weaver: 2 },
  { boss: 1, shard: 5, bomber: 3, weaver: 1, aegis: 1, skitter: 4 }
];
const WAVE_TIPS = {
  1: '碎片蜂来袭 · 用节律点射', 2: '裂隙蛛成群扑来 · 扑跃时按 F 格挡，或用弧链 / 疾风扫射', 3: '棱镜卫士 · 绕后打晶体，或用棱镜雷 / 爆炸破盾',
  4: '棱晶塔从天而降 · 塔身重甲，打顶部晶体或用爆炸', 5: '重锤巨像 · 侧闪躲冲锋，让它撞墙后打背部晶核',
  6: '护盾祭司 · 优先击破，它让周围敌人减伤 70%', 10: '最终波 · 棱镜巨像'
};
const UNLOCK = { shard: 1, bomber: 2, skitter: 2, warden: 3, weaver: 3, spire: 4, phantom: 4, juggernaut: 5, aegis: 6 };
const COST = { shard: 1, bomber: 1, skitter: 0.6, warden: 3, weaver: 2.5, spire: 3.5, phantom: 2.5, juggernaut: 7, aegis: 4 };
const Waves = {
  queue: [], spawnT: 0, usedMut: [],
  playerCount() { return 1 + [...G.remotes.values()].length; },
  endlessHp() { return G.endless ? 1 + 0.08 * Math.max(0, G.wave - 1) + 0.004 * Math.max(0, G.wave - 10) ** 2 : 1; },
  dmgScale() { return G.endless ? Math.min(2.2, 1 + 0.035 * Math.max(0, G.wave - 1)) : 1; },
  hpMul() { return (1 + 0.45 * (this.playerCount() - 1)) * DIFFS[G.diff].hp * this.endlessHp(); },
  total() { return G.endless ? Infinity : WAVES.length; },
  isFinal(n) { return !G.endless && n >= WAVES.length; },
  // 无尽模式：按预算随机组合，每 10 波一次巨像
  endlessDef(n) {
    if (n % 10 === 0) return { boss: 1, shard: 4 + n / 5, bomber: 3, skitter: 4, aegis: 1 + Math.floor(n / 20), juggernaut: Math.floor(n / 20) };
    const def = {}, pool = Object.keys(UNLOCK).filter(k => UNLOCK[k] <= n);
    let budget = 7 + n * 2.6;
    def.shard = 3 + Math.floor(n / 3); budget -= def.shard;
    while (budget > 0.5) { const k = pick(pool); def[k] = (def[k] || 0) + (k === 'skitter' ? 3 : 1); budget -= COST[k] * (k === 'skitter' ? 3 : 1); }
    if (def.juggernaut > 1 + Math.floor(n / 8)) def.juggernaut = 1 + Math.floor(n / 8);
    if (def.aegis > 1 + Math.floor(n / 10)) def.aegis = 1 + Math.floor(n / 10);
    return def;
  },
  start(n) {
    const def = G.endless ? this.endlessDef(n) : WAVES[n - 1], pc = this.playerCount(), q = [];
    for (const k of ['aegis', 'juggernaut', 'spire', 'warden', 'weaver', 'phantom', 'bomber', 'skitter', 'shard']) { const c = def[k] ? Math.round(def[k] * (1 + 0.35 * (pc - 1))) : 0; for (let i = 0; i < c; i++) q.push(k); }
    for (let i = q.length - 1; i > 0; i--) { const j = randi(0, i); [q[i], q[j]] = [q[j], q[i]]; }
    if (def.boss) q.unshift('boss');
    this.queue = q; this.spawnT = 1;
  },
  pickMutator(n) {
    if (G.endless) { if (n < 4 || n % 10 === 0) return null; return pick(MUTATORS).id; }
    if (n < 3 || n > 9) return null;
    const pool = MUTATORS.filter(m => !this.usedMut.includes(m.id));
    const m = pick(pool.length ? pool : MUTATORS); this.usedMut.push(m.id); return m.id;
  },
  groundPos(minR = 0) {
    let pos;
    for (let k = 0; k < 30; k++) {
      pos = pick(World.groundSpawns).clone().add(new V3(rand(-3, 3), 0, rand(-3, 3)));
      if (Math.hypot(pos.x, pos.z) < minR) continue;
      const gh = World.groundHeight(pos.x, pos.z, 1, 0.5); if (gh < -5) continue; pos.y = gh;
      if (!World.colliders.some(c => pos.x > c.min.x - 1.5 && pos.x < c.max.x + 1.5 && pos.z > c.min.z - 1.5 && pos.z < c.max.z + 1.5 && c.max.y > gh + 0.3)) break;
    }
    return pos;
  },
  spawnOne(type, at, noElite) {
    let pos;
    if (at) pos = at;
    else if (type === 'shard' || type === 'bomber') pos = pick(World.enemySpawns).clone().add(new V3(rand(-4, 4), rand(-3, 0), rand(-4, 4)));
    else if (type === 'warden' || type === 'phantom' || type === 'skitter' || type === 'juggernaut') pos = this.groundPos();
    else if (type === 'spire') {
      for (let k = 0; k < 40; k++) { const a = rand(0, TAU), r = rand(18, 40); pos = new V3(Math.cos(a) * r, 0, Math.sin(a) * r); const gh = World.groundHeight(pos.x, pos.z, 6, 1.2); if (gh < -5 || World.hazards.some(h => Math.hypot(h.x - pos.x, h.z - pos.z) < h.r + 2)) continue; if (World.colliders.some(c => pos.x > c.min.x - 1.6 && pos.x < c.max.x + 1.6 && pos.z > c.min.z - 1.6 && pos.z < c.max.z + 1.6 && c.max.y > gh + 0.3)) continue; pos.y = gh + 26; break; }
    }
    else if (type === 'weaver') pos = pick(World.perches).clone().add(new V3(rand(-2, 2), 0, rand(-2, 2)));
    else if (type === 'aegis') { const a = rand(0, TAU); pos = new V3(Math.cos(a) * 50, -8, Math.sin(a) * 50); }
    else pos = new V3(0, 30, -30);
    const eChance = G.endless ? 0.08 + 0.02 * G.wave : 0.1 + 0.03 * (G.wave - 3);
    const elite = !noElite && type !== 'boss' && G.wave >= 3 && Math.random() < Math.min(0.45, eChance) ? randi(0, 3) : -1;
    const e = Enemies.spawn(type, pos, null, this.hpMul(), elite);
    e.avoidBias = rand(-0.3, 0.3);
    if (type === 'spire') { e.dropping = true; e.vy = -6; }
    if (type === 'skitter' && !at && Math.random() < 0.7) for (let i = 0; i < 2 && this.queue[0] === 'skitter'; i++) { this.queue.shift(); const o = Enemies.spawn('skitter', pos.clone().add(new V3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), null, this.hpMul(), -1); o.avoidBias = rand(-0.4, 0.4); }
    if (type === 'juggernaut' && !this.seenJug) { this.seenJug = true; HUD.banner('重锤巨像', '侧闪躲开冲锋 · 撞墙后打背部晶核 · 地震波时跳起', 'HEAVY'); }
    if (type === 'boss') { e.spawnT = 0; HUD.banner('棱镜巨像', '击碎晶核 · 冲击波来袭时跳跃', 'FINAL GUARDIAN'); Audio.setSection('boss'); Net.send({ t: 'sec', s: 'boss' }); }
    return e;
  },
  update(dt) {
    if (!this.queue.length) return;
    this.spawnT -= dt;
    const alive = [...G.enemies.values()].filter(e => !e.dead).length;
    if (this.spawnT <= 0 && alive < (G.endless ? 20 : 16)) {
      const type = this.queue.shift();
      this.spawnOne(type);
      if ((type === 'shard' || type === 'bomber') && this.queue[0] === type && Math.random() < 0.6) this.spawnOne(this.queue.shift());
      this.spawnT = type === 'boss' ? 4 : rand(0.9, 1.8) * (G.endless ? Math.max(0.55, 1 - G.wave * 0.02) : 1);
    }
  },
  remaining() { return this.queue.length + [...G.enemies.values()].filter(e => !e.dead).length; }
};
