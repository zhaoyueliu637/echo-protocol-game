// ================= HUD =================
function Toast(text) { const t = $('toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

const HUD = {
  hpLag: 100, hitT: 0, hitKind: '', last: {}, styleDirty: true, rankPop: false, coreAlertT: -9, lastCoreHp: 1000, cineT: 0,
  init() {
    const d = $('dash'); d.innerHTML = '';
    for (let i = 0; i < 3; i++) { const e = document.createElement('i'); e.appendChild(document.createElement('b')); d.appendChild(e); }
    this.xl = { u: document.querySelector('#xh .u'), d: document.querySelector('#xh .d'), l: document.querySelector('#xh .l'), r: document.querySelector('#xh .r') };
    this.rc = $('radar').getContext('2d');
    this.barPool = []; for (let i = 0; i < 14; i++) { const el = document.createElement('div'); el.className = 'ebar'; el.innerHTML = '<div class="nm"></div><div class="o"><b></b></div>'; el.style.display = 'none'; $('bars').appendChild(el); this.barPool.push(el); }
    this.offPool = []; for (let i = 0; i < 6; i++) { const el = document.createElement('div'); el.className = 'off'; el.innerHTML = '<svg viewBox="0 0 34 34"><path d="M17 3 L29 27 L17 21 L5 27 Z" fill="currentColor" stroke="#000" stroke-opacity=".4"/></svg><span></span>'; el.style.display = 'none'; $('offs').appendChild(el); this.offPool.push(el); }
  },
  set(id, prop, val) { const k = id + prop; if (this.last[k] === val) return; this.last[k] = val; const el = $(id); if (prop === 'text') el.textContent = val; else if (prop === 'html') el.innerHTML = val; else el.style[prop] = val; },
  attr(id, a, v) { const k = id + '@' + a; if (this.last[k] === v) return; this.last[k] = v; $(id).setAttribute(a, v); },
  hitmarker(kind) {
    const pri = { shield: 0, body: 1, weak: 2, kill: 3 };
    if (this.hitT > 0 && pri[kind] < pri[this.hitKind]) return;
    this.hitKind = kind; this.hitT = kind === 'kill' ? 0.38 : 0.2;
    const col = { body: '#ffffff', weak: '#ffd27a', kill: '#ff6a5a', shield: '#8fb3c8' }[kind];
    for (const i of $('hit').children) { i.style.background = col; i.style.height = kind === 'kill' ? '17px' : '11px'; i.style.width = kind === 'kill' ? '4px' : '3px'; }
  },
  damageDir(from) {
    const P = Player, dx = from.x - P.pos.x, dz = from.z - P.pos.z;
    const rel = Math.atan2(-dx, -dz) - P.yaw;
    const el = document.createElement('div'); el.className = 'ddi'; el.style.transform = `rotate(${-rel}rad)`;
    $('dmgdir').appendChild(el);
    setTimeout(() => el.style.opacity = '0', 300); setTimeout(() => el.remove(), 1000);
  },
  banner(a, b, top) { $('b0').textContent = top || ''; $('b1').textContent = a; $('b2').textContent = b || ''; const el = $('banner'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); },
  cine(t) { this.cineT = t; },
  feed(html) {
    const el = document.createElement('div'); el.innerHTML = html; $('feed').prepend(el);
    while ($('feed').children.length > 5) $('feed').lastChild.remove();
    setTimeout(() => el.remove(), 5000);
  },
  bossPhase(ph) { if (ph === 'exposed') { Toast('晶核暴露 · 现在攻击！'); Audio.waveHorn(); } },

  update(dt) {
    const P = Player, W = Weapons.w;
    // —— 生命 ——
    this.set('hpName', 'text', settings.name);
    this.set('scoreNum', 'text', (G.score || 0).toLocaleString());
    const hp = Math.max(0, Math.ceil(P.hp));
    this.set('hpNum', 'html', `${hp}<small>/ ${P.maxHp}</small>`);
    this.hpLag = this.hpLag > P.hp ? damp(this.hpLag, P.hp, 2.5, dt) : P.hp;
    this.set('hpBar', 'width', (P.hp / P.maxHp * 100).toFixed(1) + '%');
    this.set('hpLag', 'width', (this.hpLag / P.maxHp * 100).toFixed(1) + '%');
    this.set('hpNum', 'color', P.hp < 30 ? '#ff8f7a' : '');
    $('fxLow').style.opacity = P.alive && P.hp < 35 ? ((1 - P.hp / 35) * (0.55 + Math.sin(G.time * 6) * 0.25)).toFixed(2) : 0;
    const pips = $('dash').children;
    for (let i = 0; i < 3; i++) {
      pips[i].style.display = i < P.dashMax ? '' : 'none';
      const f = i < P.dash ? 1 : i === P.dash ? P.dashRe / 1.1 : 0;
      pips[i].firstChild.style.transform = `scaleX(${f.toFixed(2)})`;
    }
    this.set('lives', 'text', !G.online && G.mode === 'coop' ? `复苏核心 ×${Math.max(0, P.lives)}` : '');
    // —— 武器 ——
    this.set('heat', 'width', W.heat.toFixed(0) + '%');
    $('heatO').classList.toggle('oh', W.over > 0);
    this.set('heatTxt', 'text', W.over > 0 ? '过热 · 强制冷却' : W.vent ? '散热中…' : Overdrive.active ? '回响超载 · 不产生热量' : `热量 ${W.heat.toFixed(0)}%  ·  R 散热`);
    this.set('streak', 'text', W.streak > 1 ? `✦ 节律连击 ×${W.streak}` : '');
    // —— 准星 ——
    const fovR = THREE.MathUtils.degToRad(G.camera.fov) / 2, pxPerRad = innerHeight / 2 / Math.tan(fovR);
    const prog = Weapons.cadenceProgress();
    const sp = (prog >= 1 && W.d.pellets === 1 ? 0 : W.spread * (1 - Weapons.adsAmt * 0.75) * (P.onGround ? 1 : 1.5)) * pxPerRad + 6;
    const x = this.xl;
    x.u.style.top = (-sp - 10) + 'px'; x.d.style.top = sp + 'px'; x.l.style.left = (-sp - 10) + 'px'; x.r.style.left = sp + 'px';
    const xo = 1 - Weapons.adsAmt * 0.6; for (const k of ['u', 'd', 'l', 'r']) x[k].style.opacity = xo;
    this.attr('cadC', 'r', (prog >= 1 ? sp + 5 : sp + 5 + 30 * (1 - prog)).toFixed(1));
    this.attr('cadC', 'stroke', prog >= 1 ? 'rgba(255,210,122,.95)' : `rgba(255,255,255,${(0.15 + prog * 0.45).toFixed(2)})`);
    this.attr('cadC', 'stroke-width', prog >= 1 ? '2' : '1.4');
    this.attr('heatArc', 'stroke-dasharray', `${(W.heat / 100 * 160.2).toFixed(1)} 213.6`);
    this.attr('heatArc', 'stroke', W.over > 0 ? '#ff5a5a' : W.heat > 70 ? '#ff9a5a' : '#ffd27a');
    this.attr('chargeArc', 'stroke-dasharray', `${((Weapons.charging ? Weapons.charge : 0) * 251.3).toFixed(1)} 251.3`);
    if (this.hitT > 0) { this.hitT -= dt; const h = $('hit'); h.style.opacity = Math.min(1, this.hitT / 0.12); h.style.transform = `scale(${1 + (this.hitKind === 'kill' ? (0.38 - this.hitT) * 1.6 : 0)})`; } else $('hit').style.opacity = 0;
    // —— 技能 ——
    this.attr('defArc', 'stroke-dasharray', `${((1 - P.deflectCD / 0.9) * 100).toFixed(0)} 100`);
    $('abDef').classList.toggle('ready', P.deflectCD <= 0);
    this.attr('grenArc', 'stroke-dasharray', `${(Grenade.charges >= Grenade.max ? 100 : Grenade.re / Grenade.cd * 100).toFixed(0)} 100`);
    this.set('grenN', 'text', String(Grenade.charges));
    $('abGren').classList.toggle('ready', Grenade.charges > 0);
    this.attr('odArc', 'stroke-dasharray', `${(Overdrive.active ? Overdrive.t / Overdrive.dur * 100 : P.energy).toFixed(0)} 100`);
    this.set('odPct', 'text', Overdrive.active ? Overdrive.t.toFixed(1) + 's' : Math.floor(P.energy) + '%');
    $('abOd').classList.toggle('ready', P.energy >= 100 && !Overdrive.active);
    $('abOd').classList.toggle('rec', Overdrive.active);
    // —— 增益 ——
    const buffs = [];
    if (P.overT > 0) buffs.push(`<span class="buff" style="color:#ffd27a">超频 ${P.overT.toFixed(1)}s</span>`);
    if (Weapons.dashBuffT > 0) buffs.push(`<span class="buff" style="color:#b7f08a">疾风连射 ${Weapons.dashBuffT.toFixed(1)}s</span>`);
    if (P.frenzyT > 0) buffs.push(`<span class="buff" style="color:#ff8f7a">狂战 ${P.frenzyT.toFixed(1)}s</span>`);
    if (P.tinnitus > 0.3) buffs.push(`<span class="buff" style="color:#ffb36b">耳鸣</span>`);
    if (Weapons.adsAmt > 0.5) buffs.push(`<span class="buff" style="color:#cfe8ff">精确瞄准</span>`);
    if (Overdrive.active) buffs.push(`<span class="buff" style="color:#7ff3ff">回响超载 ${Overdrive.t.toFixed(1)}s</span>`);
    this.set('buffs', 'html', buffs.join(''));
    // —— 顶部 ——
    if (G.mode === 'coop') {
      const rem = G.isHost ? Waves.remaining() : [...G.enemies.values()].filter(e => !e.dead).length;
      this.set('waveNo', 'text', String(Math.max(G.wave, 0)).padStart(2, '0'));
      this.set('waveTxt', 'text', G.wave > 0 ? (G.endless ? "WAVE · 无尽模式" : `WAVE · 共 ${WAVES.length} 波`) : "准备阶段");
      this.set('waveSub', 'text', G.waveState === 'inter' ? `下一波 ${Math.max(0, Math.ceil(G.waveTimer))} 秒${!G.online && G.wave > 0 && !G.touch ? ' · Enter 跳过' : ''}` : `剩余敌人 ${rem}`);
      $('coreBox').classList.remove('hidden');
      if (G.core.hp < this.lastCoreHp - 0.5) this.coreAlertT = G.time; this.lastCoreHp = G.core.hp;
      this.set('coreBar', 'width', (G.core.hp / G.core.max * 100).toFixed(1) + '%');
      this.set('coreCharge', 'text', DIFFS[G.diff].n);
      $('coreBar').style.background = G.time - this.coreAlertT < 0.3 ? '#ff6a6a' : '';
      const boss = [...G.enemies.values()].find(e => e.type === 'boss' && !e.dead);
      $('bossBox').classList.toggle('hidden', !boss);
      if (boss) { const alive = boss.cores.filter(k => k.alive).length; this.set('bossBar', 'width', (alive ? boss.cores.reduce((s, k) => s + (k.alive ? Math.max(0, k.hp) / k.max : 0), 0) / 3 * 100 : boss.hp / boss.maxHp * 100).toFixed(1) + '%'); this.set('bossLbl', 'text', alive ? `棱镜巨像 · 晶核 ${alive}/3${boss.exposed ? ' · 已暴露' : ' · 弹幕后暴露'}` : '棱镜巨像 · 本体暴露'); }
    } else {
      $('coreBox').classList.add('hidden'); $('bossBox').classList.add('hidden');
      const mine = PvP.get(G.myId); let lead = 0; for (const [, s] of PvP.scores) lead = Math.max(lead, s[0]);
      this.set('waveNo', 'text', String(mine[0]).padStart(2, '0'));
      this.set('waveTxt', 'text', `对决 · 先到 ${G.pvpTarget} 杀`);
      this.set('waveSub', 'text', `最高 ${lead} 杀 · 阵亡 ${mine[1]}`);
    }
    // —— 队伍 ——
    if (G.online) {
      let html = '';
      for (const r of G.remotes.values()) {
        const st = !r.alive ? '<span class="dnTag">阵亡</span>' : r.downed ? '<span class="dnTag">倒地</span>' : `${r.hp}`;
        html += `<div class="tm"><div class="nm"><span style="color:${r.color}">◆ ${esc(r.name)}</span><span>${G.mode === 'pvp' ? PvP.get(r.id)[0] + ' 杀' : st}</span></div>${G.mode === 'coop' ? `<div class="barO"><i style="width:${r.alive ? r.hp : 0}%;background:${r.color}"></i></div>` : ''}</div>`;
      }
      this.set('team', 'html', html);
    } else this.set('team', 'html', '');
    // —— 评级 ——
    const R = RANKS[Style.rank], nx = RANKS[Style.rank + 1];
    this.set('rank', 'text', R.n); this.set('rank', 'color', R.c); this.set('style', 'color', R.c);
    if (this.rankPop) { this.rankPop = false; const r = $('rank'); r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop'); }
    this.set('rankBar', 'width', (nx ? (Style.pts - R.min) / (nx.min - R.min) * 100 : 100).toFixed(0) + '%');
    this.set('styleLog', 'html', Style.log.map(l => `<div style="opacity:${Math.min(1, l.t).toFixed(2)}">${l.txt}<b>+${l.v}</b></div>`).join(''));
    // —— 状态 ——
    $('downed').classList.toggle('hidden', !(P.downed || (!P.alive && G.mode === 'coop')));
    const sc = $('score'), showSc = Input.keys.Tab && G.state === 'playing';
    sc.classList.toggle('hidden', !showSc);
    if (showSc) this.renderScore();
    this.cineT -= dt; $('letterbox').classList.toggle('on', this.cineT > 0);
    this.drawRadar();
    this.updateBars();
    this.updateOffscreen();
  },
  project(p) {
    const v = _v1.copy(p).project(G.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1, ndc: v };
  },
  updateBars() {
    const list = [];
    for (const e of G.enemies.values()) if (!e.dead && e.type !== 'boss' && G.time - e.barT < 2.5) list.push(e);
    list.sort((a, b) => a.pos.distanceToSquared(Player.pos) - b.pos.distanceToSquared(Player.pos));
    for (let i = 0; i < this.barPool.length; i++) {
      const el = this.barPool[i], e = list[i];
      if (!e) { el.style.display = 'none'; continue; }
      const h = { warden: 2.9, phantom: 2.5, aegis: 1.6, weaver: 1.3, spire: 4.6, juggernaut: 3.5, skitter: 1 }[e.type] || 1;
      const p = this.project(_v2.set(e.pos.x, e.pos.y + h * (e.elite === 1 ? 1.2 : 1), e.pos.z));
      if (p.behind || p.x < -50 || p.x > innerWidth + 50) { el.style.display = 'none'; continue; }
      el.style.display = ''; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      el.style.opacity = Math.min(1, (2.5 - (G.time - e.barT)) * 2);
      el.classList.toggle('sh', e.shielded);
      el.firstChild.textContent = e.elite >= 0 ? `精英 · ${ELITES[e.elite].name}` : ({ aegis: "护盾祭司", juggernaut: "重锤巨像", spire: "棱晶塔" }[e.type] || "");
      el.lastChild.firstChild.style.width = Math.max(0, e.hp / e.maxHp * 100).toFixed(0) + '%';
    }
  },
  updateOffscreen() {
    const T = [];
    if (G.mode === 'coop' && G.core.alive && G.time - this.coreAlertT < 3) T.push({ p: G.core.pos, c: '#ff6a6a', t: '核心受袭' });
    for (const r of G.remotes.values()) if (r.downed && r.alive) T.push({ p: _v3.set(r.pos.x, r.pos.y + 1, r.pos.z).clone(), c: '#ff8fa3', t: `救援 ${r.name}` });
    const boss = [...G.enemies.values()].find(e => e.type === 'boss' && !e.dead); if (boss) T.push({ p: boss.pos, c: '#c9a6ff', t: '巨像' });
    if (G.mode === 'coop' && G.waveState === 'active' && !boss) {
      const left = [...G.enemies.values()].filter(e => !e.dead && e.spawnT <= 0);
      const queued = G.isHost ? Waves.queue.length : 0;
      if (left.length <= 3 && !queued) for (const e of left) T.push({ p: e.center(), c: '#ff8f7a', t: `残敌 · ${ENAME[e.type]}` });
    }
    for (let i = 0; i < this.offPool.length; i++) {
      const el = this.offPool[i], tg = T[i];
      if (!tg) { el.style.display = 'none'; continue; }
      const pr = this.project(tg.p);
      let { x, y } = pr; const cx = innerWidth / 2, cy = innerHeight / 2;
      const on = !pr.behind && x > 60 && x < innerWidth - 60 && y > 60 && y < innerHeight - 60;
      let ang;
      if (on) { ang = Math.PI; y -= 26; }
      else {
        let dx = x - cx, dy = y - cy; if (pr.behind) { dx = -dx; dy = -dy; }
        ang = Math.atan2(dy, dx); const rx = cx - 70, ry = cy - 70;
        x = cx + Math.cos(ang) * rx; y = cy + Math.sin(ang) * ry; ang += Math.PI / 2;
      }
      el.style.display = ''; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = tg.c;
      el.firstChild.style.transform = `rotate(${on ? 180 : ang * 180 / Math.PI}deg)`;
      el.lastChild.textContent = tg.t;
    }
  },
  drawRadar() {
    const g = this.rc, S = 360, C = S / 2, R = 168, sc = R / 62, P = Player;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const tr = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z; return [C + (dx * rx + dz * rz) * sc, C - (dx * fx + dz * fz) * sc]; };
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(C, C, R, 0, TAU); g.clip();
    const bg = g.createRadialGradient(C, C, 10, C, C, R); bg.addColorStop(0, 'rgba(20,24,44,.55)'); bg.addColorStop(1, 'rgba(14,16,30,.78)'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
    // 地形
    g.lineWidth = 2;
    for (const is of World.islands) {
      if (is.r < 7) continue;
      const [a, b] = tr(is.x, is.z);
      g.strokeStyle = 'rgba(255,236,210,.28)'; g.fillStyle = 'rgba(255,236,210,.05)';
      g.beginPath(); g.arc(a, b, is.r * sc, 0, TAU); if (is.r0) g.arc(a, b, is.r0 * sc, TAU, 0, true); g.fill(); g.stroke();
      if (is.r0) { g.beginPath(); g.arc(a, b, is.r0 * sc, 0, TAU); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,236,210,.13)';
    for (const c of World.radarRects || []) {
      const [a, b] = tr((c.min.x + c.max.x) / 2, (c.min.z + c.max.z) / 2);
      g.save(); g.translate(a, b); g.rotate(-P.yaw); g.fillRect((c.min.x - c.max.x) / 2 * sc, (c.min.z - c.max.z) / 2 * sc, (c.max.x - c.min.x) * sc, (c.max.z - c.min.z) * sc); g.restore();
    }
    g.fillStyle = 'rgba(255,122,60,.35)';
    for (const h of World.hazards) { const [a, b] = tr(h.x, h.z); g.beginPath(); g.arc(a, b, h.r * sc, 0, TAU); g.fill(); }
    for (const v of World.vents) { const [a, b] = tr(v.x, v.z); g.strokeStyle = v.state === 1 && Math.sin(G.time * 20) > 0 ? '#ff5a2a' : 'rgba(255,122,60,.55)'; g.beginPath(); g.arc(a, b, v.r * sc, 0, TAU); g.stroke(); }
    // 时间锚
    // 核心
    if (G.mode === 'coop' && G.core.alive) { const [x, y] = tr(0, 0); g.fillStyle = G.time - this.coreAlertT < 0.5 && Math.sin(G.time * 30) > 0 ? '#ff6a6a' : '#7ff3ff'; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 7, y); g.lineTo(x, y + 9); g.lineTo(x - 7, y); g.fill(); }
    // 拾取
    for (const p of Pickups.list.values()) { const [x, y] = tr(p.pos.x, p.pos.z); g.fillStyle = PICK[p.type].color; g.fillRect(x - 4, y - 4, 8, 8); }
    // 敌人
    for (const e of G.enemies.values()) {
      if (e.dead) continue;
      if (e.type === 'phantom' && !(e.state >= 1 || e.revealT > 0 || e.visFlag || e.stun > 0)) continue;
      let [x, y] = tr(e.pos.x, e.pos.z);
      const dx = x - C, dy = y - C, dd = Math.hypot(dx, dy); if (dd > R - 6) { x = C + dx / dd * (R - 6); y = C + dy / dd * (R - 6); }
      const big = e.type === "boss" ? 11 : e.type === "juggernaut" ? 8 : e.type === "warden" || e.type === "aegis" || e.type === "spire" ? 6 : e.type === "skitter" ? 3 : 4;
      g.fillStyle = e.type === 'boss' ? '#c27bff' : e.elite >= 0 ? '#ffd27a' : e.type === 'bomber' ? '#ff9f6e' : e.type === 'aegis' ? '#9ff4ff' : '#ff5f7e';
      g.beginPath(); g.arc(x, y, big, 0, TAU); g.fill();
      if (e.type === 'weaver' && e.state >= 2) { g.strokeStyle = '#ff3355'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9 + Math.sin(G.time * 20) * 2, 0, TAU); g.stroke(); }
    }
    // 回响
    // 队友
    for (const r of G.remotes.values()) {
      if (!r.alive) continue; const [x, y] = tr(r.pos.x, r.pos.z);
      g.save(); g.translate(x, y); g.rotate(P.yaw - r.yaw); g.fillStyle = r.downed ? '#ff5a5a' : r.color; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(-6, 7); g.fill(); g.restore();
    }
    // 自己
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(C, C - 11); g.lineTo(C + 7, C + 8); g.lineTo(C, C + 4); g.lineTo(C - 7, C + 8); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(C, C); g.lineTo(C - R * 0.7, C - R); g.moveTo(C, C); g.lineTo(C + R * 0.7, C - R); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(255,210,122,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(C, C, R, 0, TAU); g.stroke();
    // 北向标记
    const nAng = Math.atan2(-(0 * rx + -1 * rz), -(0 * fx + -1 * fz));
    g.fillStyle = '#ffd27a'; g.font = 'bold 22px Rajdhani, Bahnschrift, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', C + Math.sin(nAng) * (R - 16), C - Math.cos(nAng) * (R - 16));
  },
  renderScore() {
    const rows = [[G.myId, settings.name]].concat([...G.remotes.values()].map(r => [r.id, r.name]));
    let html = G.mode === 'pvp' ? '<tr><th>玩家</th><th>击杀</th><th>阵亡</th></tr>' : '<tr><th>玩家</th><th>状态</th></tr>';
    for (const [id, n] of rows) {
      if (G.mode === 'pvp') { const s = PvP.get(id); html += `<tr><td>${esc(n)}</td><td>${s[0]}</td><td>${s[1]}</td></tr>`; }
      else { const r = G.remotes.get(id); html += `<tr><td>${esc(n)}</td><td>${id === G.myId ? `击碎 ${G.stats.kills} · 完美 ${G.stats.perfects} · 共鸣 ${G.stats.resos} · 偏转 ${G.stats.deflects}` : (r && r.downed ? '倒地' : (r ? r.hp + ' HP' : ''))}</td></tr>`; }
    }
    this.set('scoreT', 'html', html);
  }
};

// ================= 回响芯片 =================
// 只保留"一眼能感受到"的强度型芯片；可叠加的芯片标明等级上限
const PERKS = [
  { id: 'rapid', r: 0, max: 3, ico: '⇶', name: '超频扳机', tag: '火力', desc: '所有武器射速 +15%。', apply: m => { m.fireRate *= 1.15; } },
  { id: 'coolant', r: 0, max: 3, ico: '❄', name: '液氮回路', tag: '热量', desc: '开火产生的热量 -20%，更难过热。', apply: m => { m.heatMul *= 0.8; } },
  { id: 'hollow', r: 0, max: 3, ico: '◉', name: '空尖弹芯', tag: '火力', desc: '所有武器伤害 +12%。', apply: m => { m.dmgMul *= 1.12; } },
  { id: 'crit', r: 1, max: 2, ico: '◎', name: '弱点解析', tag: '精准', desc: '弱点 / 爆头伤害 +30%。', apply: m => { m.weakMul += 0.3; } },
  { id: 'rhythm', r: 1, max: 2, ico: '✦', name: '金色律动', tag: '节律', desc: '完美射击伤害 +25%，节律间隔 -10%。', apply: m => { m.perfectMul += 0.25; m.cadenceMul *= 0.9; } },
  { id: 'demo', r: 1, max: 2, ico: '✹', name: '高爆装药', tag: '爆破', desc: '所有爆炸（火箭、棱镜雷、爆裂）伤害 +25%，范围 +15%。', apply: m => { m.explMul *= 1.25; m.explR *= 1.15; } },
  { id: 'heavy', r: 1, max: 2, ico: '▣', name: '重火力', tag: '重武器', desc: '重武器（陨星 / 弧链）伤害 +20%，热量 -25%。', apply: m => { m.heavyMul *= 1.2; m.heavyHeat *= 0.75; } },
  { id: 'capacitor', r: 0, max: 2, ico: '◐', name: '超载电容', tag: '超载', desc: '回响超载充能 +35%，持续时间 +1.5 秒。', apply: m => { m.chargeMul *= 1.35; m.odDur += 1.5; } },
  { id: 'aftershock', r: 2, max: 1, ico: '☄', name: '余震', tag: '爆破', desc: '你的爆炸在 0.55 秒后原地再爆一次（50% 伤害）；回响超载结束时的引爆伤害翻倍。', apply: m => { m.aftershock = 1; m.markMul *= 2; } },
  { id: 'chain', r: 1, max: 1, ico: '◈', name: '共振链', tag: '共鸣', desc: '共鸣判定窗口 1.5 → 2.5 秒，连锁范围 +4 米、连锁目标翻倍。', apply: m => { m.resoWin = 2.5; m.resoRange += 4; m.resoChain = 2; } },
  { id: 'grenadier', r: 0, max: 2, ico: '◆', name: '双雷装填', tag: '战术', desc: '棱镜雷 +1 枚，装填速度 +25%。', apply: m => { m.grenMax += 1; m.grenCd *= 0.75; Grenade.charges++; } },
  { id: 'mirror', r: 1, max: 1, ico: '⟲', name: '反射镜面', tag: '偏转', desc: '偏转窗口 +0.1 秒，偏转伤害 ×3 → ×4，每次偏转额外充能 10%。', apply: m => { m.deflectWin += 0.1; m.deflectMul = 4; m.deflectCharge += 10; } },
  { id: 'vamp', r: 0, max: 2, ico: '❖', name: '晶体汲取', tag: '生存', desc: '每次击碎敌人回复 6 点生命。', apply: m => { m.vamp += 6; } },
  { id: 'armor', r: 0, max: 2, ico: '⬢', name: '晶化护甲', tag: '生存', desc: '生命上限 +25，受到伤害 -8%。', apply: m => { Player.maxHp += 25; Player.hp += 25; m.dmgTaken *= 0.92; } },
  { id: 'gale', r: 0, max: 1, ico: '➶', name: '疾风步', tag: '机动', desc: '冲刺 +1 段；每次冲刺为当前武器清除 25 热量。', apply: m => { m.dashMax += 1; Player.dashMax = m.dashMax; Player.dash++; m.dashCool += 25; } },
  { id: 'burst', r: 2, max: 1, ico: '✸', name: '碎晶爆裂', tag: '击杀', desc: '你击碎的敌人会爆炸，对 5.5 米内敌人造成 45 伤害（可连环）。', apply: m => { m.burst = true; } },
  { id: 'frenzy', r: 2, max: 1, ico: '♆', name: '狂战回路', tag: '击杀', desc: '每次击杀后 3 秒内：伤害 +30%、射速 +15%。连续击杀可一直保持。', apply: m => { m.frenzy = true; } },
];
const RAR = [{ n: 'COMMON · 普通' }, { n: 'RARE · 稀有' }, { n: 'LEGENDARY · 传说' }];
const perkLv = id => Player.perks.filter(p => p === id).length;
const Perks = {
  open: false, timer: 0, choices: [],
  offer(time) {
    const pool = PERKS.filter(p => perkLv(p.id) < p.max);
    const weighted = []; for (const p of pool) for (let i = 0; i < [5, 3, 1.5][p.r] * 2; i++) weighted.push(p);
    this.choices = [];
    while (this.choices.length < 3 && weighted.length) { const p = pick(weighted); if (!this.choices.includes(p)) this.choices.push(p); for (let i = weighted.length - 1; i >= 0; i--) if (weighted[i] === p) weighted.splice(i, 1); }
    if (!this.choices.length) return;
    this.open = true; this.timer = time;
    const wrap = $('perkCards'); wrap.innerHTML = '';
    this.choices.forEach((p, i) => {
      const lv = perkLv(p.id), c = document.createElement('div'); c.className = 'card r' + p.r;
      c.innerHTML = `<div class="rar">${RAR[p.r].n}</div><div class="ico">${p.ico}</div><div class="nm">${p.name}</div><div class="lv">${p.max > 1 ? `Lv ${lv} → ${lv + 1} / ${p.max}` : '唯一'}</div><div class="ds">${p.desc}</div><div class="tg">${p.tag} · 按 ${i + 1}</div>`;
      c.onclick = () => this.choose(i);
      c.onmouseenter = () => Audio.ui(false);
      wrap.appendChild(c);
    });
    $('perkOwned').innerHTML = this.ownedHtml();
    $('perks').classList.remove('hidden'); if (G.touch) G.locked = false;
    if (document.pointerLockElement) document.exitPointerLock();
  },
  ownedHtml() {
    const ids = [...new Set(Player.perks)];
    return ids.length ? '已装配：' + ids.map(id => { const p = PERKS.find(x => x.id === id); const lv = perkLv(id); return `<span>${p.ico} ${p.name}${p.max > 1 ? ' ' + lv : ''}</span>`; }).join('') : '';
  },
  choose(i) {
    if (!this.open) return;
    const p = this.choices[i];
    p.apply(Player.mods); Player.perks.push(p.id);
    this.open = false; $('perks').classList.add('hidden');
    Audio.ui(true); Toast(`获得芯片 · ${p.name}${p.max > 1 ? ' Lv' + perkLv(p.id) : ''}`);
    Game.lock();
  },
  update(dt) {
    if (!this.open) return;
    this.timer -= dt;
    $('perkTimer').textContent = `${Math.max(0, Math.ceil(this.timer))} 秒后自动选择 · 也可按 1 / 2 / 3`;
    if (this.timer <= 0) this.choose(0);
  }
};
addEventListener('keydown', e => { if (Perks.open && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) { const i = +e.code.slice(5) - 1; if (i < Perks.choices.length) Perks.choose(i); } });

// ================= 菜单 =================
const TIPS = [
  '准星外圈收拢、变成金色时开火就是完美射击——比按住扫射更快打出伤害。',
  '共鸣不需要队友：两把不同的武器在 1.5 秒内命中同一个敌人即可，换枪就是你的连招。',
  '陨星火箭的爆炸无视卫士护盾与重甲——遇到棱晶塔、重锤巨像就切重武器。',
  '按住右键可以用激光引导陨星火箭拐弯，绕过掩体打到后面的目标。',
  '对脚下发射火箭可以火箭跳，快速登上高台。炎核角色不会因此受伤。',
  '弧链会在敌人之间跳跃，还会自动吸附准星附近的目标，是清理裂隙蛛的利器。',
  '穿星狙击一发能穿透 3 个敌人，排成一列的敌人是最好的目标。',
  '回响超载靠输出充能。留到敌群聚集时再按 Q，结束时所有被标记的敌人会一起引爆。',
  '重锤巨像冲锋时侧向冲刺躲开；如果它撞上墙，会眩晕并暴露背后的晶核。',
  '霜晶浮峡：把敌人炸进裂谷会直接击杀。冰面上滑铲速度更快、滑得更远。',
  '熔铸神殿：熔岩喷口爆发前地面会亮起红圈。站在上面会被抛上高处——敌人则会被烧伤。',
  '热量满了会锁枪：按 R 快速散热，或者直接换一把枪——每把枪的热量是独立的。',
  '画面卡顿？在「设置 · 画质」里切到「流畅」预设，或开启自适应分辨率。',
  '单人模式下，休整阶段按 Enter 可以直接开始下一波。',
];
const ENEMY_INFO = [
  ['shard', '#bfe9ff', '碎片蜂', '高速飞行的晶体无人机，成群出现，发射小光弹。', '节律点射眼部弱点'],
  ['skitter', '#b7f08a', '裂隙蛛', '成群冲锋的地面单位，伏低后扑咬。生命很低但数量多。', '扑来时 F 格挡；弧链 / 疾风 / 弧光扫群'],
  ['bomber', '#ff9f6e', '爆裂蜂', '自杀式冲锋，靠近后爆炸。射爆它也会伤及周围敌人。', '按 F 或弧光震波击飞'],
  ['warden', '#e8dcff', '棱镜卫士', '正面护盾免疫，缓慢推进并汲取核心能量。', '绕后打晶体 / 爆炸 / 弧链 / 偏转重炮'],
  ['weaver', '#ffd27a', '织光者', '远程悬浮，红色瞄准线锁定 1.5 秒后发射激光。', '穿星狙击；断视线或偏转'],
  ['spire', '#ffd0a0', '棱晶塔', '从天而降的炮台，三连发光弹。塔身重甲（-65%）。', '打顶部晶体，或用爆炸'],
  ['phantom', '#c9a6ff', '相位刺客', '隐身闪现接近，现形后发动冲刺斩击。雷达上不可见。', '听声辨位，冲刺时格挡'],
  ['juggernaut', '#d6c4ff', '重锤巨像', '正面重甲的重型单位：蓄力冲锋 + 近身地震波。会汲取核心。', '侧闪让它撞墙，打背部晶核'],
  ['aegis', '#9ff4ff', '护盾祭司', '为附近 3 个敌人张开护盾，减伤 70%。', '优先击杀，打头顶晶冠'],
  ['boss', '#c27bff', '棱镜巨像', '三枚环绕晶核 + 环形弹幕 + 地面冲击波 + 召唤。', '弹幕后打晶核，冲击波跳'],
];
const ENEMY_SVG = {
  shard: '<path d="M17 3 L25 17 L17 31 L9 17 Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="17" r="3" fill="currentColor"/>',
  bomber: '<circle cx="17" cy="17" r="7" fill="currentColor"/><path d="M17 3v6M17 25v6M3 17h6M25 17h6M7 7l4 4M23 23l4 4M27 7l-4 4M7 27l4-4" stroke="currentColor" stroke-width="2"/>',
  warden: '<path d="M6 10 Q17 2 28 10 L28 20 Q17 32 6 20 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M17 9 L22 17 L17 25 L12 17Z" fill="currentColor"/>',
  weaver: '<circle cx="17" cy="15" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="15" r="3" fill="currentColor"/><path d="M12 25l-2 7M17 25v7M22 25l2 7" stroke="currentColor" stroke-width="2"/>',
  phantom: '<path d="M17 3 L21 14 L17 31 L13 14 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 8 L12 20 M28 8 L22 20" stroke="currentColor" stroke-width="2.5"/>',
  aegis: '<circle cx="17" cy="17" r="12" fill="none" stroke="currentColor" stroke-width="2"/><path d="M17 8 L21 17 L17 26 L13 17Z" fill="currentColor"/><path d="M17 2v4" stroke="currentColor" stroke-width="2"/>',
  boss: '<path d="M17 2 L30 11 L26 28 L8 28 L4 11 Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="16" r="4" fill="currentColor"/><circle cx="5" cy="22" r="2" fill="currentColor"/><circle cx="29" cy="22" r="2" fill="currentColor"/>',
  skitter: '<ellipse cx="17" cy="18" rx="7" ry="5" fill="currentColor"/><path d="M10 16 L3 10 M10 19 L2 19 M10 22 L4 28 M24 16 L31 10 M24 19 L32 19 M24 22 L30 28" stroke="currentColor" stroke-width="2"/>',
  spire: '<path d="M11 31 L13 9 L21 9 L23 31 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M17 1 L21 6 L17 11 L13 6 Z" fill="currentColor"/>',
  juggernaut: '<path d="M7 12 Q17 4 27 12 L28 24 L6 24 Z" fill="none" stroke="currentColor" stroke-width="2"/><rect x="12" y="13" width="10" height="3" fill="currentColor"/><path d="M10 24 v7 M24 24 v7" stroke="currentColor" stroke-width="3"/>',
};
// 玩法指南：每个机制的定位与用途
const GUIDE = [
  ['节律射击', '核心输出', '每把枪都有节律间隔。准星外圈收拢变金时开火 = 完美射击：伤害 +60%、零散布、热量减半，连续完美还会叠加伤害。它决定你的 DPS 上限——不要按住乱扫。'],
  ['武器三槽', '应对不同敌人', '主武器（流明 / 疾风 / 弧光）负责持续输出；副武器（棱镜 / 穿星）负责精准点杀高价值目标；重武器（陨星 / 弧链）专门对付装甲与成群敌人。出击前在「角色 · 配装」里搭配。'],
  ['共鸣', '换枪连招 ×2', '两把不同武器（或两名队友）在 1.5 秒内命中同一个敌人 → 该次伤害 ×2，并连锁伤害周围敌人。打法：重武器开路 → 立刻切枪补刀。'],
  ['偏转 F', '防守反击', '敌方光弹、爆裂蜂、裂隙蛛扑咬、织光者激光、刺客斩击，都能在命中前一刻按 F 偏转或格挡。偏转光弹伤害 ×3 且能打穿护盾。这是减少受伤的主要手段。'],
  ['回响超载 Q', '清场大招', '输出、完美射击、偏转、共鸣都会充能。释放后周围时间减缓、所有射击都是完美射击且不产生热量；结束时引爆期间造成的伤害。留给敌群或首领。'],
  ['棱镜雷 G', '破盾控制', '范围爆炸，击碎卫士护盾、让卫士和祭司眩晕 3 秒、切断祭司护盾、显形刺客。用来"开门"，不是用来输出。'],
  ['热量与散热 R', '资源管理', '每把枪热量独立。过热会锁枪 1.6 秒；按 R 快速散热（0.6 秒）或直接换枪。超载期间与超频补给期间几乎不产生热量。'],
  ['爆炸与装甲', '克制关系', '卫士护盾、棱晶塔塔身、重锤巨像正面都会大幅减伤，但爆炸（陨星、棱镜雷、碎晶爆裂）无视这些防护。'],
  ['回响芯片', '局内成长', '每清一波可选一枚芯片，部分可叠加等级（射速、热量、伤害等）。围绕你的角色和配装去选，比如炎核拿「高爆装药」「余震」。'],
  ['补给', '战场节奏', '绿色愈合晶体 +35 生命；金色超频核心 8 秒伤害 +35%、射速 +15%、几乎不产热；青色超载电池充能 +40%。精英敌人死亡必掉补给。'],
  ['角色被动', '决定打法', '织律强化节律；铁卫更耐打、重武器更强；疾影机动与冲刺后射速；炎核爆炸专精且火箭跳无伤；镜心偏转回血并为队友回血。'],
  ['地图机制', '因地制宜', '黄昏浮庭：跳板与高台。霜晶浮峡：裂谷可以把敌人炸下去直接击杀，冰面滑铲加速。熔铸神殿：熔岩池持续灼烧，喷口周期爆发——敌我皆伤，也能把你弹上高处。'],
  ['战役 / 无尽', '两种目标', '战役 10 波，每波引入一个新威胁，第 10 波为首领。无尽模式敌人逐波变强，每 10 波一次首领，每波结束核心回复 15%，比拼能坚持多少波。'],
];
const GFX_LABEL = { low: '流畅', mid: '均衡', high: '精美', ultra: '极致', custom: '自定义' };
const Menu = {
  init() {
    if (!settings.name) { settings.name = '旅人' + randi(100, 999); saveSettings(); }
    $('inName').value = settings.name;
    $('inName').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 12) || '旅人'; saveSettings(); });
    const bindRange = (id, vid, key, fmt, after) => {
      const el = $(id); el.value = settings[key]; $(vid).textContent = fmt(settings[key]);
      el.addEventListener('input', () => { settings[key] = +el.value; $(vid).textContent = fmt(settings[key]); saveSettings(); after && after(); });
    };
    bindRange('sSens', 'vSens', 'sens', v => v.toFixed(2));
    bindRange('sFov', 'vFov', 'fov', v => v.toFixed(0));
    bindRange('sVol', 'vVol', 'vol', v => Math.round(v * 100), () => Audio.setVolume(settings.vol));
    bindRange('sMus', 'vMus', 'mus', v => Math.round(v * 100), () => Audio.setMusic(settings.mus));
    bindRange('sShake', 'vShake', 'shake', v => Math.round(v * 100));
    bindRange('sTSens', 'vTSens', 'tsens', v => v.toFixed(2));
    bindRange('pSens', 'pvSens', 'sens', v => v.toFixed(2));
    bindRange('pTSens', 'pvTSens', 'tsens', v => v.toFixed(2));
    bindRange('pVol', 'pvVol', 'vol', v => Math.round(v * 100), () => Audio.setVolume(settings.vol));
    $('sNums').value = settings.nums; $('sNums').addEventListener('change', e => { settings.nums = e.target.value; saveSettings(); });
    $('sAlt').value = settings.altKey; $('sAlt').addEventListener('change', e => { settings.altKey = e.target.value; saveSettings(); Weapons.select(Weapons.slot, true); });
    this.initGfx();
    // 标签页
    const tabs = ['tabPlay', 'tabLoadout', 'tabArmory', 'tabGuide', 'tabSettings', 'lobby'];
    this.show = id => { if (id === 'mainPanel') id = 'tabPlay'; tabs.forEach(t => $(t).classList.toggle('hidden', t !== id)); document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === id)); document.querySelector('.nav').style.visibility = id === 'lobby' ? 'hidden' : ''; if (id === 'tabPlay') this.renderSummary(); };
    document.querySelectorAll('.nav button').forEach(b => b.addEventListener('click', () => { Audio.ui(true); this.show(b.dataset.tab); }));
    this.buildArmory(); this.buildGuide(); this.buildLoadout();
    // 出击配置：地图 / 模式 / 难度（单人与房主共用）
    let d0 = 1; try { d0 = clamp(+(localStorage.getItem('echo_diff') ?? 1), 0, 2); } catch (e) {}
    G.diff = d0; G.endless = settings.endless === 1; G.map = World.mapId || 'atrium';
    this.buildOps();
    $('bSolo').onclick = () => { Audio.ui(true); Game.startSolo(); };
    $('bEditLoad').onclick = () => { Audio.ui(true); this.show('tabLoadout'); };
    $('bResetHints').onclick = () => { Hints.reset(); Audio.ui(true); $('bResetHints').textContent = '新手引导已重置 ✓'; };
    const host = async mode => {
      Audio.ui(true); this.msg('正在创建房间…');
      try {
        const code = await Net.host(mode);
        $('lobbyCode').textContent = code; $('lobbyMode').textContent = mode === 'coop' ? '协同守望 · 1–4 人合作' : '对决 · 2–6 人自由混战';
        $('bStart').classList.remove('hidden'); this.show('lobby'); this.msg(''); this.lobbyMsg('好友在「出击」页输入房间码即可加入');
        this.renderLobbyCfg();
      } catch (e) { this.msg(e.message); Net.leave(); }
    };
    $('bHostCoop').onclick = () => host('coop');
    $('bHostPvp').onclick = () => host('pvp');
    $('bJoin').onclick = async () => {
      const code = $('inCode').value.trim().toUpperCase();
      if (code.length !== 5) { this.msg('请输入 5 位房间码'); return; }
      Audio.ui(true); this.msg('正在连接房间 ' + code + ' …');
      try {
        await Net.join(code);
        $('lobbyCode').textContent = code; $('lobbyMode').textContent = G.mode === 'coop' ? '协同守望' : '对决';
        $('bStart').classList.add('hidden'); this.show('lobby'); this.msg(''); this.lobbyMsg('已加入 · 等待房主开始'); this.renderLobbyCfg();
      } catch (e) { this.msg(e.message); Net.leave(); }
    };
    $('bStart').onclick = () => { Audio.ui(true); if (G.mode === 'pvp' && Net.roster.length < 2) { this.lobbyMsg('对决至少需要 2 名玩家'); return; } Game.hostStart(); };
    $('bCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(Net.code).then(() => this.lobbyMsg('已复制房间码 ' + Net.code)).catch(() => {}); };
    $('bLeave').onclick = () => { Audio.ui(true); Net.leave(); this.show('tabPlay'); };
    Net.onLobby = list => {
      const n = G.mode === 'pvp' ? 6 : 4; let html = '';
      for (let i = 0; i < n; i++) { const r = list[i], ch = r ? charById(r.ch) : null; html += r ? `<div class="slot on"><i style="background:${r.color}"></i>${esc(r.name)}<small><b style="color:${ch.color}">${ch.name}</b>${r.id === 'host' ? ' · 房主' : ''}${r.id === G.myId ? ' · 你' : ''}</small></div>` : '<div class="slot"><i style="border:1px solid rgba(255,255,255,.3)"></i>等待加入…</div>'; }
      $('lobbyList').innerHTML = html;
    };
    $('bResume').onclick = () => Game.lock();
    $('bQuit').onclick = () => Game.quitToMenu();
    $('bOverBack').onclick = () => Game.quitToMenu();
    $('bOverAgain').onclick = () => { Audio.ui(true); $('over').classList.add('hidden'); Game.startSolo(); };
    $('resumeHint').onclick = () => Game.lock();
    document.querySelectorAll('.btn,.mode,.nav button,.opt').forEach(b => b.addEventListener('mouseenter', () => Audio.ui(false)));
    // 提示轮播
    let ti = randi(0, TIPS.length - 1);
    const tip = () => { $('tips').innerHTML = `<b>TIP</b>${TIPS[ti++ % TIPS.length]}`; };
    tip(); setInterval(tip, 7000);
    this.renderSummary();
    this.checkNet();
  },
  loadout() {
    const c = charById(settings.char); let l = settings.loadout;
    if (!Array.isArray(l) || l.length !== 3 || l.some((id, i) => !SLOTS[i].ids.includes(id))) l = c.loadout;
    return l.slice();
  },
  // —— 出击配置 ——
  buildOps() {
    $('mapPick').innerHTML = MAPS.map(m => `<button class="opt map" data-map="${m.id}" style="--mc:${m.color}"><b>${m.name}</b><small>${m.en}</small><span>${m.feature.join(' · ')}</span></button>`).join('');
    document.querySelectorAll('#mapPick .opt').forEach(b => b.onclick = () => { Audio.ui(true); this.setMap(b.dataset.map); });
    document.querySelectorAll('#modePick .opt').forEach(b => b.onclick = () => { Audio.ui(true); this.setEndless(b.dataset.m === 'endless'); });
    document.querySelectorAll('#diffs button').forEach(b => b.onclick = ev => { ev.stopPropagation(); Audio.ui(true); this.setDiff(+b.dataset.d); });
    this.refreshOps();
  },
  setMap(id) {
    if (G.online && !G.isHost) return;
    G.map = id; settings.map = id; saveSettings();
    if (G.state !== 'playing') World.loadMap(id);
    this.refreshOps(); this.pushLobby();
  },
  setEndless(on) { if (G.online && !G.isHost) return; G.endless = on; settings.endless = on ? 1 : 0; saveSettings(); this.refreshOps(); this.pushLobby(); },
  setDiff(d) { if (G.online && !G.isHost) return; G.diff = d; try { localStorage.setItem('echo_diff', d); } catch (e) {} this.refreshOps(); this.pushLobby(); },
  refreshOps() {
    document.querySelectorAll('[data-map]').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
    document.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', (b.dataset.m === 'endless') === G.endless));
    document.querySelectorAll('[data-d]').forEach(b => b.classList.toggle('on', +b.dataset.d === G.diff));
    const m = mapById(G.map); $('mapDesc').innerHTML = `<b style="color:${m.color}">${m.name}</b> · ${m.desc}`;
    this.showBest();
  },
  lobbyCfg() { return { t: 'lobby', map: G.map, en: G.endless ? 1 : 0, diff: G.diff }; },
  pushLobby() { if (G.online && G.isHost) Net.send(this.lobbyCfg()); this.renderLobbyCfg(); },
  onLobbyCfg(m) { if (G.isHost) return; G.map = m.map; G.endless = !!m.en; G.diff = m.diff; if (G.state !== 'playing') World.loadMap(G.map); this.refreshOps(); this.renderLobbyCfg(); },
  renderLobbyCfg() {
    const box = $('lobbyCfg'); if (!box) return;
    const host = !G.online || G.isHost, coop = G.mode === 'coop';
    box.innerHTML = `<div class="lcRow"><label>地图</label>${MAPS.map(m => `<button class="opt sm" data-map="${m.id}" ${host ? '' : 'disabled'}>${m.name}</button>`).join('')}</div>`
      + (coop ? `<div class="lcRow"><label>模式</label><button class="opt sm" data-m="camp" ${host ? '' : 'disabled'}>战役</button><button class="opt sm" data-m="endless" ${host ? '' : 'disabled'}>无尽</button></div>
      <div class="lcRow"><label>难度</label>${DIFFS.map((d, i) => `<button class="opt sm" data-d="${i}" ${host ? '' : 'disabled'}>${d.n}</button>`).join('')}</div>` : '')
      + `<div class="lcNote">${host ? '房主可调整，所有人同步' : '由房主决定'} · 你的角色：<b style="color:${charById(settings.char).color}">${charById(settings.char).name}</b>（可在主菜单「角色 · 配装」更换）</div>`;
    box.querySelectorAll('[data-map]').forEach(b => b.onclick = () => this.setMap(b.dataset.map));
    box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => this.setEndless(b.dataset.m === 'endless'));
    box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => this.setDiff(+b.dataset.d));
    this.refreshOps();
  },
  renderSummary() {
    const c = charById(settings.char), l = this.loadout();
    $('loadSum').innerHTML = `<div class="ls"><i style="background:${c.color}"></i><b>${c.name}</b><small>${c.role} · ${c.passive}</small></div><div class="lw">${l.map(id => `<span><svg viewBox="0 0 120 40" style="color:${WEAPON_DEFS[id].color}">${WEAPON_SVG[id]}</svg>${WEAPON_DEFS[id].short}</span>`).join('')}</div>`;
  },
  // —— 角色与配装 ——
  buildLoadout() {
    $('charList').innerHTML = CHARACTERS.map(c => `<button class="ccard" data-ch="${c.id}" style="--cc:${c.color}"><div class="cn"><b>${c.name}</b><small>${c.en} · ${c.role}</small></div><div class="cs">生命 <em>${c.hp}</em> · 移速 <em>${Math.round(c.speed * 100)}%</em></div><div class="cp"><b>被动 · ${c.passive}</b>${c.pdesc}</div></button>`).join('');
    document.querySelectorAll('.ccard').forEach(b => b.onclick = () => { Audio.ui(true); settings.char = b.dataset.ch; settings.loadout = null; saveSettings(); this.renderLoadout(); if (G.online) Net.setChar(); });
    $('bLoadReset').onclick = () => { Audio.ui(true); settings.loadout = null; saveSettings(); this.renderLoadout(); };
    this.renderLoadout();
  },
  renderLoadout() {
    document.querySelectorAll('.ccard').forEach(b => b.classList.toggle('on', b.dataset.ch === settings.char));
    const l = this.loadout();
    $('slotList').innerHTML = SLOTS.map((s, i) => `<div class="slotRow"><label>${i + 1} · ${s.name}</label><div class="slotOpts">${s.ids.map(id => { const d = WEAPON_DEFS[id]; return `<button class="opt wpn ${l[i] === id ? 'on' : ''}" data-slot="${i}" data-w="${id}" style="--wc:${d.color}"><svg viewBox="0 0 120 40">${WEAPON_SVG[id]}</svg><b>${d.short}</b><small>${d.role}</small></button>`; }).join('')}</div></div>`).join('');
    document.querySelectorAll('#slotList .wpn').forEach(b => b.onclick = () => { Audio.ui(true); const l2 = this.loadout(); l2[+b.dataset.slot] = b.dataset.w; settings.loadout = l2; saveSettings(); this.renderLoadout(); });
    this.renderSummary();
  },
  buildArmory() {
    $('armoryList').innerHTML = SLOTS.map(s => `<div class="sec2">${s.name}</div>` + s.ids.map(id => { const d = WEAPON_DEFS[id]; return `
      <div class="wcard"><svg viewBox="0 0 120 40" style="color:${d.color}">${WEAPON_SVG[id]}</svg>
        <div><div class="n">${d.short}<small>${d.name.split(' ')[1] || ''} · ${d.en}</small></div>
          ${['伤害', '射速', '操控', '射程'].map((st, k) => `<div class="stat">${st}<i><b style="width:${d.stats[k] * 100}%"></b></i></div>`).join('')}
        </div>
        <div class="ds">${d.role}<br>节律 <em>${d.cadence}s</em> · 弱点 <em>×${d.head}</em> · 热量 <em>${d.heat}</em>${d.splash ? ` · 爆炸 <em>${d.splash}</em>/<em>${d.radius}m</em>` : ''}<br>右键 · <em>${d.altName}</em></div>
      </div>`; }).join('')).join('');
  },
  buildGuide() {
    $('guideList').innerHTML = GUIDE.map(([n, role, d]) => `<div class="gcard"><div class="gh"><b>${n}</b><em>${role}</em></div>${d}</div>`).join('');
    $('intelList').innerHTML = ENEMY_INFO.map(([k, c, n, d, tip]) => `<div class="ecard"><div class="h"><svg viewBox="0 0 34 34" style="color:${c}">${ENEMY_SVG[k]}</svg><b>${n}</b></div>${d}<br>破解：<em>${tip}</em></div>`).join('');
    $('mutList').innerHTML = MUTATORS.map(m => `<div class="ecard"><b style="color:var(--rose)">${m.name}</b><br>${m.desc}</div>`).join('');
    $('chipList').innerHTML = PERKS.map(p => `<div class="chip r${p.r}"><b>${p.ico} ${p.name}${p.max > 1 ? ` <small>最高 ${p.max} 级</small>` : ''}</b>${p.desc}</div>`).join('');
  },
  // —— 画质 ——
  initGfx() {
    const g = GFX.cur;
    const sel = (id, key, conv = Number) => { const el = $(id); el.value = String(g[key]); el.onchange = () => { GFX.set(key, conv(el.value)); this.syncGfx(); }; };
    const rng = (id, vid, key, fmt) => { const el = $(id); el.value = g[key]; $(vid).textContent = fmt(g[key]); el.oninput = () => { $(vid).textContent = fmt(+el.value); }; el.onchange = () => { GFX.set(key, +el.value); this.syncGfx(); }; };
    document.querySelectorAll('[data-gp]').forEach(b => b.onclick = () => { Audio.ui(true); GFX.setPreset(b.dataset.gp); this.syncGfx(); });
    rng('gRes', 'vgRes', 'res', v => Math.round(v * 100) + '%');
    sel('gDpr', 'dpr'); sel('gShadow', 'shadow'); sel('gAA', 'aa'); sel('gFps', 'fps');
    rng('gPart', 'vgPart', 'particles', v => Math.round(v * 100) + '%');
    rng('gView', 'vgView', 'view', v => Math.round(v * 100) + '%');
    sel('gFoliage', 'foliage');
    for (const [id, key] of [['gBloom', 'bloom'], ['gPost', 'post'], ['gAdapt', 'adaptive'], ['gShowFps', 'showFps']]) { const el = $(id); el.checked = !!g[key]; el.onchange = () => { GFX.set(key, el.checked ? 1 : 0); this.syncGfx(); }; }
    $('pGfx').onchange = e => { GFX.setPreset(e.target.value); this.syncGfx(); };
    this.syncGfx();
  },
  syncGfx() {
    const g = GFX.cur;
    document.querySelectorAll('[data-gp]').forEach(b => b.classList.toggle('on', b.dataset.gp === g.preset));
    $('gRes').value = g.res; $('vgRes').textContent = Math.round(g.res * 100) + '%';
    $('gPart').value = g.particles; $('vgPart').textContent = Math.round(g.particles * 100) + '%';
    $('gView').value = g.view; $('vgView').textContent = Math.round(g.view * 100) + '%';
    for (const [id, key] of [['gDpr', 'dpr'], ['gShadow', 'shadow'], ['gAA', 'aa'], ['gFps', 'fps'], ['gFoliage', 'foliage']]) $(id).value = String(g[key]);
    for (const [id, key] of [['gBloom', 'bloom'], ['gPost', 'post'], ['gAdapt', 'adaptive'], ['gShowFps', 'showFps']]) $(id).checked = !!g[key];
    $('gPresetName').textContent = GFX_LABEL[g.preset] || '自定义';
    if (g.preset !== 'custom') $('pGfx').value = g.preset;
    $('gNote').textContent = `设备像素比 ${devicePixelRatio || 1} · 当前渲染 ${Math.round(GFX.pixelRatio() * 100)}%${GFX.dyn < 1 ? '（自适应已降低）' : ''} · 植被 / 装饰密度在切换地图或下一局时生效`;
  },
  async checkNet() {
    const dot = $('netDot'), txt = $('netTxt');
    const ok = await window.__peerReady;
    if (!ok) { dot.style.background = '#ff6a6a'; txt.textContent = '联机组件加载失败 · 仅单人'; return; }
    if (await Net.detect()) { dot.style.background = '#7dffb0'; dot.style.color = '#7dffb0'; txt.textContent = '联机节点在线 · 服务器直连'; return; }
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 6000);
      const r = await fetch('https://0.peerjs.com/peerjs/id?ts=' + Date.now(), { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw 0;
      dot.style.background = '#7dffb0'; dot.style.color = '#7dffb0'; txt.textContent = '联机节点在线';
    } catch (e) { dot.style.background = '#ffb36b'; dot.style.color = '#ffb36b'; txt.textContent = '信令服务器不可达 · 联机可能失败'; }
  },
  showBest() {
    const r = Score.records()[Score.key()], D = DIFFS[G.diff], mode = G.endless ? '无尽' : '战役';
    $('soloBest').textContent = r && r.score ? `${mode} · ${D.n}最佳：第 ${r.wave} 波 · 评级 ${r.grade} · ${r.score.toLocaleString()} 分${r.win ? ' · 已通关' : ''}` : `${mode} · ${D.n} · 生命 ×${D.lives} · 尚无纪录`;
  },
  msg(t) { $('netMsg').textContent = t; },
  lobbyMsg(t) { $('lobbyMsg').textContent = t; }
};
