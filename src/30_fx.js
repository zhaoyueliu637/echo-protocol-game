// ================= 特效：粒子、弹道、贴花、碎片、冲击波、后期 =================
class ParticleSystem {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = aSize * uScale / max(-mv.z, .1); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, ${additive ? '.0' : '.2'}, d) * vA; if (a < .01) discard; gl_FragColor = vec4(vC, a); }`
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    G.scene.add(this.points);
  }
  emit(p, v, color, life, s0, s1, grav = 0, drag = 0) {
    if (this.n >= this.max || (GFX.cur.particles < 1 && Math.random() > GFX.cur.particles)) return;
    const i = this.n++, i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.vel[i3] = v.x; this.vel[i3 + 1] = v.y; this.vel[i3 + 2] = v.z;
    this.col[i3] = color.r; this.col[i3 + 1] = color.g; this.col[i3 + 2] = color.b;
    this.life[i] = this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { // 与末尾交换
        const j = --this.n;
        if (i !== j) {
          const i3 = i * 3, j3 = j * 3;
          for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[j3 + k]; this.vel[i3 + k] = this.vel[j3 + k]; this.col[i3 + k] = this.col[j3 + k]; }
          this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j];
        }
        continue;
      }
      const i3 = i * 3, k = 1 - this.life[i] / this.maxLife[i], dr = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = lerp(this.s0[i], this.s1[i], k);
      this.alpha[i] = k < 0.1 ? k * 10 : 1 - (k - 0.1) / 0.9;
      i++;
    }
    const g = this.geo;
    g.attributes.position.needsUpdate = g.attributes.aColor.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true;
    g.setDrawRange(0, this.n);
    this.mat.uniforms.uScale.value = G.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(G.camera.fov) / 2));
  }
}

const FX = {
  trauma: 0, damagePulse: 0, aberr: 0, echoAmt: 0,
  init() {
    this.glow = new ParticleSystem(3000, true);
    this.dust = new ParticleSystem(1200, false);
    // 弹道
    const tg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    this.tracers = [];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; G.scene.add(m); this.tracers.push({ m, life: 0, max: 0, w: 0 });
    }
    // 贴花
    const dtex = makeCanvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(30,22,30,.85)'); gr.addColorStop(0.45, 'rgba(50,40,50,.5)'); gr.addColorStop(1, 'rgba(60,50,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(30,20,30,.5)'; g.lineWidth = 2;
      for (let i = 0; i < 7; i++) { const a = Math.random() * TAU; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * rand(25, 55), 64 + Math.sin(a) * rand(25, 55)); g.stroke(); }
    });
    const etex = makeCanvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,230,180,1)'); gr.addColorStop(0.3, 'rgba(255,150,60,.7)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const pg = new THREE.PlaneGeometry(1, 1);
    this.decals = [];
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: dtex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      const e = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: etex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 }));
      m.add(e); m.visible = false; G.scene.add(m); this.decals.push({ m, e, life: 0 });
    }
    this.decalI = 0;
    // 晶体碎片
    this.shardMax = 420;
    this.shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0.2, emissive: '#4ad8ff', emissiveIntensity: 0.25, flatShading: true }), this.shardMax);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.castShadow = true; this.shardMesh.frustumCulled = false;
    for (let i = 0; i < this.shardMax; i++) this.shardMesh.setColorAt(i, new THREE.Color(1, 1, 1));
    this.shardMesh.count = 0; G.scene.add(this.shardMesh);
    this.shards = [];
    // 冲击环 / 光束 / 闪光灯
    this.rings = [];
    const rg = new THREE.RingGeometry(0.85, 1, 64);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; G.scene.add(m); this.rings.push({ m, life: 0 });
    }
    this.beams = [];
    const bg = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; G.scene.add(m); this.beams.push({ m, life: 0 });
    }
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#fff', 0, 14, 2); G.scene.add(l); this.lights.push({ l, life: 0, max: 1, i0: 0 }); }
    this.nums = [];
    this.setupPost();
  },
  setupPost() {
    if (G.composer) { G.composer.renderTarget1.dispose(); G.composer.renderTarget2.dispose(); }
    const pr = G.renderer.getPixelRatio(), samples = GFX.cur.aa;
    const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples });
    const comp = G.composer = new EffectComposer(G.renderer, rt);
    comp.setPixelRatio(G.renderer.getPixelRatio());
    comp.setSize(innerWidth, innerHeight);
    comp.addPass(new RenderPass(G.scene, G.camera));
    // 视图模型：先绑定目标再清深度（MSAA 目标下 RenderPass.clearDepth 会清错缓冲）
    const vp = new RenderPass(G.vmScene, G.vmCamera); vp.clear = false;
    const vpRender = vp.render.bind(vp);
    vp.render = (r, w, rb, dt, m) => { r.setRenderTarget(rb); r.clearDepth(); vpRender(r, w, rb, dt, m); };
    comp.addPass(vp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 1.15);
    this.bloom.enabled = !!GFX.cur.bloom;
    comp.addPass(this.bloom);
    this.final = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAberr: { value: 0 }, uDamage: { value: 0 }, uEcho: { value: 0 }, uVig: { value: 0.32 }, uLow: { value: 0 }, uZoom: { value: 0 }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(1, 1, 1) }, uPost: { value: GFX.cur.post } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uAberr, uDamage, uEcho, uVig, uLow, uZoom, uFlash, uPost; uniform vec3 uFlashC; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec2 uv = vUv, c = uv - .5; float r2 = dot(c, c);
          uv += c * sin(r2 * 48. - uTime * 9.) * .006 * uEcho;
          float ab = (uAberr + uEcho * .6) * (.0015 + r2 * .02) * uPost;
          vec3 col;
          if (uZoom > .002 && uPost > .5) { col = vec3(0.); for (int i = 0; i < 10; i++) { float k = 1. - float(i) / 10. * uZoom * .09; vec2 q = .5 + (uv - .5) * k; col += vec3(texture2D(tDiffuse, q + c * ab).r, texture2D(tDiffuse, q).g, texture2D(tDiffuse, q - c * ab).b); } col /= 10.; }
          else col = vec3(texture2D(tDiffuse, uv + c * ab).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - c * ab).b);
          float l = dot(col, vec3(.299,.587,.114));
          col = mix(col, vec3(l) * vec3(.72, 1.05, 1.2), uEcho * .5);
          col = mix(col, col * vec3(1.5,.45,.45) + vec3(.05,0.,0.), uDamage * smoothstep(.05, .35, r2));
          col = mix(col, vec3(l) * vec3(1.1,.6,.6), uLow * .6);
          col *= 1. - uVig * (.4 + .6 * uPost) * smoothstep(.15, .7, r2 * 1.5);
          col *= vec3(1.03, 1., .97);
          col += (h(uv * 731. + uTime) - .5) * .01 * uPost;
          col = mix(col, uFlashC * 2.2, uFlash * .55);
          gl_FragColor = vec4(col, 1.);
        }`
    });
    comp.addPass(this.final);
    comp.addPass(new OutputPass());
  },

  // —— 发射接口 ——
  burst(p, color, n, speed, size, life, grav = 0, drag = 2, additive = true) {
    const sys = additive ? this.glow : this.dust, c = color.isColor ? color : new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const v = _v1.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.3, 1));
      sys.emit(p, v, c, life * rand(0.6, 1.2), size * rand(0.7, 1.3), size * 0.1, grav, drag);
    }
  },
  spark(p, nrm, color, n = 10, speed = 9) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const v = _v1.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().add(_v2.copy(nrm).multiplyScalar(1.3)).normalize().multiplyScalar(speed * rand(0.4, 1.2));
      this.glow.emit(p, v, c, rand(0.15, 0.45), rand(0.05, 0.12), 0.01, 14, 3);
    }
    this.glow.emit(p, _v1.set(0, 0, 0), c, 0.08, 0.7, 0.2);
    for (let i = 0; i < 3; i++) this.dust.emit(p, _v1.copy(nrm).multiplyScalar(rand(0.5, 1.5)).add(_v2.set(rand(-.4, .4), rand(0, .5), rand(-.4, .4))), new THREE.Color('#d8cfc8'), rand(0.6, 1.1), 0.25, 0.9, -0.3, 2);
  },
  tracer(a, b, color, w = 0.025, life = 0.07) {
    const t = this.tracers.find(t => t.life <= 0) || this.tracers[0];
    const m = t.m, L = a.distanceTo(b);
    m.position.copy(a); m.lookAt(b); m.scale.set(w, w, L);
    m.material.color.set(color); m.material.opacity = 1; m.visible = true;
    t.life = t.max = life; t.w = w;
  },
  decal(p, n) {
    const d = this.decals[this.decalI++ % this.decals.length];
    d.m.position.copy(p).addScaledVector(n, 0.01);
    d.m.lookAt(_v1.copy(p).add(n)); d.m.rotateZ(rand(0, TAU));
    const s = rand(0.25, 0.4); d.m.scale.setScalar(s);
    d.m.visible = true; d.life = 12; d.m.material.opacity = 1; d.e.material.opacity = 1;
  },
  shatter(p, colors, n, force = 6, scale = 1) {
    for (let i = 0; i < n; i++) {
      if (this.shards.length >= this.shardMax) this.shards.shift();
      const c = new THREE.Color(pick(colors));
      this.shards.push({
        p: p.clone().add(_v1.set(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4)).multiplyScalar(scale)),
        v: new V3(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).normalize().multiplyScalar(force * rand(0.4, 1.2)),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6))),
        av: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), as: rand(4, 14),
        s: rand(0.6, 1.8) * scale, life: rand(1.6, 2.8), c
      });
    }
  },
  ring(p, color, maxR, life = 0.5, horizontal = true, width = 1) {
    const r = this.rings.find(r => r.life <= 0) || this.rings[0];
    r.m.position.copy(p); r.m.material.color.set(color); r.m.visible = true;
    if (horizontal) r.m.rotation.set(-Math.PI / 2, 0, 0); else r.m.quaternion.copy(G.camera.quaternion);
    r.life = r.max = life; r.maxR = maxR;
  },
  beam(a, b, color, w = 0.08, life = 0.25) {
    const bm = this.beams.find(x => x.life <= 0) || this.beams[0];
    bm.m.position.copy(a); bm.m.lookAt(b); bm.m.scale.set(w, w, a.distanceTo(b));
    bm.m.material.color.set(color); bm.m.visible = true; bm.life = bm.max = life; bm.w = w;
  },
  // 闪电：折线 + 抖动重绘 + 沿线辉光
  bolt(a, b, color, life = 0.12) {
    if (!this.bolts) {
      this.bolts = [];
      for (let i = 0; i < 14; i++) {
        const mk = c => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); l.frustumCulled = false; l.visible = false; G.scene.add(l); return l; };
        this.bolts.push({ core: mk('#ffffff'), outer: mk('#8fd8ff'), life: 0, a: new V3(), b: new V3() });
      }
    }
    const bo = this.bolts.find(x => x.life <= 0) || this.bolts[0];
    bo.a.copy(a); bo.b.copy(b); bo.life = bo.max = life; bo.core.visible = bo.outer.visible = true;
    bo.outer.material.color.set(color);
    this.jitterBolt(bo);
    const L = a.distanceTo(b), c = new THREE.Color(color);
    for (let i = 0; i < Math.min(14, L * 1.2); i++) this.glow.emit(_v1.lerpVectors(a, b, Math.random()), _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), c, rand(0.08, 0.2), rand(0.08, 0.18), 0.01);
    this.light(b, color, 40, 0.06);
  },
  jitterBolt(bo) {
    const L = bo.a.distanceTo(bo.b), amp = Math.min(0.9, L * 0.08);
    for (const [ln, k] of [[bo.core, 0.5], [bo.outer, 1]]) {
      const p = ln.geometry.attributes.position;
      for (let i = 0; i < 10; i++) {
        const t = i / 9, j = i === 0 || i === 9 ? 0 : amp * k;
        _v1.lerpVectors(bo.a, bo.b, t); p.setXYZ(i, _v1.x + rand(-j, j), _v1.y + rand(-j, j), _v1.z + rand(-j, j));
      }
      p.needsUpdate = true;
    }
  },
  // 爆炸视觉：火球 + 烟 + 冲击环 + 碎屑 + 焦痕
  explosion(c, R, color = '#ff7a3c', big = 1) {
    this.burst(c, color, 70 * big, R * 2.4, 0.45, 0.6, 2, 3);
    this.burst(c, '#ffe7a8', 40 * big, R * 1.4, 0.3, 0.35, 0, 4);
    this.burst(c, '#4a3a3a', 26 * big, R * 0.7, 1.2, 1.8, -1.2, 1.4, false);
    for (let i = 0; i < 16 * big; i++) this.glow.emit(c, _v1.set(rand(-1, 1), rand(0.3, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(8, 18)), new THREE.Color('#ffb36b'), rand(0.5, 0.9), 0.08, 0.02, 20, 0.5);
    this.ring(c.clone().setY(c.y + 0.1), '#ffb36b', R * 1.1, 0.4, true); this.ring(c, color, R * 0.9, 0.35, false);
    this.light(c, color, 260 * big, 0.3);
    const gh = World.groundHeight(c.x, c.z, c.y + 0.5, 0.1);
    if (c.y - gh < 1.5 && gh > -50) { const d = this.decals[this.decalI++ % this.decals.length]; d.m.position.set(c.x, gh + 0.02, c.z); d.m.lookAt(c.x, gh + 1, c.z); d.m.rotateZ(rand(0, TAU)); d.m.scale.setScalar(R * 0.55); d.m.visible = true; d.life = 12; d.m.material.opacity = 1; d.e.material.opacity = 1; }
    this.zoom(0.3 * big);
  },
  light(p, color, intensity, life = 0.08) {
    const L = this.lights.reduce((a, b) => (a.life < b.life ? a : b));
    L.l.position.copy(p); L.l.color.set(color); L.l.intensity = intensity; L.i0 = intensity; L.life = L.max = life;
  },
  number(p, text, cls) {
    if (settings.nums === "0") return;
    const el = document.createElement('div'); el.className = "dn " + (cls || ""); el.textContent = text;
    $('nums').appendChild(el);
    this.nums.push({ el, p: p.clone().add(_v1.set(rand(-.3, .3), rand(0, .3), rand(-.3, .3))), life: 0.8 });
    if (this.nums.length > 40) { const n = this.nums.shift(); n.el.remove(); }
  },
  shake(a) { this.trauma = Math.min(1, this.trauma + a * (settings.shake ?? 1)); },
  zoom(a) { this.zoomV = Math.min(1.4, Math.max(this.zoomV || 0, a)); },
  flash(a, color) { this.flashV = Math.min(1, Math.max(this.flashV || 0, a)); this.final.uniforms.uFlashC.value.set(color || "#ffffff"); },

  update(dt, t) {
    this.glow.update(dt); this.dust.update(dt);
    for (const tr of this.tracers) if (tr.life > 0) {
      tr.life -= dt; const k = Math.max(tr.life / tr.max, 0);
      tr.m.material.opacity = k; tr.m.scale.x = tr.m.scale.y = tr.w * (0.4 + k * 0.6);
      if (tr.life <= 0) tr.m.visible = false;
    }
    for (const d of this.decals) if (d.life > 0) {
      d.life -= dt; d.e.material.opacity = Math.max(0, 1 - (12 - d.life) / 1.2);
      if (d.life < 2) d.m.material.opacity = d.life / 2;
      if (d.life <= 0) d.m.visible = false;
    }
    // 碎片物理
    const M = new THREE.Matrix4(), sc = new V3(), dq = new THREE.Quaternion();
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.life -= dt;
      if (s.life <= 0) { this.shards.splice(i, 1); continue; }
      s.v.y -= 18 * dt; s.p.addScaledVector(s.v, dt);
      const gh = World.groundHeight(s.p.x, s.p.z, s.p.y + 0.3, 0.05);
      if (s.p.y < gh + 0.05) { s.p.y = gh + 0.05; s.v.y = -s.v.y * 0.35; s.v.x *= 0.6; s.v.z *= 0.6; s.as *= 0.6; }
      dq.setFromAxisAngle(s.av, s.as * dt); s.q.premultiply(dq);
    }
    const n = this.shards.length;
    for (let i = 0; i < n; i++) {
      const s = this.shards[i], k = Math.min(1, s.life / 0.5);
      M.compose(s.p, s.q, sc.setScalar(s.s * k)); this.shardMesh.setMatrixAt(i, M); this.shardMesh.setColorAt(i, s.c);
    }
    this.shardMesh.count = n; this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
    for (const r of this.rings) if (r.life > 0) {
      r.life -= dt; const k = 1 - r.life / r.max;
      r.m.scale.setScalar(0.2 + r.maxR * (1 - Math.pow(1 - k, 3))); r.m.material.opacity = (1 - k) * 0.9;
      if (r.life <= 0) r.m.visible = false;
    }
    for (const b of this.beams) if (b.life > 0) {
      b.life -= dt; const k = b.life / b.max;
      b.m.material.opacity = k; b.m.scale.x = b.m.scale.y = b.w * (0.3 + k * 0.7);
      if (b.life <= 0) b.m.visible = false;
    }
    for (const L of this.lights) if (L.life > 0) { L.life -= dt; L.l.intensity = L.i0 * Math.max(0, L.life / L.max); }
    if (this.bolts) for (const bo of this.bolts) if (bo.life > 0) {
      bo.life -= dt; const k = Math.max(0, bo.life / bo.max);
      bo.core.material.opacity = k; bo.outer.material.opacity = k * 0.8;
      if (Math.random() < 0.5) this.jitterBolt(bo);
      if (bo.life <= 0) bo.core.visible = bo.outer.visible = false;
    }
    // 伤害数字跟随世界坐标
    const w = innerWidth, h = innerHeight;
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.life -= dt;
      if (n.life <= 0) { n.el.remove(); this.nums.splice(i, 1); continue; }
      const v = _v1.copy(n.p).project(G.camera);
      if (v.z > 1) { n.el.style.display = 'none'; continue; }
      n.el.style.display = ''; n.el.style.left = ((v.x + 1) / 2 * w) + 'px'; n.el.style.top = ((1 - v.y) / 2 * h) + 'px';
    }
    // 后期参数
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.damagePulse = Math.max(0, this.damagePulse - dt * 1.8);
    this.aberr = Math.max(0, this.aberr - dt * 4);
    const u = this.final.uniforms;
    u.uTime.value = t; u.uAberr.value = this.aberr; u.uDamage.value = Math.min(1, this.damagePulse);
    u.uEcho.value = damp(u.uEcho.value, this.echoAmt, 10, dt);
    u.uLow.value = damp(u.uLow.value, Player.hp < 30 && Player.alive ? 1 - Player.hp / 30 : 0, 4, dt);
    this.zoomV = Math.max(0, (this.zoomV || 0) - dt * 3.2); this.flashV = Math.max(0, (this.flashV || 0) - dt * 4);
    u.uZoom.value = this.zoomV; u.uFlash.value = this.flashV;
  }
};
