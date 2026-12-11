// ================= 世界：渲染器、天空、三张地图、碰撞 =================
const SUN_DIR = new V3(-0.62, 0.26, -0.74).normalize();
const STEP_H = 0.55;

// 值噪声
function hash3(x, y, z) { let h = x * 374761393 + y * 668265263 + z * 2147483647; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xffff) / 0xffff; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), L(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
           L(L(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), L(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
}
const fbm3 = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.15;

// 每张地图的光照与色调
const THEMES = {
  atrium: { zen: [.30, .42, .72], mid: [.90, .60, .62], hor: [1, .80, .60], low: [.86, .62, .66], sunC: [1, .72, .45], sunDir: [-0.62, 0.26, -0.74],
    cShade: [.70, .60, .80], cLit: [1, .84, .74], fog: '#e9b7a6', fogNear: 90, fogFar: 520, sun: '#ffd3a8', sunI: 2.5, hemiS: '#bcd2ff', hemiG: '#e8b08c', hemiI: 0.55, exposure: 0.9,
    stone: '#fff6ec', stoneDark: '#e2cdb9', marble: '#fffaf4', accent: '#2fd8e8', accentE: '#3fe6f5', ground: 'grass', dust: '#d8c6b0', cloud: '#fff2ec', cloudE: '#ffb7a2', aurora: 0, lava: 0, envGround: '#d9a58c' },
  frost: { zen: [.07, .12, .30], mid: [.28, .40, .66], hor: [.72, .84, .96], low: [.42, .52, .72], sunC: [.85, .92, 1], sunDir: [0.55, 0.3, -0.62],
    cShade: [.42, .52, .74], cLit: [.92, .96, 1], fog: '#a9bfdc', fogNear: 60, fogFar: 430, sun: '#e4eeff', sunI: 2.0, hemiS: '#d2e6ff', hemiG: '#7f93b8', hemiI: 0.8, exposure: 0.95,
    stone: '#eef4ff', stoneDark: '#c5d3ea', marble: '#f6faff', accent: '#7fd8ff', accentE: '#6fd0ff', ground: 'snow', dust: '#eef6ff', cloud: '#eef4ff', cloudE: '#9fbfff', aurora: 1, lava: 0, envGround: '#b8c8e6' },
  forge: { zen: [.07, .04, .07], mid: [.32, .11, .08], hor: [.95, .42, .18], low: [.55, .18, .07], sunC: [1, .5, .2], sunDir: [0.35, 0.42, 0.72],
    cShade: [.2, .1, .1], cLit: [.5, .3, .25], fog: '#5c2c22', fogNear: 50, fogFar: 390, sun: '#ffb07a', sunI: 1.7, hemiS: "#ffb38a", hemiG: "#5a2a1c", hemiI: 0.85, exposure: 1.05,
    stone: '#8e7f77', stoneDark: '#5c504c', marble: '#a39189', accent: '#ff7a3c', accentE: '#ff6a2a', ground: 'ash', dust: '#6a5a54', cloud: '#3a2a2a', cloudE: '#ff5a2a', aurora: 0, lava: 1, envGround: '#3a1a10' },
};

const World = {
  colliders: [], ramps: [], islands: [], pads: [], anim: [], hazards: [], vents: [], icePatches: [], portals: [],
  playerSpawns: [], pvpSpawns: [], enemySpawns: [], perches: [], groundSpawns: [],
  mats: {}, mapId: null, killY: -28, theme: THEMES.atrium,

  initRenderer() {
    const canvas = $('gl');
    const r = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.9;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setPixelRatio(GFX.pixelRatio());
    G.scene = new THREE.Scene();
    G.camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.15, 2500);
    G.camera.rotation.order = 'YXZ';
    G.scene.add(G.camera);
    G.vmScene = new THREE.Scene();
    G.vmCamera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10);
    G.scene.fog = new THREE.Fog(new THREE.Color('#e9b7a6'), 90, 520);
    addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      G.camera.aspect = G.vmCamera.aspect = innerWidth / innerHeight;
      G.camera.updateProjectionMatrix(); G.vmCamera.updateProjectionMatrix();
      if (G.composer) G.composer.setSize(innerWidth, innerHeight);
      if (FX.bloom) FX.bloom.resolution.set(innerWidth, innerHeight);
    });
  },
  add(o) { this.root.add(o); return o; },

  // 常驻部分：材质、天空、灯光、核心、云海；地图部分由 loadMap 构建
  build() {
    const S = G.scene;
    this.makeMaterials();
    this.makeSky();
    const hemi = this.hemi = new THREE.HemisphereLight("#bcd2ff", "#e8b08c", 0.55); S.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight("#ffd3a8", 2.5);
    sun.castShadow = true;
    const sc = sun.shadow.camera; sc.left = -78; sc.right = 78; sc.top = 78; sc.bottom = -78; sc.near = 10; sc.far = 320;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 3;
    S.add(sun); S.add(sun.target);
    G.vmScene.add(this.vmHemi = new THREE.HemisphereLight('#ffe6cc', '#7a8cb0', 1.2));
    const vs = this.vmSun = new THREE.DirectionalLight('#ffd3a8', 2.4); vs.position.set(-1, 2, 1.5); G.vmScene.add(vs);
    const vf = new THREE.DirectionalLight('#9fdcff', 0.9); vf.position.set(2, -0.5, -1); G.vmScene.add(vf);
    this.buildCore();
    this.buildSea();
    this.root = new THREE.Group(); S.add(this.root);
    this.loadMap(settings.map || 'atrium');
  },

  // —— 地图切换 ——
  loadMap(id) {
    if (!MAPS.some(m => m.id === id)) id = 'atrium';
    if (this.mapId === id) return;
    this.mapId = id; G.map = id;
    // 清理旧地图
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.userData && o.material.userData.mapOwned) [].concat(o.material).forEach(m => m.dispose()); });
    G.scene.remove(this.root); this.root = new THREE.Group(); G.scene.add(this.root);
    this.colliders = []; this.ramps = []; this.islands = []; this.pads = []; this.anim = []; this.hazards = []; this.vents = []; this.icePatches = []; this.portals = [];
    this.playerSpawns = []; this.pvpSpawns = []; this.enemySpawns = []; this.perches = []; this.groundSpawns = [];
    this.tufts = this.flowers = null; this.fogA = null; this.dusk = 0; this.fires = [];
    this.applyTheme(THEMES[id]);
    if (id === 'atrium') this.buildAtrium(); else if (id === 'frost') this.buildFrost(); else this.buildForge();
    this.radarRects = this.colliders.filter(c => c.max.x - c.min.x >= 6 && c.max.z - c.min.z >= 6 && c.max.y >= 3);
    this.buildDecor();
    this.buildClouds();
    this.makeEnv();
    if (typeof Ambient !== 'undefined' && Ambient.ready) Ambient.build(id);
    if (typeof Pickups !== 'undefined') Pickups.spots = this.pickSpots;
    if (G.renderer) GFX.apply(false);
  },
  applyTheme(T) {
    this.theme = T;
    const lin = a => new V3(Math.pow(a[0], 2.2), Math.pow(a[1], 2.2), Math.pow(a[2], 2.2));
    const u = this.skyMat.uniforms;
    u.uZen.value = lin(T.zen); u.uMid.value = lin(T.mid); u.uHor.value = lin(T.hor); u.uLow.value = lin(T.low); u.uSunC.value = lin(T.sunC);
    u.uCShade.value = lin(T.cShade); u.uCLit.value = lin(T.cLit); u.uAurora.value = T.aurora; u.uLava.value = T.lava;
    SUN_DIR.set(T.sunDir[0], T.sunDir[1], T.sunDir[2]).normalize();
    this.sun.position.copy(SUN_DIR).multiplyScalar(140); this.sun.color.set(T.sun); this.sun.intensity = T.sunI;
    this.hemi.color.set(T.hemiS); this.hemi.groundColor.set(T.hemiG); this.hemi.intensity = T.hemiI;
    this.vmSun.color.set(T.sun); this.vmHemi.groundColor.set(T.hemiG);
    G.scene.fog.color.set(T.fog); G.scene.fog.near = T.fogNear; G.scene.fog.far = T.fogFar * GFX.cur.view;
    G.renderer.toneMappingExposure = T.exposure;
    const M = this.mats;
    M.stone.color.set(T.stone); M.stoneDark.color.set(T.stoneDark); M.marble.color.set(T.marble);
    M.teal.color.set(T.accent); M.teal.emissive.set(T.accentE);
    M.grass.map = { grass: M.grassTex, snow: M.snowTex, ash: M.ashTex }[T.ground]; M.grass.color.set('#ffffff'); M.grass.roughness = T.ground === 'snow' ? 0.7 : 0.95; M.grass.needsUpdate = true;
    const cu = this.seaMat.uniforms; cu.uShade.value = lin(T.cShade); cu.uLit.value = lin(T.cLit); cu.uLava.value = T.lava;
    this.coreLight.color.set(T.lava ? '#ffb070' : '#6fe9ff');
  },
  makeEnv() {
    const pm = new THREE.PMREMGenerator(G.renderer);
    const envScene = new THREE.Scene(); envScene.add(this.sky.clone());
    const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.theme.envGround }));
    ground.position.y = -20; envScene.add(ground);
    if (this.envTex) this.envTex.dispose();
    const env = this.envTex = pm.fromScene(envScene, 0.02).texture;
    G.scene.environment = env; G.vmScene.environment = env;
    pm.dispose(); ground.geometry.dispose();
  },

  // 世界坐标三向投影贴图：任意形状（倒角、圆柱、楼梯）都能得到均匀的石材纹理
  triplanar(mat, scale = 0.25) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTriScale = { value: scale };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriPos; varying vec3 vTriNrm;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTriPos = (modelMatrix * vec4(transformed, 1.)).xyz; vTriNrm = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTriScale; varying vec3 vTriPos; varying vec3 vTriNrm;')
        .replace('#include <map_fragment>', `
          vec3 tw = pow(abs(normalize(vTriNrm)), vec3(4.)); tw /= (tw.x + tw.y + tw.z);
          vec4 sampledDiffuseColor = texture2D(map, vTriPos.zy * uTriScale) * tw.x + texture2D(map, vTriPos.xz * uTriScale) * tw.y + texture2D(map, vTriPos.xy * uTriScale) * tw.z;
          diffuseColor *= sampledDiffuseColor;`);
    };
    mat.customProgramCacheKey = () => 'tri' + scale;
    return mat;
  },
  makeMaterials() {
    const M = this.mats;
    const stone = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#b9a690'; g.fillRect(0, 0, w, h); // 灰缝
      for (let ty = 0; ty < 4; ty++) for (let tx = -1; tx < 4; tx++) {
        const off = (ty % 2) * 64, x = tx * 128 + off + 3, y = ty * 128 + 3, l = 86 + Math.random() * 9;
        const gr = g.createLinearGradient(x, y, x + 122, y + 122);
        gr.addColorStop(0, `hsl(${30 + Math.random() * 8},${16 + Math.random() * 10}%,${l + 3}%)`);
        gr.addColorStop(1, `hsl(${28 + Math.random() * 8},${18 + Math.random() * 10}%,${l - 3}%)`);
        g.fillStyle = gr; g.beginPath(); g.roundRect ? g.roundRect(x, y, 122, 122, 6) : g.rect(x, y, 122, 122); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, y + 120); g.lineTo(x + 4, y + 4); g.lineTo(x + 120, y + 4); g.stroke();
      }
      for (let i = 0; i < 12000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '90,70,50' : '255,255,255'},${Math.random() * 0.07})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(110,90,70,.12)'; g.lineWidth = 1; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rand(-18, 18); y += rand(-18, 18); g.lineTo(x, y); } g.stroke(); }
    }, true);
    const grass = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#9fc486'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) { g.fillStyle = `hsla(${88 + Math.random() * 30},${35 + Math.random() * 20}%,${48 + Math.random() * 18}%,.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
    }, true);
    const snow = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e9f0fb'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '170,190,225' : '255,255,255'},${Math.random() * 0.35})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, rand(0.5, 2.5), 0, TAU); g.fill(); }
      for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
    }, true);
    const ash = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#4b403d'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '30,24,22' : '120,104,96'},${Math.random() * 0.4})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,${100 + Math.random() * 60},40,${0.25 + Math.random() * 0.35})`; g.lineWidth = rand(0.6, 1.6); g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rand(-16, 16); y += rand(-16, 16); g.lineTo(x, y); } g.stroke(); }
    }, true);
    M.stoneTex = stone;
    M.stone = this.triplanar(new THREE.MeshStandardMaterial({ map: stone, color: '#fff6ec', roughness: 0.8, metalness: 0, envMapIntensity: 0.5 }));
    M.stoneDark = this.triplanar(new THREE.MeshStandardMaterial({ map: stone, color: '#e2cdb9', roughness: 0.85, envMapIntensity: 0.5 }));
    M.marble = this.triplanar(new THREE.MeshStandardMaterial({ map: stone, color: '#fffaf4', roughness: 0.45, envMapIntensity: 0.7 }), 0.5);
    M.gold = new THREE.MeshStandardMaterial({ color: '#e2ad5a', metalness: 0.85, roughness: 0.42 });
    M.bronze = new THREE.MeshStandardMaterial({ color: '#5d5568', metalness: 0.7, roughness: 0.45 });
    M.teal = new THREE.MeshStandardMaterial({ color: '#2fd8e8', emissive: '#3fe6f5', emissiveIntensity: 2.4, roughness: 0.4 });
    M.warm = new THREE.MeshStandardMaterial({ color: '#ffcf8a', emissive: '#ffae55', emissiveIntensity: 3.2 });
    M.grass = new THREE.MeshStandardMaterial({ map: grass, color: '#ffffff', roughness: 0.95, envMapIntensity: 0.5 });
    M.grassTex = grass; M.snowTex = snow; M.ashTex = ash;
    M.rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
    M.wood = new THREE.MeshStandardMaterial({ color: '#8d5c46', roughness: 0.9 });
    M.leafs = ['#f6b3c4', '#f4a462', '#f7d27c', '#f9c7d2', '#b7d98f'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true }));
    M.crate = new THREE.MeshStandardMaterial({ color: '#5d6a86', metalness: 0.55, roughness: 0.45 });
    M.ice = new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, envMapIntensity: 1.6, flatShading: true });
    M.iceFloor = new THREE.MeshStandardMaterial({ color: '#bfe2ff', roughness: 0.04, metalness: 0.2, envMapIntensity: 1.8, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2 });
    M.iceGlow = new THREE.MeshStandardMaterial({ color: '#9fe6ff', emissive: '#4fc8ff', emissiveIntensity: 1.6, roughness: 0.1, flatShading: true, transparent: true, opacity: 0.9 });
    M.obsidian = new THREE.MeshStandardMaterial({ color: '#241c22', roughness: 0.25, metalness: 0.3, flatShading: true });
    M.ember = new THREE.MeshStandardMaterial({ color: '#ff9a4a', emissive: '#ff5a1a', emissiveIntensity: 3 });
    M.lava = this.lavaMaterial();
  },
  lavaMaterial() {
    return new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, uWarn: { value: 0 } }]),
      vertexShader: `varying vec3 vW; #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
      fragmentShader: `uniform float time; varying vec3 vW; #include <fog_pars_fragment>
        float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+vec2(3.1,1.7); a*=.5;} return s; }
        void main(){
          vec2 uv = vW.xz * .35;
          float n = fbm(uv + vec2(time*.05, time*.03)), m = fbm(uv*1.7 - vec2(time*.04, 0.));
          float crust = smoothstep(.45, .62, n * .6 + m * .5);
          vec3 hot = vec3(2.6, .85, .16), mid = vec3(1.1, .22, .04), cr = vec3(.08, .03, .03);
          vec3 col = mix(hot, mid, smoothstep(.3, .55, n));
          col = mix(col, cr, crust * .85);
          col *= .85 + .3 * sin(time * 2. + n * 8.);
          gl_FragColor = vec4(col, 1.);
          #include <fog_fragment>
        }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n')
    });
  },

  makeSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: SUN_DIR }, time: { value: 0 }, uDusk: { value: 0 }, uZen: { value: new V3() }, uMid: { value: new V3() }, uHor: { value: new V3() }, uLow: { value: new V3() }, uSunC: { value: new V3() },
        uCShade: { value: new V3() }, uCLit: { value: new V3() }, uAurora: { value: 0 }, uLava: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: `
        uniform vec3 sunDir, uZen, uMid, uHor, uLow, uSunC, uCShade, uCLit; uniform float time, uDusk, uAurora, uLava; varying vec3 vDir;
        float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=.5;} return s; }
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 col = mix(uHor, uMid, smoothstep(0.02, .22, h));
          col = mix(col, uZen, smoothstep(.18, .75, h));
          col = mix(col, uLow, smoothstep(0., -.25, h));
          float s = max(dot(d, sunDir), 0.);
          col += uSunC * pow(s, 10.) * .35 + uSunC * pow(s, 120.) * .9;
          col += vec3(1.,.9,.75) * smoothstep(.9988, .9996, s) * 6.;
          if (h > 0.) { // 高空卷云
            vec2 uv = d.xz / (h + .12) * 1.6 + vec2(time * .004, 0.);
            float c = fbm(uv * vec2(1., 3.)); c = smoothstep(.52, .85, c) * smoothstep(0., .25, h) * (1. - smoothstep(.5, .9, h));
            vec3 cc = mix(uCShade, uCLit, pow(s, 3.));
            col = mix(col, cc * 1.15, c * .55 * (1. - uLava * .5));
          }
          if (uAurora > 0. && h > 0.) { // 极光 + 星空
            vec2 q = d.xz / (h + .35);
            float b = fbm(vec2(q.x * 1.3 + time * .015, q.y * .5));
            float band = 1. - smoothstep(0., .16, abs(fract(q.y * .32 + b * .9 + time * .006) - .5));
            float a = band * smoothstep(.06, .3, h) * (1. - smoothstep(.55, .95, h)) * (.6 + .4 * sin(q.x * 3. + time * .4));
            col += mix(vec3(.05, .9, .55), vec3(.45, .25, 1.), smoothstep(.15, .6, h)) * a * .55 * uAurora;
            float st = step(.9975, h21(floor(d.xz / (h + .05) * 260.)));
            col += vec3(st) * smoothstep(.25, .7, h) * uAurora * .7;
          }
          if (uLava > 0.) { // 熔岩反光 + 烟尘
            col += vec3(1., .3, .08) * smoothstep(.18, -.25, h) * uLava * .9;
            float sm = fbm(d.xz / (abs(h) + .3) * 1.2 + vec2(time * .01, 0.));
            col = mix(col, vec3(.06, .03, .03), smoothstep(.45, .8, sm) * smoothstep(.05, .4, h) * .55 * uLava);
          }
          col = mix(col, col * vec3(.42, .36, .72) + vec3(.004, .002, .02), uDusk);
          gl_FragColor = vec4(col, 1.);
        }`
    });
    this.skyMat = mat;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    G.scene.add(this.sky);
  },

  scaleBoxUV(geo, w, h, d, tile = 4) {
    const uv = geo.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
    }
    return geo;
  },
  // 盒子：以 (x,z) 为中心，y 为底面
  box(x, y, z, w, h, d, mat, opts = {}) {
    const geo = this.scaleBoxUV(new THREE.BoxGeometry(w, h, d), w, h, d, opts.tile || 4);
    const m = new THREE.Mesh(geo, mat || this.mats.stone);
    m.position.set(x, y + h / 2, z); m.castShadow = opts.cast !== false; m.receiveShadow = true;
    this.add(m);
    if (opts.collide !== false) this.colliders.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2), surface: opts.surface });
    return m;
  },
  rockBody(r, depth, topY, seed, color) {
    const pts = [];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const rr = r * (1 - Math.pow(t, 1.6)) * (0.98 + 0.05 * Math.sin(t * 9 + seed)) + 0.01;
      pts.push(new THREE.Vector2(Math.max(rr, 0.01), -t * depth));
    }
    return this.latheRock(pts.reverse(), depth, topY, seed, color);
  },
  // 环形岩体（中间是裂谷）
  ringBody(r0, r1, depth, topY, seed, color) {
    const pts = [], N = 12;
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new THREE.Vector2(r1 * (1 - Math.pow(t, 1.8) * 0.75), -t * depth)); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push(new THREE.Vector2(r0 + Math.pow(t, 1.3) * (r1 - r0) * 0.2, -t * depth * 0.8)); }
    pts.push(pts[0].clone());
    return this.latheRock(pts, depth, topY, seed, color);
  },
  latheRock(pts, depth, topY, seed, color) {
    const geo = new THREE.LatheGeometry(pts, 64);
    const pos = geo.attributes.position, cols = [];
    const c1 = new THREE.Color(color ? color[0] : '#d9b08c'), c2 = new THREE.Color(color ? color[1] : '#a0725e'), c3 = new THREE.Color(color ? color[2] : '#7a6185');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = -y / depth;
      const n = fbm3(x * 0.12 + seed, y * 0.12, z * 0.12);
      if (t > 0.02) {
        const k = 1 + (n - 0.5) * 0.45 * Math.min(1, t * 3) - 0.04 * Math.min(1, t * 10);
        pos.setX(i, x * k); pos.setZ(i, z * k); pos.setY(i, y + (n - 0.5) * 3 * t);
      }
      const c = t < 0.15 ? c1.clone().lerp(c2, t / 0.15) : c2.clone().lerp(c3, (t - 0.15) / 0.85);
      c.multiplyScalar(0.85 + n * 0.3);
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.mats.rock);
    m.position.y = topY - 0.05; m.castShadow = false; m.receiveShadow = true;
    return m;
  },
  rockColors() { return { atrium: ['#d9b08c', '#a0725e', '#7a6185'], frost: ['#e8f0fb', '#8fa4c4', '#4f5f86'], forge: ['#3a2c2a', '#241a1c', '#100a0c'] }[this.mapId]; },
  // 地面圆盘/圆环（平面 UV）
  groundDisk(r0, r1, y, mat, seg = 128, uvS = 6) {
    const geo = r0 > 0 ? new THREE.RingGeometry(r0, r1, seg, 1).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(r1, seg).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv, p = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / uvS, p.getZ(i) / uvS);
    const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; this.add(m); return m;
  },

  // 广场马赛克地面：同心圆石砖 + 罗盘星 + 环形步道
  plazaTexture(tones) {
    const S = G.touch || GFX.cur.foliage === 0 ? 1024 : 2048;
    tones = tones || { base: '#d8c6b0', warm: ['#f2e6d6', '#ebdccb', '#f5ebde', '#e6d5c1'], cool: ['#e4e1dc', '#dcd6cf', '#ece8e2'], path: '#b9a58f', gold: '#c99a4c', grout: 'rgba(120,96,74,.55)', edge: '#a99079', bead: '#efe2cf' };
    return makeCanvasTex(S, S, (g) => {
      const c = S / 2, px = S / 2 / 30; // 每米像素
      g.fillStyle = tones.base; g.fillRect(0, 0, S, S);
      const ring = (r0, r1, n, tn, off) => {
        for (let i = 0; i < n; i++) {
          const a0 = (i + off) / n * TAU, a1 = (i + 1 + off) / n * TAU;
          g.beginPath(); g.arc(c, c, r1 * px, a0, a1); g.arc(c, c, r0 * px, a1, a0, true); g.closePath();
          g.fillStyle = tn[(i + Math.floor(Math.random() * 2)) % tn.length]; g.fill();
          g.strokeStyle = tones.grout; g.lineWidth = Math.max(1.5, px * 0.05); g.stroke();
        }
      };
      for (let r = 6.5; r < 29; r += 1.1) ring(r, r + 1.1, Math.round(TAU * r / 1.15), (Math.floor(r) % 5 === 0) ? tones.cool : tones.warm, Math.random());
      for (const [r, w] of [[11.5, 1.6], [16.75, 0.8], [22.5, 1.4]]) {
        g.beginPath(); g.arc(c, c, (r + w / 2) * px, 0, TAU); g.arc(c, c, (r - w / 2) * px, TAU, 0, true);
        g.fillStyle = tones.path; g.fill();
        for (const e of [r - w / 2, r + w / 2]) { g.beginPath(); g.arc(c, c, e * px, 0, TAU); g.strokeStyle = tones.gold; g.lineWidth = px * 0.08; g.stroke(); }
      }
      g.save(); g.translate(c, c);
      for (let i = 0; i < 8; i++) {
        g.rotate(TAU / 8);
        g.fillStyle = tones.path; g.globalAlpha = 0.85; g.fillRect(6.5 * px, -0.7 * px, 22.5 * px, 1.4 * px); g.globalAlpha = 1;
        g.strokeStyle = tones.gold; g.lineWidth = px * 0.06; g.strokeRect(6.5 * px, -0.7 * px, 22.5 * px, 1.4 * px);
      }
      g.rotate(TAU / 16);
      for (let i = 0; i < 8; i++) {
        g.rotate(TAU / 8); const L = (i % 2 ? 9.5 : 14) * px;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.18, -L * 0.1); g.lineTo(L, 0); g.lineTo(L * 0.18, L * 0.1); g.closePath();
        g.fillStyle = tones.gold; g.globalAlpha = i % 2 ? 0.35 : 0.55; g.fill(); g.globalAlpha = 1;
        g.strokeStyle = tones.gold; g.lineWidth = px * 0.05; g.stroke();
      }
      g.restore();
      g.beginPath(); g.arc(c, c, 29.4 * px, 0, TAU); g.arc(c, c, 28.6 * px, TAU, 0, true); g.fillStyle = tones.edge; g.fill();
      for (let i = 0; i < 180; i++) { const a = i / 180 * TAU; g.fillStyle = i % 2 ? tones.gold : tones.bead; g.beginPath(); g.arc(c + Math.cos(a) * 29 * px, c + Math.sin(a) * 29 * px, px * 0.18, 0, TAU); g.fill(); }
      for (let i = 0; i < 20000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(80,60,40,.04)' : 'rgba(255,255,255,.04)'; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
    });
  },
  // 熔铸神殿的地砖：玄武岩六边形 + 发光裂纹
  basaltTexture() {
    const S = G.touch || GFX.cur.foliage === 0 ? 1024 : 2048;
    const t = makeCanvasTex(S, S, g => {
      g.fillStyle = '#2a2224'; g.fillRect(0, 0, S, S);
      const R = S / 30, hx = R * Math.sqrt(3);
      for (let row = -1; row < S / (R * 1.5) + 1; row++) for (let col = -1; col < S / hx + 1; col++) {
        const cx = col * hx + (row % 2 ? hx / 2 : 0), cy = row * R * 1.5;
        g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; g.lineTo(cx + Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93); } g.closePath();
        const l = 15 + Math.random() * 9; g.fillStyle = `hsl(${10 + Math.random() * 12},${8 + Math.random() * 8}%,${l}%)`; g.fill();
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.stroke();
      }
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(255,${80 + Math.random() * 80},20,${0.2 + Math.random() * 0.4})`; g.lineWidth = rand(1, 3); g.beginPath(); let x = Math.random() * S, y = Math.random() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rand(-40, 40); y += rand(-40, 40); g.lineTo(x, y); } g.stroke(); }
      g.globalCompositeOperation = 'source-over';
      const c = S / 2, px = S / 60;
      for (const [r, w] of [[15, 1.2], [23, 0.8], [30, 1.0]]) { g.beginPath(); g.arc(c, c, r * px, 0, TAU); g.strokeStyle = '#c9783c'; g.lineWidth = w * px * 0.3; g.stroke(); }
    });
    return t;
  },
  buildMainIsland() {
    const M = this.mats;
    this.islands.push({ x: 0, z: 0, r: 46, top: 0 });
    this.add(this.rockBody(46.5, 34, 0, 1.3));
    const ring = this.groundDisk(30, 46.5, 0, M.grass);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(30, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.plazaTexture(), roughness: 0.72, envMapIntensity: 0.55 }));
    plaza.material.userData.mapOwned = true;
    plaza.position.y = 0.03; plaza.receiveShadow = true; this.add(plaza);
    // 外缘石路沿：盖住广场与草地的接缝
    const curb = new THREE.Mesh(new THREE.TorusGeometry(30, 0.32, 10, 200).rotateX(Math.PI / 2), M.stoneDark); curb.position.y = 0.02; curb.scale.y = 0.6; curb.receiveShadow = true; this.add(curb);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(30.33, 0.06, 6, 200).rotateX(Math.PI / 2), M.gold); rim.position.y = 0.14; this.add(rim);
    const tuftGeo = new THREE.ConeGeometry(0.07, 0.55, 4).translate(0, 0.27, 0);
    const N = [600, G.touch ? 1600 : 2600, 4200][GFX.cur.foliage];
    const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), N);
    const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.15 }), 600);
    tufts.material.userData.mapOwned = flowers.material.userData.mapOwned = true;
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), col = new THREE.Color();
    let fi = 0;
    for (let i = 0; i < N; i++) {
      const a = Math.random() * TAU, r = 31 + Math.random() * 14.5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      q.setFromEuler(new THREE.Euler(rand(-0.25, 0.25), rand(0, TAU), rand(-0.25, 0.25)));
      sc.setScalar(rand(0.6, 1.4));
      mtx.compose(_v1.set(x, 0, z), q, sc); tufts.setMatrixAt(i, mtx);
      col.setHSL(rand(0.2, 0.3), rand(0.35, 0.55), rand(0.45, 0.62)); tufts.setColorAt(i, col);
      if (fi < 600 && Math.random() < 0.16) {
        mtx.compose(_v1.set(x + rand(-0.3, 0.3), rand(0.3, 0.5), z + rand(-0.3, 0.3)), q, sc.setScalar(rand(0.7, 1.3)));
        flowers.setMatrixAt(fi, mtx); col.set(pick(['#ffd1dc', '#fff4e0', '#ffd27a', '#e8c8ff'])); flowers.setColorAt(fi, col); fi++;
      }
    }
    flowers.count = fi; this.tufts = tufts; this.flowers = flowers;
    this.add(tufts); this.add(flowers);
    this.playerSpawns = [new V3(0, 0.6, 8), new V3(-6, 0.6, 7), new V3(6, 0.6, 7), new V3(0, 0.6, -8)];
    this.pvpSpawns = [new V3(0, 4, 25), new V3(25, 4, 25), new V3(-25, 4, -25), new V3(25, 4, -25), new V3(-25, 4, 25), new V3(0, 0, -36), new V3(36, 0, 0), new V3(-36, 0, 0), new V3(0, 0, 36), new V3(66, 2, 0), new V3(-66, 2, 0)];
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.2; this.enemySpawns.push(new V3(Math.cos(a) * 56, -14, Math.sin(a) * 56)); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; this.groundSpawns.push(new V3(Math.cos(a) * 39.5, 0, Math.sin(a) * 39.5)); }
    this.perches = [new V3(0, 11.5, 24), new V3(0, 11.5, -24), new V3(66, 9, 0), new V3(-66, 9, 0), new V3(38, 14, 38), new V3(-38, 14, -38), new V3(38, 13, -38), new V3(-38, 13, 38), new V3(0, 13, 44), new V3(0, 13, -44)];
    this.pickSpots = [[25, 4, 25], [-25, 4, 25], [25, 4, -25], [-25, 4, -25], [66, 2, 2], [-66, 2, -2], [25, 0, 0], [-25, 0, 0], [0, 0, 18], [0, 0, -18]];
  },

  // —— 建模工具 ——
  slab(x, y, z, w, h, d, mat, opts = {}) {
    const r = Math.min(opts.bevel ?? 0.06, w / 4, h / 4, d / 4);
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat || this.mats.stone);
    m.position.set(x, y + h / 2, z); m.castShadow = opts.cast !== false; m.receiveShadow = true;
    this.add(m);
    if (opts.collide !== false) this.colliders.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2), surface: opts.surface });
    return m;
  },
  collider(x0, y0, z0, x1, y1, z1, surface) { this.colliders.push({ min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), surface }); },
  flutedGeo(r, h, flutes = 16) {
    const g = new THREE.CylinderGeometry(r, r * 1.05, h, flutes * 4, 1, false), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 - 0.06 * Math.max(0, Math.cos(a * flutes)); p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals(); return g;
  },
  // 古典柱：柱础 + 凹槽柱身 + 柱头
  column(x, y, z, r, h, opts = {}) {
    const M = this.mats;
    this.slab(x, y, z, r * 2.6, 0.35, r * 2.6, M.stoneDark, { collide: false });
    this.slab(x, y + 0.35, z, r * 2.25, 0.18, r * 2.25, M.gold, { collide: false, bevel: 0.03 });
    const shaft = new THREE.Mesh(this.flutedGeo(r, h - 1.0), opts.mat || M.marble); shaft.position.set(x, y + 0.53 + (h - 1.0) / 2, z); shaft.castShadow = shaft.receiveShadow = true; this.add(shaft);
    this.slab(x, y + h - 0.47, z, r * 2.3, 0.15, r * 2.3, M.gold, { collide: false, bevel: 0.03 });
    this.slab(x, y + h - 0.32, z, r * 2.7, 0.32, r * 2.7, M.stoneDark, { collide: false });
    if (opts.collide !== false) this.collider(x - r * 1.1, y, z - r * 1.1, x + r * 1.1, y + h, z + r * 1.1);
  },
  // 栏杆：路沿 + 立柱（实例化）+ 扶手
  balustrade(x0, z0, x1, z1, y) {
    const M = this.mats, L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const curb = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.18, L, 2, 0.04), M.stone); curb.position.set(cx, y + 0.09, cz); curb.rotation.y = ang; curb.castShadow = curb.receiveShadow = true; this.add(curb);
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.12, L, 2, 0.04), M.stone); rail.position.set(cx, y + 0.94, cz); rail.rotation.y = ang; rail.castShadow = true; this.add(rail);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, L - 0.02), M.gold); strip.position.set(cx, y + 0.865, cz); strip.rotation.y = ang; this.add(strip);
    const n = Math.max(2, Math.round(L / 0.55));
    for (let i = 0; i <= n; i++) { const t = i / n; this.posts.push(new V3(lerp(x0, x1, t), y + 0.18, lerp(z0, z1, t))); }
  },
  flushPosts() {
    if (!this.posts || !this.posts.length) return;
    const postGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.7, 8).translate(0, 0.35, 0);
    const posts = new THREE.InstancedMesh(postGeo, this.mats.stone, this.posts.length);
    const mt = new THREE.Matrix4();
    this.posts.forEach((p, i) => { mt.makeTranslation(p.x, p.y, p.z); posts.setMatrixAt(i, mt); });
    posts.castShadow = true; this.add(posts); this.posts = [];
  },
  // 楼梯（视觉）+ 斜坡（碰撞）
  stairs(x0, x1, z0, z1, h0, h1) {
    const M = this.mats, L = x1 - x0, W = z1 - z0, H = Math.max(h0, h1), n = Math.round(H / 0.25), up = h1 > h0;
    const geos = [];
    for (let i = 0; i < n; i++) {
      const sh = (i + 1) * (H / n), sx = L / n;
      const g = new THREE.BoxGeometry(sx + 0.02, sh, W - 0.5);
      const xi = up ? x0 + sx * (i + 0.5) : x1 - sx * (i + 0.5);
      g.translate(xi, sh / 2, (z0 + z1) / 2); geos.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(geos), M.stone); m.castShadow = m.receiveShadow = true; this.add(m);
    const s = Math.atan2(h1 - h0, L), len = Math.hypot(L, H);
    for (const zz of [z0 + 0.15, z1 - 0.15]) {
      const side = new THREE.Shape();
      if (up) { side.moveTo(0, 0); side.lineTo(L, 0); side.lineTo(L, H + 0.35); side.lineTo(0, 0.35); }
      else { side.moveTo(0, 0); side.lineTo(L, 0); side.lineTo(L, 0.35); side.lineTo(0, H + 0.35); }
      side.closePath();
      const sg = new THREE.ExtrudeGeometry(side, { depth: 0.3, bevelEnabled: false }); sg.translate(0, 0, -0.15);
      const sm = new THREE.Mesh(sg, M.stoneDark); sm.position.set(x0, 0, zz); sm.castShadow = sm.receiveShadow = true; this.add(sm);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 8).rotateZ(Math.PI / 2), M.gold);
      rail.position.set(x0 + L / 2, (h0 + h1) / 2 + 1.05, zz); rail.rotation.z = s; this.add(rail);
      for (const t of [0.08, 0.5, 0.92]) { const pst = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 8), M.gold); pst.position.set(x0 + L * t, lerp(h0, h1, t) + 0.72, zz); this.add(pst); }
      const glow = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), M.teal); glow.position.set(x0 + L / 2, (h0 + h1) / 2 + 0.38, zz + (zz < (z0 + z1) / 2 ? -0.16 : 0.16)); glow.rotation.z = s; this.add(glow);
    }
    this.ramps.push({ x0, x1, z0, z1, h0, h1 });
  },
  lampPost(x, z) {
    const M = this.mats;
    this.slab(x, 0, z, 0.6, 0.25, 0.6, M.stoneDark, { collide: false });
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 10), M.bronze); p.position.set(x, 1.85, z); p.castShadow = true; this.add(p);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.5, 6, 1, true), M.gold); cage.position.set(x, 3.6, z); this.add(cage);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 6), M.gold); cap.position.set(x, 4.0, z); this.add(cap);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), M.warm); bulb.position.set(x, 3.6, z); this.add(bulb);
    this.collider(x - 0.2, 0, z - 0.2, x + 0.2, 3.5, z + 0.2);
  },
  // 中央核心台（三张图共用）
  buildDais() {
    const M = this.mats;
    this.islands.push({ x: 0, z: 0, r: 6.6, top: 0.25 }, { x: 0, z: 0, r: 5.6, top: 0.5 });
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.75, 0.25, 72), M.stoneDark); t1.position.y = 0.125; t1.castShadow = t1.receiveShadow = true; this.add(t1);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.7, 0.25, 72), M.stone); t2.position.y = 0.375; t2.castShadow = t2.receiveShadow = true; this.add(t2);
    for (const [r, y] of [[6.66, 0.25], [5.64, 0.5]]) { const tr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 120).rotateX(Math.PI / 2), M.gold); tr.position.y = y; this.add(tr); }
    const inlay = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.42, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: this.theme.accent, emissive: this.theme.accentE, emissiveIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -2 }));
    inlay.material.userData.mapOwned = true; inlay.position.y = 0.52; this.add(inlay);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + Math.PI / 4, pc = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), M.teal);
      pc.position.set(Math.cos(a) * 4.6, 0.85, Math.sin(a) * 4.6); pc.scale.y = 1.8; this.add(pc);
      this.anim.push(t => { pc.rotation.y = t + i; pc.position.y = 0.95 + Math.sin(t * 1.5 + i) * 0.1; });
    }
  },
  pedestal(x, z, topMat) {
    const M = this.mats;
    this.slab(x, 0, z, 2.7, 0.3, 2.7, M.stoneDark);
    this.slab(x, 0.3, z, 2.4, 2.3, 2.4, M.stone);
    this.slab(x, 2.6, z, 2.75, 0.3, 2.75, M.stoneDark);
    this.slab(x, 2.9, z, 2.5, 0.08, 2.5, M.gold, { collide: false, bevel: 0.02 });
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), topMat || M.teal); cr.position.set(x, 3.45, z); cr.scale.y = 1.7; this.add(cr);
    this.anim.push(tt => { cr.rotation.y = tt * 0.8 + x; cr.position.y = 3.5 + Math.sin(tt * 1.2 + z) * 0.08; });
  },
  // 四角高台（带楼梯、栏杆、角柱）
  terrace(cx, cz, sx, sz, H = 4) {
    const M = this.mats;
    this.slab(cx, 0, cz, 11.4, 0.4, 11.4, M.stoneDark, { collide: false });
    this.slab(cx, 0, cz, 11, H - 0.3, 11, M.stone, { collide: false });
    this.slab(cx, H - 0.3, cz, 11.6, 0.3, 11.6, M.stoneDark, { collide: false });
    this.collider(cx - 5.5, 0, cz - 5.5, cx + 5.5, H, cz + 5.5);
    const band = new THREE.Mesh(new THREE.BoxGeometry(11.06, 0.1, 11.06), M.teal); band.position.set(cx, H - 0.65, cz); this.add(band);
    for (const k of [-1, 0, 1]) {
      this.slab(cx + sx * 5.55, 0.4, cz + k * 3.6, 0.25, H - 0.7, 0.8, M.stoneDark, { collide: false });
      this.slab(cx + k * 3.6, 0.4, cz + sz * 5.55, 0.8, H - 0.7, 0.25, M.stoneDark, { collide: false });
    }
    this.balustrade(cx + sx * 5.5, cz - sz * 5.5, cx + sx * 5.5, cz + sz * 5.5, H);
    this.balustrade(cx - sx * 5.5, cz + sz * 5.5, cx + sx * 5.5, cz + sz * 5.5, H);
    this.collider(Math.min(cx + sx * 5.25, cx + sx * 5.75), H, cz - 5.8, Math.max(cx + sx * 5.25, cx + sx * 5.75), H + 1, cz + 5.8);
    this.collider(cx - 5.8, H, Math.min(cz + sz * 5.25, cz + sz * 5.75), cx + 5.8, H + 1, Math.max(cz + sz * 5.25, cz + sz * 5.75));
    this.column(cx + sx * 5.5, H, cz + sz * 5.5, 0.32, 2.6);
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), M.warm); lan.position.set(cx + sx * 5.5, H + 2.95, cz + sz * 5.5); this.add(lan);
    if (sx > 0) this.stairs(cx - 13.5, cx - 5.5, cz - 2, cz + 2, 0, H); else this.stairs(cx + 5.5, cx + 13.5, cz - 2, cz + 2, H, 0);
  },

  // ================= 地图一：黄昏浮庭 =================
  buildAtrium() {
    this.buildMainIsland();
    this.buildDais();
    const M = this.mats;
    this.posts = [];
    // 内圈掩体：带金顶的倒角矮墙 + 方形基座
    for (const s of [1, -1]) {
      this.slab(13 * s, 0, 0, 1, 1.15, 5, M.stoneDark); this.slab(13 * s, 1.15, 0, 1.15, 0.12, 5.15, M.gold, { bevel: 0.03 });
      this.slab(0, 0, 13 * s, 5, 1.15, 1, M.stoneDark); this.slab(0, 1.15, 13 * s, 5.15, 0.12, 1.15, M.gold, { bevel: 0.03 });
      for (const t of [1, -1]) { this.pedestal(9.6 * s, 9.6 * t); this.crate(17 * s, 8 * t); this.crate(8 * s, 17 * t); }
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) this.terrace(25 * sx, 25 * sz, sx, sz);
    // 东西两座拱桥 + 南北高塔 + 拱门
    for (const s of [1, -1]) {
      const bx = 25 * s;
      this.slab(bx, 3.6, 0, 3.2, 0.4, 39, M.stone);
      this.slab(bx, 3.35, 0, 3.0, 0.25, 39, M.stoneDark, { collide: false });
      const tb = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.08, 39), M.teal); tb.position.set(bx, 3.25, 0); this.add(tb);
      for (const e of [-1, 1]) { this.balustrade(bx + e * 1.4, -19.5, bx + e * 1.4, 19.5, 4); this.collider(bx + e * 1.4 - 0.2, 4, -19.5, bx + e * 1.4 + 0.2, 4.95, 19.5); }
      for (const z of [-9, 9]) this.column(bx, 0, z, 0.7, 3.35, { mat: M.stone });
      for (const [zc, R] of [[0, 9], [-14.25, 5.25], [14.25, 5.25]]) {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.28, 8, 40, Math.PI), M.stoneDark);
        arc.rotation.y = Math.PI / 2; arc.position.set(bx, 3.35 - R * 0.62, zc); arc.scale.set(1, 0.62, 1); arc.castShadow = true; this.add(arc);
      }
      this.tower(0, 24 * s);
      this.arch(0, 36 * s, 'x'); this.arch(36 * s, 0, 'z');
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; this.lampPost(Math.cos(a) * 27.8, Math.sin(a) * 27.8); }
    this.flushPosts();
    this.pad(41, 0, 0, new V3(25, 13, 0)); this.pad(-41, 0, 0, new V3(-25, 13, 0));
    let placed = 0, tries = 0;
    while (placed < 20 && tries++ < 400) {
      const a = Math.random() * TAU, r = rand(33, 43.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) > 18 && Math.abs(x) < 32 && Math.abs(z) > 18 && Math.abs(z) < 32) continue;
      if (Math.abs(x) < 6 || Math.abs(z) < 6) continue;
      if (this.colliders.some(c => x > c.min.x - 2 && x < c.max.x + 2 && z > c.min.z - 2 && z < c.max.z + 2)) continue;
      this.tree(x, 0, z, rand(0.85, 1.35)); placed++;
    }
    this.buildSideIslands();
  },
  tower(x, z, mat) {
    const M = this.mats;
    this.column(x, 0, z, 1.15, 8.6, { mat });
    this.collider(x - 1.5, 8.28, z - 1.5, x + 1.5, 8.6, z + 1.5);
    const rr = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.08, 8, 48), M.teal); rr.position.set(x, 9.8, z); rr.rotation.x = Math.PI / 2; this.add(rr);
    const rr2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 8, 48), M.gold); rr2.position.set(x, 10.2, z); rr2.rotation.x = Math.PI / 2; this.add(rr2);
    this.anim.push(t => { rr.position.y = 9.8 + Math.sin(t * 1.3 + z) * 0.25; rr.rotation.z = t * 0.6; rr2.rotation.x = Math.PI / 2 + Math.sin(t * 0.8) * 0.3; rr2.rotation.z = -t; });
  },
  crate(x, z) {
    const M = this.mats;
    const m = new THREE.Mesh(new RoundedBoxGeometry(1.6, 1.1, 1.6, 2, 0.08), M.crate); m.position.set(x, 0.55, z); m.castShadow = m.receiveShadow = true; this.add(m);
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 1.64), M.teal); l.position.set(x, 0.75, z); this.add(l);
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.14, 0.14), M.gold); c.position.set(x + ox * 0.76, 0.55, z + oz * 0.76); this.add(c); }
    this.collider(x - 0.8, 0, z - 0.8, x + 0.8, 1.1, z + 0.8);
  },
  // 圆拱门：两根凹槽柱 + 半圆拱 + 拱心石 + 吊灯
  arch(x, z, along) {
    const M = this.mats, ax = along === 'x', span = 3.6;
    for (const s of [-1, 1]) this.column(ax ? x + span * s : x, 0, ax ? z : z + span * s, 0.62, 6);
    const ar = new THREE.Mesh(new THREE.TorusGeometry(span, 0.55, 12, 48, Math.PI), M.stoneDark);
    ar.position.set(x, 6, z); ar.rotation.y = ax ? 0 : Math.PI / 2; ar.scale.z = 1.4; ar.castShadow = ar.receiveShadow = true; this.add(ar);
    const tr = new THREE.Mesh(new THREE.TorusGeometry(span + 0.58, 0.06, 6, 48, Math.PI), M.gold); tr.position.set(x, 6, z); tr.rotation.y = ar.rotation.y; this.add(tr);
    const key = new THREE.Mesh(new RoundedBoxGeometry(0.7, 1.0, 1.1, 2, 0.06), M.gold); key.position.set(x, 6 + span + 0.15, z); key.rotation.y = ar.rotation.y; this.add(key);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), M.teal); gem.position.set(x, 6 + span + 0.15, z); this.add(gem);
    if (ax) this.collider(x - span - 0.6, 8.6, z - 0.75, x + span + 0.6, 10.2, z + 0.75); else this.collider(x - 0.75, 8.6, z - span - 0.6, x + 0.75, 10.2, z + span + 0.6);
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), M.warm); lan.position.set(x, 7.4, z); this.add(lan);
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9), M.gold); ch.position.set(x, 8.55, z); this.add(ch);
    this.anim.push(t => { lan.position.x = x + Math.sin(t * 1.1 + z) * 0.05; gem.rotation.y = t; });
  },
  pad(x, y, z, vel) {
    const M = this.mats, grp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.25, 40), M.gold); base.position.y = 0.12; base.receiveShadow = true; grp.add(base);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40).rotateX(-Math.PI / 2), M.teal); glow.position.y = 0.3; grp.add(glow);
    const rings = [], col = this.theme.accent;
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.04, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.material.userData.mapOwned = true; grp.add(r); rings.push(r);
    }
    grp.position.set(x, y, z); this.add(grp);
    this.anim.push(t => rings.forEach((r, i) => { const k = (t * 0.7 + i / 3) % 1; r.position.y = 0.3 + k * 2.4; r.scale.setScalar(1 - k * 0.4); r.material.opacity = (1 - k) * 0.8; }));
    this.pads.push({ pos: new V3(x, y, z), r: 1.6, vel });
  },
  tree(x, y, z, s) {
    const M = this.mats, grp = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.32 * s, 3.2 * s, 7), M.wood); trunk.position.y = 1.6 * s; trunk.castShadow = true; grp.add(trunk);
    const leaf = pick(M.leafs);
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1.0, 1.6) * s, 1), leaf);
      b.position.set(rand(-1, 1) * s, (3.2 + rand(-0.2, 1.4)) * s, rand(-1, 1) * s); b.castShadow = true; b.receiveShadow = true; grp.add(b);
    }
    grp.position.set(x, y, z); grp.rotation.y = rand(0, TAU); this.add(grp);
    this.colliders.push({ min: new V3(x - 0.35 * s, y, z - 0.35 * s), max: new V3(x + 0.35 * s, y + 3.2 * s, z + 0.35 * s) });
    this.anim.push(t => { grp.rotation.z = Math.sin(t * 0.8 + x) * 0.012; });
  },
  buildSideIslands() {
    const M = this.mats;
    for (const s of [1, -1]) {
      const cx = 66 * s;
      this.islands.push({ x: cx, z: 0, r: 9, top: 2 });
      const body = this.rockBody(9.3, 14, 2, 4 + s, this.rockColors()); body.position.x = cx; this.add(body);
      const top = new THREE.Mesh(new THREE.CircleGeometry(9.3, 48).rotateX(-Math.PI / 2), M.grass); top.position.set(cx, 2.01, 0); top.receiveShadow = true; this.add(top);
      this.box(cx + 3 * s, 2, 3, 1, 2.4, 4, M.stoneDark);
      this.box(cx + 3 * s, 2, -3.5, 1, 1.2, 3, M.stone);
      this.box(cx + 5 * s, 2, 0, 1.4, 6, 1.4, M.stone);
      this.box(cx + 5 * s, 8, 0, 2, 0.3, 2, M.gold);
      this.pad(cx - 6 * s, 2, 0, new V3(-18 * s, 13, 0));
      if (this.mapId === 'atrium') this.tree(cx + 4 * s, 2, 5.5, 0.9);
      else { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 0.6, 8), M.obsidian); b.position.set(cx + 4 * s, 2.3, 5.5); this.add(b); this.brazier(cx + 4 * s, 2, 5.5); }
    }
  },

  // ================= 地图二：霜晶浮峡 =================
  // 中央冰原（半径 15）与外环冰原（23~46）被环形裂谷隔开，只有四座冰桥相连；外环有冰面、哨塔、冰棱掩体
  buildFrost() {
    const M = this.mats, RC = this.rockColors();
    this.posts = [];
    this.islands.push({ x: 0, z: 0, r: 15, top: 0 }, { x: 0, z: 0, r: 46, r0: 23, top: 0 });
    this.add(this.rockBody(15.4, 30, 0, 2.1, RC));
    this.add(this.ringBody(22.6, 46.5, 34, 0, 3.7, RC));
    this.groundDisk(0, 15.2, 0.0, M.grass, 96);
    this.groundDisk(22.8, 46.5, 0.0, M.grass, 160);
    // 冰原边缘：积雪檐口 + 冰挂
    for (const r of [15.15, 22.85]) { const lip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 8, 160).rotateX(Math.PI / 2), M.ice); lip.scale.y = 0.5; lip.position.y = -0.05; this.add(lip); }
    const icicles = [];
    for (let i = 0; i < 140; i++) { const a = rand(0, TAU), r = i % 2 ? 15.1 : 22.9, h = rand(0.6, 2.2); const g = new THREE.ConeGeometry(rand(0.08, 0.2), h, 5).rotateX(Math.PI).translate(Math.cos(a) * r, -h / 2 - 0.1, Math.sin(a) * r); icicles.push(g); }
    this.add(new THREE.Mesh(mergeGeometries(icicles), M.ice));
    // 裂谷底部的冷光
    const glow = new THREE.Mesh(new THREE.RingGeometry(13, 25, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f7fd8', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.material.userData.mapOwned = true; glow.position.y = -22; this.add(glow);
    this.buildDais();
    // 四座冰桥（沿坐标轴）
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.portals.push([new V3(ax * 27.5, 0, az * 27.5), new V3(ax * 13.2, 0, az * 13.2)]);
    for (const [ax, s] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
      const c = 19 * s, L = 10.5, W = 3.6;
      const isX = ax === 'x', x = isX ? c : 0, z = isX ? 0 : c;
      const deck = this.slab(x, -0.5, z, isX ? L : W, 0.5, isX ? W : L, M.iceFloor, { surface: 'ice', bevel: 0.1 });
      deck.castShadow = false;
      const under = new THREE.Mesh(new THREE.BoxGeometry(isX ? L : W - 0.6, 0.9, isX ? W - 0.6 : L), M.ice); under.position.set(x, -0.95, z); this.add(under);
      for (const e of [-1, 1]) {
        const ox = isX ? 0 : e * (W / 2 - 0.15), oz = isX ? e * (W / 2 - 0.15) : 0;
        for (let k = 0; k <= 4; k++) {
          const t = k / 4 - 0.5, px = x + ox + (isX ? t * (L - 1) : 0), pz = z + oz + (isX ? 0 : t * (L - 1));
          const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), M.iceGlow); sp.scale.y = 3; sp.position.set(px, 0.55, pz); this.add(sp);
        }
        const RL = L / 2 - 1.6;
        this.collider(x + ox - (isX ? RL : 0.15), 0, z + oz - (isX ? 0.15 : RL), x + ox + (isX ? RL : 0.15), 0.9, z + oz + (isX ? 0.15 : RL));
      }
    }
    // 中央冰原掩体：冰岩矮墙 + 四座晶台
    for (const s of [1, -1]) {
      this.iceWall(10.5 * s, 0, 1.2, 1.3, 5); this.iceWall(0, 10.5 * s, 5, 1.3, 1.2);
      for (const t of [1, -1]) this.pedestal(7.6 * s, 7.6 * t, M.iceGlow);
    }
    // 外环：四座哨塔（对角）
    for (const sx of [1, -1]) for (const sz of [1, -1]) this.watchtower(27 * sx, 27 * sz, sx, sz);
    // 外环：冰棱掩体
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + TAU / 16, r = i % 2 ? 31 : 38;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(Math.abs(x) - 27) < 7 && Math.abs(Math.abs(z) - 27) < 7) continue;
      this.iceSpire(x, z, rand(4.5, 7));
    }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.13, r = rand(40, 44); this.iceSpire(Math.cos(a) * r, Math.sin(a) * r, rand(2.5, 4.2), true); }
    // 冰面（湿滑，滑铲加速）
    for (const [a, r, R] of [[Math.PI / 8, 34, 4.6], [Math.PI * 5 / 8, 35, 4.2], [Math.PI * 9 / 8, 34, 4.6], [Math.PI * 13 / 8, 35, 4.2], [0, 10, 0], [Math.PI / 2, 0, 0]]) {
      if (!R) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ice = new THREE.Mesh(new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), M.iceFloor); ice.position.set(x, 0.025, z); ice.receiveShadow = true; this.add(ice);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.12, 6, 48).rotateX(Math.PI / 2), M.ice); rim.position.set(x, 0.03, z); rim.scale.y = 0.4; this.add(rim);
      this.icePatches.push({ x, z, r: R });
    }
    this.flushPosts();
    // 跳板：中央冰原 → 对角哨塔
    for (const [sx, sz] of [[1, -1], [-1, 1]]) {
      const px = 4.2 * sx, pz = 11.8 * sz, dx = 27 * sx - px, dz = 27 * sz - pz, L = Math.hypot(dx, dz), T = 0.95;
      this.pad(px, 0, pz, new V3(dx / L * (L - 2) / T, 15.5, dz / L * (L - 2) / T));
    }
    this.playerSpawns = [new V3(0, 0.6, 9), new V3(-6, 0.6, 8), new V3(6, 0.6, 8), new V3(0, 0.6, -9)];
    this.pvpSpawns = [new V3(27, 5, 27), new V3(-27, 5, -27), new V3(27, 5, -27), new V3(-27, 5, 27), new V3(0, 0, 36), new V3(0, 0, -36), new V3(36, 0, 0), new V3(-36, 0, 0), new V3(9, 0, 0), new V3(-9, 0, 0)];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2; this.enemySpawns.push(new V3(Math.cos(a) * 56, -14, Math.sin(a) * 56)); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; this.enemySpawns.push(new V3(Math.cos(a) * 19, -16, Math.sin(a) * 19)); } // 从裂谷升起
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) for (const o of [-0.22, 0, 0.22]) this.groundSpawns.push(new V3(Math.cos(a + o) * 40, 0, Math.sin(a + o) * 40));
    this.perches = [new V3(19, 9, 19), new V3(-19, 9, -19), new V3(19, 10, -19), new V3(-19, 10, 19), new V3(0, 12, 34), new V3(0, 12, -34), new V3(34, 12, 0), new V3(-34, 12, 0), new V3(0, 14, 0)];
    this.pickSpots = [[27, 4.5, 27], [-27, 4.5, -27], [27, 4.5, -27], [-27, 4.5, 27], [0, 0, 11], [0, 0, -11], [11, 0, 0], [-11, 0, 0], [0, 0, 33], [0, 0, -33]];
  },
  iceWall(x, z, w, h, d) {
    const M = this.mats;
    this.slab(x, 0, z, w, h, d, M.stoneDark, { bevel: 0.25 });
    const cap = new THREE.Mesh(new RoundedBoxGeometry(w + 0.3, 0.35, d + 0.3, 2, 0.15), M.grass); cap.position.set(x, h + 0.1, z); cap.castShadow = true; this.add(cap);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.2, 0.35), 0), M.iceGlow); s.scale.y = rand(1.8, 2.8); s.position.set(x + rand(-w / 2, w / 2), h + 0.4, z + rand(-d / 2, d / 2)); s.rotation.z = rand(-0.3, 0.3); this.add(s); }
  },
  iceSpire(x, z, h, small) {
    const M = this.mats, grp = new THREE.Group();
    const n = small ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), i === 0 ? M.iceGlow : M.ice);
      const hh = h * (i === 0 ? 1 : rand(0.4, 0.7)); s.scale.set(i === 0 ? 0.9 : 0.55, hh * 0.5, i === 0 ? 0.9 : 0.55);
      s.position.set(i === 0 ? 0 : rand(-0.9, 0.9), hh * 0.45, i === 0 ? 0 : rand(-0.9, 0.9)); s.rotation.set(rand(-0.15, 0.15), rand(0, TAU), rand(-0.15, 0.15)); s.castShadow = true; grp.add(s);
    }
    grp.position.set(x, 0, z); this.add(grp);
    this.collider(x - 0.8, 0, z - 0.8, x + 0.8, h * 0.9, z + 0.8);
  },
  watchtower(cx, cz, sx, sz) {
    const M = this.mats, H = 4.5;
    this.slab(cx, 0, cz, 8, H - 0.3, 8, M.stone, { collide: false });
    this.slab(cx, H - 0.3, cz, 8.6, 0.3, 8.6, M.stoneDark, { collide: false });
    this.collider(cx - 4, 0, cz - 4, cx + 4, H, cz + 4);
    const snow = new THREE.Mesh(new RoundedBoxGeometry(8.4, 0.12, 8.4, 2, 0.05), M.grass); snow.position.set(cx, H + 0.05, cz); this.add(snow);
    const band = new THREE.Mesh(new THREE.BoxGeometry(8.06, 0.1, 8.06), M.teal); band.position.set(cx, H - 0.7, cz); this.add(band);
    // 雉堞
    for (const [ex, ez, w, d] of [[sx * 4, 0, 0.5, 8], [0, sz * 4, 8, 0.5]]) {
      for (let k = -3; k <= 3; k += 2) {
        const bx = cx + ex + (w > 1 ? k : 0), bz = cz + ez + (d > 1 ? k : 0);
        this.slab(bx, H, bz, w > 1 ? 1.2 : 0.5, 1.1, d > 1 ? 1.2 : 0.5, M.stoneDark, { bevel: 0.08 });
      }
    }
    this.column(cx + sx * 3.6, H, cz + sz * 3.6, 0.28, 2.6, { mat: M.ice });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), M.iceGlow); crystal.position.set(cx + sx * 3.6, H + 3.2, cz + sz * 3.6); crystal.scale.y = 1.8; this.add(crystal);
    this.anim.push(t => { crystal.rotation.y = t; });
    if (sx > 0) this.stairs(cx - 11.5, cx - 4, cz - sz * 2.2 - 1.8, cz - sz * 2.2 + 1.8, 0, H); else this.stairs(cx + 4, cx + 11.5, cz - sz * 2.2 - 1.8, cz - sz * 2.2 + 1.8, H, 0);
  },

  // ================= 地图三：熔铸神殿 =================
  // 玄武岩浮岛；环形柱廊（r15）、四个熔岩池（轴向 r31）、四个周期喷发的熔岩喷口（对角 r20）、四角高台
  buildForge() {
    const M = this.mats, RC = this.rockColors();
    this.posts = [];
    this.islands.push({ x: 0, z: 0, r: 46, top: 0 });
    this.add(this.rockBody(46.5, 30, 0, 5.2, RC));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(46.5, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.basaltTexture(), roughness: 0.75, metalness: 0.1, envMapIntensity: 0.4, emissive: '#ffffff', emissiveIntensity: 0 }));
    floor.material.userData.mapOwned = true;
    { const uv = floor.geometry.attributes.uv, p = floor.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 60, 0.5 - p.getZ(i) / 60); }
    floor.receiveShadow = true; this.add(floor);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(46.3, 0.4, 8, 200).rotateX(Math.PI / 2), M.obsidian); rim.scale.y = 0.5; this.add(rim);
    // 岛缘熔岩瀑布般的发光裂缝
    const cracks = [];
    for (let i = 0; i < 40; i++) { const a = rand(0, TAU), h = rand(4, 16); const g = new THREE.BoxGeometry(0.25, h, 0.25).translate(Math.cos(a) * 45.6, -h / 2 - 0.3, Math.sin(a) * 45.6); cracks.push(g); }
    this.add(new THREE.Mesh(mergeGeometries(cracks), M.ember));
    this.buildDais();
    // 环形柱廊：12 根柱（轴向留出通道），柱顶横梁
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + TAU / 24, x = Math.cos(a) * 15, z = Math.sin(a) * 15;
      this.column(x, 0, z, 0.55, 7, { mat: M.marble });
      const b = new THREE.Mesh(new THREE.TorusGeometry(15, 0.45, 6, 12, TAU / 12 * 0.86), M.stoneDark);
      b.rotation.x = Math.PI / 2; b.rotation.z = a + TAU / 24 * 0.14; b.position.y = 7.2; b.castShadow = true; this.add(b);
      if (i % 3 === 1) this.brazier(Math.cos(a) * 11.5, Math.sin(a) * 11.5);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(15, 0.08, 6, 160).rotateX(Math.PI / 2), M.gold); crown.position.y = 7.7; this.add(crown);
    // 熔岩池
    for (const [x, z] of [[31, 0], [-31, 0], [0, 31], [0, -31]]) this.lavaPool(x, z, 4.6);
    // 熔岩喷口
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; this.vent(Math.cos(a) * 21, Math.sin(a) * 21, i); }
    // 四角高台
    for (const sx of [1, -1]) for (const sz of [1, -1]) this.terrace(29 * sx, 29 * sz, sx, sz, 3.6);
    // 低矮掩体：黑曜石碑
    for (const [x, z] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) this.monolith(x, z, Math.abs(x) > 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16, r = 39; this.monolith(Math.cos(a) * r, Math.sin(a) * r, i % 2, 2.6); }
    this.arch(0, 40, 'x'); this.arch(0, -40, 'x');
    this.flushPosts();
    this.pad(41, 0, 0, new V3(25, 13, 0)); this.pad(-41, 0, 0, new V3(-25, 13, 0));
    this.buildSideIslands();
    this.playerSpawns = [new V3(0, 0.6, 8), new V3(-6, 0.6, 7), new V3(6, 0.6, 7), new V3(0, 0.6, -8)];
    this.pvpSpawns = [new V3(29, 4, 29), new V3(-29, 4, -29), new V3(29, 4, -29), new V3(-29, 4, 29), new V3(0, 0, 22), new V3(0, 0, -22), new V3(22, 0, 0), new V3(-22, 0, 0), new V3(66, 2, 0), new V3(-66, 2, 0)];
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.2; this.enemySpawns.push(new V3(Math.cos(a) * 56, -14, Math.sin(a) * 56)); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + 0.1; this.groundSpawns.push(new V3(Math.cos(a) * 41, 0, Math.sin(a) * 41)); }
    this.perches = [new V3(0, 12, 15), new V3(0, 12, -15), new V3(15, 12, 0), new V3(-15, 12, 0), new V3(66, 9, 0), new V3(-66, 9, 0), new V3(36, 13, 36), new V3(-36, 13, -36), new V3(36, 12, -36), new V3(-36, 12, 36)];
    this.pickSpots = [[29, 3.6, 29], [-29, 3.6, 29], [29, 3.6, -29], [-29, 3.6, -29], [66, 2, 2], [-66, 2, -2], [0, 0, 18], [0, 0, -18], [18, 0, 0], [-18, 0, 0]];
  },
  brazier(x, z, y = 0) {
    const M = this.mats;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 1.1, 8), M.obsidian); base.position.set(x, y + 0.55, z); base.castShadow = true; this.add(base);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.35, 0.45, 12, 1, true), M.gold); bowl.position.set(x, y + 1.3, z); this.add(bowl);
    const coal = new THREE.Mesh(new THREE.CircleGeometry(0.68, 12).rotateX(-Math.PI / 2), M.ember); coal.position.set(x, y + 1.45, z); this.add(coal);
    this.collider(x - 0.45, y, z - 0.45, x + 0.45, y + 1.5, z + 0.45);
    (this.fires || (this.fires = [])).push(new V3(x, y + 1.5, z));
  },
  monolith(x, z, rot, h = 2.2) {
    const M = this.mats, w = rot ? 0.9 : 3.4, d = rot ? 3.4 : 0.9;
    this.slab(x, 0, z, w, h, d, M.obsidian, { bevel: 0.12 });
    const line = new THREE.Mesh(new THREE.BoxGeometry(rot ? 0.92 : 2.8, 0.08, rot ? 2.8 : 0.92), M.ember); line.position.set(x, h * 0.62, z); this.add(line);
  },
  lavaPool(x, z, R) {
    const M = this.mats;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2), M.lava); pool.position.set(x, 0.04, z); this.add(pool);
    for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.4, 0.7), 0), M.obsidian); st.position.set(x + Math.cos(a) * (R + 0.2), 0.15, z + Math.sin(a) * (R + 0.2)); st.rotation.set(rand(0, 3), rand(0, 3), 0); st.castShadow = true; this.add(st); }
    this.hazards.push({ kind: 'lava', x, z, r: R - 0.3, top: 0.6 });
    (this.fires || (this.fires = [])).push(new V3(x, 0.2, z));
  },
  vent(x, z, i) {
    const M = this.mats;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.45, 8, 32).rotateX(Math.PI / 2), M.obsidian); ring.position.set(x, 0.12, z); ring.scale.y = 0.6; this.add(ring);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32).rotateX(-Math.PI / 2), M.lava); mouth.position.set(x, 0.06, z); this.add(mouth);
    const warn = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    warn.material.userData.mapOwned = true; warn.position.set(x, 0.1, z); this.add(warn);
    this.vents.push({ i, x, z, r: 2.6, state: 0, t: rand(4, 9), warn });
  },

  buildCore() {
    const grp = this.coreGrp = new THREE.Group(); grp.position.copy(G.core.pos);
    this.coreMat = new THREE.MeshStandardMaterial({ color: '#d9fbff', emissive: '#49dcf2', emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.92, flatShading: true });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.coreMat); crystal.scale.y = 1.6; grp.add(crystal);
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' })); grp.add(inner);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.9 + i * 0.45, 0.045, 6, 80), this.mats.gold); grp.add(r); rings.push(r);
    }
    const light = this.coreLight = new THREE.PointLight('#6fe9ff', 60, 26, 2); grp.add(light);
    G.scene.add(grp);
    this.coreCrystal = crystal;
    this.coreAnim = (t) => {
      const k = G.core.hp / G.core.max;
      crystal.rotation.y = t * 0.5; inner.rotation.x = t * 1.3;
      grp.position.y = G.core.pos.y + Math.sin(t * 1.2) * 0.12;
      rings.forEach((r, i) => { r.rotation.x = t * (0.4 + i * 0.2) + i; r.rotation.y = t * (0.3 - i * 0.15); });
      const flick = G.core.hp < G.core.max * 0.3 ? (Math.sin(t * 20) * 0.5 + 0.5) : 1;
      this.coreMat.emissive.setRGB(lerp(1.0, 0.29, k), lerp(0.35, 0.86, k), lerp(0.3, 0.95, k));
      this.coreMat.emissiveIntensity = (0.7 + Math.sin(t * 3) * 0.2) * flick;
      light.intensity = 50 * flick;
      grp.visible = G.mode === 'coop' && G.core.alive;
    };
  },

  buildDecor() {
    // 漂浮岩石
    const rocks = [], RC = this.rockColors(), top = { atrium: '#a9c98b', frost: '#f2f6ff', forge: '#3a2a28' }[this.mapId];
    const N = GFX.cur.foliage === 0 ? 12 : 26;
    for (let i = 0; i < N; i++) {
      const a = Math.random() * TAU, r = rand(56, 130), y = rand(-14, 26), s = rand(0.8, 4.5);
      const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const n = fbm3(p.getX(k) * 0.5 + i, p.getY(k) * 0.5, p.getZ(k) * 0.5); p.setXYZ(k, p.getX(k) * (0.7 + n * 0.6), p.getY(k) * (0.55 + n * 0.5), p.getZ(k) * (0.7 + n * 0.6)); }
      g.computeVertexNormals();
      const cols = []; for (let k = 0; k < p.count; k++) { const tp = p.getY(k) > s * 0.2; const c = new THREE.Color(tp ? top : pick(RC)); cols.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const m = new THREE.Mesh(g, this.mats.rock); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.rotation.set(rand(0, 1), rand(0, TAU), 0);
      m.castShadow = s > 2; this.add(m); rocks.push({ m, y, ph: rand(0, TAU), sp: rand(0.3, 0.7) });
    }
    this.anim.push(t => rocks.forEach(r => { r.m.position.y = r.y + Math.sin(t * r.sp + r.ph) * 0.8; r.m.rotation.y += 0.0008; }));
    // 远景浮岛
    const farTop = { atrium: '#a7c48f', frost: '#eef4ff', forge: '#2a2020' }[this.mapId];
    const farMat = new THREE.MeshStandardMaterial({ color: farTop, roughness: 1 }); farMat.userData.mapOwned = true;
    for (let i = 0; i < (GFX.cur.foliage === 0 ? 5 : 9); i++) {
      const a = i / 9 * TAU + rand(-0.2, 0.2), r = rand(320, 620), s = rand(0.5, 1.4);
      const b = this.rockBody(40 * s, 50 * s, 0, i * 3.1, this.mapId === 'atrium' ? ['#c7a596', '#a4808a', '#8a7aa0'] : RC);
      b.position.set(Math.cos(a) * r, rand(-40, 60), Math.sin(a) * r); this.add(b);
      const tp = new THREE.Mesh(new THREE.CircleGeometry(40 * s, 32).rotateX(-Math.PI / 2), farMat);
      tp.position.copy(b.position); tp.position.y += 0.01; this.add(tp);
      for (let k = 0; k < 6; k++) {
        const mat = this.mapId === 'atrium' ? pick(this.mats.leafs) : this.mapId === 'frost' ? this.mats.ice : this.mats.obsidian;
        const tr = new THREE.Mesh(this.mapId === 'atrium' ? new THREE.IcosahedronGeometry(rand(4, 8) * s, 0) : new THREE.OctahedronGeometry(rand(3, 6) * s, 0), mat);
        if (this.mapId !== 'atrium') tr.scale.y = 2.2;
        tr.position.set(b.position.x + rand(-25, 25) * s, b.position.y + rand(3, 8) * s, b.position.z + rand(-25, 25) * s); this.add(tr);
      }
    }
  },

  // 云海（常驻，颜色随主题变化；熔铸神殿为熔岩海）
  buildSea() {
    const mat = new THREE.ShaderMaterial({
      fog: true, transparent: true, depthWrite: false,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, sunDir: { value: SUN_DIR }, uShade: { value: new V3() }, uLit: { value: new V3() }, uLava: { value: 0 } }]),
      vertexShader: `varying vec3 vW; #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
      fragmentShader: `uniform float time, uLava; uniform vec3 sunDir, uShade, uLit; varying vec3 vW; #include <fog_pars_fragment>
        float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n2(p); p=p*2.02+vec2(1.7,9.2); a*=.5;} return s; }
        void main(){
          vec2 uv = vW.xz * .012;
          float n = fbm(uv + vec2(time*.01, time*.006));
          float n2v = fbm(uv*2.3 - vec2(time*.012, 0.));
          float d = smoothstep(.32, .78, n * .7 + n2v * .45);
          vec3 col; float al;
          if (uLava > .5) {
            float v = 1. - smoothstep(0., .06, abs(n - .5));
            float pool = smoothstep(.55, .8, n2v);
            col = mix(vec3(.05,.015,.01), vec3(2.2,.6,.1), max(v, pool * .8)) + vec3(.5,.1,.02) * pow(n, 3.) * 1.5;
            al = 1.;
          } else {
            col = mix(uShade, uLit, d);
            vec3 vd = normalize(vW - cameraPosition);
            float sg = pow(max(dot(reflect(vd, vec3(0.,1.,0.)), sunDir), 0.), 12.);
            col += uLit * sg * .5 * d;
            al = .55 + d * .45;
          }
          gl_FragColor = vec4(col, al);
          #include <fog_fragment>
        }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n')
    });
    this.seaMat = this.cloudMat = mat;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), mat); sea.position.y = -42; G.scene.add(sea);
    const sea2 = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), mat); sea2.position.y = -55; G.scene.add(sea2);
  },
  // 体积感云团（随地图换色）
  buildClouds() {
    const geos = [], T = this.theme;
    const n0 = GFX.cur.foliage === 0 ? 18 : 34;
    for (let i = 0; i < n0; i++) {
      const a = Math.random() * TAU, r = i < 10 ? rand(20, 45) : rand(60, 260), cy = i < 10 ? rand(-36, -26) : rand(-40, -18);
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, n = randi(4, 8), sz = i < 10 ? rand(5, 9) : rand(8, 22);
      for (let k = 0; k < n; k++) {
        const g = new THREE.IcosahedronGeometry(sz * rand(0.5, 1), 2);
        g.scale(1, rand(0.55, 0.8), 1);
        g.translate(cx + rand(-1.5, 1.5) * sz, cy + rand(-0.2, 0.4) * sz, cz + rand(-1.2, 1.2) * sz);
        geos.push(g);
      }
    }
    const mat = new THREE.MeshStandardMaterial({ color: T.cloud, emissive: T.cloudE, emissiveIntensity: T.lava ? 0.35 : 0.12, roughness: 1 }); mat.userData.mapOwned = true;
    const cm = new THREE.Mesh(mergeGeometries(geos), mat);
    this.add(cm);
    this.anim.push(t => { cm.position.x = Math.sin(t * 0.02) * 6; });
  },

  update(dt, t) {
    // 暮色变异：天光、雾与曝光渐变
    const T = this.theme;
    const dk = this.dusk = damp(this.dusk || 0, this.duskTarget || 0, 1.2, dt);
    if (!this.fogA) { this.fogA = new THREE.Color(T.fog); this.fogB = new THREE.Color('#4d3f6e'); }
    this.skyMat.uniforms.uDusk.value = dk;
    G.scene.fog.color.copy(this.fogA).lerp(this.fogB, dk); G.scene.fog.far = lerp(T.fogFar, T.fogFar * 0.6, dk) * GFX.cur.view;
    this.sun.intensity = lerp(T.sunI, T.sunI * 0.34, dk); this.hemi.intensity = lerp(T.hemiI, T.hemiI * 0.6, dk);
    G.renderer.toneMappingExposure = lerp(T.exposure, T.exposure * 0.9, dk);
    this.skyMat.uniforms.time.value = t;
    this.seaMat.uniforms.time.value = t;
    this.mats.lava.uniforms.time.value = t;
    this.sky.position.copy(G.camera.position);
    this.coreAnim(t);
    for (const f of this.anim) f(t);
    if (this.mapId === 'forge') this.updateForge(dt);
  },

  // —— 熔铸神殿：喷口周期（主机决定时机，客户端跟随） ——
  updateForge(dt) {
    const playing = G.state === 'playing' && G.mode === 'coop' && G.waveState === 'active';
    for (const v of this.vents) {
      const k = v.state === 1 ? 0.5 + 0.5 * Math.sin(G.time * 18) : v.state === 2 ? 1 : 0;
      v.warn.material.opacity = damp(v.warn.material.opacity, k, 10, dt);
      if (v.state === 0) {
        if (Math.random() < dt * 2) FX.glow.emit(_v1.set(v.x + rand(-1.5, 1.5), 0.3, v.z + rand(-1.5, 1.5)), _v2.set(rand(-.2, .2), rand(1, 3), rand(-.2, .2)), new THREE.Color('#ff7a3c'), rand(0.6, 1.2), 0.12, 0.01, 0.5);
        if (G.isHost && playing) { v.t -= dt; if (v.t <= 0) { this.ventPhase(v.i, 1); Net.send({ t: 'vent', i: v.i }); } }
      } else if (v.state === 1) {
        v.t -= dt;
        if (Math.random() < dt * 30) FX.glow.emit(_v1.set(v.x + rand(-2, 2), 0.2, v.z + rand(-2, 2)), _v2.set(0, rand(2, 6), 0), new THREE.Color('#ffb36b'), 0.5, 0.18, 0.01);
        if (v.t <= 0) this.ventPhase(v.i, 2);
      } else if (v.state === 2) {
        v.t -= dt;
        for (let i = 0; i < 6; i++) FX.glow.emit(_v1.set(v.x + rand(-1.4, 1.4), 0.3, v.z + rand(-1.4, 1.4)), _v2.set(rand(-1.5, 1.5), rand(14, 26), rand(-1.5, 1.5)), new THREE.Color(Math.random() < 0.5 ? '#ff7a3c' : '#ffd27a'), rand(0.5, 0.9), rand(0.3, 0.6), 0.01, -2);
        if (Math.random() < dt * 12) FX.dust.emit(_v1.set(v.x, rand(4, 10), v.z), _v2.set(rand(-1, 1), rand(2, 4), rand(-1, 1)), new THREE.Color('#3a2a2a'), rand(2, 3), 1.2, 3, -0.3, 1.5);
        if (v.t <= 0) { v.state = 0; v.t = rand(8, 12); }
      }
    }
  },
  ventPhase(i, ph) {
    const v = this.vents[i]; if (!v) return;
    if (ph === 1) { v.state = 1; v.t = 1.6; Audio.rumble(_v1.set(v.x, 0.5, v.z)); return; }
    v.state = 2; v.t = 1.1;
    const c = new V3(v.x, 0.5, v.z);
    Audio.eruption(c); FX.light(c.clone().setY(3), '#ff7a3c', 260, 0.5); FX.ring(c, '#ff7a3c', 4, 0.5, true);
    const P = Player, d = Math.hypot(P.pos.x - v.x, P.pos.z - v.z), ed = P.eyePos(_v1).distanceTo(c);
    if (ed < 22) FX.shake(0.45 * (1 - ed / 22));
    if (P.canAct() && G.state === 'playing' && d < v.r + 0.3 && P.pos.y < 3) {
      P.takeDamage(18, c, 'vent'); P.vel.y = 19; P.vel.x *= 0.5; P.vel.z *= 0.5; P.onGround = false; P.padT = 1; P.jumps = 1; P.fovKick += 10;
      Toast('熔岩喷发 · 被抛向高空');
    }
    if (G.isHost) for (const e of [...G.enemies.values()]) {
      if (e.dead) continue; const dd = Math.hypot(e.pos.x - v.x, e.pos.z - v.z);
      if (dd < v.r + 0.8 && e.pos.y < 9) { Enemies.apply(e, 160, { part: 'body', src: e.lastPlayer || null, hazard: true }, 1); e.stun = Math.max(e.stun, 1.2); if (!e.dead && e.walker) e.vel.y = 10; }
    }
  },
  // 地图危险区对玩家的作用（熔岩灼烧）
  hazardPlayer(P, dt) {
    if (!this.hazards.length || !P.canAct()) return;
    P.lavaT = Math.max(0, (P.lavaT || 0) - dt);
    for (const h of this.hazards) {
      if (P.pos.y > h.top || Math.hypot(P.pos.x - h.x, P.pos.z - h.z) > h.r) continue;
      if (P.lavaT <= 0) { P.lavaT = 0.35; P.takeDamage(8, null, 'lava'); FX.burst(_v1.set(P.pos.x, P.pos.y + 0.2, P.pos.z), '#ff7a3c', 10, 3, 0.15, 0.4, -2, 2); Hints.show('lava'); }
      break;
    }
  },
  // 敌人的危险区（主机调用）：熔岩、裂谷
  hazardEnemy(e, dt) {
    if (!this.hazards.length || !e.walker) return;
    for (const h of this.hazards) {
      if (e.pos.y > h.top || Math.hypot(e.pos.x - h.x, e.pos.z - h.z) > h.r + 0.3) continue;
      e.lavaT = (e.lavaT || 0) - dt;
      if (e.lavaT <= 0) { e.lavaT = 0.5; Enemies.apply(e, 0.5 * 40 * (e.type === 'juggernaut' ? 2 : 1), { part: 'body', src: e.lastPlayer || null, hazard: true }, 1); }
    }
  },
  regionOf(p) { for (let i = 0; i < this.islands.length; i++) { const is = this.islands[i]; if (is.r >= 10 && this.onIsland(is, p.x, p.z)) return i; } return -1; },
  // 两点之间的地面是否连续（无裂谷）
  lineClear(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 1.5);
    for (let i = 1; i < n; i++) { const t = i / n, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); if (this.groundHeight(x, z, a.y + 1, 0.3) < a.y - 2.5) return false; }
    return true;
  },
  isSafe(p) {
    if (p.y < -1) return false;
    for (const h of this.hazards) if (Math.hypot(p.x - h.x, p.z - h.z) < h.r + 1) return false;
    for (const v of this.vents) if (Math.hypot(p.x - v.x, p.z - v.z) < v.r + 1) return false;
    return true;
  },
  surfaceAt(x, z, y) {
    const id = this.mapId;
    for (const c of this.colliders) if (c.surface && Math.abs(c.max.y - y) < 0.2 && x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z) return c.surface;
    if (y > 0.3) return 'stone';
    if (id === 'frost') { for (const p of this.icePatches) if (Math.hypot(x - p.x, z - p.z) < p.r) return 'ice'; return Math.hypot(x, z) < 6.7 ? 'stone' : 'snow'; }
    if (id === 'forge') return 'stone';
    return Math.hypot(x, z) > 30.4 ? 'grass' : 'stone';
  },

  // ——— 碰撞查询 ———
  rampHeight(rp, x, z) {
    if (x < rp.x0 || x > rp.x1 || z < rp.z0 || z > rp.z1) return -Infinity;
    return lerp(rp.h0, rp.h1, (x - rp.x0) / (rp.x1 - rp.x0));
  },
  onIsland(is, x, z) {
    const dx = x - is.x, dz = z - is.z, d2 = dx * dx + dz * dz;
    return d2 < is.r * is.r && (!is.r0 || d2 > is.r0 * is.r0);
  },
  groundHeight(x, z, footY, r = 0.35) {
    let h = -Infinity;
    const lim = footY + STEP_H;
    for (const is of this.islands) if (is.top <= lim && is.top > h && this.onIsland(is, x, z)) h = is.top;
    for (const c of this.colliders) {
      if (c.max.y > lim || c.max.y <= h) continue;
      if (x + r > c.min.x && x - r < c.max.x && z + r > c.min.z && z - r < c.max.z) h = c.max.y;
    }
    for (const rp of this.ramps) { const rh = this.rampHeight(rp, x, z); if (rh <= lim && rh > h) h = rh; }
    return h;
  },
  // 水平方向推出（按轴）
  collide(pos, r, height, axis) {
    const foot = pos.y, head = pos.y + height;
    let hit = false;
    for (const c of this.colliders) {
      if (c.max.y <= foot + STEP_H || c.min.y >= head) continue;
      if (pos.x + r <= c.min.x || pos.x - r >= c.max.x || pos.z + r <= c.min.z || pos.z - r >= c.max.z) continue;
      hit = true;
      if (axis === 0) {
        const pl = c.min.x - r, pr = c.max.x + r;
        pos.x = (pos.x - pl < pr - pos.x) ? pl - 1e-4 : pr + 1e-4;
      } else {
        const pl = c.min.z - r, pr = c.max.z + r;
        pos.z = (pos.z - pl < pr - pos.z) ? pl - 1e-4 : pr + 1e-4;
      }
    }
    return hit;
  },
  ceiling(pos, r, height) {
    let ceil = Infinity;
    for (const c of this.colliders) {
      if (pos.x + r <= c.min.x || pos.x - r >= c.max.x || pos.z + r <= c.min.z || pos.z - r >= c.max.z) continue;
      if (c.min.y >= pos.y + 0.3 && c.min.y < ceil) ceil = c.min.y;
    }
    return ceil;
  },
  insideRampBlock(x, z, footY) {
    for (const rp of this.ramps) { const rh = this.rampHeight(rp, x, z); if (rh > footY + STEP_H) return true; }
    return false;
  },
  raycast(o, d, maxT) {
    let best = maxT, n = new V3(), tmpN = new V3(), hit = false;
    for (const c of this.colliders) {
      const t = rayAABB(o, d, c.min, c.max, best, tmpN);
      if (t >= 0 && t < best) { best = t; n.copy(tmpN); hit = true; }
    }
    if (d.y < -1e-6) for (const is of this.islands) {
      if (o.y < is.top) continue;
      const t = (is.top - o.y) / d.y;
      if (t >= 0 && t < best && this.onIsland(is, o.x + d.x * t, o.z + d.z * t)) { best = t; n.set(0, 1, 0); hit = true; }
    }
    for (const rp of this.ramps) {
      const s = (rp.h1 - rp.h0) / (rp.x1 - rp.x0);
      const den = d.y - d.x * s; if (Math.abs(den) < 1e-6) continue;
      const t = (rp.h0 + (o.x - rp.x0) * s - o.y) / den;
      if (t < 0 || t >= best) continue;
      const x = o.x + d.x * t, z = o.z + d.z * t;
      if (x >= rp.x0 && x <= rp.x1 && z >= rp.z0 && z <= rp.z1) { best = t; n.set(-s, 1, 0).normalize(); hit = true; }
    }
    return hit ? { t: best, normal: n, point: o.clone().addScaledVector(d, best) } : null;
  },
  los(a, b) {
    const d = _v4.subVectors(b, a); const L = d.length(); if (L < 0.01) return true;
    const dir = d.clone().divideScalar(L);
    return !this.raycast(a, dir, L - 0.05);
  }
};
