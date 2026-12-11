// ================= 环境氛围：风、光尘、飞鸟、瀑布、旗帜、水晶、天灯、遗迹 =================
const Ambient = {
  uTime: { value: 0 }, birds: [], lanterns: [], falls: [], ready: false,
  init() { this.ready = true; this.build(World.mapId); },
  // 每张地图各自的环境氛围（全部挂在 World.root 下，切图时随之清理）
  build(id) {
    this.birds = []; this.lanterns = []; this.falls = []; this.lanternMesh = null; this.snow = null; this.embers = null;
    this.motes(id);
    if (id === 'atrium') {
      this.wind(); this.flock(); this.waterfalls(); this.banners(); this.crystals(); this.skyLanterns(); this.ruins();
    } else if (id === 'frost') {
      this.snowfall(); this.riftCrystals(); this.floaters('#bfe6ff', '#4fc8ff', new THREE.OctahedronGeometry(0.5, 0), 36);
    } else {
      this.emberField(); this.floaters('#ff9a4a', '#ff4a1a', new THREE.DodecahedronGeometry(0.45, 0), 30);
    }
  },
  // 下雪（GPU 循环下落）
  snowfall() {
    const N = Math.round(2200 * GFX.cur.particles), pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = rand(-60, 60); pos[i * 3 + 1] = rand(0, 40); pos[i * 3 + 2] = rand(-60, 60); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: this.uTime, uScale: { value: 500 }, uCam: { value: new V3() } },
      vertexShader: `attribute float aSeed; uniform float uTime, uScale; uniform vec3 uCam; varying float vA;
        void main(){ vec3 p = position; float s = aSeed * 60.;
          p.y = mod(p.y - uTime * (1.2 + aSeed * 1.4), 40.) - 4.;
          p.x += sin(uTime * .6 + s) * 1.5 + uTime * .8; p.z += cos(uTime * .5 + s * 1.3) * 1.2;
          p.xz = uCam.xz + mod(p.xz - uCam.xz + 60., 120.) - 60.;
          vec4 mv = modelViewMatrix * vec4(p, 1.); float d = -mv.z;
          vA = smoothstep(70., 8., d) * .85;
          gl_PointSize = (.06 + aSeed * .07) * uScale / max(d, .5); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.), smoothstep(.5, .1, d) * vA); }`
    });
    this.snow = m;
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; World.add(pts);
  },
  // 熔岩余烬上升
  emberField() {
    const N = Math.round(1400 * GFX.cur.particles), pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 80; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rand(-30, 30); pos[i * 3 + 2] = Math.sin(a) * r; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uTime, uScale: { value: 500 } },
      vertexShader: `attribute float aSeed; uniform float uTime, uScale; varying float vA; varying vec3 vC;
        void main(){ vec3 p = position; float s = aSeed * 50.;
          p.y = mod(p.y + uTime * (1. + aSeed * 2.) + 30., 60.) - 30.;
          p.x += sin(uTime * .7 + s) * 2.; p.z += cos(uTime * .55 + s) * 2.;
          vec4 mv = modelViewMatrix * vec4(p, 1.); float d = -mv.z;
          vA = (.4 + .6 * sin(uTime * 4. + s)) * smoothstep(110., 20., d) * smoothstep(-30., -20., p.y) * smoothstep(30., 15., p.y);
          vC = mix(vec3(1.6, .45, .1), vec3(1.6, 1., .4), aSeed);
          gl_PointSize = (.05 + aSeed * .07) * uScale / max(d, .5); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC, smoothstep(.5, 0., d) * vA); }`
    });
    this.embers = m;
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; World.add(pts);
  },
  // 裂谷壁上的发光冰晶
  riftCrystals() {
    const M = World.mats;
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU), inner = Math.random() < 0.5, r = inner ? rand(14.6, 15.4) : rand(22.6, 23.4), y = -rand(1.5, 14);
      const grp = new THREE.Group();
      for (let k = 0; k < randi(3, 5); k++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), M.iceGlow); const h = rand(1.2, 3); m.scale.set(1, h, 1); m.position.set(rand(-0.4, 0.4), 0, rand(-0.4, 0.4)); m.rotation.set(rand(-0.6, 0.6), 0, (inner ? -1 : 1) * rand(0.6, 1.3)); grp.add(m); }
      grp.position.set(Math.cos(a) * r, y, Math.sin(a) * r); grp.rotation.y = -a; World.add(grp);
    }
  },
  // 远处缓缓上升/漂浮的发光体（浮庭：天灯；霜峡：冰晶；熔铸：余烬块）
  floaters(color, emissive, geo, N) {
    const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 2.6, roughness: 0.4, flatShading: true }); mat.userData.mapOwned = true;
    this.lanternMesh = new THREE.InstancedMesh(geo, mat, N); this.lanternMesh.frustumCulled = false;
    for (let i = 0; i < N; i++) { const a = rand(0, TAU); this.lanterns.push({ a, r: rand(75, 230), y: rand(-30, 90), sp: rand(0.3, 0.8), ph: rand(0, TAU), s: rand(0.8, 2) }); }
    World.add(this.lanternMesh);
  },
  // 草丛随风摆动（GPU）
  wind() {
    const patch = mat => {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = this.uTime;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 ip = vec3(0.);
          #endif
          float hk = max(position.y, 0.) * 1.6;
          float wv = sin(uTime * 1.8 + ip.x * .35 + ip.z * .27) * .55 + sin(uTime * 3.3 + ip.x * .9 + ip.z * .4) * .2;
          transformed.x += wv * hk * .32; transformed.z += wv * hk * .18;`);
      };
      mat.needsUpdate = true;
    };
    if (World.tufts) patch(World.tufts.material);
    if (World.flowers) patch(World.flowers.material);
  },
  // 漂浮光尘
  motes(id) {
    const N = Math.round(600 * GFX.cur.particles), pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 70; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rand(0.3, 16); pos[i * 3 + 2] = Math.sin(a) * r; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uTime, uScale: { value: 500 }, uC1: { value: new V3(...({ atrium: [1.2, .85, .5], frost: [.8, 1, 1.3], forge: [1.6, .5, .15] }[id])) }, uC2: { value: new V3(...({ atrium: [.5, 1, 1.05], frost: [.6, .8, 1.4], forge: [1.4, .9, .3] }[id])) } },
      vertexShader: `attribute float aSeed; uniform float uTime, uScale; uniform vec3 uC1, uC2; varying float vA; varying vec3 vC;
        void main(){ vec3 p = position; float s = aSeed * 50.;
          p += vec3(sin(uTime * .3 + s) * 1.8, sin(uTime * .45 + s * 1.3) * .9, cos(uTime * .25 + s * .7) * 1.8);
          vec4 mv = modelViewMatrix * vec4(p, 1.); float d = -mv.z;
          vA = (.5 + .5 * sin(uTime * 2. + s)) * smoothstep(90., 20., d);
          vC = aSeed > .7 ? uC2 : uC1;
          gl_PointSize = (.07 + aSeed * .05) * uScale / max(d, .5); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d) * vA; gl_FragColor = vec4(vC * 1.6, a); }`
    });
    this.moteMat = m;
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; World.add(pts);
  },
  // 飞鸟群
  flock() {
    const mat = new THREE.MeshBasicMaterial({ color: '#4b3a52', side: THREE.DoubleSide });
    const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, 1.1, 0, 0.05], 3));
    for (let f = 0; f < 3; f++) {
      const cx = rand(-60, 60), cz = rand(-60, 60), R = rand(90, 150), h = rand(32, 60), sp = rand(0.05, 0.09) * pick([-1, 1]);
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Group();
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 4).rotateX(Math.PI / 2), mat); b.add(body);
        const wl = new THREE.Mesh(wingG, mat), wr = new THREE.Mesh(wingG, mat); wr.scale.x = -1; b.add(wl); b.add(wr);
        b.scale.setScalar(rand(1.2, 1.8)); World.add(b);
        this.birds.push({ b, wl, wr, cx, cz, R: R + rand(-8, 8), h: h + rand(-4, 4), sp, ph: rand(0, TAU), off: i * 0.06 + rand(0, 0.03), fl: rand(7, 10) });
      }
    }
  },
  waterfalls() {
    const waterMat = new THREE.MeshStandardMaterial({ color: '#7fd9e8', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.82, envMapIntensity: 1.3 });
    const fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 uv = vec2(vUv.x * 6., vUv.y * 10. + uTime * 2.6);
          float s = n(uv) * .6 + n(uv * 2.3 + 3.) * .4;
          float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
          float fade = smoothstep(0., .45, vUv.y);
          vec3 c = mix(vec3(.55, .85, .95), vec3(1.15, 1.15, 1.2), smoothstep(.45, .8, s));
          gl_FragColor = vec4(c, (.35 + s * .6) * edge * fade * .9);
        }`
    });
    this.fallMat = fallMat;
    for (const a of [1.95, 5.1]) {
      const ca = Math.cos(a), sa = Math.sin(a);
      // 泉池
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40).rotateX(-Math.PI / 2), waterMat); pool.position.set(ca * 40.5, 0.04, sa * 40.5); World.add(pool);
      for (let k = 0; k < 14; k++) { const ang = k / 14 * TAU; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.35, 0.55), 0), World.mats.rock); st.position.set(pool.position.x + Math.cos(ang) * 3.5, 0.15, pool.position.z + Math.sin(ang) * 3.5); st.castShadow = true; if (Math.abs(((ang - a + TAU) % TAU) - 0) > 0.6 && Math.abs(((ang - a + TAU) % TAU) - TAU) > 0.6) World.add(st); }
      // 溪流
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.5).rotateX(-Math.PI / 2), waterMat);
      stream.position.set(ca * 44.2, 0.05, sa * 44.2); stream.rotation.y = -a + Math.PI / 2; World.add(stream);
      // 瀑布
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 44, 1, 8), fallMat);
      fall.position.set(ca * 47.2, -22, sa * 47.2); fall.rotation.y = -a + Math.PI / 2; World.add(fall);
      const fall2 = fall.clone(); fall2.scale.set(0.7, 1, 1); fall2.position.set(ca * 47.6, -22.5, sa * 47.6); World.add(fall2);
      this.falls.push(new V3(ca * 47.2, 0, sa * 47.2));
    }
  },
  banners() {
    const tex = makeCanvasTex(128, 320, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2bb3c8'); gr.addColorStop(1, '#173a63'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e9b45c'; g.fillRect(0, 0, w, 10); g.fillRect(8, 14, w - 16, 3);
      g.strokeStyle = '#ffd27a'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 70); g.lineTo(100, 120); g.lineTo(64, 170); g.lineTo(28, 120); g.closePath(); g.stroke();
      g.fillStyle = '#bff8ff'; g.beginPath(); g.moveTo(64, 98); g.lineTo(80, 120); g.lineTo(64, 142); g.lineTo(48, 120); g.closePath(); g.fill();
      for (let i = 1; i <= 3; i++) { g.strokeStyle = `rgba(255,210,122,${0.6 / i})`; g.beginPath(); g.arc(64, 120, 44 + i * 10, -0.6, 0.6); g.stroke(); g.beginPath(); g.arc(64, 120, 44 + i * 10, Math.PI - 0.6, Math.PI + 0.6); g.stroke(); }
      g.fillStyle = '#ffe8c0'; g.font = 'bold 30px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.fillText('回', 64, 225); g.fillText('响', 64, 262);
      g.beginPath(); g.moveTo(0, h); g.lineTo(w / 2, h - 30); g.lineTo(w, h); g.fillStyle = '#000'; g.globalCompositeOperation = 'destination-out'; g.fill();
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8, transparent: true, alphaTest: 0.5 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = (1. - uv.y); float ph = modelMatrix[3][0] * .3 + modelMatrix[3][2] * .2;
        transformed.z += sin(uTime * 2.6 + uv.y * 4. + ph) * .22 * k + sin(uTime * 5.1 + uv.x * 3. + ph) * .05 * k;`);
    };
    const geo = new THREE.PlaneGeometry(1.3, 3.2, 6, 14).translate(0, -1.6, 0);
    const pole = new THREE.CylinderGeometry(0.06, 0.08, 6, 8);
    const spots = [[30, 4, 30, -Math.PI / 4], [-30, 4, 30, Math.PI / 4], [30, 4, -30, -Math.PI * 3 / 4], [-30, 4, -30, Math.PI * 3 / 4], [66 + 5.5, 2, 5.5, -Math.PI / 2], [-66 - 5.5, 2, -5.5, Math.PI / 2]];
    for (const [x, y, z, ry] of spots) {
      const p = new THREE.Mesh(pole, World.mats.gold); p.position.set(x, y + 3, z); p.castShadow = true; World.add(p);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), World.mats.warm); top.position.set(x, y + 6.1, z); World.add(top);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6).rotateZ(Math.PI / 2), World.mats.gold); bar.position.set(x, y + 5.7, z); bar.rotation.y = ry; World.add(bar);
      const b = new THREE.Mesh(geo, mat); b.position.set(x, y + 5.65, z); b.rotation.y = ry; b.castShadow = true; World.add(b);
    }
  },
  crystals() {
    const mats = [new THREE.MeshStandardMaterial({ color: '#9ff4ff', emissive: '#3fd8ee', emissiveIntensity: 1.3, roughness: 0.1, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.9 }),
                  new THREE.MeshStandardMaterial({ color: '#ffc4dc', emissive: '#ff7fb0', emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.9 })];
    const cluster = (x, y, z, s, down, mat) => {
      const grp = new THREE.Group();
      const n = randi(4, 7);
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), mat);
        const h = rand(1.6, 3.6) * (i === 0 ? 1.4 : 1);
        m.scale.set(1, h, 1); m.position.set(rand(-0.6, 0.6), (down ? -1 : 1) * h * 0.3, rand(-0.6, 0.6));
        m.rotation.set(rand(-0.4, 0.4), rand(0, TAU), rand(-0.4, 0.4)); m.castShadow = !down; grp.add(m);
      }
      grp.position.set(x, y, z); grp.scale.setScalar(s); World.add(grp);
      return grp;
    };
    let placed = 0, tries = 0;
    while (placed < 9 && tries++ < 300) {
      const a = rand(0, TAU), r = rand(34, 44), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) > 17 && Math.abs(x) < 33 && Math.abs(z) > 17 && Math.abs(z) < 33) continue;
      if (Math.abs(x) < 7 || Math.abs(z) < 7) continue;
      if (World.colliders.some(c => x > c.min.x - 2.5 && x < c.max.x + 2.5 && z > c.min.z - 2.5 && z < c.max.z + 2.5)) continue;
      if (this.falls.some(f => Math.hypot(f.x - x, f.z - z) < 10)) continue;
      cluster(x, 0, z, rand(0.8, 1.2), false, pick(mats)); placed++;
      World.colliders.push({ min: new V3(x - 0.7, 0, z - 0.7), max: new V3(x + 0.7, 2.2, z + 0.7) });
    }
    for (let i = 0; i < 16; i++) { const a = rand(0, TAU), r = rand(10, 38); cluster(Math.cos(a) * r, -rand(6, 20) * (1 - r / 60), Math.sin(a) * r, rand(1.2, 2.4), true, pick(mats)); }
    for (const s of [1, -1]) cluster(66 * s - 3 * s, 2, -5, 0.9, false, mats[0]);
  },
  skyLanterns() {
    const N = 46, geo = new THREE.CylinderGeometry(0.32, 0.24, 0.6, 8);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffcf8a', emissive: '#ff9a3c', emissiveIntensity: 3.2, roughness: 0.6 });
    this.lanternMesh = new THREE.InstancedMesh(geo, mat, N); this.lanternMesh.frustumCulled = false;
    for (let i = 0; i < N; i++) { const a = rand(0, TAU); this.lanterns.push({ a, r: rand(75, 230), y: rand(-30, 90), sp: rand(0.5, 1.1), ph: rand(0, TAU), s: rand(0.8, 1.6) }); }
    World.add(this.lanternMesh);
  },
  ruins() {
    const M = World.mats;
    const fallen = (x, z, ry, len) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, len, 10).rotateZ(Math.PI / 2), M.stoneDark);
      m.position.set(x, 0.62, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; World.add(m);
      const dx = Math.abs(Math.cos(ry)) * len / 2 + 0.5, dz = Math.abs(Math.sin(ry)) * len / 2 + 0.5;
      World.colliders.push({ min: new V3(x - dx, 0, z - dz), max: new V3(x + dx, 1.2, z + dz) });
    };
    const stub = (x, y, z, h) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, h, 10), M.stone); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; World.add(m);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 10), M.gold); cap.position.set(x, y + 0.1, z); World.add(cap);
      World.colliders.push({ min: new V3(x - 0.75, y, z - 0.75), max: new V3(x + 0.75, y + h, z + 0.75) });
    };
    fallen(-36.5, 15, 0.4, 4.5); fallen(36.5, -15, 0.4, 4.5);
    stub(-38, 0, -16, 1.8); stub(38, 0, 16, 2.4); stub(15, 0, 38.5, 1.4); stub(-15, 0, -38.5, 2.1);
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU), r = rand(31, 45), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (World.colliders.some(c => x > c.min.x - 1 && x < c.max.x + 1 && z > c.min.z - 1 && z < c.max.z + 1)) continue;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.2, 0.45), 0), M.stoneDark); rk.position.set(x, 0.12, z); rk.rotation.set(rand(0, 3), rand(0, 3), 0); rk.castShadow = true; World.add(rk);
    }
  },
  update(dt, t) {
    this.uTime.value = t;
    const sc = G.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(G.camera.fov) / 2));
    for (const m of [this.moteMat, this.snow, this.embers]) if (m) m.uniforms.uScale.value = sc;
    if (this.snow) this.snow.uniforms.uCam.value.copy(G.camera.position);
    for (const b of this.birds) {
      const a = b.ph + t * b.sp - b.off * Math.sign(b.sp) * 3;
      b.b.position.set(b.cx + Math.cos(a) * b.R, b.h + Math.sin(t * 0.4 + b.ph) * 3, b.cz + Math.sin(a) * b.R);
      b.b.rotation.y = -a - (b.sp > 0 ? 0 : Math.PI);
      const fl = Math.sin(t * b.fl + b.ph) * 0.7; b.wl.rotation.z = fl; b.wr.rotation.z = -fl;
    }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3();
    for (let i = 0; i < this.lanterns.length; i++) {
      const L = this.lanterns[i];
      L.y += dt * L.sp; if (L.y > 110) { L.y = -35; L.a = rand(0, TAU); }
      const a = L.a + Math.sin(t * 0.05 + L.ph) * 0.05;
      q.setFromAxisAngle(UP, t * 0.2 + L.ph);
      M.compose(_v1.set(Math.cos(a) * L.r + Math.sin(t * 0.3 + L.ph) * 2, L.y, Math.sin(a) * L.r), q, s.setScalar(L.s));
      this.lanternMesh.setMatrixAt(i, M);
    }
    if (this.lanternMesh) this.lanternMesh.instanceMatrix.needsUpdate = true;
    // 熔铸神殿：火盆与熔岩池的火焰
    if (World.mapId === "forge" && World.fires) for (const f of World.fires) if (Math.random() < 0.5) FX.glow.emit(_v1.set(f.x + rand(-.4, .4), f.y, f.z + rand(-.4, .4)), _v2.set(rand(-.3, .3), rand(1.5, 3), rand(-.3, .3)), new THREE.Color(Math.random() < 0.6 ? "#ff7a3c" : "#ffd27a"), rand(0.4, 0.8), rand(0.25, 0.45), 0.02, -1, 1);
    // 瀑布水雾
    if (Math.random() < 0.6) for (const f of this.falls) FX.dust.emit(_v1.set(f.x + rand(-1.5, 1.5), rand(-2, 0.2), f.z + rand(-1.5, 1.5)), _v2.set(rand(-.4, .4), rand(-1.5, -0.5), rand(-.4, .4)), new THREE.Color('#e8f6ff'), 1.4, 0.4, 1.4, 0.4, 0.8);
  }
};
