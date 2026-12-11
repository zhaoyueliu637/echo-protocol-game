// ================= 程序化音频引擎 v2 =================
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
const Audio = {
  ctx: null, ready: false, musicIntensity: 0, section: 'menu', _sectionReq: 'menu',
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.15;
    this.master = ctx.createGain(); this.master.gain.value = settings.vol;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    // 混响
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.6, 3);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.32; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    // 回声（岛上建筑的反射）
    this.slap = ctx.createDelay(0.5); this.slap.delayTime.value = 0.11;
    const sf = ctx.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 2200;
    const sg = ctx.createGain(); sg.gain.value = 0.22;
    this.slapIn = ctx.createGain(); this.slapIn.connect(this.slap); this.slap.connect(sf); sf.connect(sg); sg.connect(this.master); sg.connect(this.verbIn);
    // 音乐总线：低通（暂停/倒地时闷住）→ 侧链 → 音量
    this.musicIn = ctx.createGain();
    this.musicLP = ctx.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 18000; this.musicLP.Q.value = 0.6;
    this.duckG = ctx.createGain();
    this.music = ctx.createGain(); this.music.gain.value = settings.mus * 0.55;
    this.musicIn.connect(this.musicLP); this.musicLP.connect(this.duckG); this.duckG.connect(this.music); this.music.connect(this.master);
    const mv = ctx.createGain(); mv.gain.value = 0.25; this.duckG.connect(mv); mv.connect(this.verbIn);
    this.padBus = ctx.createGain(); this.padBus.connect(this.musicIn); // 被底鼓"抽吸"
    this.bassBus = ctx.createGain(); this.bassBus.connect(this.musicIn);
    // 失真曲线
    this.drive = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; this.drive[i] = Math.tanh(x * 3.2); }
    // 噪声
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    this.startAmbience();
    this.ready = true;
  },
  impulse(sec, pow) {
    const ctx = this.ctx, len = ctx.sampleRate * sec, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, pow); }
    return ir;
  },
  setVolume(v) { if (this.master) this.master.gain.value = v; },
  setMusic(v) { if (this.music) this.music.gain.value = v * 0.55; },
  muffle(l) { l = +l; if (!this.ready || this._mf === l) return; this._mf = l; this.musicLP.frequency.setTargetAtTime(l >= 1 ? 650 : l > 0 ? 1500 : 18000, this.ctx.currentTime, 0.15); },
  overdrive(on) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 1, 0.8), d = this.shaper(o);
    if (on) { this.osc(d, t, 1.3, 'sawtooth', 110, 38, 0.25); [262, 392, 523, 784, 1046].forEach((f, i) => this.osc(o, t + i * 0.05, 1.5, 'triangle', f, f * 0.5, 0.09)); this.nz(o, t, 1.1, 'bandpass', 5000, 260, 2, 0.3, 0.05); this.duck(0.45, 1.3); }
    else { [262, 392, 523, 784].forEach((f, i) => this.osc(o, t + i * 0.04, 0.7, 'triangle', f * 0.5, f, 0.11)); this.osc(d, t, 0.6, 'sine', 70, 30, 0.8); this.nz(o, t, 0.4, 'bandpass', 300, 4000, 2, 0.25, 0.02); }
  },
  duck(amount = 0.4, dur = 0.6) {
    if (!this.ready) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(amount, t + 0.03); g.linearRampToValueAtTime(1, t + dur);
  },
  out(pos, vol = 1, verb = 0.2, slap = 0) {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.value = vol;
    let node = g;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 1.1; p.maxDistance = 250;
      p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
      g.connect(p); node = p;
    }
    node.connect(this.sfx);
    if (verb > 0) { const s = ctx.createGain(); s.gain.value = verb; node.connect(s); s.connect(this.verbIn); }
    if (slap > 0) { const s = ctx.createGain(); s.gain.value = slap; node.connect(s); s.connect(this.slapIn); }
    return g;
  },
  listener(cam) {
    if (!this.ready) return;
    const l = this.ctx.listener, p = cam.position, t = this.ctx.currentTime;
    (this.lp || (this.lp = new V3())).copy(p);
    const f = _v1.set(0, 0, -1).applyQuaternion(cam.quaternion), u = _v2.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (l.positionX) {
      l.positionX.setValueAtTime(p.x, t); l.positionY.setValueAtTime(p.y, t); l.positionZ.setValueAtTime(p.z, t);
      l.forwardX.setValueAtTime(f.x, t); l.forwardY.setValueAtTime(f.y, t); l.forwardZ.setValueAtTime(f.z, t);
      l.upX.setValueAtTime(u.x, t); l.upY.setValueAtTime(u.y, t); l.upZ.setValueAtTime(u.z, t);
    } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  },
  // —— 基础构件 ——
  nz(dst, t, dur, type, f0, f1, q, v0, attack = 0.002, rate = 1) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate * rand(0.92, 1.08);
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v0, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dst); s.start(t, rand(0, 1.5)); s.stop(t + dur + 0.05);
  },
  osc(dst, t, dur, type, f0, f1, v0, attack = 0.002, detune = 0) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v0, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.05);
  },
  shaper(dst) { const w = this.ctx.createWaveShaper(); w.curve = this.drive; w.oversample = '2x'; w.connect(dst); return w; },

  // —— 武器 ——
  shot(w, perfect, pos, vol = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, local = !pos;
    const o = this.out(pos, vol * (pos ? 1.3 : 1), pos ? 0.3 : 0.16, local ? 0.5 : 0.2);
    const d = this.shaper(o);
    if (w === 'rifle') { // 流明脉冲步枪：干脆、带电磁感
      this.nz(o, t, 0.035, 'highpass', 4200, 2500, 0.7, 0.55);
      this.nz(d, t, 0.11, 'lowpass', 3200, 600, 1, 0.55);
      this.osc(d, t, 0.08, 'sine', 210, 52, 0.85);
      this.osc(o, t, 0.05, 'square', 1700, 400, 0.06);
      this.osc(o, t, 0.12, 'sawtooth', 880, 220, 0.03);
      if (local) this.casing(t + rand(0.3, 0.45), 0.7);
    } else if (w === 'smg') { // 疾风：短促、高频、轻
      this.nz(o, t, 0.025, 'highpass', 5200, 3200, 0.7, 0.45);
      this.nz(d, t, 0.07, 'lowpass', 3800, 900, 1, 0.4);
      this.osc(d, t, 0.05, 'sine', 260, 80, 0.55);
      this.osc(o, t, 0.03, 'square', 2300, 900, 0.05);
      if (local && Math.random() < 0.4) this.casing(t + rand(0.25, 0.4), 0.45);
    } else if (w === 'prism') { // 棱镜手炮：厚重、爆裂、晶体余韵
      this.nz(o, t, 0.06, 'highpass', 2600, 1000, 0.8, 0.75);
      this.nz(d, t, 0.38, 'lowpass', 2200, 140, 1.1, 0.75);
      this.osc(d, t, 0.26, 'sine', 140, 34, 1.15);
      this.osc(o, t, 0.13, 'triangle', 700, 110, 0.25);
      this.osc(o, t + 0.01, 0.5, 'sine', 2637, 2490, 0.04); this.osc(o, t + 0.01, 0.4, 'sine', 3951, 3800, 0.025);
      if (local) { this.nz(o, t + 0.14, 0.05, 'bandpass', 2400, 2400, 4, 0.12); this.osc(o, t + 0.14, 0.04, 'square', 320, 260, 0.05); }
    } else if (w === 'sniper') { // 穿星：电磁轨道炮——尖啸 + 重低频 + 长尾
      this.nz(o, t, 0.05, 'highpass', 6000, 3000, 0.7, 0.9);
      this.nz(d, t, 0.6, 'lowpass', 2600, 90, 0.9, 0.95);
      this.osc(d, t, 0.45, 'sine', 120, 28, 1.4);
      this.osc(o, t, 0.35, 'sawtooth', 3200, 180, 0.12);
      this.osc(o, t, 0.9, 'sine', 1975, 1950, 0.05);
      this.nz(this.out(pos, vol * 0.6, 0.9), t + 0.05, 1.4, 'bandpass', 900, 200, 0.8, 0.25, 0.1);
      if (local) { this.nz(o, t + 0.28, 0.06, 'bandpass', 1800, 1200, 3, 0.4); this.osc(o, t + 0.36, 0.05, 'square', 420, 300, 0.08); }
      this.duck(0.55, 0.5);
    } else if (w === 'rpg') { // 陨星：发射——砰 + 嘶嘶推进
      this.nz(d, t, 0.25, 'lowpass', 1600, 120, 0.9, 1);
      this.osc(d, t, 0.3, 'sine', 90, 30, 1.3);
      this.nz(this.out(pos, vol * 0.9, 0.3), t + 0.02, 0.9, 'bandpass', 1800, 700, 0.6, 0.45, 0.05);
      if (local) { this.osc(o, t + 0.7, 0.08, 'square', 300, 220, 0.08); this.nz(o, t + 0.75, 0.08, 'bandpass', 1500, 1000, 3, 0.35); }
      this.duck(0.6, 0.4);
    } else if (w === 'tesla') { // 弧链：电弧噼啪
      for (let i = 0; i < 4; i++) this.osc(o, t + i * 0.012, 0.02, 'square', rand(2500, 7000), rand(600, 2000), 0.06);
      this.nz(o, t, 0.09, 'bandpass', 5200, 2200, 2.5, 0.35);
      this.osc(d, t, 0.08, 'sawtooth', 160, 90, 0.18);
    } else { // 弧光霰弹：宽、轰鸣、电弧噼啪
      this.nz(o, t, 0.08, 'highpass', 1800, 700, 0.6, 0.85);
      this.nz(d, t, 0.5, 'lowpass', 1500, 110, 0.8, 0.95);
      this.osc(d, t, 0.32, 'sine', 105, 30, 1.25);
      for (let i = 0; i < 6; i++) this.osc(o, t + 0.015 + i * 0.022, 0.025, 'square', rand(2200, 5200), rand(800, 1600), 0.05);
      if (local) { this.pump(t + 0.3); this.casing(t + 0.6, 1.2); }
    }
    if (perfect) {
      const p = this.out(pos, vol * 0.5, 0.55);
      this.osc(p, t, 0.42, 'sine', 1760, 1760, 0.17); this.osc(p, t, 0.3, 'sine', 2637, 2637, 0.09); this.osc(p, t + 0.02, 0.5, 'sine', 3520, 3520, 0.04);
    }
  },
  // 爆炸：近处有冲击感、远处只剩低频滚雷
  explode(pos, k = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, dist = pos && this.lp ? pos.distanceTo(this.lp) : 10;
    const o = this.out(pos, 1.6 * k, 0.6, 0.6), d = this.shaper(o);
    this.nz(d, t, 0.12, 'highpass', 3000, 900, 0.6, dist < 25 ? 0.9 : 0.2);
    this.nz(d, t, 1.4, 'lowpass', 1300, 50, 0.8, 1.1);
    this.osc(d, t, 0.7, 'sine', 80, 22, 1.5);
    this.osc(d, t + 0.02, 0.4, 'triangle', 160, 40, 0.5);
    for (let i = 0; i < 8; i++) this.nz(o, t + 0.15 + i * rand(0.04, 0.12), 0.05, 'bandpass', rand(1500, 4000), 800, 2, 0.12); // 碎屑
    this.duck(0.35, 0.9);
  },
  tinnitus(k = 1) { // 耳鸣：高频正弦 + 短暂闷音
    if (!this.ready || this._tinT > this.ctx.currentTime) return;
    const t = this.ctx.currentTime; this._tinT = t + 1.2;
    const o = this.out(null, 0.12 * k, 0); this.osc(o, t, 1.6, 'sine', 3950, 3900, 0.5, 0.05);
    this.musicLP.frequency.setTargetAtTime(900, t, 0.03); this.musicLP.frequency.setTargetAtTime(this._mf >= 1 ? 650 : 18000, t + 0.9, 0.4);
  },
  rumble(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.4, 0.4), d = this.shaper(o); this.nz(d, t, 1.6, 'lowpass', 200, 400, 1, 0.8, 1.2); this.osc(d, t, 1.6, 'sine', 40, 70, 0.7, 1.3); },
  eruption(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.6, 0.6), d = this.shaper(o); this.nz(d, t, 1.4, 'lowpass', 2000, 200, 0.7, 1); this.osc(d, t, 0.6, 'sine', 70, 25, 1.3); this.nz(o, t + 0.1, 1.2, 'bandpass', 3000, 900, 1, 0.3, 0.05); },
  chitter(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 0.8, 0.2); for (let i = 0; i < 6; i++) { this.osc(o, t + i * 0.045, 0.03, 'square', rand(2600, 3400), rand(1800, 2400), 0.06); this.nz(o, t + i * 0.045, 0.02, 'bandpass', 5000, 5000, 6, 0.15); } },
  roar(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.5, 0.6), d = this.shaper(o); this.osc(d, t, 0.9, 'sawtooth', 70, 110, 0.35, 0.2); this.osc(d, t, 0.9, 'sawtooth', 73, 105, 0.3, 0.2); this.nz(d, t, 0.9, 'bandpass', 500, 900, 1.5, 0.5, 0.25); },
  slam(pos, k = 1) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.5 * k, 0.5), d = this.shaper(o); this.osc(d, t, 0.6, 'sine', 65, 22, 1.4); this.nz(d, t, 0.5, 'lowpass', 900, 60, 1, 1); this.nz(o, t, 0.06, 'highpass', 2000, 1000, 1, 0.4 * k); },
  casing(t, k) { // 弹壳落地
    const o = this.out(null, 0.18 * k, 0.05);
    for (let i = 0; i < 3; i++) { const tt = t + i * rand(0.05, 0.09); this.osc(o, tt, 0.05, 'sine', rand(4200, 6800), rand(3800, 6000), 0.4 / (i + 1)); this.osc(o, tt, 0.03, 'triangle', rand(1800, 2600), 1500, 0.2 / (i + 1)); }
  },
  pump(t) { const o = this.out(null, 0.4, 0.05); this.nz(o, t, 0.05, 'bandpass', 1500, 900, 3, 0.5); this.osc(o, t, 0.04, 'square', 240, 180, 0.08); this.nz(o, t + 0.13, 0.05, 'bandpass', 2200, 1400, 3, 0.5); this.osc(o, t + 0.13, 0.04, 'square', 330, 260, 0.08); },
  altCharge(k) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.12, 0.1); this.osc(o, t, 0.08, 'sine', 400 + k * 1200, 420 + k * 1250, 0.4); },
  altFire(w, pos) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, 1.2, 0.6, 0.5), d = this.shaper(o);
    if (w === "tesla") { this.nz(d, t, 0.5, "bandpass", 4000, 600, 1.5, 0.9); for (let i = 0; i < 14; i++) this.osc(o, t + i * 0.02, 0.03, "square", rand(2000, 8000), 700, 0.08); this.osc(d, t, 0.4, "sine", 60, 120, 0.8); this.duck(0.5, 0.4); }
    else if (w === "prism") { this.nz(d, t, 0.6, "bandpass", 3000, 300, 1, 0.9); this.osc(d, t, 0.5, 'sawtooth', 900, 60, 0.4); this.osc(o, t, 0.8, 'sine', 2093, 1046, 0.15); this.osc(d, t, 0.4, 'sine', 90, 30, 1); this.duck(0.5, 0.5); }
    else if (w === "shotgun") { this.nz(d, t, 0.45, "lowpass", 900, 80, 0.7, 1); this.osc(d, t, 0.35, 'sine', 70, 28, 1.2); for (let i = 0; i < 10; i++) this.osc(o, t + i * 0.02, 0.03, 'square', rand(1500, 6000), 900, 0.06); }
    else { this.osc(o, t, 0.06, 'triangle', 1200, 1600, 0.12); }
  },
  dry() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0); this.osc(o, t, 0.035, 'square', 900, 700, 0.1); this.osc(o, t + 0.05, 0.03, 'square', 600, 500, 0.08); },
  hit(kind, dmg = 20) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 1, 0.08), k = clamp(dmg / 40, 0.4, 1.6);
    if (kind === 'shield') { this.osc(o, t, 0.16, 'triangle', 620, 420, 0.25); this.osc(o, t, 0.25, 'sine', 1480, 1400, 0.08); this.nz(o, t, 0.05, 'bandpass', 1400, 1400, 3, 0.3); return; }
    // 身体：短促"啪"+低频+点击
    this.nz(o, t, 0.045, 'lowpass', 2600, 700, 0.8, 0.45 * k);
    this.osc(o, t, 0.07, 'sine', 260, 110, 0.35 * k);
    this.osc(o, t, 0.02, 'square', 3200, 2400, 0.06);
    if (kind === 'weak') { [3136, 4699, 6272].forEach((f, i) => this.osc(o, t + 0.005, 0.3 - i * 0.07, 'sine', f, f * 0.995, 0.14 / (i + 1))); }
  },
  shatter(pos, big = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, 1.2 * big, 0.5, 0.3), d = this.shaper(o);
    this.nz(o, t, 0.4 * big, 'bandpass', 6000, 2600, 1.2, 0.55);
    this.nz(d, t, 0.25, 'lowpass', 1100, 90, 1, 0.7);
    this.osc(d, t, 0.35 * big, 'sine', 120, 32, 0.9);
    for (let i = 0; i < 12; i++) this.osc(o, t + rand(0, 0.16 * big), rand(0.05, 0.25), 'sine', rand(2600, 8000), rand(2200, 7000), 0.05);
  },
  killConfirm(n = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.55, 0.3), base = [880, 988, 1175, 1319, 1568][Math.min(n - 1, 4)];
    this.osc(o, t, 0.14, 'triangle', base, base, 0.22); this.osc(o, t + 0.055, 0.22, 'triangle', base * 1.5, base * 1.5, 0.18);
    if (n > 1) this.osc(o, t + 0.11, 0.3, 'triangle', base * 2, base * 2, 0.14);
    this.osc(o, t, 0.25, 'sine', 90, 40, 0.5);
  },
  reso(pos) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, 1, 0.6);
    [523, 784, 1046, 1568, 2093].forEach((f, i) => this.osc(o, t + i * 0.028, 0.7, 'sine', f, f * 1.01, 0.11));
    this.nz(o, t, 0.5, 'bandpass', 800, 4500, 2, 0.3, 0.02);
    this.osc(o, t, 0.4, 'sine', 80, 40, 0.5);
  },
  enemyShot(pos, big) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, big ? 1.2 : 0.65, 0.3);
    this.osc(o, t, big ? 0.45 : 0.18, 'sawtooth', big ? 520 : 1150, big ? 80 : 230, 0.11);
    this.osc(o, t, big ? 0.4 : 0.15, 'sine', big ? 260 : 640, big ? 55 : 150, 0.25);
  },
  whiz(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.2, 0); this.nz(o, t, 0.28, 'bandpass', 3200, 600, 5, 0.55, 0.05); },
  charge(pos, dur) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 0.75, 0.3); this.osc(o, t, dur, 'sawtooth', 120, 950, 0.07, dur * 0.9); this.osc(o, t, dur, 'sine', 240, 1900, 0.08, dur * 0.9); },
  beam(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.3, 0.5), d = this.shaper(o); this.nz(d, t, 0.55, 'bandpass', 3200, 500, 1.4, 0.7); this.osc(d, t, 0.5, 'sawtooth', 320, 70, 0.3); },
  boom(pos, k = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, 1.6 * k, 0.6, 0.5), d = this.shaper(o);
    this.nz(d, t, 0.9, 'lowpass', 1800, 60, 0.7, 1); this.osc(d, t, 0.6, 'sine', 95, 26, 1.3); this.nz(o, t, 0.12, 'highpass', 3000, 1200, 0.6, 0.5);
    for (let i = 0; i < 6; i++) this.osc(o, t + rand(0, 0.2), rand(0.1, 0.3), 'sine', rand(2000, 6000), 1500, 0.04);
  },
  beep(pos, hi) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 0.7, 0); this.osc(o, t, 0.06, 'square', hi ? 1800 : 1300, hi ? 1800 : 1300, 0.12); },
  blink(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 0.9, 0.4); this.nz(o, t, 0.25, 'bandpass', 5000, 600, 3, 0.4, 0.01); this.osc(o, t, 0.2, 'sine', 1600, 300, 0.12); },
  slashWarn(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1, 0.3); this.osc(o, t, 0.6, 'sawtooth', 300, 1400, 0.08, 0.5); this.nz(o, t, 0.6, 'bandpass', 1200, 6000, 4, 0.15, 0.5); },
  slash(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1.3, 0.3); this.nz(o, t, 0.22, 'bandpass', 6000, 900, 2, 0.8, 0.01); this.osc(o, t, 0.15, 'sawtooth', 1800, 200, 0.12); },
  deflect(perfect) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 1, 0.55, 0.4);
    [820, 1310, 2140, 3260, 4410].forEach((f, i) => this.osc(o, t, (perfect ? 0.8 : 0.4) / (1 + i * 0.3), 'sine', f, f * 0.985, 0.13));
    this.nz(o, t, 0.12, 'highpass', 3000, 1500, 0.7, 0.55);
    this.osc(o, t, 0.12, 'sine', 160, 60, 0.5);
    if (perfect) { this.osc(o, t, 1, 'triangle', 1568, 3136, 0.1, 0.05); this.duck(0.35, 0.8); }
  },
  swing() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0); this.nz(o, t, 0.16, 'bandpass', 900, 2800, 2, 0.35, 0.03); },
  dash() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.75, 0.1); this.nz(o, t, 0.28, 'bandpass', 500, 2600, 1.5, 0.55, 0.02); this.osc(o, t, 0.16, 'sine', 180, 520, 0.15); },
  jump() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.35, 0); this.nz(o, t, 0.1, 'lowpass', 900, 300, 1, 0.4); },
  land(v, surf) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, clamp(v, 0.2, 1), 0.05); this.nz(o, t, 0.15, "lowpass", 650, 110, 1, 0.65); this.osc(o, t, 0.12, "sine", 95, 38, 0.5); this.step(true, surf, 1.4); },
  mantle() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0.05); this.nz(o, t, 0.12, 'lowpass', 1200, 300, 1, 0.5); this.nz(o, t + 0.12, 0.1, 'lowpass', 900, 200, 1, 0.4); },
  // 脚步：按地面材质区分（石板 / 草地 / 积雪 / 冰面 / 灰烬）
  step(alt, surf = "stone", k = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.17 * k, 0.02);
    if (surf === "snow") { this.nz(o, t, 0.12, "bandpass", alt ? 1400 : 1800, 600, 0.8, 0.55); this.nz(o, t + 0.03, 0.08, "highpass", 3000, 2000, 1, 0.2); }
    else if (surf === "ice") { this.nz(o, t, 0.05, "bandpass", alt ? 2200 : 2800, 1500, 2, 0.5); this.osc(o, t, 0.06, "sine", rand(2400, 3200), 1800, 0.06); }
    else if (surf === "grass") { this.nz(o, t, 0.1, "bandpass", alt ? 1100 : 1400, 500, 0.8, 0.45); }
    else if (surf === "ash") { this.nz(o, t, 0.09, "lowpass", 900, 300, 1, 0.5); this.nz(o, t, 0.04, "highpass", 3500, 2500, 1, 0.1); }
    else { this.nz(o, t, 0.07, "bandpass", alt ? 700 : 950, alt ? 300 : 420, 1.2, 0.5); this.osc(o, t, 0.03, "sine", alt ? 180 : 220, 90, 0.18); }
  },
  pad() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.9, 0.4); this.osc(o, t, 0.45, 'sine', 300, 1000, 0.3); this.nz(o, t, 0.35, 'bandpass', 500, 3500, 2, 0.4, 0.02); },
  hurt() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.9, 0.1); this.osc(o, t, 0.28, 'sine', 150, 48, 0.75); this.nz(o, t, 0.13, 'lowpass', 1300, 200, 1, 0.45); this.duck(0.6, 0.4); },
  heartbeat() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.7, 0); this.osc(o, t, 0.12, 'sine', 70, 45, 0.9); this.osc(o, t + 0.16, 0.14, 'sine', 62, 40, 0.7); },
  overheat() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.7, 0.2); this.nz(o, t, 1.2, 'highpass', 4000, 1500, 0.5, 0.35, 0.05); this.osc(o, t, 0.3, 'square', 220, 110, 0.08); },
  vent(perfect) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.7, 0.3);
    this.nz(o, t, perfect ? 0.5 : 0.7, 'highpass', 3000, 6000, 0.5, 0.25, 0.02);
    if (perfect) [1046, 1318, 1568, 2093].forEach((f, i) => this.osc(o, t + i * 0.045, 0.32, 'triangle', f, f, 0.12));
    else this.osc(o, t, 0.12, 'square', 300, 200, 0.06);
  },
  ventStart() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0); this.osc(o, t, 0.06, 'square', 600, 400, 0.08); this.nz(o, t, 0.1, 'bandpass', 2000, 2000, 2, 0.2); },
  swap() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0); this.nz(o, t, 0.06, 'bandpass', 1800, 900, 3, 0.4); this.osc(o, t + 0.09, 0.05, 'square', 700, 900, 0.06); this.nz(o, t + 0.12, 0.04, 'bandpass', 2600, 2000, 3, 0.4); },
  echoStart() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.8, 0.6); [392, 587, 784, 1175].forEach((f, i) => this.osc(o, t + i * 0.05, 0.6, 'sine', f, f * 2, 0.11)); },
  rewind() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 1, 0.7);
    this.osc(o, t, 0.5, 'sawtooth', 1800, 120, 0.12); this.osc(o, t, 0.5, 'sine', 2400, 200, 0.15);
    this.nz(o, t, 0.5, 'bandpass', 6000, 300, 2, 0.35, 0.05);
    [784, 1175, 1568, 2349].forEach((f, i) => this.osc(o, t + 0.35 + i * 0.05, 0.55, 'triangle', f, f, 0.11));
    this.duck(0.4, 0.8);
  },
  anchorThrow() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.6, 0.1); this.nz(o, t, 0.2, 'bandpass', 700, 2200, 2, 0.4, 0.02); },
  anchorDeploy(pos) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(pos, 1.3, 0.8);
    this.osc(o, t, 1.6, 'sine', 1200, 150, 0.2); this.osc(o, t, 1.4, 'triangle', 600, 75, 0.15); this.osc(o, t, 0.5, 'sine', 80, 40, 0.8);
    for (let i = 0; i < 8; i++) this.osc(o, t + i * 0.18, 0.05, 'square', 2400, 2400, 0.05 * (1 - i / 8)); // 钟表滴答
  },
  pickup(type) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.7, 0.4);
    const seq = type === 'heal' ? [659, 880, 1319] : type === 'over' ? [523, 784, 1046, 1568] : [784, 1175, 1568];
    seq.forEach((f, i) => this.osc(o, t + i * 0.06, 0.4, 'triangle', f, f, 0.15));
  },
  coreBurst() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 1.6, 0.9), d = this.shaper(o);
    this.osc(d, t, 1.6, 'sine', 120, 25, 1.3); this.nz(d, t, 1.4, 'lowpass', 3000, 80, 0.7, 0.9);
    [523, 659, 784, 1046, 1319, 1568].forEach((f, i) => this.osc(o, t + 0.1 + i * 0.05, 1.4, 'sine', f, f, 0.1));
    this.duck(0.15, 1.6);
  },
  styleUp(r) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.5, 0.5); const b = 523 * Math.pow(2, r / 6); [1, 1.25, 1.5, 2].forEach((m, i) => this.osc(o, t + i * 0.04, 0.35, 'triangle', b * m, b * m, 0.1)); },
  meteorWarn(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 1, 0.4); this.osc(o, t, 1.5, 'sine', 3000, 400, 0.08, 1.2); this.nz(o, t, 1.5, 'bandpass', 4000, 300, 3, 0.15, 1.3); },
  ui(hi) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.35, 0.1); this.osc(o, t, 0.07, 'triangle', hi ? 1320 : 1760, hi ? 1320 : 1760, hi ? 0.15 : 0.06); if (hi) this.nz(o, t, 0.2, 'bandpass', 800, 4000, 2, 0.15, 0.02); },
  waveHorn() {
    if (!this.ready) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.6, 0.9);
    [220, 277, 330, 440].forEach(f => { this.osc(o, t, 1.8, 'sawtooth', f, f, 0.05, 0.3); this.osc(o, t, 1.8, 'sawtooth', f * 1.007, f * 1.007, 0.05, 0.3); });
    this.osc(o, t, 0.6, 'sine', 55, 40, 0.9);
  },
  waveClear() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(null, 0.7, 0.7); [523, 659, 784, 1046, 1318].forEach((f, i) => this.osc(o, t + i * 0.08, 0.6, 'triangle', f, f, 0.14)); },
  coreHit() { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(G.core.pos, 1, 0.5); this.osc(o, t, 0.5, 'sine', 300, 150, 0.2); this.osc(o, t, 0.5, 'sine', 450, 220, 0.12); },
  shock(pos) { if (!this.ready) return; const t = this.ctx.currentTime, o = this.out(pos, 2, 0.6), d = this.shaper(o); this.osc(d, t, 0.9, 'sine', 70, 25, 1); this.nz(d, t, 0.8, 'lowpass', 600, 60, 1, 0.8); },
  stinger(win) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.05, o = this.out(null, 0.8, 0.9);
    const seq = win ? [60, 64, 67, 72, 76, 79, 84] : [69, 65, 62, 57, 53];
    seq.forEach((n, i) => { this.osc(o, t + i * 0.11, 1.4, 'triangle', mtof(n), mtof(n), 0.12); this.osc(o, t + i * 0.11, 1.4, 'sine', mtof(n + 12), mtof(n + 12), 0.04); });
    this.duck(0.1, 2.5);
  },

  // —— 环境声：风 + 鸟鸣 ——
  startAmbience() {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    this.windG = ctx.createGain(); this.windG.gain.value = 0.05;
    s.connect(f); f.connect(this.windG); this.windG.connect(this.master); s.start();
    // 熔岩低鸣（熔铸神殿）
    const s2 = ctx.createBufferSource(); s2.buffer = this.noise; s2.loop = true; s2.playbackRate.value = 0.5;
    const f2 = ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.value = 140; f2.Q.value = 1.2;
    this.lavaG = ctx.createGain(); this.lavaG.gain.value = 0; s2.connect(f2); f2.connect(this.lavaG); this.lavaG.connect(this.master); s2.start();
    this.birdT = 3;
  },
  bird() {
    const t = this.ctx.currentTime, pos = new V3(rand(-80, 80), rand(20, 50), rand(-80, 80)), o = this.out(pos, 0.25, 0.4);
    const base = rand(2400, 4200), n = randi(2, 5);
    for (let i = 0; i < n; i++) this.osc(o, t + i * rand(0.08, 0.14), rand(0.05, 0.1), 'sine', base * rand(0.9, 1.1), base * rand(1.2, 1.5), 0.3);
  },

  creak() { const t = this.ctx.currentTime, pos = new V3(rand(-40, 40), rand(-10, 5), rand(-40, 40)), o = this.out(pos, 0.3, 0.6); this.osc(o, t, 0.5, "sawtooth", rand(90, 160), rand(60, 90), 0.06, 0.1); this.nz(o, t + 0.05, 0.25, "bandpass", 3000, 1200, 4, 0.12); },
  bell(t, n, v) { const ctx = this.ctx; for (const [m, k, d] of [[1, 1, 2.2], [2.76, 0.4, 1.2], [5.4, 0.15, 0.6]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = mtof(n) * m; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * k, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.musicIn); o.start(t); o.stop(t + d + 0.05); } },
  tom(t, v) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g); g.connect(this.shaper(this.musicIn)); o.start(t); o.stop(t + 0.4); },
  // 每张地图的配乐色彩：和声走向、音色与鼓组
  MAP_MUSIC: {
    frost: { calm: [[52, 59, 62, 66, 71], [48, 55, 59, 64, 67], [50, 57, 62, 66, 69], [47, 54, 59, 62, 66]], combat: [[52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 66], [47, 54, 59, 62]], bell: 1, bpm: 0.96 },
    forge: { calm: [[45, 52, 57, 60, 64], [46, 53, 58, 62, 65], [43, 50, 55, 58, 62], [44, 51, 56, 60, 63]], combat: [[45, 52, 57, 60], [46, 53, 58, 62], [43, 50, 55, 58], [44, 51, 56, 59]], toms: 1, bpm: 1.06 },
  },
  // —— 配乐：分段式程序化编曲 ——
  setSection(s) { this._sectionReq = s; },
  SECTIONS: {
    menu:   { bpm: 76,  chords: [[57, 64, 67, 71, 76], [53, 60, 64, 69, 72], [48, 55, 64, 67, 71], [55, 62, 66, 69, 74]] },
    calm:   { bpm: 84,  chords: [[57, 64, 67, 71, 76], [53, 60, 64, 69, 72], [48, 55, 64, 67, 71], [55, 62, 66, 69, 74]] },
    combat: { bpm: 112, chords: [[57, 64, 69, 72], [53, 60, 65, 69], [48, 55, 64, 67], [55, 62, 67, 71]] },
    boss:   { bpm: 126, chords: [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]] },
  },
  kick(t, v) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(g); g.connect(this.musicIn); o.start(t); o.stop(t + 0.3); this.nz(this.musicIn, t, 0.015, 'highpass', 3000, 3000, 1, v * 0.25); },
  scPump(t, beat) { // 侧链抽吸
    for (const b of [this.padBus, this.bassBus]) { const g = b.gain; g.setValueAtTime(0.25, t); g.linearRampToValueAtTime(1, t + beat * 0.7); }
  },
  snare(t, v) { this.nz(this.musicIn, t, 0.2, 'bandpass', 1900, 1600, 0.8, v); this.osc(this.musicIn, t, 0.1, 'triangle', 220, 160, v * 0.6); },
  hat(t, v, open) { this.nz(this.musicIn, t, open ? 0.22 : 0.045, 'highpass', 8000, 7500, 0.7, v); },
  bass(t, n, dur, v, dist) {
    const ctx = this.ctx, o = ctx.createOscillator(), s = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = mtof(n); s.type = 'sine'; s.frequency.value = mtof(n - 12);
    f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(dist ? 1800 : 1100, t); f.frequency.exponentialRampToValueAtTime(160, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); s.connect(g);
    if (dist) { const w = this.shaper(this.bassBus); g.connect(w); } else g.connect(this.bassBus);
    o.start(t); s.start(t); o.stop(t + dur + 0.05); s.stop(t + dur + 0.05);
  },
  pluck(t, n, v, dur = 0.4) {
    const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o2.type = 'square'; o.frequency.value = mtof(n); o2.frequency.value = mtof(n) * 1.003;
    f.type = 'lowpass'; f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.musicIn); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  },
  padChord(t, notes, dur, v, bright) {
    const ctx = this.ctx;
    for (const n of notes) for (const det of [-9, 9]) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det + rand(-3, 3);
      f.type = 'lowpass'; f.frequency.value = bright; f.Q.value = 0.4;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(1.5, dur * 0.3)); g.gain.setValueAtTime(v, t + dur - 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
      o.connect(f); f.connect(g); g.connect(this.padBus); o.start(t); o.stop(t + dur + 0.7);
    }
  },
  lead(t, n, dur, v) {
    const ctx = this.ctx, o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = mtof(n); vib.frequency.value = 5.5; vg.gain.value = mtof(n) * 0.012; vib.connect(vg); vg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.03); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.musicIn); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  },
  updateMusic(dt) {
    if (!this.ready) return;
    const ctx = this.ctx;
    // 环境
    const calmish = this.section === 'menu' || this.section === 'calm';
    const mp = World.mapId;
    this.windG.gain.setTargetAtTime((calmish ? 0.06 : 0.025) * (mp === "frost" ? 1.8 : mp === "forge" ? 0.5 : 1), ctx.currentTime, 0.5);
    this.lavaG.gain.setTargetAtTime(mp === "forge" ? (calmish ? 0.14 : 0.08) : 0, ctx.currentTime, 0.8);
    this.birdT -= dt; if (this.birdT <= 0) { this.birdT = rand(3, 9); if (calmish) { if (mp === "atrium") this.bird(); else if (mp === "frost") this.creak(); } }
    // 低血心跳
    if (G.state === 'playing' && Player.alive && !Player.downed && Player.hp < 30) { this.hbT = (this.hbT || 0) - dt; if (this.hbT <= 0) { this.hbT = 0.75 + Player.hp / 60; this.heartbeat(); } }
    if (this._next === undefined) this._next = ctx.currentTime + 0.2;
    if (this._next < ctx.currentTime - 0.5) this._next = ctx.currentTime + 0.05;
    while (this._next < ctx.currentTime + 0.25) {
      const st = this._step || 0;
      if (st % 16 === 0 && this._sectionReq !== this.section) {
        this.section = this._sectionReq; this._step = 0; continue;
      }
      const S = this.SECTIONS[this.section], MM = this.MAP_MUSIC[World.mapId] || {}, beat = 60 / (S.bpm * (MM.bpm || 1)), s16 = beat / 4, t = this._next;
      const chords = (this.section === "boss" ? null : MM[this.section === "menu" ? "calm" : this.section]) || S.chords;
      const bar = Math.floor(st / 16), ch = chords[bar % 4], pos = st % 16, I = this.musicIntensity;
      const sec = this.section;
      if (sec === 'menu' || sec === 'calm') {
        if (pos === 0) { this.padChord(t, ch.slice(0, 4), s16 * 16, 0.022, 900 + I * 600); this.bass(t, ch[0] - 24, s16 * 14, 0.12, false); }
        if (sec === "calm" && pos % 2 === 0 && Math.random() < 0.55) { const n = ch[[0, 2, 4, 3, 1, 2, 4, 3][(pos / 2) % 8]] + 12; if (MM.bell) this.bell(t, n + 12, 0.03); else this.pluck(t, n, 0.035, 0.5); }
        if (MM.toms && pos === 8 && sec === "calm") this.tom(t, 0.2);
        if (sec === 'menu' && pos % 4 === 0 && Math.random() < 0.4) this.pluck(t, pick(ch) + 24, 0.025, 0.9);
        if (sec === 'calm' && pos % 4 === 2) this.hat(t, 0.025, false);
      } else {
        const boss = sec === 'boss';
        if (pos === 0) this.padChord(t, ch, s16 * 16, boss ? 0.02 : 0.018, 1200 + I * 1800);
        const kicks = boss ? [0, 3, 6, 8, 11, 14] : [0, 4, 8, 12];
        if (kicks.includes(pos)) { this.kick(t, 0.55); this.scPump(t, beat); }
        if (pos === 4 || pos === 12) this.snare(t, 0.22);
        if (MM.toms && (pos === 7 || pos === 15 || (pos === 14 && bar % 2))) this.tom(t, 0.28);
        if (MM.bell && pos === 0 && bar % 2 === 0) this.bell(t, ch[ch.length - 1] + 12, 0.04);
        if (boss && bar % 4 === 3 && pos >= 12) this.snare(t, 0.08 + (pos - 12) * 0.04);
        if (pos % 2 === 1 || (I > 0.6 && pos % 4 === 2)) this.hat(t, pos % 4 === 2 ? 0.07 : 0.035, pos % 8 === 6);
        const bp = boss ? [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1] : [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1];
        if (bp[pos]) this.bass(t, ch[0] - 12 + (pos === 14 && !boss ? 7 : 0), s16 * 1.6, 0.16, boss);
        if (I > 0.35) { const ar = [0, 1, 2, 3, 2, 1, 3, 2]; this.pluck(t, ch[ar[pos % 8] % ch.length] + 12 + (pos >= 8 ? 12 : 0), 0.03 + I * 0.02, 0.22); }
        if (I > 0.75 && pos % 4 === 0) { const mel = [0, 2, 3, 2, 1, 2, 3, 3]; this.lead(t, ch[mel[(bar * 4 + pos / 4) % 8] % ch.length] + 24, s16 * 3.5, 0.02); }
      }
      this._next += s16; this._step = st + 1;
    }
  }
};
