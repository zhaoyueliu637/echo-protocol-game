import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

window.__gameStarted = true;
const V3 = THREE.Vector3, TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const now = () => performance.now() / 1000;
const _v1 = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3();
const UP = new V3(0, 1, 0);

// 全局游戏状态
const G = {
  state: 'loading',          // loading | menu | playing | over
  mode: 'coop',              // coop | pvp
  online: false, isHost: true, myId: 'host',
  time: 0, simTime: 0, timeScale: 1, slowmo: 0, hitstop: 0,
  scene: null, camera: null, renderer: null, composer: null,
  vmScene: null, vmCamera: null,
  enemies: new Map(), projectiles: [], echoes: [], remotes: new Map(),
  core: { hp: 1000, max: 1000, pos: new V3(0, 3.4, 0), alive: true },
  wave: 0, waveState: 'idle', waveTimer: 0, combo: 0, comboT: 0,
  stats: { kills: 0, shots: 0, perfects: 0, resos: 0, deflects: 0, dmg: 0, deaths: 0 },
  pvpScore: new Map(), pvpTarget: 15, diff: 1, score: 0, won: false, map: 'atrium', endless: false,
  locked: false, paused: false,
};

const DEFAULT_SETTINGS = { sens: 1, fov: 92, vol: 0.8, mus: 0.45, name: '', shake: 1, nums: '1', tsens: 1, char: 'lyra', loadout: null, altKey: 'rmb', map: 'atrium', gfx: null };
G.touch = (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1) && 'ontouchstart' in window;
const settings = Object.assign({}, DEFAULT_SETTINGS);
let _saved = {};
try { _saved = JSON.parse(localStorage.getItem('echo_settings') || '{}'); Object.assign(settings, _saved); } catch (e) {}
function saveSettings() { try { localStorage.setItem('echo_settings', JSON.stringify(settings)); } catch (e) {} }

// 射线-AABB（slab），返回 t 或 -1，并写入法线
function rayAABB(o, d, min, max, maxT, nOut) {
  let tmin = 0, tmax = maxT, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z;
    const di = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const mn = i === 0 ? min.x : i === 1 ? min.y : min.z;
    const mx = i === 0 ? max.x : i === 1 ? max.y : max.z;
    if (Math.abs(di) < 1e-9) { if (oi < mn || oi > mx) return -1; continue; }
    const inv = 1 / di;
    let t1 = (mn - oi) * inv, t2 = (mx - oi) * inv, s = -1;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (axis < 0) return -1; // 起点在盒内
  if (nOut) nOut.set(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0);
  return tmin;
}
function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc;
  if (h < 0) return -1;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : (cc < 0 ? 0 : -1);
}
// 点到线段距离平方
function distPointSeg2(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  const t = l2 > 0 ? clamp((apx * abx + apy * aby + apz * abz) / l2, 0, 1) : 0;
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return dx * dx + dy * dy + dz * dz;
}
// 两线段最近距离平方（用于光弹 vs 角色胶囊）
function segSegDist2(p1, q1, p2, q2) {
  const d1 = _v1.subVectors(q1, p1), d2 = _v2.subVectors(q2, p2), r = _v3.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-8 && e <= 1e-8) return r.dot(r);
  if (a <= 1e-8) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-8) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const cx = p1.x + d1.x * s - (p2.x + d2.x * t), cy = p1.y + d1.y * s - (p2.y + d2.y * t), cz = p1.z + d1.z * s - (p2.z + d2.z * t);
  return cx * cx + cy * cy + cz * cz;
}
function randCone(dir, spread, out) {
  if (spread <= 0) return out.copy(dir);
  const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * spread;
  const t1 = _v4.set(0, 1, 0);
  if (Math.abs(dir.y) > 0.95) t1.set(1, 0, 0);
  const right = new V3().crossVectors(dir, t1).normalize();
  const up = new V3().crossVectors(right, dir).normalize();
  return out.copy(dir).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
}
function makeCanvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const r1 = v => Math.round(v * 100) / 100;
