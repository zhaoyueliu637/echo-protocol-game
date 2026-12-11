// ================= 武器 =================
// kind: hitscan 命中扫描 / projectile 实体弹 / rocket 火箭 / chain 连锁闪电
// alt : ads 开镜 / scope 狙击镜 / charge 蓄能贯穿 / arcwave 弧光震波 / guide 激光制导 / surge 电涌
const WEAPON_DEFS = {
  rifle:   { id: 'rifle', name: '流明 LUMEN-7', short: '流明', en: 'PULSE RIFLE', kind: 'hitscan', auto: true, interval: 0.095, dmg: 15, head: 2, cadence: 0.3, heat: 6.5, spread0: 0.003, spreadAdd: 0.007, spreadMax: 0.055, kick: 0.011, range: 220, pellets: 1, color: '#9ff6ff', pcolor: '#ffd27a', pvp: 13,
    alt: 'ads', altName: '精确瞄准', altIco: '◎', role: '万金油：中距离持续输出，开镜后几乎没有散布。', stats: [0.45, 0.85, 0.75, 0.8] },
  smg:     { id: 'smg', name: '疾风 ZEPHYR', short: '疾风', en: 'SMG', kind: 'hitscan', auto: true, interval: 0.064, dmg: 9.5, head: 1.8, cadence: 0.2, heat: 3.6, spread0: 0.007, spreadAdd: 0.0045, spreadMax: 0.06, kick: 0.008, range: 140, pellets: 1, color: '#b7f08a', pcolor: '#ffd27a', pvp: 8,
    alt: 'ads', altName: '腰射稳定', altIco: '◎', role: '近中距离清杂：射速极高、热量很低，适合扫掉碎片蜂和裂隙蛛。', stats: [0.3, 1, 0.6, 0.5] },
  shotgun: { id: 'shotgun', name: '弧光 ARC', short: '弧光', en: 'ARC SCATTER', kind: 'hitscan', auto: false, interval: 0.78, dmg: 12, head: 1.5, cadence: 0.85, heat: 26, spread0: 0.065, spreadAdd: 0, spreadMax: 0.065, kick: 0.07, range: 40, pellets: 9, kb: 6, color: '#ffb36b', pcolor: '#ffe7a8', pvp: 10,
    alt: 'arcwave', altName: '弧光震波', altIco: '≋', role: '近身爆发：右键震波粉碎面前所有敌方光弹、击飞爆裂蜂。', stats: [1, 0.25, 0.3, 0.25] },
  prism:   { id: 'prism', name: '棱镜 PRISM', short: '棱镜', en: 'HAND CANNON', kind: 'projectile', auto: false, interval: 0.3, dmg: 58, head: 2.5, cadence: 0.55, heat: 17, spread0: 0.002, spreadAdd: 0.02, spreadMax: 0.05, kick: 0.05, range: 220, pellets: 1, speed: 170, color: '#ffc6e0', pcolor: '#ffd27a', pvp: 48,
    alt: 'charge', altName: '贯穿蓄能', altIco: '◈', role: '精准副武器：完美弹会折射到下一个敌人；右键蓄能贯穿一整排。', stats: [0.75, 0.45, 0.5, 0.95] },
  sniper:  { id: 'sniper', name: '穿星 LANCE', short: '穿星', en: 'RAIL SNIPER', kind: 'hitscan', auto: false, interval: 0.85, dmg: 125, head: 2.6, cadence: 0.95, heat: 30, spread0: 0.028, spreadAdd: 0, spreadMax: 0.028, kick: 0.09, range: 420, pellets: 1, pierce: 2, color: '#d9c4ff', pcolor: '#ffd27a', pvp: 95,
    alt: 'scope', altName: '狙击镜', altIco: '⊕', role: '远程点杀：开镜零散布，一发穿透 3 个目标，专打织光者和护盾祭司。', stats: [1, 0.12, 0.35, 1] },
  rpg:     { id: 'rpg', name: '陨星 METEOR', short: '陨星', en: 'ROCKET LAUNCHER', kind: 'rocket', auto: false, interval: 1.05, dmg: 80, splash: 125, radius: 5.5, speed: 46, head: 1, cadence: 1.2, heat: 40, spread0: 0, spreadAdd: 0, spreadMax: 0, kick: 0.12, range: 300, pellets: 1, heavy: true, color: '#ff9f6e', pcolor: '#ffe7a8', pvp: 70,
    alt: 'guide', altName: '激光制导', altIco: '⌖', role: '范围毁伤：直击 + 5.5 米爆炸；按住右键引导火箭拐弯，对脚下开火可以火箭跳。', stats: [1, 0.1, 0.5, 0.75] },
  tesla:   { id: 'tesla', name: '弧链 TESLA', short: '弧链', en: 'CHAIN COIL', kind: 'chain', auto: true, interval: 0.1, dmg: 10, head: 1.3, cadence: 0.25, heat: 5, spread0: 0, spreadAdd: 0, spreadMax: 0, kick: 0.004, range: 30, pellets: 1, chains: 3, chainR: 9, chainMul: 0.65, heavy: true, color: '#8fd8ff', pcolor: '#ffe7a8', pvp: 8,
    alt: 'surge', altName: '电涌', altIco: '✺', role: '群体压制：自动吸附、在敌人间跳跃，并绕过卫士护盾；右键电涌震开身边一圈。', stats: [0.5, 0.9, 0.95, 0.3] },
};
const SLOTS = [
  { name: '主武器', ids: ['rifle', 'smg', 'shotgun'] },
  { name: '副武器', ids: ['prism', 'sniper'] },
  { name: '重武器', ids: ['rpg', 'tesla'] },
];
const WEAPON_SVG = {
  rifle: '<path d="M4 17h44l4-5h30l4 4h26v6H96l-3 3H58l-5 12H42l3-12H30l-4 9h-9l3-9H4z" fill="currentColor"/><rect x="52" y="7" width="18" height="4" fill="currentColor"/>',
  smg: '<path d="M14 16h50l4-4h20l4 4h14v6H90l-3 3H64l-4 13H50l3-13H40l-4 12h-9l3-12H14z" fill="currentColor"/><rect x="58" y="22" width="9" height="12" rx="2" fill="currentColor"/>',
  shotgun: '<path d="M4 15h70l6-4h36v12H82l-4 4H52l-6 12H34l4-12H20l-6 6H4z" fill="currentColor"/><path d="M84 9v16M92 9v16M100 9v16" stroke="currentColor" stroke-width="2"/>',
  prism: '<path d="M20 12h56l6 4h28v8H84l-6 3H50l-6 14H30l5-14H20z" fill="currentColor"/><circle cx="62" cy="19" r="7" fill="none" stroke="currentColor" stroke-width="3"/>',
  sniper: '<path d="M2 19h40l3-3h75v5H45l-3 3H30l-4 10h-8l3-10H2z" fill="currentColor"/><rect x="34" y="8" width="30" height="5" rx="2" fill="currentColor"/>',
  rpg: '<rect x="6" y="11" width="108" height="13" rx="5" fill="currentColor"/><path d="M40 24h10l-4 12h-8zM66 24h8l-2 8h-7z" fill="currentColor"/><path d="M114 12l6 5-6 5z" fill="currentColor"/>',
  tesla: '<path d="M10 15h60l6-4h24v12H76l-6 3H46l-5 11H31l4-11H10z" fill="currentColor"/><circle cx="108" cy="17" r="7" fill="none" stroke="currentColor" stroke-width="3"/><path d="M84 8v18M92 8v18" stroke="currentColor" stroke-width="2"/>',
};

const Weapons = {
  slot: 0, ids: [], list: [], vm: {}, swapT: 0, kickZ: 0, kickZv: 0, kickR: 0, kickRv: 0, swayX: 0, swayY: 0, adsAmt: 0, parryT: 0,
  charging: false, charge: 0, altCD: 0, shells: [], sprintA: 0, guiding: false, guidePoint: new V3(), dashBuffT: 0,
  get cur() { return this.slot; },
  get w() { return this.list[this.slot]; },
  get id() { return this.ids[this.slot]; },
  init() {
    this.root = new THREE.Group(); this.root.scale.setScalar(0.78); G.vmScene.add(this.root); G.vmScene.add(G.vmCamera);
    for (const id in WEAPON_DEFS) { const g = this.buildVM(id); g.visible = false; this.root.add(g); this.vm[id] = g; }
    const flashTex = makeCanvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,230,170,.9)'); gr.addColorStop(1, 'rgba(255,150,50,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,240,200,.9)';
      for (let i = 0; i < 6; i++) { g.save(); g.translate(64, 64); g.rotate(i / 6 * TAU); g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, -62); g.lineTo(5, 0); g.fill(); g.restore(); }
    });
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: '#ffffff' }));
    this.flash.visible = this.flash2.visible = false; this.root.add(this.flash); this.root.add(this.flash2);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 16, 0, TAU, 0, 1.0), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: true }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(0, -0.05, -0.5); G.vmScene.add(sh); this.shield = sh;
    const brass = new THREE.MeshStandardMaterial({ color: '#e9b45c', metalness: 1, roughness: 0.25 }), red = new THREE.MeshStandardMaterial({ color: '#c8463c', roughness: 0.5 });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), brass), m2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8), red);
      m.visible = m2.visible = false; G.vmScene.add(m); G.vmScene.add(m2);
      this.shells.push({ m, m2, life: 0, p: new V3(), v: new V3(), r: new V3(), big: false });
    }
    this.shellI = 0;
    this.setLoadout(['rifle', 'prism', 'rpg']);
  },
  setLoadout(ids) {
    this.ids = ids.slice(0, 3);
    this.list = this.ids.map(id => ({ d: WEAPON_DEFS[id], heat: 0, over: 0, last: -9, cool: 0, spread: WEAPON_DEFS[id].spread0, streak: 0, vent: null, pumpT: 0 }));
    $('wpSlots').innerHTML = this.ids.map((id, i) => `<span><svg viewBox="0 0 120 40">${WEAPON_SVG[id]}</svg>${i + 1}</span>`).join('');
    this.slot = -1; this.select(0, true);
  },

  // —— 视图模型（程序化建模） ——
  buildVM(id) {
    const M = this.vmMats || (this.vmMats = {
      dark: new THREE.MeshStandardMaterial({ color: '#363c50', metalness: 0.7, roughness: 0.35 }),
      ceramic: new THREE.MeshStandardMaterial({ color: '#f4eee6', metalness: 0.05, roughness: 0.35 }),
      gold: new THREE.MeshStandardMaterial({ color: '#e7b25a', metalness: 0.9, roughness: 0.3 }),
      glove: new THREE.MeshStandardMaterial({ color: '#2a2f3d', roughness: 0.7 }),
      sleeve: new THREE.MeshStandardMaterial({ color: '#4a5470', roughness: 0.8 }),
      lens: new THREE.MeshStandardMaterial({ color: '#204060', metalness: 0.9, roughness: 0.05, emissive: '#3fa0ff', emissiveIntensity: 0.4 }),
    });
    const glow = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.5 });
    const RB = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, r);
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
    const cyl = (r, l, seg = 16) => new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2);
    const hands = (gx, gy, gz, lx, ly, lz) => {
      add(RB(0.06, 0.085, 0.1, 0.02), M.glove, gx, gy, gz, -0.3);
      add(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 12).rotateX(Math.PI / 2 - 0.5), M.sleeve, gx + 0.03, gy - 0.12, gz + 0.22);
      add(RB(0.06, 0.06, 0.12, 0.02), M.glove, lx, ly, lz, 0, 0, 0.4);
    };
    let ud;
    if (id === 'rifle') {
      const cell = glow('#7ff3ff');
      add(RB(0.085, 0.11, 0.42), M.dark, 0, 0, -0.06); add(RB(0.095, 0.055, 0.3, 0.02), M.ceramic, 0, 0.075, -0.1); add(RB(0.088, 0.085, 0.22, 0.02), M.ceramic, 0, -0.005, -0.34);
      for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.09, 0.008, 0.03), cell, 0, 0.012 - i * 0.02, -0.3 - i * 0.035);
      add(cyl(0.016, 0.22), M.dark, 0, 0.015, -0.53); add(cyl(0.026, 0.05), M.gold, 0, 0.015, -0.62);
      add(cyl(0.028, 0.11), cell, 0, -0.075, 0.0).rotation.x = 0.25;
      add(RB(0.045, 0.12, 0.06), M.dark, 0, -0.1, 0.12, -0.35); add(RB(0.055, 0.085, 0.18, 0.02), M.ceramic, 0, 0.0, 0.24);
      add(new THREE.BoxGeometry(0.1, 0.012, 0.32), M.gold, 0, 0.052, -0.12); add(RB(0.05, 0.04, 0.07, 0.008), M.dark, 0, 0.125, -0.07);
      add(new THREE.PlaneGeometry(0.03, 0.025), new THREE.MeshBasicMaterial({ color: '#ff6a5a', transparent: true, opacity: 0.7 }), 0, 0.128, -0.104);
      hands(0, -0.1, 0.1, -0.02, -0.04, -0.34);
      ud = { muzzle: new V3(0, 0.015, -0.66), eject: new V3(0.05, 0.06, -0.05), heatMats: [cell], base: new V3(0.2, -0.2, -0.5), ads: new V3(0, -0.1, -0.36) };
    } else if (id === 'smg') {
      const cell = glow('#b7f08a');
      add(RB(0.08, 0.1, 0.3), M.dark, 0, 0, -0.08); add(RB(0.09, 0.05, 0.22, 0.02), M.ceramic, 0, 0.07, -0.1);
      add(cyl(0.018, 0.14), M.dark, 0, 0.01, -0.3); add(cyl(0.028, 0.06), M.dark, 0, 0.01, -0.39);
      add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 20), cell, 0, -0.08, -0.12); // 弹鼓
      add(RB(0.04, 0.11, 0.05), M.dark, 0, -0.09, 0.05, -0.3); add(RB(0.035, 0.09, 0.04), M.dark, 0, -0.08, -0.24, 0.2);
      add(RB(0.045, 0.06, 0.16, 0.02), M.ceramic, 0, 0.005, 0.15); add(RB(0.03, 0.03, 0.05, 0.008), M.gold, 0, 0.11, -0.08);
      hands(0, -0.09, 0.05, -0.01, -0.09, -0.24);
      ud = { muzzle: new V3(0, 0.01, -0.43), eject: new V3(0.05, 0.05, -0.08), heatMats: [cell], base: new V3(0.19, -0.19, -0.45), ads: new V3(0, -0.085, -0.34) };
    } else if (id === 'shotgun') {
      const arc = glow('#ffcf8a');
      add(RB(0.11, 0.12, 0.42, 0.02), M.dark, 0, 0, -0.04);
      for (const s of [-1, 1]) add(cyl(0.026, 0.4), M.dark, s * 0.03, 0.035, -0.42);
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.068, 0.01, 6, 28), arc, 0, 0.035, -0.32 - i * 0.08);
      const pump = add(RB(0.1, 0.07, 0.16, 0.02), M.ceramic, 0, -0.035, -0.33);
      add(RB(0.115, 0.05, 0.3, 0.02), M.ceramic, 0, 0.075, -0.06); add(RB(0.05, 0.12, 0.065), M.dark, 0, -0.1, 0.1, -0.35);
      add(RB(0.07, 0.1, 0.2, 0.02), M.ceramic, 0, -0.01, 0.24); add(new THREE.BoxGeometry(0.12, 0.012, 0.28), M.gold, 0, 0.1, -0.06);
      hands(0, -0.1, 0.1, -0.02, -0.06, -0.33);
      ud = { muzzle: new V3(0, 0.035, -0.64), eject: new V3(0.07, 0.03, -0.12), heatMats: [arc], base: new V3(0.21, -0.22, -0.48), pump };
    } else if (id === 'prism') {
      const pm = new THREE.MeshStandardMaterial({ color: '#ffd6ec', emissive: '#ff9fd0', emissiveIntensity: 2.2, flatShading: true });
      add(RB(0.075, 0.1, 0.24, 0.02), M.dark, 0, 0.02, -0.06); add(cyl(0.058, 0.11, 10), M.ceramic, 0, 0.03, -0.1);
      const prism = add(new THREE.OctahedronGeometry(0.045, 0), pm, 0, 0.03, -0.1);
      for (let i = 0; i < 2; i++) add(new THREE.TorusGeometry(0.06, 0.007, 6, 24), M.gold, 0, 0.03, -0.05 - i * 0.1);
      add(RB(0.058, 0.06, 0.2, 0.015), M.ceramic, 0, 0.045, -0.26); add(cyl(0.02, 0.06), M.gold, 0, 0.045, -0.37);
      add(new THREE.BoxGeometry(0.062, 0.012, 0.2), M.gold, 0, 0.078, -0.25); add(RB(0.048, 0.13, 0.068, 0.02), M.dark, 0, -0.08, 0.04, -0.28);
      hands(0, -0.08, 0.04, -0.035, -0.08, 0.02);
      ud = { muzzle: new V3(0, 0.045, -0.41), heatMats: [pm], base: new V3(0.17, -0.2, -0.42), prism };
    } else if (id === 'sniper') {
      const cell = glow('#d9c4ff');
      add(RB(0.07, 0.1, 0.5), M.dark, 0, 0, -0.08); add(cyl(0.016, 0.5), M.dark, 0, 0.02, -0.55); add(cyl(0.03, 0.07), M.gold, 0, 0.02, -0.82);
      for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.024, 0.006, 6, 20), cell, 0, 0.02, -0.38 - i * 0.08);
      add(cyl(0.032, 0.24), M.dark, 0, 0.11, -0.08); add(cyl(0.036, 0.03), M.gold, 0, 0.11, -0.2); add(new THREE.CircleGeometry(0.03, 20), M.lens, 0, 0.11, -0.216).rotation.y = Math.PI;
      add(RB(0.05, 0.13, 0.06), M.dark, 0, -0.1, 0.1, -0.35); add(RB(0.06, 0.1, 0.24, 0.02), M.ceramic, 0, -0.01, 0.28);
      add(RB(0.08, 0.04, 0.3, 0.015), M.ceramic, 0, 0.065, -0.12);
      hands(0, -0.1, 0.1, -0.015, -0.05, -0.36);
      ud = { muzzle: new V3(0, 0.02, -0.86), eject: new V3(0.05, 0.05, 0.0), heatMats: [cell], base: new V3(0.21, -0.21, -0.52), ads: new V3(0, -0.11, -0.3) };
    } else if (id === 'rpg') {
      const ring = glow('#ff9f6e');
      add(cyl(0.062, 0.9, 20), M.dark, 0, 0.02, -0.22); add(cyl(0.07, 0.12, 20), M.ceramic, 0, 0.02, -0.64); add(cyl(0.07, 0.1, 20), M.ceramic, 0, 0.02, 0.22); add(RB(0.05, 0.035, 0.5, 0.01), M.ceramic, 0, 0.085, -0.2);
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.066, 0.006, 6, 28), ring, 0, 0.02, -0.4 + i * 0.2);
      const warhead = add(new THREE.ConeGeometry(0.042, 0.14, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c8463c", emissive: "#ff6a3c", emissiveIntensity: 0.6, roughness: 0.4 }), 0, 0.02, -0.75);
      add(RB(0.05, 0.13, 0.07), M.dark, 0, -0.1, -0.05, -0.2); add(RB(0.04, 0.1, 0.05), M.dark, 0, -0.08, -0.36, 0.1);
      add(RB(0.04, 0.06, 0.12, 0.01), M.dark, -0.08, 0.08, -0.25); add(new THREE.CircleGeometry(0.018, 12), new THREE.MeshBasicMaterial({ color: '#ff5a4a' }), -0.08, 0.08, -0.311).rotation.y = Math.PI;
      hands(0, -0.1, -0.05, 0, -0.07, -0.36);
      ud = { muzzle: new V3(0, 0.02, -0.74), heatMats: [ring], base: new V3(0.25, -0.22, -0.46), warhead, back: new V3(0, 0.02, 0.32) };
    } else if (id === 'tesla') {
      const coil = glow('#8fd8ff');
      add(RB(0.09, 0.11, 0.36, 0.02), M.dark, 0, 0, -0.05); add(RB(0.1, 0.05, 0.26, 0.02), M.ceramic, 0, 0.07, -0.08);
      for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.05, 0.012, 6, 24), coil, 0, 0.02, -0.26 - i * 0.05);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6).rotateX(Math.PI / 2), M.gold, s * 0.04, 0.02, -0.48);
      const orb = add(new THREE.IcosahedronGeometry(0.03, 1), new THREE.MeshBasicMaterial({ color: '#e8fbff' }), 0, 0.02, -0.52);
      add(RB(0.045, 0.12, 0.06), M.dark, 0, -0.1, 0.1, -0.35); add(RB(0.06, 0.09, 0.18, 0.02), M.ceramic, 0, 0, 0.22);
      hands(0, -0.1, 0.1, -0.02, -0.06, -0.28);
      ud = { muzzle: new V3(0, 0.02, -0.54), heatMats: [coil], base: new V3(0.2, -0.2, -0.47), orb };
    }
    g.userData = ud;
    return g;
  },

  select(i, instant) {
    if (i === this.slot && !instant) return;
    if (this.w && this.w.vent) this.w.vent = null;
    this.slot = i; this.swapT = instant ? 0 : 0.2; this.charge = 0; this.charging = false; this.guiding = false;
    for (const id in this.vm) this.vm[id].visible = id === this.id;
    if (!instant) Audio.swap();
    $('wpName').textContent = this.w.d.name;
    $('wpAlt').innerHTML = `<b>${settings.altKey === 'v' ? 'V' : settings.altKey === 'mb4' ? '侧键' : 'RMB'}</b> ${this.w.d.altName}`;
    [...$('wpSlots').children].forEach((s, k) => s.classList.toggle('on', k === i));
  },
  coolCurrent(v) { this.w.heat = Math.max(0, this.w.heat - v); },
  parryAnim() { this.parryT = 0.25; },
  muzzleWorld(out) { const cam = G.camera; return out.set(0.16 * (1 - this.adsAmt), -0.13 + this.adsAmt * 0.07, -0.55).applyQuaternion(cam.quaternion).add(cam.position); },
  cadenceProgress() { if (Overdrive.active) return 1; const w = this.w; return clamp((G.time - w.last) / (w.d.cadence * Player.mods.cadenceMul), 0, 1); },
  adsFov() { return this.w.d.alt === 'scope' ? 58 : 18; },
  // 统一的伤害、射速、热量修正
  dmgMul(d, perfect) {
    const m = Player.mods, w = this.w;
    return (perfect ? m.perfectMul * (1 + 0.08 * Math.max(0, w.streak - 1)) : 1) * m.dmgMul * (d.heavy ? m.heavyMul : 1)
      * (Player.overT > 0 ? 1.35 : 1) * (Player.frenzyT > 0 ? 1.3 : 1);
  },
  rateMul() { return Player.mods.fireRate * (this.dashBuffT > 0 ? Player.mods.dashFire : 1) * (Overdrive.active ? 1.3 : 1) * (Player.overT > 0 ? 1.15 : 1) * (Player.frenzyT > 0 ? 1.15 : 1); },
  heatMul(d) { return Overdrive.active ? 0 : Player.mods.heatMul * (d && d.heavy ? Player.mods.heavyHeat : 1) * (Player.overT > 0 ? 0.25 : 1); },

  update(dt) {
    const P = Player;
    this.dashBuffT = Math.max(0, this.dashBuffT - dt);
    for (let k = 0; k < this.list.length; k++) {
      const w = this.list[k];
      w.spread = damp(w.spread, w.d.spread0, 6, dt);
      if (w.over > 0) { w.over -= dt; w.heat = Math.max(0, w.heat - 60 * dt); if (w.over <= 0) w.heat = 0; }
      else if (G.time - w.last > 0.35 && !w.vent && !(k === this.slot && this.charging)) w.heat = Math.max(0, w.heat - (k === this.slot ? 42 : 65) * dt);
      if (w.vent) { w.vent.t += dt / 0.6; w.heat = Math.max(0, w.heat * (1 - w.vent.t)); if (w.vent.t >= 1) { w.heat = 0; w.vent = null; w.cool = 0.1; } }
    }
    if (G.time - this.w.last > 1.4) this.w.streak = 0;
    const w = this.w, d = w.d;
    w.cool = Math.max(0, w.cool - dt); this.altCD = Math.max(0, this.altCD - dt);
    this.swapT = Math.max(0, this.swapT - dt);
    const act = P.canAct() && G.state === 'playing' && G.locked;
    let adsT = 0; this.guiding = false;
    if (act) {
      for (let i = 0; i < 3; i++) if (Input.pressed['Digit' + (i + 1)]) this.select(i);
      if (Input.wheel) this.select((this.slot + (Input.wheel > 0 ? 1 : 2)) % 3);
      if (Input.pressed.KeyR && w.over <= 0 && !w.vent && w.heat > 5) { w.vent = { t: 0 }; Audio.vent(false); this.charging = false; this.charge = 0; Hints.done('heat'); }
      const blocked = w.over > 0 || !!w.vent || this.swapT > 0;
      if (d.alt === 'ads' || d.alt === 'scope') adsT = Input.mouseR && !blocked ? 1 : 0;
      else if (d.alt === 'charge') {
        if (Input.mouseR && !blocked && w.heat < 75) {
          if (!this.charging) { this.charging = true; this.charge = 0; }
          const before = this.charge; this.charge = Math.min(1, this.charge + dt);
          if (Math.floor(before * 8) !== Math.floor(this.charge * 8)) Audio.altCharge(this.charge);
          if (Math.random() < 0.6) FX.glow.emit(this.muzzleWorld(_v1), _v2.set(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4)), new THREE.Color('#ffb0dc'), 0.25, 0.08 + this.charge * 0.1, 0.01);
        } else if (this.charging) { if (this.charge > 0.18 && !blocked) this.fireCharged(this.charge); this.charging = false; this.charge = 0; }
      } else if (d.alt === 'arcwave' && Input.mouseRPressed && !blocked && this.altCD <= 0) this.arcWave();
      else if (d.alt === 'surge' && Input.mouseRPressed && !blocked && this.altCD <= 0) this.surge();
      else if (d.alt === 'guide' && Input.mouseR) {
        this.guiding = true;
        const eye = P.eyePos(new V3()), aim = P.aimDir(new V3()), h = World.raycast(eye, aim, 260);
        this.guidePoint.copy(eye).addScaledVector(aim, h ? h.t : 260);
        if (Math.random() < 0.5) FX.beam(this.muzzleWorld(new V3()), this.guidePoint, '#ff5a4a', 0.012, 0.05);
      }
      const trig = d.auto ? Input.mouseL : Input.mouseLPressed;
      if (trig && this.swapT <= 0 && w.cool <= 0 && !this.charging) {
        if (w.over > 0 || w.vent) { if (Input.mouseLPressed) Audio.dry(); }
        else this.fire();
      }
    } else { this.charging = false; this.charge = 0; }
    this.adsAmt = damp(this.adsAmt, adsT, d.alt === 'scope' ? 10 : 14, dt);
    $('scope').classList.toggle('on', d.alt === 'scope' && this.adsAmt > 0.85);
    this.updateVM(dt);
    this.updateShells(dt);
  },

  addHeat(v, d) {
    const w = this.w;
    w.heat += v * this.heatMul(d || w.d);
    if (w.heat > 70) Hints.show('heat');
    if (w.heat >= 100) { w.heat = 100; w.over = 1.6; Audio.overheat(); Toast('过热'); FX.burst(this.muzzleWorld(new V3()), '#ffffff', 12, 1.5, 0.14, 0.9, -1.5, 1.5, false); }
  },
  recoil(kz, kr, cam) {
    this.kickZv += kz; this.kickRv += kr;
    Player.recoilP += cam * rand(0.8, 1.1); Player.recoilY += cam * rand(-0.35, 0.35);
  },
  muzzleFlash(color, size, light) {
    const ud = this.vm[this.id].userData;
    this.flash.visible = true; this.flashT = 0.045; this.flash.material.rotation = rand(0, TAU); this.flash.material.color.set(color); this.flash.scale.setScalar(size);
    this.flash2.visible = true; this.flash2.material.rotation = rand(0, TAU); this.flash2.scale.setScalar(size * 0.45);
    this.flash.position.copy(ud.muzzle); this.flash2.position.copy(ud.muzzle);
    const m = this.muzzleWorld(new V3());
    FX.light(m, color, light, 0.06);
    for (let i = 0; i < 2; i++) FX.dust.emit(m, _v1.set(rand(-.3, .3), rand(0.2, 0.8), rand(-.3, .3)), new THREE.Color('#e8e2dc'), rand(0.4, 0.7), 0.06, 0.35, -0.5, 2);
  },
  eject(big) {
    const ud = this.vm[this.id].userData; if (!ud.eject) return;
    const s = this.shells[this.shellI++ % this.shells.length];
    s.big = big; s.life = 0.7;
    s.p.copy(ud.eject).multiplyScalar(this.root.scale.x).add(this.root.position);
    s.v.set(rand(0.9, 1.4), rand(1.2, 1.8), rand(-0.2, 0.3)); s.r.set(rand(-20, 20), rand(-20, 20), rand(-20, 20));
    (big ? s.m2 : s.m).visible = true; (big ? s.m : s.m2).visible = false;
  },
  updateShells(dt) {
    for (const s of this.shells) {
      if (s.life <= 0) continue;
      s.life -= dt; s.v.y -= 7 * dt; s.p.addScaledVector(s.v, dt);
      const m = s.big ? s.m2 : s.m; m.position.copy(s.p); m.rotation.x += s.r.x * dt; m.rotation.y += s.r.y * dt; m.rotation.z += s.r.z * dt;
      if (s.life <= 0) m.visible = false;
    }
  },

  fire() {
    const P = Player, w = this.w, d = w.d, id = d.id;
    const perfect = this.cadenceProgress() >= 1;
    w.cool = d.interval / this.rateMul();
    if (perfect) w.streak = Math.min(5, w.streak + 1); else w.streak = 0;
    const origin = P.eyePos(new V3()), aim = P.aimDir(new V3()), muzzle = this.muzzleWorld(new V3());
    const mul = this.dmgMul(d, perfect);
    const ads = 1 - this.adsAmt * (d.alt === 'scope' ? 1 : 0.75);
    const spread = perfect ? (d.pellets > 1 ? d.spread0 * 0.3 : 0) : w.spread * ads * (P.sliding ? 0.6 : 1) * (P.crouch ? 0.7 : 1) * (P.onGround ? 1 : 1.5);
    if (d.kind === 'rocket') this.fireRocket(origin, aim, muzzle, mul, perfect);
    else if (d.kind === 'chain') this.fireChain(origin, aim, muzzle, mul, perfect);
    else if (d.pierce) this.firePierce(origin, randCone(aim, spread, new V3()), muzzle, mul, perfect);
    else {
      const dirs = []; for (let i = 0; i < d.pellets; i++) dirs.push(randCone(aim, spread, new V3()));
      this.shoot(origin, dirs, muzzle, id, perfect, mul, 'p:' + G.myId, true);
    }
    w.last = G.time;
    this.addHeat(d.heat * (perfect ? 0.5 : 1), d);
    w.spread = Math.min(d.spreadMax, w.spread + d.spreadAdd);
    G.stats.shots++; if (perfect) { G.stats.perfects++; if (P.mods.perfectCharge) P.gainEnergy(P.mods.perfectCharge); }
    const kk = d.kick * (perfect ? 0.6 : 1) * (1 - this.adsAmt * 0.4);
    const R = { rifle: [0.9, 0.12, 0.035, 0.5], smg: [0.6, 0.08, 0.025, 0.3], shotgun: [3.2, 1.1, 0.16, 2.2], prism: [2.4, 0.9, 0.13, 1.8], sniper: [4, 1.5, 0.22, 3], rpg: [5, 1.4, 0.28, 4], tesla: [0.3, 0.04, 0.012, 0.1] }[id];
    this.recoil(R[0], R[1], kk); FX.shake(R[2]); P.fovKick += R[3];
    if (id === 'rifle' || id === 'smg') this.eject(false);
    if (id === 'sniper') setTimeout(() => { if (this.id === 'sniper') this.eject(false); }, 260);
    if (id === 'shotgun') { w.pumpT = 0.55; setTimeout(() => { if (this.id === 'shotgun') this.eject(true); }, 330); }
    if (id !== 'tesla') this.muzzleFlash(perfect ? '#ffe7a8' : d.color, { rifle: 0.18, smg: 0.13, shotgun: 0.34, prism: 0.32, sniper: 0.4, rpg: 0.5 }[id], { rifle: 30, smg: 18, shotgun: 70, prism: 70, sniper: 90, rpg: 120 }[id]);
    Audio.shot(id, perfect);
  },
  // —— 火箭 ——
  fireRocket(origin, aim, muzzle, mul, perfect) {
    const d = this.w.d, v = aim.clone().multiplyScalar(d.speed);
    Proj.spawn({ kind: 'rocket', pos: origin.clone().addScaledVector(aim, 0.6), vel: v, owner: 'p:' + G.myId, dmg: d.dmg * mul, splash: d.splash * mul, radius: d.radius, local: true, perfect, vis: muzzle, guide: true, life: 5 });
    const ud = this.vm.rpg.userData; ud.warhead.visible = false; setTimeout(() => { ud.warhead.visible = true; }, d.interval * 900);
    // 后喷焰
    const back = this.muzzleWorld(new V3()).addScaledVector(aim, -1.2);
    for (let i = 0; i < 10; i++) FX.dust.emit(back, _v1.copy(aim).multiplyScalar(-rand(2, 5)).add(_v2.set(rand(-1, 1), rand(0, 1), rand(-1, 1))), new THREE.Color('#d8cfc8'), rand(0.6, 1.1), 0.25, 1.2, -0.3, 1.5);
    Net.send({ t: 'fx', w: 'rpg', o: [r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)], op: [r1(origin.x), r1(origin.y), r1(origin.z)], d: [Math.round(aim.x * 1e3) / 1e3, Math.round(aim.y * 1e3) / 1e3, Math.round(aim.z * 1e3) / 1e3] });
  },
  // —— 连锁闪电 ——
  fireChain(origin, aim, muzzle, mul, perfect) {
    const d = this.w.d, src = 'p:' + G.myId;
    const h = traceShot(origin, aim, d.range, src);
    let first = h.kind === 'enemy' ? h.target : null, part = h.part;
    if (!first) { // 10° 自动吸附
      let best = 0.985;
      for (const e of G.enemies.values()) { if (e.dead || e.spawnT > 0.5) continue; const c = e.center(), v = c.clone().sub(origin), L = v.length(); if (L > d.range) continue; const a = v.divideScalar(L).dot(aim); if (a > best && World.los(origin, c)) { best = a; first = e; part = 'body'; } }
    }
    const pts = [[r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)]];
    if (!first) { FX.bolt(muzzle, h.point, d.color); impactFX(h, d.color); pts.push([r1(h.point.x), r1(h.point.y), r1(h.point.z)]); Net.send({ t: 'fx', w: 'tesla', pts }); return; }
    const hitSet = new Set(); let cur = first, from = muzzle.clone(), k = 0, any = null;
    while (cur && k <= d.chains) {
      hitSet.add(cur);
      const c = cur.center(), amt = d.dmg * mul * Math.pow(d.chainMul, k) * (k === 0 && part === 'weak' ? d.head : 1);
      FX.bolt(from, c, perfect ? d.pcolor : d.color); FX.spark(c, from.clone().sub(c).normalize(), d.color, 4, 5);
      const kill = Enemies.damage(cur, amt, { part: 'body', src, rk: src + ':tesla', perfect, point: c, dir: c.clone().sub(from).normalize() });
      if (k === 0) { FX.number(c, Math.round(amt), perfect ? 'pf' : ''); G.stats.dmg += amt; }
      any = kill ? 'kill' : any || 'body';
      pts.push([r1(c.x), r1(c.y), r1(c.z)]);
      from = c; k++;
      let next = null, bd = d.chainR;
      for (const e of G.enemies.values()) { if (e.dead || hitSet.has(e) || e.spawnT > 0.5) continue; const dd = e.center().distanceTo(c); if (dd < bd && World.los(c, e.center())) { bd = dd; next = e; } }
      cur = next;
    }
    if (any) HUD.hitmarker(any);
    if (perfect) Style.add('perfect');
    Net.send({ t: 'fx', w: 'tesla', pts });
  },
  // —— 狙击穿透 ——
  firePierce(origin, dir, muzzle, mul, perfect) {
    const d = this.w.d, src = 'p:' + G.myId;
    const wh = World.raycast(origin, dir, d.range), maxT = wh ? wh.t : d.range;
    const hits = [];
    for (const e of G.enemies.values()) { if (e.dead) continue; const h = e.hitTest(origin, dir, maxT); if (h) hits.push({ e, h }); }
    if (G.mode === 'pvp') for (const r of G.remotes.values()) { if (!r.alive || r.downed) continue; const h = r.hitTest(origin, dir, maxT); if (h) hits.push({ r, h }); }
    hits.sort((a, b) => a.h.t - b.h.t);
    let end = origin.clone().addScaledVector(dir, maxT), n = 0, any = null;
    for (const hit of hits) {
      if (n > d.pierce) break;
      const pt = origin.clone().addScaledVector(dir, hit.h.t);
      const r = applyShotHit({ kind: hit.r ? 'player' : 'enemy', target: hit.e || hit.r, part: hit.h.part, normal: hit.h.normal, point: pt }, dir, d.dmg * mul * Math.pow(0.8, n), d.head * Player.mods.weakMul, perfect, src, null, 'sniper');
      if (r) any = r === 'kill' || any === 'kill' ? 'kill' : r;
      n++;
      if (hit.h.part === 'shield') { end = pt; break; }
    }
    if (n === hits.length && wh) { FX.spark(wh.point, wh.normal, d.color, 12, 9); FX.decal(wh.point, wh.normal); }
    FX.tracer(muzzle, end, perfect ? d.pcolor : d.color, 0.05, 0.25);
    for (let i = 0; i < 18; i++) FX.dust.emit(_v1.lerpVectors(muzzle, end, i / 18), _v2.set(rand(-.1, .1), rand(0, .2), rand(-.1, .1)), new THREE.Color('#efe8ff'), rand(0.5, 0.9), 0.06, 0.25, -0.1, 1);
    if (any) HUD.hitmarker(any);
    if (n >= 2) { Toast(`穿透 ×${n}`); Style.add('charged', 1 + n * 0.3); }
    Net.send({ t: 'fx', w: 'sniper', o: [r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)], ends: [[r1(end.x), r1(end.y), r1(end.z)]], pf: perfect ? 1 : 0 });
  },
  // —— 棱镜蓄能贯穿 ——
  fireCharged(k) {
    const P = Player, w = this.w;
    const origin = P.eyePos(new V3()), aim = P.aimDir(new V3()), muzzle = this.muzzleWorld(new V3());
    const dmg = (40 + 130 * k) * this.dmgMul(w.d, false);
    const wh = World.raycast(origin, aim, 220), maxT = wh ? wh.t : 220;
    const hits = [];
    for (const e of G.enemies.values()) { if (e.dead) continue; const h = e.hitTest(origin, aim, maxT); if (h) hits.push({ e, h }); }
    hits.sort((a, b) => a.h.t - b.h.t);
    let end = origin.clone().addScaledVector(aim, maxT), any = null, n = 0, blockedAt = false;
    for (const { e, h } of hits) {
      const pt = origin.clone().addScaledVector(aim, h.t);
      if (h.part === 'shield') { end = pt; blockedAt = true; FX.spark(pt, h.normal, '#9fdcff', 14, 8); Audio.hit('shield'); FX.number(pt, '格挡', 'sh'); break; }
      const amt = dmg * (h.part === 'weak' ? 1.5 * Player.mods.weakMul : 1);
      const kill = Enemies.damage(e, amt, { part: h.part, src: 'p:' + G.myId, rk: 'p:' + G.myId + ':prism', perfect: false, point: pt, dir: aim });
      FX.number(pt, Math.round(amt), h.part === 'weak' ? 'wk big' : 'big'); FX.spark(pt, h.normal, '#ffb0dc', 16, 10);
      any = kill || any === 'kill' ? 'kill' : h.part === 'weak' ? 'weak' : 'body'; n++;
    }
    if (G.mode === 'pvp') for (const r of G.remotes.values()) {
      if (!r.alive || r.downed) continue;
      const h = r.hitTest(origin, aim, maxT);
      if (h) { const amount = Math.round(dmg * 0.6 * (h.part === 'weak' ? 1.4 : 1)); Net.send({ t: 'pdmg', to: r.id, dmg: amount, fp: [r1(P.pos.x), r1(P.pos.y + 1.5), r1(P.pos.z)] }); FX.number(origin.clone().addScaledVector(aim, h.t), amount, 'big'); any = any || 'body'; }
    }
    if (wh && !blockedAt) { FX.spark(wh.point, wh.normal, '#ffb0dc', 20, 10); FX.decal(wh.point, wh.normal); }
    FX.beam(muzzle, end, '#ff9fd0', 0.16 * (0.5 + k), 0.45); FX.beam(muzzle, end, '#ffffff', 0.05, 0.3);
    FX.shake(0.25 + k * 0.2); FX.zoom(0.3 + k * 0.4); FX.aberr = 1.2;
    if (any) { HUD.hitmarker(any); Audio.hit('weak', 60); }
    if (n >= 2) { Toast(`贯穿 ×${n}`); Style.add('charged', 1 + n * 0.3); }
    this.recoil(4, 1.6, 0.09); P.fovKick += 4;
    this.muzzleFlash('#ff9fd0', 0.5, 120);
    this.addHeat(25 + 25 * k); w.last = G.time; w.cool = 0.4;
    Audio.altFire('prism');
    Net.send({ t: 'beamfx', a: [r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)], b: [r1(end.x), r1(end.y), r1(end.z)], k: r1(k) });
  },
  // —— 弧光震波 ——
  arcWave() {
    const P = Player, origin = P.eyePos(new V3()), aim = P.aimDir(new V3());
    this.altCD = 1.4; this.addHeat(40);
    const cosA = Math.cos(THREE.MathUtils.degToRad(38));
    let hit = 0;
    for (const e of G.enemies.values()) {
      if (e.dead) continue;
      const c = e.center(), v = c.clone().sub(origin), dist = v.length();
      if (dist > 8.5 || v.normalize().dot(aim) < cosA || !World.los(origin, c)) continue;
      if (e.type === 'bomber') { Enemies.bat(e, aim.clone()); hit++; continue; }
      Enemies.damage(e, 28 * this.dmgMul(this.w.d, false), { part: 'body', src: 'p:' + G.myId, rk: 'p:' + G.myId + ':shotgun', kb: aim.clone().multiplyScalar(e.type === 'shard' || e.type === 'skitter' ? 16 : 8), point: c, dir: aim });
      FX.spark(c, aim.clone().negate(), '#ffb36b', 10, 9); hit++;
    }
    const ids = [];
    for (const p of Proj.list) { if (p.dead || p.owner !== 'enemy') continue; const v = p.pos.clone().sub(origin); if (v.length() < 9 && v.normalize().dot(aim) > cosA - 0.1) { ids.push(p.id); Proj.remove(p, true); } }
    if (ids.length) { Net.send({ t: 'pclr', ids }); Toast(`粉碎光弹 ×${ids.length}`); }
    if (hit) HUD.hitmarker('body');
    const m = this.muzzleWorld(new V3());
    for (let i = 0; i < 60; i++) { const d = randCone(aim, 0.6, new V3()).multiplyScalar(rand(8, 22)); FX.glow.emit(m, d, new THREE.Color(Math.random() < 0.5 ? '#ffb36b' : '#ffe7a8'), rand(0.2, 0.4), rand(0.08, 0.16), 0.01, 0, 5); }
    FX.ring(origin.clone().addScaledVector(aim, 3), '#ffb36b', 4, 0.3, false);
    FX.shake(0.3); FX.zoom(0.35); P.fovKick += 5;
    this.recoil(5, 1.4, 0.06); this.muzzleFlash('#ffb36b', 0.6, 140);
    P.vel.addScaledVector(aim, -4);
    Audio.altFire('shotgun');
    Net.send({ t: 'arcfx', p: [r1(m.x), r1(m.y), r1(m.z)], d: [r1(aim.x), r1(aim.y), r1(aim.z)] });
  },
  // —— 电涌：身边 7 米 ——
  surge() {
    const P = Player, c = P.eyePos(new V3()).add(_v1.set(0, -0.6, 0)), R = 7;
    this.altCD = 3; this.addHeat(45);
    let hit = 0;
    for (const e of G.enemies.values()) {
      if (e.dead) continue;
      const ec = e.center(), dd = ec.distanceTo(c); if (dd > R + 0.5) continue;
      FX.bolt(c, ec, '#bff8ff');
      Enemies.damage(e, 45 * this.dmgMul(this.w.d, false), { part: 'body', src: 'p:' + G.myId, rk: 'p:' + G.myId + ':tesla', point: ec, stun: 0.8, kb: ec.clone().sub(c).setY(0.3).normalize().multiplyScalar(10) });
      hit++;
    }
    Proj.clearNear(c, R);
    FX.ring(c, '#8fd8ff', R, 0.4, true); FX.ring(c, '#ffffff', R * 0.6, 0.3, false); FX.burst(c, '#bff8ff', 80, 12, 0.2, 0.4); FX.light(c, '#8fd8ff', 150, 0.2);
    FX.shake(0.25); FX.zoom(0.3); if (hit) HUD.hitmarker('body');
    Audio.altFire('tesla');
    Net.send({ t: 'arcfx', p: [r1(c.x), r1(c.y), r1(c.z)], d: [0, 1, 0], s: 1 });
  },

  // 通用射击（命中扫描 / 棱镜实体弹）。local=true 时产生命中判定
  shoot(origin, dirs, muzzle, wid, perfect, mul, src, local) {
    const d = WEAPON_DEFS[wid];
    const col = perfect ? d.pcolor : d.color;
    if (d.kind === 'projectile') {
      const v = dirs[0].clone().multiplyScalar(d.speed);
      Proj.spawn({ kind: 'prism', pos: origin.clone().addScaledVector(dirs[0], 0.4), vel: v, owner: src, dmg: d.dmg * mul, perfect, head: d.head, color: col, local, vis: muzzle });
      if (local) Net.send({ t: 'fx', w: wid, o: [r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)], d: [Math.round(dirs[0].x * 1e3) / 1e3, Math.round(dirs[0].y * 1e3) / 1e3, Math.round(dirs[0].z * 1e3) / 1e3], pf: perfect ? 1 : 0, op: [r1(origin.x), r1(origin.y), r1(origin.z)] });
      return;
    }
    const ends = [];
    let hitAny = null;
    for (const dir of dirs) {
      const h = traceShot(origin, dir, d.range, src);
      ends.push(h.point);
      FX.tracer(muzzle, h.point, col, perfect ? 0.032 : 0.02, perfect ? 0.12 : 0.07);
      if (local) {
        const r = applyShotHit(h, dir, d.dmg * mul, d.head * Player.mods.weakMul, perfect, src, d.kb, wid);
        if (r && (!hitAny || r === 'kill' || (r === 'weak' && hitAny !== 'kill'))) hitAny = r;
      } else impactFX(h, col);
    }
    if (local && hitAny) HUD.hitmarker(hitAny);
    if (local) Net.send({ t: 'fx', w: wid, o: [r1(muzzle.x), r1(muzzle.y), r1(muzzle.z)], ends: ends.map(p => [r1(p.x), r1(p.y), r1(p.z)]), pf: perfect ? 1 : 0 });
  },

  updateVM(dt) {
    const P = Player, g = this.vm[this.id], ud = g.userData, w = this.w;
    this.swayX = damp(this.swayX, clamp(-Input.dx * 0.0006, -0.06, 0.06), 10, dt);
    this.swayY = damp(this.swayY, clamp(Input.dy * 0.0006, -0.06, 0.06), 10, dt);
    const sdt = Math.min(dt, 0.033);
    this.kickZv += (-this.kickZ * 220 - this.kickZv * 20) * sdt; this.kickZ += this.kickZv * sdt;
    this.kickRv += (-this.kickR * 200 - this.kickRv * 18) * sdt; this.kickR += this.kickRv * sdt;
    this.parryT = Math.max(0, this.parryT - dt);
    const hs = Math.hypot(P.vel.x, P.vel.z);
    const bobA = (P.onGround && !P.sliding ? clamp(hs / 8.6, 0, 1) : 0) * (1 - this.adsAmt * 0.85);
    const bx = Math.cos(P.bobT * 0.5) * 0.012 * bobA, by = Math.abs(Math.sin(P.bobT * 0.5)) * 0.014 * bobA;
    // 奔跑姿态：高速移动且未开火时枪口下压
    const sprinting = P.onGround && hs > 7.5 && G.time - w.last > 0.4 && !this.adsAmt && !this.charging;
    this.sprintA = damp(this.sprintA, sprinting ? 1 : 0, 8, dt);
    const breathe = Math.sin(G.time * 1.6) * 0.004 * (1 - this.adsAmt);
    const sw = this.swapT > 0 ? Math.sin(this.swapT / 0.2 * Math.PI) : 0;
    const ventA = w.vent ? Math.sin(Math.min(1, w.vent.t * 3) * Math.PI / 2) : (w.over > 0 ? 0.6 : 0);
    const parry = this.parryT > 0 ? Math.sin(this.parryT / 0.25 * Math.PI) : 0;
    const air = P.onGround ? 0 : clamp(P.vel.y * -0.004, -0.03, 0.03);
    const base = ud.ads ? _v1.copy(ud.base).lerp(ud.ads, this.adsAmt) : _v1.copy(ud.base);
    const chg = this.charging ? this.charge : 0, swayK = 1 - this.adsAmt * 0.7, sa = this.sprintA;
    this.root.position.set(base.x + (this.swayX + bx) * swayK - parry * 0.08 - chg * 0.03 + sa * 0.04 + (chg ? rand(-1, 1) * chg * 0.002 : 0),
      base.y + (this.swayY + by) * swayK + breathe - sw * 0.25 - ventA * 0.04 + air - sa * 0.05 - P.landDip * 0.12 - (P.downed ? 0.4 : 0), base.z + this.kickZ * 0.03 + chg * 0.04);
    this.root.rotation.set(this.kickR * 0.05 + sw * -0.6 + parry * 0.5 - sa * 0.35, this.swayX * 2 * swayK + parry * 0.6 + sa * 0.5, (P.sliding ? 0.25 : 0) + ventA * 0.7 + this.swayX * 3 * swayK + sa * 0.2);
    if (w.over > 0) { this.root.position.x += rand(-0.002, 0.002); this.root.position.y += rand(-0.002, 0.002); }
    if (ud.pump) { w.pumpT = Math.max(0, w.pumpT - dt); const k = w.pumpT > 0.2 ? Math.sin((0.55 - w.pumpT) / 0.35 * Math.PI) : 0; ud.pump.position.z = -0.33 + k * 0.09; }
    if (ud.prism) { ud.prism.rotation.y += dt * (2 + w.heat * 0.1 + chg * 30); ud.prism.scale.setScalar(1 + chg * 0.6); }
    if (ud.orb) { ud.orb.scale.setScalar(1 + Math.sin(G.time * 30) * 0.15 + (Input.mouseL && G.time - w.last < 0.15 ? 0.6 : 0)); if (Math.random() < 0.3) FX.glow.emit(this.muzzleWorld(_v1), _v2.set(rand(-.2, .2), rand(-.2, .2), rand(-.2, .2)), new THREE.Color('#bff8ff'), 0.12, 0.05, 0.01); }
    const hk = w.heat / 100, over = P.overT > 0 || Overdrive.active;
    for (const m of ud.heatMats) {
      if (over) m.emissive.setRGB(1, 0.75, 0.3);
      else m.emissive.set(w.d.color).lerp(_c1.setRGB(1, 0.25, 0.1), hk);
      m.emissiveIntensity = 2.2 + hk * 2 + chg * 4 + (over ? 1.5 + Math.sin(G.time * 12) : 0) + (w.over > 0 ? Math.sin(G.time * 30) * 1.5 : 0);
    }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = this.flash2.visible = false; }
    if ((w.vent || w.over > 0) && Math.random() < 0.5) { const m = this.muzzleWorld(_v1); FX.dust.emit(m, _v2.set(rand(-.3, .3), rand(0.6, 1.4), rand(-.3, .3)), new THREE.Color('#ffffff'), 0.7, 0.05, 0.25, -0.5, 1); }
    const sm = this.shield.material;
    sm.opacity = P.deflectT > 0 ? 0.8 : damp(sm.opacity, 0, 12, dt);
    this.shield.scale.setScalar(1 + (P.deflectT > 0 ? (1 - P.deflectT / P.mods.deflectWin) * 0.3 : 0));
    this.shield.rotation.z += dt * 3;
    this.root.visible = !(G.state !== 'playing' || !P.alive || (w.d.alt === 'scope' && this.adsAmt > 0.85));
  }
};
const _c1 = new THREE.Color();

// —— 命中检测 ——
function traceShot(o, d, maxT, src) {
  let best = { t: maxT, kind: null, normal: null };
  const w = World.raycast(o, d, maxT);
  if (w) best = { t: w.t, kind: 'world', normal: w.normal };
  for (const e of G.enemies.values()) {
    if (e.dead) continue;
    const h = e.hitTest(o, d, best.t);
    if (h && h.t < best.t) best = { t: h.t, kind: 'enemy', target: e, part: h.part, normal: h.normal };
  }
  if (G.mode === 'pvp') {
    for (const r of G.remotes.values()) {
      if (!r.alive || r.downed) continue;
      const h = r.hitTest(o, d, best.t);
      if (h && h.t < best.t) best = { t: h.t, kind: 'player', target: r, part: h.part, normal: h.normal };
    }
  }
  best.point = o.clone().addScaledVector(d, best.t);
  if (!best.normal) best.normal = d.clone().negate();
  return best;
}
function impactFX(h, col) {
  if (h.kind === 'world') { FX.spark(h.point, h.normal, col, 8, 8); FX.decal(h.point, h.normal); }
  else if (h.kind === 'enemy') FX.spark(h.point, h.normal, h.part === 'shield' ? '#9fdcff' : h.target.color, 6, 7);
  else if (h.kind === 'player') FX.spark(h.point, h.normal, '#ffffff', 6, 6);
}
// 返回 'body' | 'weak' | 'shield' | 'kill' | null
function applyShotHit(h, dir, dmg, headMul, perfect, src, kb, wid, tag = wid) {
  const d = WEAPON_DEFS[wid] || WEAPON_DEFS.prism;
  const col = perfect ? '#ffd27a' : d.color;
  const mine = src === 'p:' + G.myId;
  if (h.kind === 'world') { impactFX(h, col); return null; }
  if (h.kind === 'enemy') {
    const e = h.target;
    if (h.part === 'shield') { impactFX(h, col); if (mine) Audio.hit('shield'); FX.number(h.point, '格挡', 'sh'); e.flash(0.3); return 'shield'; }
    const amount = dmg * (h.part === 'weak' ? headMul : 1);
    impactFX(h, col);
    if (h.part === 'weak') FX.burst(h.point, '#ffd27a', 8, 5, 0.1, 0.25);
    const kill = Enemies.damage(e, amount, { part: h.part, src, rk: src + ':' + tag, perfect, kb: kb ? dir.clone().multiplyScalar(kb) : null, point: h.point, defl: h.defl, dir });
    if (h.defl) { FX.number(h.point, '护盾破碎', 'rs'); FX.ring(h.point, '#7fdcff', 2.5, 0.4, false); }
    FX.number(h.point, Math.round(amount), (h.part === 'weak' ? 'wk ' : '') + (perfect ? 'pf' : ''));
    if (mine) { Audio.hit(h.part === 'weak' ? 'weak' : 'body', amount); if (perfect) Style.add('perfect'); if (h.part === 'weak') Style.add('weak'); }
    G.stats.dmg += amount;
    return kill ? 'kill' : h.part === 'weak' ? 'weak' : 'body';
  }
  if (h.kind === 'player') {
    const r = h.target;
    const amount = Math.round(d.pvp * (perfect ? 1.35 : 1) * (h.part === 'weak' ? (wid === 'prism' || wid === 'sniper' ? 2.2 : 1.6) : 1) * Player.mods.dmgMul);
    impactFX(h, col);
    Net.send({ t: 'pdmg', to: r.id, dmg: amount, fp: [r1(Player.pos.x), r1(Player.pos.y + 1.5), r1(Player.pos.z)] });
    FX.number(h.point, amount, h.part === 'weak' ? 'wk' : '');
    Audio.hit(h.part === 'weak' ? 'weak' : 'body', amount);
    r.flashT = 0.1;
    return (r.hpEst !== undefined && r.hpEst - amount <= 0) ? 'kill' : h.part === 'weak' ? 'weak' : 'body';
  }
  return null;
}
