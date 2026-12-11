// ================= 游戏流程 =================
const Game = {
  lock() {
    if (G.state !== 'playing' || Perks.open) return;
    $('resumeHint').classList.add('hidden');
    if (G.touch) { G.locked = true; G.paused = false; $('pause').classList.add('hidden'); Touch.fullscreen(); return; }
    const r = G.renderer.domElement.requestPointerLock();
    if (r && r.catch) r.catch(() => $('resumeHint').classList.remove('hidden'));
  },
  showPause() {
    $('pause').classList.remove('hidden');
    $('pauseInfo').textContent = G.online ? `联机中 · 房间 ${Net.code} · 游戏不会暂停` : `单人游戏已暂停 · ${DIFFS[G.diff].n}难度`;
    $("pSens").value = settings.sens; $("pVol").value = settings.vol; $("pGfx").value = GFX.cur.preset === "custom" ? "high" : GFX.cur.preset;
    if (!G.online) G.paused = true;
  },
  pauseTouch() {
    if (G.state !== 'playing') return;
    G.locked = false; Touch.releaseAll(); this.showPause();
  },
  reset() {
    Enemies.clearAll(); Proj.clearAll(); Pickups.clearAll(); Mutator.clearAll(); SlowField.clearAll(); Overdrive.reset();
    Waves.queue = []; Waves.usedMut = []; Waves.seenJug = false; Style.reset();
    World.loadMap(G.map);
    G.core.hp = G.core.max; G.core.alive = true; G.wave = 0; G.waveState = 'inter'; G.waveTimer = 7; G.combo = 0; G.score = 0; G.won = false;
    G.stats = { kills: 0, shots: 0, perfects: 0, resos: 0, deflects: 0, dmg: 0, deaths: 0 };
    PvP.scores = new Map();
    Player.resetMods(); Player.lives = DIFFS[G.diff].lives; Player.energy = 30; Player.overT = 0; Player.multi = 0;
    Grenade.clearAll();
    Weapons.setLoadout(Menu.loadout());
    Player.spawn(this.spawnPoint());
    $('bossBox').classList.add('hidden');
  },
  spawnPoint() {
    if (G.mode === 'pvp') return pick(World.pvpSpawns);
    const idx = Math.max(0, Net.roster.findIndex(r => r.id === G.myId));
    return World.playerSpawns[idx % World.playerSpawns.length];
  },
  startSolo() { Net.leave(); G.online = false; G.isHost = true; G.myId = 'host'; G.mode = 'coop'; this.begin(); },
  hostStart() { Net.send(this.startMsg(false)); this.begin(); },
  startMsg(late) { return { t: "start", mode: G.mode, wave: G.wave, ws: G.waveState, wt: G.waveTimer, late, mu: Mutator.cur, diff: G.diff, map: G.map, en: G.endless ? 1 : 0, core: Math.round(G.core.hp) }; },
  startMatch(m) {
    G.mode = m.mode; G.diff = m.diff ?? 1; G.map = m.map || "atrium"; G.endless = !!m.en; this.begin();
    if (m.late) { G.wave = m.wave; G.waveState = m.ws; G.waveTimer = m.wt; Mutator.set(m.mu); if (m.core) G.core.hp = m.core; if (m.ws === "active") Audio.setSection("combat"); }
  },
  begin() {
    Audio.init();
    this.reset();
    G.state = 'playing'; G.paused = false;
    $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); $('over').classList.add('hidden');
    this.lock();
    if (!G.touch && !document.pointerLockElement) $('resumeHint').classList.remove('hidden');
    Audio.setSection(G.mode === 'pvp' ? 'combat' : 'calm'); Audio.musicIntensity = G.mode === 'pvp' ? 0.6 : 0.2;
    HUD.cine(2.2);
    const mp = mapById(G.map);
    if (G.mode === "coop") HUD.banner(G.endless ? "无尽守望" : "协同守望", `${mp.name} · ${G.endless ? "坚持得越久越好" : `击退 ${WAVES.length} 波攻势`} · ${DIFFS[G.diff].n}`, `${G.endless ? "ENDLESS" : "OPERATION"} · ${mp.en}`);
    else HUD.banner('对决', `率先拿下 ${G.pvpTarget} 杀`, 'FREE FOR ALL');
    Hints.show('move');
  },
  updateHost(dt) {
    if (G.mode !== 'coop') return;
    Pickups.hostUpdate(dt); Mutator.hostUpdate(dt);
    if (G.waveState === 'inter') {
      // 单人可跳过休整
      if (!G.online && G.wave > 0 && !Perks.open && Input.pressed.Enter) G.waveTimer = Math.min(G.waveTimer, 0.01);
      G.waveTimer -= dt;
      if (G.waveTimer <= 0) {
        G.wave++; Waves.start(G.wave); G.lastKillT = G.time;
        const m = { t: 'wave', st: 'active', n: G.wave, mu: Waves.pickMutator(G.wave) }; Net.send(m); this.onWave(m);
      }
    } else if (G.waveState === 'active') {
      Waves.update(dt);
      // 残敌追猎：只剩少量敌人且久无击杀时，它们会主动逼近，避免躲在够不着的地方拖延
      if (!Waves.queue.length && Waves.remaining() <= 2 && G.time - (G.lastKillT || 0) > 15) for (const e of G.enemies.values()) if (!e.dead && !e.hunt) { e.hunt = true; e.moveT = 0; }
      if (Waves.remaining() === 0) {
        if (Waves.isFinal(G.wave)) { Score.add(5000); G.won = true; this.endMatch(true, `${WAVES.length} 波攻势全部击退，核心安然无恙`); return; }
        const m = { t: 'wave', st: 'inter', n: G.wave, time: 15 }; Net.send(m); this.onWave(m);
      }
      if (G.online) {
        const localOut = Player.downed || !Player.alive;
        if (localOut && [...G.remotes.values()].every(r => r.downed || !r.alive)) this.endMatch(false, '全员倒地');
      }
    }
  },
  onWave(m) {
    G.wave = m.n;
    if (m.st === 'active') {
      G.waveState = 'active';
      Mutator.set(m.mu);
      const mu = m.mu ? MUTATORS.find(x => x.id === m.mu) : null;
      HUD.banner(`第 ${m.n} 波`, mu ? `变异 · ${mu.name} — ${mu.desc}` : (G.endless ? (m.n % 10 === 0 ? "棱镜巨像降临 · 击碎晶核" : `敌人强度 ×${Waves.endlessHp().toFixed(2)} · 伤害 ×${Waves.dmgScale().toFixed(2)}`) : (WAVE_TIPS[m.n] || "守住核心")), Waves.isFinal(m.n) ? "FINAL WAVE" : G.endless && m.n % 10 === 0 ? "BOSS WAVE" : `WAVE ${String(m.n).padStart(2, "0")}`);
      HUD.cine(2.4); Audio.waveHorn(); Audio.musicIntensity = 0.6;
      if (!Waves.isFinal(m.n) && !(G.endless && m.n % 10 === 0)) Audio.setSection("combat");
      if (m.n === 1) Hints.show("cadence");
      if (m.n === 2) Hints.show("reso");
      if (m.n === 3) Hints.show("grenade");
      if (m.n === 4) Hints.show("swap");
    } else {
      G.waveState = 'inter'; G.waveTimer = m.time;
      Mutator.set(null);
      if (m.n > 0) {
        Score.add(400 * m.n * (G.core.hp / G.core.max));
        HUD.banner('波次清除', `核心完整度奖励 +${Math.round(400 * m.n * (G.core.hp / G.core.max) * DIFFS[G.diff].score)} · 回响芯片已解锁`, `WAVE ${String(m.n).padStart(2, '0')} CLEAR`);
        Audio.waveClear(); Audio.musicIntensity = 0.25; Audio.setSection('calm');
        if (!Player.alive || Player.downed) Player.spawn(this.spawnPoint()); else Player.hp = Player.maxHp;
        Grenade.charges = Grenade.max;
        if (G.endless && G.isHost) G.core.hp = Math.min(G.core.max, G.core.hp + G.core.max * 0.15);
        Perks.offer(m.time - 1.5);
        if (!G.online) Hints.show('skip');
      }
    }
  },
  damageCore(a) {
    if (!G.core.alive || G.state !== 'playing') return;
    G.core.hp = Math.max(0, G.core.hp - a * DIFFS[G.diff].dmg);
    if (G.time - (this.lastCoreSfx || 0) > 0.4) { this.lastCoreSfx = G.time; Audio.coreHit(); }
    if (G.core.hp <= 0) { G.core.alive = false; FX.shatter(G.core.pos, ['#d9fbff', '#49dcf2', '#ffffff'], 60, 12, 2); this.endMatch(false, '共鸣核心被摧毁'); }
  },
  endMatch(win, reason) { const m = { t: 'over', win, reason }; Net.send(m); this.showOver(m); },
  lose(reason) { if (G.isHost) this.endMatch(false, reason); },
  showOver(m) {
    if (G.state === 'over') return;
    G.state = 'over'; G.won = !!m.win;
    if (document.pointerLockElement) document.exitPointerLock();
    ['pause', 'perks', 'resumeHint'].forEach(id => $(id).classList.add('hidden')); Perks.open = false;
    Overdrive.reset();
    const s = G.stats, acc = s.shots ? Math.round(s.perfects / s.shots * 100) : 0;
    const rating = s.kills * 12 + acc * 3 + s.resos * 18 + s.deflects * 14 + Style.peak * 70 + (m.win ? 350 : 0) + G.wave * 45 - s.deaths * 40;
    const gi = rating >= 1300 ? 5 : rating >= 1000 ? 4 : rating >= 720 ? 3 : rating >= 450 ? 2 : rating >= 220 ? 1 : 0;
    const g = ['D', 'C', 'B', 'A', 'S', 'SS'][gi];
    $('overGrade').textContent = g; $('overGrade').style.color = RANKS[gi].c;
    $('overT').textContent = m.win ? (G.mode === 'pvp' ? '对决结束' : '胜利') : '失败';
    const newBest = Score.save(g);
    $("overS").textContent = (m.reason || "") + (G.mode === "coop" ? ` · ${mapById(G.map).name} · ${G.endless ? "无尽" : "战役"} · ${DIFFS[G.diff].n}难度` : "");
    const box = (v, l) => `<div class="sbox"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    let html = (G.mode === 'coop' ? box((G.score || 0).toLocaleString() + (newBest ? ' <small style="font-size:11px;color:var(--gold)">新纪录</small>' : ''), '得分') : box(s.kills, '击杀'))
      + box(acc + '%', '完美射击率') + box(s.resos, '共鸣') + box(s.deflects, '偏转 / 格挡') + box(RANKS[Style.peak].n, '最高节律评级') + box(Math.round(s.dmg), '造成伤害');
    $('overStats').innerHTML = html;
    let extra = '';
    if (G.mode === 'pvp') {
      const ids = [G.myId, ...G.remotes.keys()].sort((a, b) => PvP.get(b)[0] - PvP.get(a)[0]);
      extra = '排名：' + ids.map((id, i) => `${i + 1}. ${esc(PvP.name(id))}（${PvP.get(id)[0]} 杀）`).join('　');
    } else extra = `抵达第 ${G.wave} 波 · 击碎 ${s.kills} · 芯片：${Player.perks.map(id => (PERKS.find(p => p.id === id) || {}).name).filter(Boolean).join('、') || '无'}`;
    $('overPerks').innerHTML = extra;
    $('bOverAgain').classList.toggle('hidden', G.online);
    $('over').classList.remove('hidden');
    Audio.musicIntensity = 0; Audio.setSection('menu'); Audio.stinger(!!m.win);
    Menu.showBest();
  },
  quitToMenu(msg) {
    if (G.state === "playing" && G.endless && G.mode === "coop" && !G.online && G.wave > 1) Score.save("—");
    Net.leave();
    G.state = 'menu'; G.paused = false;
    if (document.pointerLockElement) document.exitPointerLock();
    Enemies.clearAll(); Proj.clearAll(); Pickups.clearAll(); Mutator.clearAll(); SlowField.clearAll(); Overdrive.reset(); Grenade.clearAll();
    ['hud', 'pause', 'over', 'perks', 'resumeHint', 'score'].forEach(id => $(id).classList.add('hidden'));
    Perks.open = false;
    $('menu').classList.remove('hidden'); Menu.show('tabPlay'); Menu.msg(msg || ''); Menu.showBest();
    Audio.musicIntensity = 0; Audio.setSection('menu');
  }
};

// ================= 启动 =================
function boot() {
  GFX.init();
  G.map = settings.map || "atrium";
  World.initRenderer();
  World.build();
  FX.init();
  Ambient.init();
  GFX.apply(false);
  Proj.init();
  Weapons.init();
  Input.init();
  Touch.init();
  HUD.init();
  Hints.load();
  Player.resetMods();
  Menu.init();
  window.__dbg = { G, THREE, World, Player, Weapons, Enemies, Waves, Game, FX, Net, Proj, Audio, HUD, Perks, Input, PvP, Pickups, Style, Mutator, Ambient, Overdrive, Grenade, SlowField, Hints, Score, Explosion, GFX, CHARACTERS, MAPS, WEAPON_DEFS, Menu };
  const canvas = G.renderer.domElement;
  document.addEventListener('pointerlockchange', () => {
    G.locked = document.pointerLockElement === canvas;
    if (G.locked) { $('pause').classList.add('hidden'); $('resumeHint').classList.add('hidden'); G.paused = false; }
    else if (G.state === 'playing' && !Perks.open) Game.showPause();
  });
  canvas.addEventListener('click', () => { if (G.state === 'playing' && !G.locked && !G.touch) Game.lock(); });
  addEventListener('pointerdown', () => Audio.init());
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
  G.state = 'menu';
  let last = performance.now();
  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (!GFX.gate(nowMs)) return;
    const rdt = clamp((nowMs - last) / 1000, 0, 0.05); last = nowMs;
    GFX.tick(rdt);
    step(rdt, nowMs);
  }
  window.__dbg.step = (n = 1, dt = 1 / 60, render = true) => { let t = performance.now(); for (let i = 0; i < n; i++) { t += dt * 1000; step(dt, t, render && i === n - 1); } };
  function step(rdt, nowMs, render = true) {
    let dt = rdt;
    if (G.hitstop > 0) { G.hitstop -= rdt; dt *= 0.1; }
    else if (G.slowmo > 0) { G.slowmo -= rdt; dt *= 0.28; }
    if (G.paused) dt = 0;
    G.time += dt;
    Touch.update(rdt);
    if (G.state === 'playing') {
      if (!G.paused) {
        Player.update(dt);
        Weapons.update(dt);
        Grenade.update(dt);
        Overdrive.update(dt);
        SlowField.update(dt);
        Proj.update(dt);
        Enemies.update(dt);
        Pickups.update(dt);
        Mutator.update(dt);
        Style.update(dt);
        if (G.isHost) Game.updateHost(dt);
        if (!G.isHost && G.waveState === 'inter') G.waveTimer -= dt;
      }
      Perks.update(rdt);
      Hints.update(rdt);
      Net.update(rdt);
      HUD.update(rdt);
      Audio.muffle(G.paused || Perks.open || Player.downed ? 1 : Overdrive.active ? 0.5 : 0);
    } else {
      const t = nowMs / 1000 * 0.05;
      G.camera.position.set(Math.cos(t) * 62, 22 + Math.sin(t * 2) * 3, Math.sin(t) * 62);
      G.camera.lookAt(0, 3, 0);
      if (G.camera.fov !== 60) { G.camera.fov = 60; G.camera.updateProjectionMatrix(); }
      Weapons.root.visible = false;
      Net.update(rdt);
      Enemies.update(rdt);
      Audio.muffle(0);
    }
    World.update(rdt, nowMs / 1000);
    Ambient.update(rdt, nowMs / 1000);
    FX.update(dt, nowMs / 1000);
    G.camera.updateMatrixWorld();
    Audio.listener(G.camera);
    Audio.updateMusic(rdt);
    if (render) G.composer.render();
    Input.endFrame();
  }
  requestAnimationFrame(frame);
}
try { boot(); } catch (e) { console.error(e); $('loadMsg').textContent = '启动失败：' + e.message; $('loading').classList.remove('hidden'); }
