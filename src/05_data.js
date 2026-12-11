// ================= 角色 =================
// 每名角色：基础属性 + 一个明确的被动 + 默认配装。被动直接改写 Player.mods / 属性。
const CHARACTERS = [
  { id: 'lyra', name: '织律', en: 'LYRA', role: '节律射手', color: '#ffd27a', hp: 100, speed: 1,
    passive: '节律共振', pdesc: '完美射击伤害 +25%，节律间隔 -10%。每次完美射击额外为回响超载充能。',
    loadout: ['rifle', 'prism', 'tesla'], apply: m => { m.perfectMul += 0.4; m.cadenceMul *= 0.9; m.perfectCharge = 1.5; } },
  { id: 'bastion', name: '铁卫', en: 'BASTION', role: '重装守卫', color: '#7ff3ff', hp: 150, speed: 0.92,
    passive: '晶甲壁垒', pdesc: '生命 150，受到伤害 -15%。重武器（陨星 / 弧链）伤害 +20%。',
    loadout: ['shotgun', 'prism', 'rpg'], apply: m => { m.dmgTaken *= 0.85; m.heavyMul *= 1.2; } },
  { id: 'vex', name: '疾影', en: 'VEX', role: '突袭游击', color: '#b7f08a', hp: 85, speed: 1.12,
    passive: '疾风连射', pdesc: '移速 +12%，冲刺 3 段。冲刺后 1.5 秒内射速 +35%。',
    loadout: ['smg', 'sniper', 'tesla'], apply: m => { m.dashMax = 3; m.dashFire = 1.35; } },
  { id: 'ember', name: '炎核', en: 'EMBER', role: '爆破专家', color: '#ff9f6e', hp: 105, speed: 1,
    passive: '烈性装药', pdesc: '所有爆炸伤害 +35%、范围 +20%。棱镜雷 +1 枚。火箭跳不再损失生命。',
    loadout: ['shotgun', 'prism', 'rpg'], apply: m => { m.explMul *= 1.35; m.explR *= 1.2; m.grenMax += 1; } },
  { id: 'mira', name: '镜心', en: 'MIRA', role: '偏转支援', color: '#c9a6ff', hp: 100, speed: 1,
    passive: '镜面守护', pdesc: '偏转窗口 +0.12 秒，每次偏转回复 10 生命。回响超载充能 +25%。联机时为身边队友持续回血。',
    loadout: ['rifle', 'sniper', 'tesla'], apply: m => { m.deflectWin += 0.12; m.deflectHeal = 10; m.chargeMul *= 1.25; m.aura = 3; } },
];
const charById = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];

// ================= 地图 =================
const MAPS = [
  { id: 'atrium', name: '黄昏浮庭', en: 'SUNSET ATRIUM', color: '#ffb36b',
    desc: '暖阳下的白石庭院。开阔广场、四角高台与拱桥，跳板可以快速侧袭两翼浮岛。', feature: ['跳板侧袭', '高台制高点', '拱桥通道'] },
  { id: 'frost', name: '霜晶浮峡', en: 'FROST RIFT', color: '#9fd8ff',
    desc: '极光下的冰川浮岛。环形裂谷把中央冰原与外环隔开，只有四座冰桥相连——敌人会挤上桥头，把它们炸进裂谷即可直接击杀。冰面湿滑，滑铲更快更远。', feature: ['环形裂谷', '冰桥咽喉', '冰面滑铲'] },
  { id: 'forge', name: '熔铸神殿', en: 'EMBER FORGE', color: '#ff7a4c',
    desc: '悬浮于熔岩云海之上的古神殿。熔岩喷口周期性爆发（敌我皆伤，也能把你弹上高处），环形柱廊提供大量掩体。', feature: ['熔岩喷口', '柱廊掩体', '熔岩池'] },
];
const mapById = id => MAPS.find(m => m.id === id) || MAPS[0];

// ================= 画质 =================
const GFX_PRESETS = {
  low:   { res: 0.75, dpr: 1,   shadow: 0, aa: 0, bloom: 0, post: 0, particles: 0.45, foliage: 0, view: 0.7,  fps: 60, adaptive: 1 },
  mid:   { res: 1,    dpr: 1,   shadow: 1, aa: 2, bloom: 1, post: 1, particles: 0.8,  foliage: 1, view: 0.85, fps: 60, adaptive: 1 },
  high:  { res: 1,    dpr: 1.5, shadow: 2, aa: 4, bloom: 1, post: 1, particles: 1,    foliage: 1, view: 1,    fps: 0,  adaptive: 1 },
  ultra: { res: 1,    dpr: 2,   shadow: 3, aa: 4, bloom: 1, post: 1, particles: 1,    foliage: 2, view: 1.25, fps: 0,  adaptive: 0 },
};
const GFX = {
  cur: null, dyn: 1, acc: 0, frames: 0, fps: 60, low: 0, high: 0, lastRender: 0,
  init() {
    const base = G.touch ? 'mid' : 'high';
    if (!settings.gfx || typeof settings.gfx !== 'object') settings.gfx = Object.assign({ preset: base, showFps: 0 }, GFX_PRESETS[base]);
    this.cur = settings.gfx;
  },
  setPreset(p) { Object.assign(this.cur, GFX_PRESETS[p], { preset: p }); this.dyn = 1; saveSettings(); this.apply(true); },
  set(k, v) { this.cur[k] = v; if (k !== 'showFps') this.cur.preset = 'custom'; if (k === 'res' || k === 'adaptive') this.dyn = 1; saveSettings(); this.apply(k === 'aa'); },
  pixelRatio() { return Math.min(devicePixelRatio || 1, this.cur.dpr) * this.cur.res * this.dyn; },
  apply(rebuildPost) {
    const g = this.cur, r = G.renderer; if (!r) return;
    r.setPixelRatio(this.pixelRatio());
    const softBefore = r.shadowMap.type === THREE.PCFSoftShadowMap, enBefore = r.shadowMap.enabled;
    r.shadowMap.enabled = g.shadow > 0;
    r.shadowMap.type = g.shadow >= 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (World.sun) {
      const s = [512, 1024, 2048, 4096][g.shadow];
      World.sun.castShadow = g.shadow > 0;
      if (World.sun.shadow.mapSize.x !== s) { World.sun.shadow.mapSize.set(s, s); if (World.sun.shadow.map) { World.sun.shadow.map.dispose(); World.sun.shadow.map = null; } }
    }
    if (rebuildPost && FX.final) FX.setupPost();
    else if (G.composer) { G.composer.setPixelRatio(r.getPixelRatio()); G.composer.setSize(innerWidth, innerHeight); }
    if (FX.bloom) FX.bloom.enabled = !!g.bloom;
    if (FX.final) FX.final.uniforms.uPost.value = g.post;
    if (G.scene && (softBefore !== (g.shadow >= 2) || enBefore !== (g.shadow > 0))) G.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); });
    $('fps').classList.toggle('hidden', !g.showFps);
  },
  // 返回 false 表示本帧应跳过（帧率上限）
  gate(nowMs) {
    const cap = this.cur.fps;
    if (cap && nowMs - this.lastRender < 1000 / cap - 1.5) return false;
    this.lastRender = nowMs; return true;
  },
  // 统计帧率；开启自适应时自动调整渲染分辨率
  tick(dt) {
    this.acc += dt; this.frames++;
    if (this.acc < 1) return;
    this.fps = this.frames / this.acc; this.acc = 0; this.frames = 0;
    if (this.cur.showFps) $('fps').textContent = `${Math.round(this.fps)} FPS · ${Math.round(this.pixelRatio() * 100)}%`;
    if (!this.cur.adaptive || G.state !== 'playing') return;
    const target = this.cur.fps || 60;
    if (this.fps < target * 0.82) { this.high = 0; if (++this.low >= 2 && this.dyn > 0.55) { this.dyn = Math.max(0.55, this.dyn - 0.1); this.low = 0; this.apply(); } }
    else if (this.fps > target * 0.97) { this.low = 0; if (++this.high >= 4 && this.dyn < 1) { this.dyn = Math.min(1, this.dyn + 0.05); this.high = 0; this.apply(); } }
    else { this.low = this.high = 0; }
  }
};
