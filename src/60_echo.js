// ================= 角色模型（远程玩家） =================
const GhostMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#7ff3ff') }, uAlpha: { value: 1 }, uFlash: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime, uAlpha, uFlash; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){ float f = pow(1. - abs(dot(normalize(vN), vV)), 2.2);
      float scan = .75 + .25 * sin(vW.y * 42. - uTime * 9.);
      float a = clamp((f * 1.8 + .38) * scan, 0., 1.) * uAlpha;
      gl_FragColor = vec4(mix(uColor, vec3(1.), uFlash) * (1.6 + f * 1.5 + uFlash * 2.), a); }`
});

function makeAvatar(opts = {}) {
  const ghost = !!opts.ghost;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const gm = ghost ? GhostMat() : null;
  const accent = new THREE.Color(opts.color || '#7ff3ff');
  const shell = ghost ? gm : new THREE.MeshStandardMaterial({ color: '#f1ece6', roughness: 0.4, metalness: 0.05 });
  const dark = ghost ? gm : new THREE.MeshStandardMaterial({ color: '#384056', roughness: 0.5, metalness: 0.5 });
  const glow = ghost ? gm : new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 2.2 });
  const RB = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r);
  const mk = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !ghost; parent.add(m); return m; };
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.12, 0.92, 0); body.add(leg);
    mk(RB(0.17, 0.5, 0.2), dark, leg, 0, -0.24, 0);
    mk(RB(0.16, 0.46, 0.19), shell, leg, 0, -0.66, -0.01);
    mk(RB(0.18, 0.08, 0.28), dark, leg, 0, -0.88, -0.04);
    legs.push(leg);
  }
  mk(RB(0.4, 0.2, 0.24), dark, body, 0, 0.98, 0);
  const torso = new THREE.Group(); torso.position.y = 1.1; body.add(torso);
  mk(RB(0.48, 0.5, 0.28, 0.06), shell, torso, 0, 0.22, 0);
  mk(RB(0.5, 0.06, 0.3), glow, torso, 0, 0.08, 0);
  mk(RB(0.3, 0.36, 0.14), dark, torso, 0, 0.24, 0.2);
  mk(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), glow, torso, 0, 0.24, 0.28);
  const head = new THREE.Group(); head.position.y = 0.58; torso.add(head);
  mk(RB(0.28, 0.3, 0.3, 0.08), shell, head, 0, 0.1, 0);
  mk(RB(0.24, 0.08, 0.06, 0.02), glow, head, 0, 0.12, -0.15);
  const arms = new THREE.Group(); arms.position.set(0, 0.36, 0); torso.add(arms);
  for (const s of [-1, 1]) {
    const a = mk(RB(0.12, 0.12, 0.42), shell, arms, s * 0.26, -0.04, -0.18); a.rotation.y = -s * 0.25;
  }
  const gun = mk(RB(0.08, 0.12, 0.55, 0.02), dark, arms, 0.08, -0.04, -0.48);
  mk(new THREE.BoxGeometry(0.085, 0.02, 0.3), glow, arms, 0.08, 0.03, -0.5);
  root.userData = { legs, torso, head, arms, body, gm, gun, muzzle: new V3(0.08, -0.04, -0.8) };
  if (opts.name) {
    const tex = makeCanvasTex(256, 64, (g) => {
      g.font = 'bold 30px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.fillStyle = '#fff8ee'; g.fillText(opts.name, 128, 32);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(1.6, 0.4, 1); sp.position.y = 2.25; sp.renderOrder = 5; root.add(sp); root.userData.tag = sp;
  }
  return root;
}
function animateAvatar(av, dt, speed, pitch, flags) {
  const u = av.userData;
  u.phase = (u.phase || 0) + dt * speed * 1.6;
  const sw = Math.sin(u.phase) * clamp(speed / 8, 0, 1) * 0.7;
  const low = flags & 1 || flags & 2; // 滑铲或蹲伏
  u.legs[0].rotation.x = low ? -1.2 : sw; u.legs[1].rotation.x = low ? (flags & 1 ? -0.2 : -1.2) : -sw;
  u.body.position.y = damp(u.body.position.y, low ? -0.45 : 0, 12, dt);
  u.arms.rotation.x = pitch; u.head.rotation.x = pitch * 0.6;
  u.torso.rotation.z = Math.sin(u.phase) * 0.03 * clamp(speed / 8, 0, 1);
  if (flags & 4) { av.rotation.z = damp(av.rotation.z, 1.45, 6, dt); } else av.rotation.z = damp(av.rotation.z, 0, 8, dt);
}
function avatarHitTest(pos, crouch, o, d, maxT) {
  const k = crouch ? 0.62 : 1;
  const parts = [[1.66 * k, 0.21, 'weak'], [1.26 * k, 0.33, 'body'], [0.85 * k, 0.3, 'body'], [0.42 * k, 0.26, 'body']];
  let best = null;
  for (const [y, r, part] of parts) {
    const c = _v3.set(pos.x, pos.y + y, pos.z), t = raySphere(o, d, c, r);
    if (t >= 0 && t < maxT && (!best || t < best.t)) {
      const p = o.clone().addScaledVector(d, t); best = { t, part, normal: p.sub(c).normalize() };
    }
  }
  return best;
}

// ================= 回响超载（Q · 终极技能） =================
// 造成伤害、完美射击、偏转、共鸣都会充能。释放后：周围时间减缓，所有射击视为完美且不产生热量，
// 期间命中的敌人会被打上"回响标记"，超载结束时标记按累计伤害的一定比例引爆。
const Overdrive = {
  active: false, t: 0, dur: 6, marks: new Map(),
  tryLocal() {
    const P = Player;
    if (this.active || !P.canAct()) return;
    if (P.energy < 100) { Toast(`回响超载充能 ${Math.floor(P.energy)}%`); Audio.dry(); return; }
    this.start();
  },
  start() {
    const P = Player;
    this.active = true; this.dur = this.t = P.mods.odDur; P.energy = 0; this.marks.clear();
    SlowField.add({ follow: G.myId, r: G.online ? 20 : 80, f: 0.35, life: this.dur });
    Net.send({ t: 'od', d: this.dur });
    Audio.overdrive(true); FX.flash(0.45, '#7ff3ff'); FX.zoom(1); FX.shake(0.25);
    HUD.banner('回响超载', '时间减缓 · 全部完美射击 · 结束时引爆标记', 'ECHO OVERDRIVE');
    Hints.done('od');
  },
  mark(e, amount) {
    if (!this.active || e.dead) return;
    const v = (this.marks.get(e.id) || 0) + amount * 0.4 * Player.mods.markMul;
    this.marks.set(e.id, v);
    if (!e.markRing) {
      e.markRing = new THREE.Mesh(new THREE.TorusGeometry(e.type === 'boss' ? 5 : e.type === 'warden' ? 1.6 : 0.9, 0.04, 6, 40), new THREE.MeshBasicMaterial({ color: '#7ff3ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      G.scene.add(e.markRing);
    }
  },
  update(dt) {
    FX.echoAmt = this.active ? 0.45 + Math.sin(G.time * 6) * 0.08 : 0;
    $('fxEcho').classList.toggle('on', this.active);
    for (const [id] of this.marks) {
      const e = G.enemies.get(id);
      if (!e || e.dead) { this.dropRing(e); continue; }
      const r = e.markRing; r.position.copy(e.center()); r.rotation.x = Math.PI / 2 + Math.sin(G.time * 3) * 0.3; r.rotation.z += dt * 4;
    }
    if (!this.active) return;
    this.t -= dt;
    $('recTxt').classList.remove('hidden'); $('recTxt').textContent = `◉ 回响超载 ${Math.max(0, this.t).toFixed(1)}s · 标记 ${this.marks.size}`;
    if (this.t <= 0) this.end();
  },
  dropRing(e) { if (e && e.markRing) { G.scene.remove(e.markRing); e.markRing = null; } },
  end() {
    this.active = false; $('recTxt').classList.add('hidden');
    const eye = Player.eyePos(new V3());
    let n = 0;
    for (const [id, dmg] of this.marks) {
      const e = G.enemies.get(id); this.dropRing(e);
      if (!e || e.dead) continue;
      const c = e.center();
      FX.beam(eye, c, '#7ff3ff', 0.04, 0.35);
      setTimeout(() => {
        if (e.dead) return;
        const p = e.center();
        Enemies.damage(e, dmg, { part: 'body', src: 'p:' + G.myId, rk: 'od', point: p });
        FX.burst(p, '#7ff3ff', 40, 9, 0.25, 0.5); FX.ring(p, '#bff8ff', 3.2, 0.4, false); FX.number(p, Math.round(dmg), 'rs');
        Audio.shatter(p, 0.7);
      }, 120 + n * 70);
      n++;
    }
    this.marks.clear();
    Audio.overdrive(false);
    if (n) { Toast(`回响爆破 ×${n}`); Style.add('odBoom', 1 + n * 0.25); FX.flash(0.3, '#7ff3ff'); FX.shake(0.3); FX.zoom(0.5); }
  },
  onRemote(m, from) { SlowField.add({ follow: from, r: 20, f: 0.35, life: m.d }); },
  reset() { this.active = false; this.t = 0; for (const [id] of this.marks) this.dropRing(G.enemies.get(id)); this.marks.clear(); $('recTxt').classList.add('hidden'); }
};
