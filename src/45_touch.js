// ================= 触屏操控（手机 / 平板） =================
const Touch = {
  roles: new Map(), ax: 0, az: 0, fsTried: false,
  init() {
    if (!G.touch) return;
    document.body.classList.add('touch');
    const layer = $('touch');
    const opt = { passive: false };
    layer.addEventListener('touchstart', e => this.start(e), opt);
    layer.addEventListener('touchmove', e => this.move(e), opt);
    layer.addEventListener('touchend', e => this.end(e), opt);
    layer.addEventListener('touchcancel', e => this.end(e), opt);
    // 防止页面滚动、双击缩放
    document.addEventListener('touchmove', e => { if (G.state === 'playing' && e.cancelable) e.preventDefault(); }, opt);
    document.addEventListener('gesturestart', e => e.preventDefault());
  },
  fullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
  },
  start(e) {
    e.preventDefault(); Audio.init();
    if (!this.fsTried) { this.fsTried = true; this.fullscreen(); }
    for (const t of e.changedTouches) {
      const btn = t.target.closest ? t.target.closest('.tb') : null;
      let role;
      if (btn) { role = { type: 'btn', el: btn, x: t.clientX, y: t.clientY }; btn.classList.add('on'); this.press(btn, true); }
      else if (t.clientX < innerWidth * 0.42) {
        role = { type: 'stick', ox: t.clientX, oy: t.clientY };
        const s = $('tStick'); s.style.display = 'block'; s.style.left = t.clientX + 'px'; s.style.top = t.clientY + 'px'; s.firstChild.style.transform = '';
      } else role = { type: 'look', x: t.clientX, y: t.clientY };
      this.roles.set(t.identifier, role);
    }
  },
  move(e) {
    e.preventDefault();
    const k = 3.2 * (settings.tsens || 1);
    for (const t of e.changedTouches) {
      const r = this.roles.get(t.identifier); if (!r) continue;
      if (r.type === 'stick') {
        let dx = t.clientX - r.ox, dy = t.clientY - r.oy; const L = Math.hypot(dx, dy), R = 56;
        if (L > R) { dx *= R / L; dy *= R / L; }
        const m = Math.min(L, R) / R;
        if (m < 0.18) { this.ax = this.az = 0; } else { this.ax = dx / R; this.az = -dy / R; }
        $('tStick').firstChild.style.transform = `translate(${dx}px,${dy}px)`;
        if (L > R * 1.6) { r.ox = t.clientX - dx; r.oy = t.clientY - dy; const s = $('tStick'); s.style.left = r.ox + 'px'; s.style.top = r.oy + 'px'; } // 摇杆跟随手指
      } else if (r.type === 'look' || (r.type === 'btn' && (r.el.dataset.act === 'fire' || r.el.dataset.act === 'alt'))) {
        Input.dx += (t.clientX - r.x) * k; Input.dy += (t.clientY - r.y) * k;
        r.x = t.clientX; r.y = t.clientY;
      }
    }
  },
  end(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const r = this.roles.get(t.identifier); if (!r) continue;
      if (r.type === 'btn') { r.el.classList.remove('on'); this.press(r.el, false); }
      if (r.type === 'stick') { this.ax = this.az = 0; $('tStick').style.display = 'none'; }
      this.roles.delete(t.identifier);
    }
  },
  press(btn, down) {
    const act = btn.dataset.act, key = btn.dataset.key;
    if (act === 'pause') { if (down) Game.pauseTouch(); return; }
    if (act === 'fire') { Input.mouseL = down; if (down) Input.mouseLPressed = true; }
    else if (act === 'alt') { if (down) { Input.mouseR = true; Input.mouseRPressed = true; } else if (Input.mouseR) { Input.mouseR = false; Input.mouseRReleased = true; } }
    else if (act === 'swap') { if (down) Input.wheel = 1; }
    else if (key) { Input.keys[key] = down; if (down) Input.pressed[key] = true; }
  },
  releaseAll() {
    for (const r of this.roles.values()) if (r.type === 'btn') { r.el.classList.remove('on'); this.press(r.el, false); }
    this.roles.clear(); this.ax = this.az = 0; $('tStick').style.display = 'none';
  },
  update(dt) {
    if (!G.touch) return;
    const show = G.state === 'playing' && G.locked && !Perks.open;
    $('touch').classList.toggle('hidden', !show);
    if (!show && this.roles.size) this.releaseAll();
    $('rotate').classList.toggle('hidden', !(G.state === 'playing' && innerHeight > innerWidth));
    Input.ax = this.ax; Input.az = this.az;
    if (!show) return;
    const P = Player;
    // 轻度瞄准辅助：开火时把准星向 5° 内的敌人轻微吸附
    if (Input.mouseL && P.canAct()) {
      const eye = P.eyePos(new V3()), aim = P.aimDir(new V3());
      let best = null, bd = 0.09;
      for (const e of G.enemies.values()) {
        if (e.dead || e.spawnT > 0.3) continue;
        const c = e.center(), d = c.clone().sub(eye), L = d.length(); if (L > 70) continue;
        const ang = Math.acos(clamp(d.divideScalar(L).dot(aim), -1, 1));
        if (ang < bd && World.los(eye, c)) { bd = ang; best = c; }
      }
      if (best) {
        const v = best.sub(eye), ty = Math.atan2(-v.x, -v.z), tp = Math.atan2(v.y, Math.hypot(v.x, v.z));
        let dy = ty - P.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
        const k = Math.min(1, dt * 5);
        P.yaw += dy * k; P.pitch += (tp - P.pitch) * k;
      }
    }
    // 按钮冷却与状态
    const set = (id, cd, ready) => { const el = $(id); el.style.setProperty('--cd', clamp(cd, 0, 1).toFixed(3)); el.classList.toggle('ready', !!ready); };
    set('tF', P.deflectCD / 0.9, P.deflectCD <= 0);
    set('tQ', Overdrive.active ? 1 - Overdrive.t / Overdrive.dur : 1 - P.energy / 100, P.energy >= 100 || Overdrive.active);
    set('tG', Grenade.charges > 0 ? 0 : 1 - Grenade.re / Grenade.cd, Grenade.charges > 0);
    $('tNext').style.display = !G.online && G.waveState === 'inter' && G.wave > 0 ? 'flex' : 'none';
    set('tR', 0, Weapons.w.heat > 60 || !!Weapons.w.vent);
    set('tDash', P.dash >= 1 ? 0 : 1 - P.dashRe / 1.1, P.dash >= 1);
    $('tAlt').textContent = Weapons.w.d.altIco;
    $('tE').style.display = !$('prompt').classList.contains('hidden') || !$('revive').classList.contains('hidden') ? 'flex' : 'none';
  }
};
