// ================= 输入 =================
const Input = {
  keys: {}, pressed: {}, mouseL: false, mouseLPressed: false, mouseR: false, mouseRPressed: false, mouseRReleased: false, dx: 0, dy: 0, wheel: 0,
  // 副射击来源：rmb 右键 / mb4 鼠标侧键 / v 键盘 V。非右键方案下，右键改为偏转。
  altDown(on) {
    if (on && !this.mouseR) { this.mouseR = true; this.mouseRPressed = true; }
    else if (!on && this.mouseR) { this.mouseR = false; this.mouseRReleased = true; }
  },
  init() {
    const inGame = () => G.state === 'playing';
    addEventListener('keydown', e => {
      if (G.state !== 'playing') return;
      if (['Tab', 'Space', 'KeyQ', 'KeyF', 'KeyR', 'KeyE', 'KeyC', 'KeyG', 'KeyV', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'Backspace', 'ControlLeft', 'BrowserBack', 'BrowserForward'].includes(e.code)) e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && ['KeyW', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'KeyG'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed[e.code] = true;
      this.keys[e.code] = true;
      if (e.code === 'KeyV' && settings.altKey === 'v') this.altDown(true);
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; if (e.code === 'KeyV' && settings.altKey === 'v') this.altDown(false); });
    // 游戏中拦截所有非左键的默认行为（右键菜单、鼠标手势、侧键后退/前进、中键自动滚动）
    const block = e => { if (inGame() || G.locked) { e.preventDefault(); e.stopPropagation(); } };
    addEventListener('mousedown', e => {
      if (e.button !== 0) block(e);
      if (!G.locked) return;
      if (e.button === 0) { this.mouseL = true; this.mouseLPressed = true; }
      if (e.button === 2) { if (settings.altKey === 'rmb') this.altDown(true); else this.pressed.KeyF = true; }
      if (e.button === 3 || e.button === 4) { if (settings.altKey === 'mb4') this.altDown(true); else this.pressed.KeyF = true; }
      if (e.button === 1) this.pressed.KeyG = true;
    }, true);
    addEventListener('mouseup', e => {
      if (e.button !== 0) block(e);
      if (e.button === 0) this.mouseL = false;
      if (e.button === 2 && settings.altKey === 'rmb') this.altDown(false);
      if ((e.button === 3 || e.button === 4) && settings.altKey === 'mb4') this.altDown(false);
    }, true);
    addEventListener('auxclick', block, true);
    addEventListener('pointerdown', e => { if (e.button !== 0 && e.pointerType === 'mouse') block(e); }, true);
    addEventListener('pointerup', e => { if (e.button !== 0 && e.pointerType === 'mouse') block(e); }, true);
    addEventListener('mousemove', e => { if (G.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    addEventListener('wheel', e => { if (G.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true);
    addEventListener('dragstart', e => e.preventDefault());
    addEventListener('selectstart', e => { if (G.state === 'playing') e.preventDefault(); });
    addEventListener('blur', () => { this.keys = {}; this.mouseL = false; this.altDown(false); });
    // 浏览器后退（鼠标侧键 / 手势 / 返回键）：用历史记录陷阱拦截，改为暂停
    try { history.replaceState({ echo: 0 }, ''); history.pushState({ echo: 1 }, ''); } catch (e) {}
    addEventListener('popstate', () => {
      try { history.pushState({ echo: 1 }, ''); } catch (e) {}
      if (G.state === 'playing' && !G.paused) { if (G.touch) Game.pauseTouch(); else { if (document.pointerLockElement) document.exitPointerLock(); Game.showPause(); } }
    });
    addEventListener('beforeunload', e => { if (G.state === 'playing') { e.preventDefault(); e.returnValue = ''; } });
  },
  endFrame() { this.pressed = {}; this.mouseLPressed = false; this.mouseRPressed = false; this.mouseRReleased = false; this.dx = this.dy = 0; this.wheel = 0; }
};

// ================= 玩家 =================
const PLAYER_R = 0.38;
const Player = {
  pos: new V3(0, 0.6, 8), vel: new V3(), yaw: 0, pitch: 0,
  onGround: false, coyote: 0, jumps: 1, height: 1.8,
  hp: 100, maxHp: 100, alive: true, downed: false, downT: 0, lastDmg: -99, lives: 2, respawnT: 0, invuln: 0,
  dashMax: 2, dash: 2, dashRe: 0, dashT: 0, sliding: false, slideT: 0, crouch: false, eyeCur: 1.62,
  energy: 100, deflectT: 0, deflectCD: 0, deflectAt: -9,
  recoilP: 0, recoilY: 0, fovKick: 0, bobT: 0, stepT: 0, landDip: 0, padT: 0, airT: 0, hurtRoll: 0, tinnitus: 0,
  safePos: new V3(0, 0.6, 8), safeT: 0, reviveT: 0, reviveTarget: null, strafeTilt: 0, overT: 0, frenzyT: 0, mantleCD: 0, lastKillT: -9, multi: 0, auraT: 0,
  char: null, mods: null, surface: 'stone',
  resetMods() {
    this.mods = {
      perfectMul: 1.6, cadenceMul: 1, perfectCharge: 0,
      dmgMul: 1, fireRate: 1, heatMul: 1, heavyHeat: 1, weakMul: 1, heavyMul: 1, explMul: 1, explR: 1,
      deflectWin: 0.22, deflectMul: 3, deflectCharge: 0, deflectHeal: 0,
      dashMax: 2, dashCool: 0, dashFire: 1, speed: 1, dmgTaken: 1,
      resoRange: 6, resoChain: 1, resoWin: 1.5, burst: false, aftershock: 0, chainExtra: 0,
      regen: 8, chargeMul: 1, odDur: 6, markMul: 1, grenMax: 2, grenCd: 1, swapFast: false, vamp: 0, frenzy: false, aura: 0, hpBonus: 0,
    };
    this.char = charById(settings.char);
    this.char.apply(this.mods);
    this.mods.speed *= this.char.speed;
    this.maxHp = this.char.hp;
    this.dashMax = this.mods.dashMax; this.perks = [];
  },
  spawn(p) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.safePos.copy(p);
    this.yaw = Math.atan2(p.x, p.z); this.pitch = 0;
    this.hp = this.maxHp; this.alive = true; this.downed = false; this.dash = this.dashMax; this.invuln = 1.5;
    this.sliding = false; this.crouch = false;
  },
  eyePos(out) { return out.set(this.pos.x, this.pos.y + this.eyeCur, this.pos.z); },
  aimDir(out) {
    const p = this.pitch + this.recoilP, y = this.yaw + this.recoilY;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  },
  canAct() { return this.alive && !this.downed; },
  heal(v) { if (!this.canAct()) return; this.hp = Math.min(this.maxHp, this.hp + v); },
  gainEnergy(v, raw) { if (Overdrive.active) return; const before = this.energy; this.energy = Math.min(100, this.energy + v * (raw ? 1 : this.mods.chargeMul * Style.chargeMul * (Mutator.is('tide') ? 2 : 1))); if (before < 100 && this.energy >= 100) { Audio.styleUp(4); Toast('回响超载就绪 · Q'); Hints.show('od'); } },
  // 爆炸冲击：火箭跳等
  knock(from, power, radius) {
    const c = _v1.set(this.pos.x, this.pos.y + 0.9, this.pos.z), d = c.distanceTo(from);
    if (d > radius) return;
    const k = 1 - d / radius, dir = _v2.subVectors(c, from); if (dir.lengthSq() < 0.01) dir.set(0, 1, 0); dir.normalize();
    this.vel.addScaledVector(dir, power * k); this.vel.y = Math.max(this.vel.y, dir.y * power * k * 0.9 + 4 * k);
    this.onGround = false; this.padT = 0.9; this.jumps = 1;
  },
  tryMantle() {
    if (this.mantleCD > 0 || this.vel.y > 3 || !(Input.keys.KeyW || Input.az > 0.3)) return false;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), px = this.pos.x + fx * (PLAYER_R + 0.4), pz = this.pos.z + fz * (PLAYER_R + 0.4), y = this.pos.y;
    let top = -Infinity;
    for (const c of World.colliders) if (px > c.min.x && px < c.max.x && pz > c.min.z && pz < c.max.z && c.max.y > y + 0.4 && c.max.y <= y + 2.15 && c.min.y < y + 0.5) top = Math.max(top, c.max.y);
    if (top === -Infinity) return false;
    if (World.colliders.some(c => px + 0.3 > c.min.x && px - 0.3 < c.max.x && pz + 0.3 > c.min.z && pz - 0.3 < c.max.z && c.min.y < top + 1.7 && c.max.y > top + 0.05)) return false;
    this.vel.y = Math.sqrt(2 * 22 * (top - y + 0.45)); this.vel.x = fx * 4.5; this.vel.z = fz * 4.5; this.mantleCD = 0.45; this.jumps = Math.max(this.jumps, 0);
    Audio.mantle(); FX.shake(0.05); this.landDip = 0.12; Style.add("mantle");
    return true;
  },

  update(dt) {
    const sens = settings.sens * 0.0021 * (G.camera.fov / settings.fov);
    if (this.alive) { this.yaw -= Input.dx * sens; this.pitch = clamp(this.pitch - Input.dy * sens, -1.54, 1.54); }
    this.invuln = Math.max(0, this.invuln - dt);
    this.tinnitus = Math.max(0, this.tinnitus - dt);
    if (!this.alive) { this.respawnT -= dt; if (G.mode === 'pvp' && this.respawnT <= 0) this.spawn(pick(World.pvpSpawns)); this.updateCamera(dt); return; }
    if (this.downed) {
      this.downT -= dt;
      if (G.online && G.mode === 'coop') $('downTxt').textContent = this.downT > 0 ? `等待队友救援 · ${Math.ceil(this.downT)} 秒` : '已阵亡，下一波开始时复活';
      if (this.downT <= 0 && !G.online && this.lives >= 0) this.revive(60);
      if (this.downT <= 0 && G.online && this.downT > -1) { this.downT = -2; this.alive = false; this.downed = false; Net.sendState(true); }
    }

    // —— 移动输入 ——
    const K = Input.keys;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let ix = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), iz = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0);
    if (Input.ax || Input.az) { ix = Input.ax; iz = Input.az; }
    let wx = fx * iz + rx * ix, wz = fz * iz + rz * ix;
    const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
    this.strafeTilt = damp(this.strafeTilt, -ix * 0.018, 8, dt);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.surface = this.onGround ? World.surfaceAt(this.pos.x, this.pos.z, this.pos.y) : this.surface;
    const ice = this.onGround && this.surface === 'ice';

    // 滑铲 / 蹲伏
    const cDown = K.KeyC;
    if (Input.pressed.KeyC && this.onGround && hs > 5.5 && !this.downed) {
      this.sliding = true; this.slideT = ice ? 1.8 : 0.85;
      const boost = Math.min(hs + (ice ? 6 : 4), ice ? 19 : 16) / hs; this.vel.x *= boost; this.vel.z *= boost;
      Audio.dash(); FX.shake(0.08);
    }
    if (this.sliding) { this.slideT -= dt; if (this.slideT <= 0 || hs < 3 || !cDown) this.sliding = false; }
    this.crouch = !this.sliding && cDown && this.onGround;
    if (this.downed) { this.crouch = true; this.sliding = false; }
    // 头顶空间不够时保持蹲伏
    if (!cDown && !this.downed && World.ceiling(this.pos, PLAYER_R, 1.2) < this.pos.y + 1.85) this.crouch = true;
    this.height = (this.sliding || this.crouch) ? 1.15 : 1.8;

    // 冲刺步
    if (this.dash < this.dashMax) { this.dashRe += dt; if (this.dashRe >= 1.1) { this.dashRe = 0; this.dash++; } }
    if (Input.pressed.ShiftLeft || Input.pressed.ShiftRight) {
      if (this.dash >= 1 && !this.downed) {
        this.dash--; this.dashT = 0.16;
        let dx = wx, dz = wz; if (wl === 0) { dx = fx; dz = fz; }
        const sp = 21;
        this.vel.x = dx * sp; this.vel.z = dz * sp; if (!this.onGround) this.vel.y = Math.max(this.vel.y, 1.5);
        this.fovKick += 7; FX.shake(0.06); Audio.dash(); this.sliding = false;
        if (this.mods.dashCool) Weapons.coolCurrent(this.mods.dashCool);
        if (this.mods.dashFire > 1) Weapons.dashBuffT = 1.5;
        Net.send({ t: 'fxd', p: [r1(this.pos.x), r1(this.pos.y + 1), r1(this.pos.z)] });
        FX.burst(_v1.set(this.pos.x, this.pos.y + 0.9, this.pos.z), this.char.color, 14, 4, 0.18, 0.35, 0, 3);
      }
    }
    this.dashT = Math.max(0, this.dashT - dt);

    // 跳跃
    this.coyote = this.onGround ? 0.1 : Math.max(0, this.coyote - dt);
    if (Input.pressed.Space && !this.downed) {
      if (this.coyote > 0) { this.vel.y = 7.6; this.coyote = 0; this.onGround = false; this.sliding = false; Audio.jump(); }
      else if (this.jumps > 0) {
        this.jumps--; this.vel.y = 7.0; Audio.jump();
        if (wl > 0) { const s = Math.max(hs, 7); this.vel.x = damp(this.vel.x, wx * s, 30, 1); this.vel.z = damp(this.vel.z, wz * s, 30, 1); }
        FX.ring(_v1.set(this.pos.x, this.pos.y + 0.1, this.pos.z), '#bff8ff', 1.4, 0.35);
      }
    }

    // —— 速度积分 ——
    const maxSp = (this.downed ? 1.6 : this.crouch ? 4.2 : 8.6) * this.mods.speed * (1 - Weapons.adsAmt * 0.3) * (Weapons.charging ? 0.62 : 1);
    if (this.onGround && !this.sliding && this.dashT <= 0) {
      const tx = wx * maxSp, tz = wz * maxSp;
      let dvx = tx - this.vel.x, dvz = tz - this.vel.z;
      const dl = Math.hypot(dvx, dvz), step = (ice ? 9 : hs > maxSp + 0.5 ? 45 : 75) * dt;
      if (dl > step) { dvx *= step / dl; dvz *= step / dl; }
      this.vel.x += dvx; this.vel.z += dvz;
    } else if (this.sliding) {
      const k = Math.exp((ice ? -0.35 : -1.6) * dt); this.vel.x *= k; this.vel.z *= k;
      this.vel.x += wx * 6 * dt; this.vel.z += wz * 6 * dt;
    } else if (this.dashT <= 0) {
      const ctrl = this.padT > 0 ? 6 : 26;
      const prev = hs;
      this.vel.x += wx * ctrl * dt; this.vel.z += wz * ctrl * dt;
      const ns = Math.hypot(this.vel.x, this.vel.z), cap = Math.max(maxSp, prev);
      if (ns > cap) { this.vel.x *= cap / ns; this.vel.z *= cap / ns; }
    }
    this.padT = Math.max(0, this.padT - dt);
    this.vel.y -= 22 * (Mutator.is("lowg") ? 0.55 : 1) * dt;
    if (this.dashT > 0 && !this.onGround) this.vel.y = Math.max(this.vel.y, -1);

    // —— 碰撞 ——
    const p = this.pos, ox = p.x, oz = p.z;
    let bumped = false;
    p.x += this.vel.x * dt; if (World.collide(p, PLAYER_R, this.height, 0)) { this.vel.x *= 0.2; bumped = true; }
    p.z += this.vel.z * dt; if (World.collide(p, PLAYER_R, this.height, 2)) { this.vel.z *= 0.2; bumped = true; }
    this.mantleCD = Math.max(0, this.mantleCD - dt);
    if (bumped && !this.onGround && !this.downed) this.tryMantle();
    if (World.insideRampBlock(p.x, p.z, p.y)) { p.x = ox; p.z = oz; }
    const prevY = p.y, vy = this.vel.y;
    p.y += this.vel.y * dt;
    if (this.vel.y > 0) { const c = World.ceiling(_v1.set(p.x, prevY, p.z), PLAYER_R, this.height); if (p.y + this.height > c) { p.y = c - this.height; this.vel.y = 0; } }
    const gh = World.groundHeight(p.x, p.z, Math.max(p.y, prevY), PLAYER_R * 0.8);
    const wasGround = this.onGround;
    if (p.y <= gh + 0.001 && this.vel.y <= 0) {
      p.y = gh; this.vel.y = 0; this.onGround = true; this.jumps = 1;
      if (!wasGround && vy < -6) { const k = clamp((-vy - 6) / 12, 0, 1); this.landDip = 0.12 + k * 0.25; Audio.land(0.4 + k, World.surfaceAt(p.x, p.z, p.y)); FX.shake(k * 0.15); if (k > 0.3) FX.burst(_v1.set(p.x, p.y + 0.1, p.z), World.theme.dust, 10 + k * 12, 3, 0.15, 0.4, -2, 2, false); }
    } else if (wasGround && this.vel.y <= 0 && p.y - gh < 0.45 && gh > -Infinity) {
      p.y = gh; this.vel.y = 0; this.onGround = true; // 贴地下坡
    } else this.onGround = false;
    if (this.onGround && p.y > gh + 0.01) p.y = damp(p.y, gh, 25, dt);

    // 跳板
    for (const pad of World.pads) {
      if (Math.abs(p.y - pad.pos.y) < 0.6 && Math.hypot(p.x - pad.pos.x, p.z - pad.pos.z) < pad.r && this.padT <= 0) {
        this.vel.copy(pad.vel); this.onGround = false; this.padT = 1.2; this.jumps = 1;
        Audio.pad(); FX.shake(0.1); this.fovKick += 12;
        FX.burst(_v1.set(pad.pos.x, pad.pos.y + 0.5, pad.pos.z), '#8ff7ff', 30, 6, 0.25, 0.6, -2);
      }
    }
    this.safeT -= dt;
    if (this.onGround && this.safeT <= 0 && World.isSafe(p)) { this.safePos.copy(p); this.safeT = 0.25; }
    // 坠落
    if (p.y < World.killY) {
      p.copy(this.safePos); p.y += 0.5; this.vel.set(0, 0, 0);
      this.takeDamage(25, null, 'fall'); FX.ring(_v1.copy(p).setY(p.y + 0.1), '#7ff3ff', 3, 0.6);
      Toast('坠落 · 生命 -25');
    }
    // 脚步
    if (this.onGround && !this.sliding && hs > 2) {
      this.stepT -= dt * hs;
      if (this.stepT <= 0) { this.stepT = 2.6; this.stepAlt = !this.stepAlt; Audio.step(this.stepAlt, this.surface, clamp(hs / 8.6, 0.4, 1.3)); }
    }
    if (this.sliding && Math.random() < dt * 30) FX.dust.emit(_v1.set(p.x, p.y + 0.05, p.z), _v2.set(rand(-1, 1), rand(0.3, 1), rand(-1, 1)), new THREE.Color(World.theme.dust), rand(0.4, 0.8), 0.18, 0.5, -0.5, 2);
    this.bobT += dt * (this.onGround && !this.sliding ? hs : 0) * 1.25;
    // 偏转
    this.deflectT = Math.max(0, this.deflectT - dt); this.deflectCD = Math.max(0, this.deflectCD - dt);
    if (Input.pressed.KeyF && this.canAct() && this.deflectCD <= 0) {
      this.deflectT = this.mods.deflectWin; this.deflectAt = G.time; this.deflectCD = 0.9; this.deflectHit = false;
      Audio.swing(); Weapons.parryAnim(); Enemies.tryBat();
    }
    if (Input.pressed.KeyG) Grenade.throwLocal();
    if (Input.pressed.KeyQ) Overdrive.tryLocal();
    this.overT = Math.max(0, this.overT - dt); this.frenzyT = Math.max(0, this.frenzyT - dt);
    // 回复
    if (G.time - this.lastDmg > 5 && this.hp < this.maxHp && !this.downed) this.hp = Math.min(this.maxHp, this.hp + this.mods.regen * dt);
    // 镜心光环：为附近队友回血
    if (this.mods.aura && G.online && G.mode === 'coop' && this.canAct()) {
      this.auraT -= dt;
      if (this.auraT <= 0) { this.auraT = 1; for (const r of G.remotes.values()) if (r.alive !== false && !r.downed && r.pos.distanceTo(this.pos) < 9) Net.send({ t: 'heal', to: r.id, v: this.mods.aura }); }
    }
    // 地图危险区
    World.hazardPlayer(this, dt);
    // 救援
    this.updateRevive(dt);
    this.updateCamera(dt);
  },

  updateRevive(dt) {
    let target = null;
    if (G.mode === 'coop' && G.online && this.canAct()) {
      for (const r of G.remotes.values()) if (r.downed && r.alive !== false && r.pos.distanceTo(this.pos) < 2.6) { target = r; break; }
    }
    const pr = $("prompt");
    if (target && !Input.keys.KeyE) { pr.innerHTML = `按住<b>E</b>救援 ${esc(target.name)}`; pr.classList.remove("hidden"); }
    else pr.classList.add("hidden");
    if (target && Input.keys.KeyE) {
      this.reviveT += dt; $('revive').classList.remove('hidden'); $('revBar').style.width = (this.reviveT / 2.5 * 100) + '%';
      if (this.reviveT >= 2.5) { Net.send({ t: 'revive', to: target.id }); this.reviveT = 0; Toast('已救起 ' + target.name); Audio.waveClear(); }
    } else { this.reviveT = 0; $('revive').classList.add('hidden'); }
  },

  updateCamera(dt) {
    const cam = G.camera;
    const eyeT = this.downed ? 0.55 : this.sliding ? 0.95 : this.crouch ? 1.05 : 1.62;
    this.eyeCur = damp(this.eyeCur, eyeT, 14, dt);
    this.landDip = damp(this.landDip, 0, 9, dt);
    this.hurtRoll = damp(this.hurtRoll, 0, 6, dt);
    this.recoilP = damp(this.recoilP, 0, 7.5, dt); this.recoilY = damp(this.recoilY, 0, 7.5, dt);
    this.fovKick = damp(this.fovKick, 0, 6, dt);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const bobA = this.onGround && !this.sliding ? clamp(hs / 8.6, 0, 1.2) : 0;
    const bx = Math.cos(this.bobT * 0.5) * 0.03 * bobA, by = Math.abs(Math.sin(this.bobT * 0.5)) * 0.045 * bobA;
    cam.position.set(this.pos.x + bx * Math.cos(this.yaw), this.pos.y + this.eyeCur - this.landDip + by, this.pos.z - bx * Math.sin(this.yaw));
    const tr = FX.trauma * FX.trauma, t = G.time * 30;
    const sx = (noise3(t, 0, 0) - 0.5) * tr * 0.09, sy = (noise3(0, t, 0) - 0.5) * tr * 0.09, sr = (noise3(0, 0, t) - 0.5) * tr * 0.08;
    cam.rotation.set(this.pitch + this.recoilP + sx, this.yaw + this.recoilY + sy, (this.sliding ? 0.06 : 0) + this.strafeTilt + sr + this.hurtRoll + Math.sin(this.bobT * 0.5) * 0.004 * bobA);
    let fov = settings.fov + this.fovKick + (this.dashT > 0 ? 6 : 0) + (this.sliding ? 4 : 0) + (hs > 10 && !this.onGround ? Math.min(8, (hs - 10) * 0.8) : 0);
    if (Weapons.adsAmt) fov = lerp(fov, fov - Weapons.adsFov(), Weapons.adsAmt);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = damp(cam.fov, fov, 14, dt); cam.updateProjectionMatrix(); }
  },

  takeDamage(amount, fromPos, kind) {
    if (!this.alive || this.downed || this.invuln > 0 || G.state !== 'playing') return false;
    if (G.mode === 'coop' && kind !== 'fall') amount *= DIFFS[G.diff].dmg * Waves.dmgScale();
    amount *= this.mods.dmgTaken;
    this.hp -= amount; this.lastDmg = G.time; Style.hurt(amount);
    FX.damagePulse = Math.min(1.2, FX.damagePulse + amount / 30); FX.shake(Math.min(0.5, amount / 50)); FX.aberr = Math.min(1.5, FX.aberr + amount / 25);
    if (fromPos) { const dx = fromPos.x - this.pos.x, dz = fromPos.z - this.pos.z, side = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw); this.hurtRoll += clamp(-Math.sign(side) * amount / 400, -0.06, 0.06); }
    this.recoilP += Math.min(0.03, amount / 1500);
    Audio.hurt();
    if (fromPos) HUD.damageDir(fromPos);
    G.stats.dmgTaken = (G.stats.dmgTaken || 0) + amount;
    if (this.hp <= 0) this.die(kind);
    return true;
  },
  die(kind) {
    this.hp = 0;
    G.stats.deaths++;
    if (G.mode === 'pvp') {
      this.alive = false; this.respawnT = 3;
      Net.send({ t: 'died', by: kind || '' }); PvP.onDeath(G.myId, kind);
      HUD.banner('已被击败', '3 秒后重生');
    } else {
      this.downed = true; this.downT = G.online ? 20 : 3; this.vel.set(0, 0, 0);
      if (!G.online) { this.lives--; if (this.lives < 0) { Game.lose('你倒下了'); return; } }
      $('downTxt').textContent = G.online ? '等待队友救援' : `消耗复苏核心 · 剩余 ${this.lives}`;
    }
    Net.sendState(true);
  },
  revive(hp) {
    this.downed = false; this.alive = true; this.hp = Math.min(this.maxHp, hp); this.invuln = 1.5; this.downT = 0;
    FX.ring(_v1.copy(this.pos).setY(this.pos.y + 0.2), '#7ff3ff', 4, 0.7); Audio.waveClear();
    Net.sendState(true);
  }
};
