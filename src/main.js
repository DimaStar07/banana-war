// «БАНАНОВАЯ ВОЙНУШКА» — аркадный тир от первого лица со смешным оружием.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

import { buildWorld, ROOM, PLAYER_START } from './world.js';
import { Grunt, TYPES } from './enemy.js';
import { WEAPONS, buildWeaponModels, projectileMesh, muzzleSprite } from './weapons.js';
import { AudioFX } from './audio.js';

const CFG = {
  eye: 1.62,
  radius: 0.36,
  walk: 4.8,
  sprint: 7.6,
  accel: 14,
  gravity: 24,
  jump: 7.4,
  maxHp: 100,
  waveBreak: 3.0,
  maxAlive: 14,
};

const KILL_LINES = [
  'болванчик улетел в отпуск',
  'косточка в глаз — не повезло',
  'минус один солдат удачи',
  'он больше не смотрит',
  'ути-пути, разлёт',
  'каска не помогла',
  'в цель, товарищ',
  'уничтожен с любовью',
];

let renderer, scene, camera, composer, bloomPass;
let world, audio, views, muzzleLight;
let clock;
const enemies = [];
const projectiles = [];
const particles = [];
const pickups = [];
let explodeMesh = null;

const player = {
  pos: new THREE.Vector3(0, CFG.eye, 16),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  hp: CFG.maxHp,
  onGround: true,
  weapon: 'banana',
  ammo: { banana: Infinity, dick: 6, sausage: 3 },
  reloading: 0,
  fireCd: 0,
  kick: 0,
  bobT: 0,
  shake: 0,
  roll: 0,
  firing: false,
  sprinting: false,
  moving: false,
  hurtFlash: 0,
  invuln: 0,
};

const state = {
  mode: 'boot',
  wave: 0,
  score: 0,
  best: 0,
  kills: 0,
  combo: 0,
  comboT: 0,
  spawnQueue: [],
  spawnTimer: 0,
  waveState: 'idle',
  waveT: 0,
  bannerT: 0,
  time: 0,
  bestWave: 0,
};

const keys = new Set();
const ui = {};
let canvas;

boot();

function boot() {
  canvas = document.getElementById('c');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = false;

  camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 120);
  camera.rotation.order = 'YXZ';
  camera.layers.enable(1);

  world = buildWorld(renderer);
  scene = world.scene;
  audio = new AudioFX();

  buildLighting();
  buildView();
  collectUi();
  bindEvents();
  buildPost();

  explodeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  explodeMesh.visible = false;
  explodeMesh.userData.noHit = true;
  scene.add(explodeMesh);

  for (let i = 0; i < 260; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0x8b0f0f }),
    );
    m.visible = false;
    m.userData = { v: new THREE.Vector3(), life: 0, max: 1 };
    scene.add(m);
    particles.push(m);
  }

  state.best = Number(localStorage.getItem('banana-war-best') || 0);
  state.bestWave = Number(localStorage.getItem('banana-war-wave') || 0);

  clock = new THREE.Clock();
  window.__game = {
    THREE,
    get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; },
    get player() { return player; }, get state() { return state; }, get enemies() { return enemies; },
    get projectiles() { return projectiles; }, get world() { return world; }, get audio() { return audio; },
    get particles() { return particles; }, get pickups() { return pickups; }, get views() { return views; },
    startRun, nextWave, spawnEnemy, spawnWaveEnemy, shoot, update, pickWeapon,
    renderOnce() { composer.render(); },
    setMode: (m) => { state.mode = m; },
    step(seconds = 1, dt = 1 / 60) {
      const n = Math.max(1, Math.round(seconds / dt));
      for (let i = 0; i < n; i++) update(dt, clock.elapsedTime + i * dt);
      return n;
    },
    async capture(name = 'shot') {
      renderer.setAnimationLoop(null);
      composer.render();
      const url = canvas.toDataURL('image/jpeg', 0.86);
      await fetch('/capture?name=' + encodeURIComponent(name), { method: 'POST', body: url });
      renderer.setAnimationLoop(tick);
      return url.length;
    },
    bench(frames = 6) {
      renderer.setAnimationLoop(null);
      const gl = renderer.getContext();
      composer.render(); gl.finish();
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) { composer.render(); gl.finish(); }
      const ms = +((performance.now() - t0) / frames).toFixed(1);
      renderer.setAnimationLoop(tick);
      return ms;
    },
  };

  window.addEventListener('resize', onResize);
  ui.boot.classList.add('hidden');
  setMode('title');
  attract();
  renderer.setAnimationLoop(tick);
}

function buildLighting() {
  // налобный фонарь — чтобы болванчики читались
  const torch = new THREE.SpotLight(0xfff2d8, 70, 40, 0.55, 0.65, 1.35);
  torch.position.set(0, 0, 0);
  torch.target.position.set(0, 0, -6);
  camera.add(torch, torch.target);

  // подсветка оружия (слой 1)
  const key = new THREE.PointLight(0xfff0d8, 0.085, 1.6, 2);
  key.position.set(0.25, 0.3, -0.35);
  key.layers.set(1);
  camera.add(key);
  const rim = new THREE.PointLight(0x9fc4ff, 0.05, 1.6, 2);
  rim.position.set(-0.3, 0.1, -0.1);
  rim.layers.set(1);
  camera.add(rim);

  muzzleLight = new THREE.PointLight(0xffd090, 0, 8, 2);
  muzzleLight.position.set(0.2, -0.1, -0.5);
  muzzleLight.layers.enable(0);
  muzzleLight.layers.enable(1);
  camera.add(muzzleLight);
  scene.add(camera);
}

function buildView() {
  views = buildWeaponModels(camera);
  for (const key of Object.keys(views)) {
    const v = views[key];
    v.sprite = muzzleSprite(key === 'sausage' ? 0xffb060 : key === 'dick' ? 0xfff6e0 : 0xfff0c0);
    v.sprite.position.copy(v.muzzle);
    v.sprite.visible = false;
    v.group.add(v.sprite);
    v.group.position.set(0.24, -0.22, -0.62);
    if (key === 'sausage') {
      v.group.position.set(0.22, -0.19, -0.55);
      v.group.scale.setScalar(0.58);
    }
    if (key === 'banana') {
      v.group.position.set(0.20, -0.17, -0.50);
      v.group.rotation.set(0.06, 0.18, -0.1);
      v.group.scale.setScalar(0.34);
    }
    if (key === 'dick') {
      v.group.position.set(0.21, -0.17, -0.50);
      v.group.rotation.set(0.04, 0.14, 0);
      v.group.scale.setScalar(0.62);
    }
  }
  showWeapon('banana');
}

function showWeapon(key) {
  for (const k of Object.keys(views)) views[k].group.visible = k === key;
}

function collectUi() {
  const $ = (id) => document.getElementById(id);
  ui.boot = $('boot');
  ui.title = $('title');
  ui.hud = $('hud');
  ui.dead = $('dead');
  ui.pause = $('pause');
  ui.startBtn = $('startBtn');
  ui.retryBtn = $('retryBtn');
  ui.resumeBtn = $('resumeBtn');
  ui.hpFill = $('hpFill');
  ui.hpNum = $('hpNum');
  ui.score = $('score');
  ui.wave = $('wave');
  ui.combo = $('combo');
  ui.ammo = $('ammo');
  ui.weaponName = $('weaponName');
  ui.banner = $('banner');
  ui.feed = $('feed');
  ui.hitmark = $('hitmark');
  ui.dmg = $('dmg');
  ui.slots = [...document.querySelectorAll('.slot')];
  ui.deadScore = $('deadScore');
  ui.deadWave = $('deadWave');
  ui.deadBest = $('deadBest');
  ui.bestTag = $('bestTag');
}

function bindEvents() {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Digit1') pickWeapon('banana');
    if (e.code === 'Digit2') pickWeapon('dick');
    if (e.code === 'Digit3') pickWeapon('sausage');
    if (e.code === 'KeyR') startReload();
    if (e.code === 'Space' && state.mode === 'playing') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) player.firing = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) player.firing = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (state.mode !== 'playing') return;
    if (document.pointerLockElement !== canvas) return;
    player.yaw -= e.movementX * 0.0022;
    player.pitch -= e.movementY * 0.0022;
    player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
  });

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas && state.mode === 'playing') setMode('paused');
  });

  ui.startBtn.addEventListener('click', () => { audio.start(); startRun(); });
  ui.retryBtn.addEventListener('click', () => { audio.start(); startRun(); });
  ui.resumeBtn.addEventListener('click', () => { setMode('playing'); lock(); });
  canvas.addEventListener('click', () => { if (state.mode === 'playing') lock(); });
  window.addEventListener('blur', () => { keys.clear(); player.firing = false; });
}

function lock() {
  try { canvas.requestPointerLock(); } catch (e) { /* браузер может отказать */ }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}

function buildPost() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.26, 0.55, 1.05);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));
}

function setMode(mode) {
  state.mode = mode;
  ui.title.classList.toggle('hidden', mode !== 'title');
  ui.hud.classList.toggle('hidden', mode !== 'playing');
  ui.dead.classList.toggle('hidden', mode !== 'dead');
  ui.pause.classList.toggle('hidden', mode !== 'paused');
  if (mode !== 'playing' && document.pointerLockElement === canvas) document.exitPointerLock();
  renderer.toneMappingExposure = mode === 'title' ? 1.32 : 1.08;
  if (mode === 'title') {
    if (state.best > 0) {
      ui.bestTag.textContent = `лучший счёт: ${state.best}`;
      ui.bestTag.classList.remove('hidden');
    }
  }
  if (mode === 'dead') {
    ui.deadScore.textContent = String(state.score);
    ui.deadWave.textContent = String(state.wave);
    ui.deadBest.textContent = String(state.best);
  }
}

function startRun() {
  for (const e of enemies) e.dispose(scene);
  enemies.length = 0;
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  for (const p of pickups) scene.remove(p.mesh);
  pickups.length = 0;

  player.pos.set(0, CFG.eye, 15);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = 0;
  player.hp = CFG.maxHp;
  player.ammo = { banana: Infinity, dick: 6, sausage: 3 };
  player.reloading = 0;
  player.fireCd = 0;
  player.kick = 0;
  player.shake = 0;
  player.hurtFlash = 0;
  player.invuln = 0;

  state.wave = 0;
  state.score = 0;
  state.kills = 0;
  state.combo = 0;
  state.comboT = 0;
  state.spawnQueue = [];
  state.spawnTimer = 0;
  state.waveState = 'idle';
  state.waveT = 0;
  ui.feed.innerHTML = '';
  ui.dmg.style.opacity = '0';

  pickWeapon('banana', true);
  setMode('playing');
  lock();
  audio.resume();
  nextWave();
}

// ---------- волны ----------

function attract() {
  // живой фон под титульным экраном: трое стоят в зале, камера медленно плывёт
  for (const [x, z] of [[-2.4, 1.0], [1.7, -3.4], [4.1, 6.2]]) {
    const e = spawnEnemy('grunt', new THREE.Vector3(x, 0, z));
    e.speed = 0;
    e.attackCd = 999;
  }
  player.pos.set(0, CFG.eye, 16);
  player.yaw = 0;
  player.pitch = -0.02;
}

function nextWave() {
  state.wave++;
  state.bestWave = Math.max(state.bestWave, state.wave);
  localStorage.setItem('banana-war-wave', String(state.bestWave));

  const count = 4 + Math.round(state.wave * 2.2);
  state.spawnQueue = [];
  for (let i = 0; i < count; i++) state.spawnQueue.push(pickType(state.wave));
  state.waveState = 'spawning';
  state.spawnTimer = 0.5;
  state.waveT = 0;

  const subs = [
    'они уже близко',
    'держись, солдат',
    'каски не спасут',
    'стреляй в глаза',
    'банановый ад',
  ];
  banner(`ВОЛНА ${state.wave}`, subs[(state.wave - 1) % subs.length]);
  audio.waveHorn();
}

function pickType(wave) {
  const r = Math.random();
  if (wave >= 4 && r < 0.16) return 'brute';
  if (wave >= 2 && r < 0.45) return 'runner';
  if (wave >= 6 && r < 0.55) return 'brute';
  return 'grunt';
}

function spawnWaveEnemy() {
  const type = state.spawnQueue.shift();
  if (!type) return null;
  return spawnEnemy(type);
}

function spawnEnemy(type = 'grunt', position = null) {
  const pts = world.spawnPoints;
  let p = position;
  if (!p) {
    let best = pts[0];
    let bestD = -1;
    for (let i = 0; i < 4; i++) {
      const cand = pts[(Math.random() * pts.length) | 0];
      const d = cand.distanceTo(player.pos);
      if (d > bestD) { bestD = d; best = cand; }
    }
    p = best.clone();
  }
  const e = new Grunt(scene, type, p);
  enemies.push(e);
  return e;
}

// ---------- оружие ----------

function pickWeapon(key, silent = false) {
  if (!WEAPONS[key]) return;
  if (state.mode !== 'playing' && !silent) return;
  if (player.reloading > 0) return;
  player.weapon = key;
  player.fireCd = Math.max(player.fireCd, 0.12);
  showWeapon(key);
  updateSlots();
  if (!silent) audio.switchWeapon();
}

function updateSlots() {
  for (const el of ui.slots) el.classList.toggle('on', el.dataset.key === player.weapon);
}

function startReload() {
  const w = WEAPONS[player.weapon];
  if (w.mag === Infinity) return;
  if (player.reloading > 0) return;
  if (player.ammo[w.key] >= w.mag) return;
  player.reloading = w.reload;
  audio.reload();
}

function shoot() {
  const w = WEAPONS[player.weapon];
  if (player.fireCd > 0 || player.reloading > 0 || state.mode !== 'playing') return;
  if (w.mag !== Infinity && player.ammo[w.key] <= 0) {
    startReload();
    return;
  }
  player.fireCd = w.interval;
  if (w.mag !== Infinity) player.ammo[w.key]--;

  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const origin = camera.position.clone().addScaledVector(dir, 0.35);

  for (let i = 0; i < w.pellets; i++) {
    const d = dir.clone();
    if (w.spread) {
      d.x += (Math.random() - 0.5) * w.spread * 2;
      d.y += (Math.random() - 0.5) * w.spread * 2;
      d.z += (Math.random() - 0.5) * w.spread * 2;
      d.normalize();
    }
    fireProjectile(w, origin, d);
  }

  player.kick = Math.min(2.2, player.kick + w.kick);
  player.shake = Math.min(1, player.shake + w.kick * 0.35);
  muzzleLight.intensity = 22;
  const v = views[player.weapon];
  if (v && v.sprite) {
    v.sprite.visible = true;
    v.sprite.material.rotation = Math.random() * 6.28;
    v.spriteT = 0.055;
  }
  if (w.sound === 'seed') audio.seed();
  else if (w.sound === 'goo') audio.goo();
  else audio.launch();

  if (w.mag !== Infinity && player.ammo[w.key] <= 0) startReload();
}

function fireProjectile(w, origin, dir) {
  const mesh = projectileMesh(w.key);
  mesh.position.copy(origin);
  scene.add(mesh);
  projectiles.push({
    mesh,
    key: w.key,
    pos: origin.clone(),
    vel: dir.clone().multiplyScalar(w.speed),
    gravity: w.gravity,
    damage: w.damage,
    splash: w.splash || 0,
    splashDamage: w.splashDamage || 0,
    life: 3.5,
    radius: w.key === 'banana' ? 0.14 : w.key === 'dick' ? 0.22 : 0.26,
    fromPlayer: true,
  });
}

// ---------- обновление ----------

function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  update(dt, clock.elapsedTime);
  composer.render();
}

function update(dt, t) {
  if (state.mode === 'playing') {
    state.time += dt;
    updatePlayer(dt);
    updateWeaponState(dt);
  } else {
    player.firing = false;
  }

  updateProjectiles(dt);
  updateEnemies(dt);
  updateParticles(dt);
  updatePickups(dt);
  updateMuzzle(dt);
  updateCamera(dt, t);
  world.update(dt);
  updateHud(dt);

  if (state.mode === 'playing') {
    if (state.comboT > 0) {
      state.comboT -= dt;
      if (state.comboT <= 0) state.combo = 0;
    }
    updateWaves(dt);
    if (player.hp <= 0) die();
  }
}

function updatePlayer(dt) {
  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

  const wish = new THREE.Vector3();
  if (keys.has('KeyW')) wish.add(forward);
  if (keys.has('KeyS')) wish.sub(forward);
  if (keys.has('KeyD')) wish.add(right);
  if (keys.has('KeyA')) wish.sub(right);

  player.moving = wish.lengthSq() > 0.01;
  player.sprinting = keys.has('ShiftLeft') && player.moving;
  const speed = player.sprinting ? CFG.sprint : CFG.walk;
  if (player.moving) wish.normalize().multiplyScalar(speed);

  const accel = player.onGround ? CFG.accel : CFG.accel * 0.35;
  player.vel.x += (wish.x - player.vel.x) * Math.min(1, dt * accel);
  player.vel.z += (wish.z - player.vel.z) * Math.min(1, dt * accel);

  if (keys.has('Space') && player.onGround) {
    player.vel.y = CFG.jump;
    player.onGround = false;
    audio.jump();
  }
  player.vel.y -= CFG.gravity * dt;

  player.pos.addScaledVector(player.vel, dt);

  if (player.pos.y <= CFG.eye) {
    if (!player.onGround && player.vel.y < -4) { audio.land(); player.shake = Math.min(1, player.shake + 0.12); }
    player.pos.y = CFG.eye;
    player.vel.y = 0;
    player.onGround = true;
  }

  collide();

  const sp = Math.hypot(player.vel.x, player.vel.z);
  player.bobT += dt * (2.2 + sp * 1.35);
  player.bobAmp = Math.min(1, sp / CFG.sprint);

  if (player.fireCd > 0) player.fireCd -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  if (player.shake > 0) player.shake = Math.max(0, player.shake - dt * 2.2);
  player.kick = Math.max(0, player.kick - dt * 5.5);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 1.8);

  if (player.firing) shoot();
}

function collide() {
  const p = player.pos;
  const r = CFG.radius;
  const hw = ROOM.w / 2 - r;
  const hl = ROOM.l / 2 - r;
  p.x = Math.max(-hw, Math.min(hw, p.x));
  p.z = Math.max(-hl, Math.min(hl, p.z));

  for (const c of world.colliders) {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const ox = Math.abs(dx) - (c.hw + r);
    const oz = Math.abs(dz) - (c.hd + r);
    if (ox < 0 && oz < 0) {
      if (ox > oz) p.x += dx > 0 ? -ox : ox;
      else p.z += dz > 0 ? -oz : oz;
    }
  }
}

function updateWeaponState(dt) {
  if (player.reloading > 0) {
    player.reloading -= dt;
    if (player.reloading <= 0) {
      player.ammo[player.weapon] = WEAPONS[player.weapon].mag;
      audio.reload();
    }
  }
  // автоматическая перезарядка, когда пусто
  const w = WEAPONS[player.weapon];
  if (w.mag !== Infinity && player.ammo[player.weapon] <= 0 && player.reloading <= 0) startReload();
}

function updateCamera(dt, t) {
  const bobAmp = player.bobAmp || 0;
  const bobY = player.onGround ? Math.sin(player.bobT * 2) * 0.035 * bobAmp : 0;
  const bobX = player.onGround ? Math.sin(player.bobT) * 0.045 * bobAmp : 0;

  const shake = player.shake;
  const sx = (Math.random() - 0.5) * 0.05 * shake;
  const sy = (Math.random() - 0.5) * 0.05 * shake;

  const titleDrift = state.mode === 'title' ? Math.sin(t * 0.075) * 0.13 : 0;
  camera.position.set(
    player.pos.x + bobX * 0.4 + (state.mode === 'title' ? Math.sin(t * 0.05) * 0.35 : 0),
    player.pos.y + bobY + sy * 0.2,
    player.pos.z,
  );
  camera.rotation.set(
    player.pitch + player.kick * 0.035 + sy,
    player.yaw + sx + titleDrift,
    bobX * 0.12 + (Math.random() - 0.5) * 0.02 * shake,
  );

  // покачивание оружия
  const v = views[player.weapon];
  if (v) {
    const sway = Math.sin(player.bobT) * 0.012 * bobAmp;
    const sway2 = Math.sin(player.bobT * 2) * 0.01 * bobAmp;
    const base = v.group.userData.base || (v.group.userData.base = v.group.position.clone());
    const reloadDip = player.reloading > 0 ? Math.sin((1 - player.reloading / WEAPONS[player.weapon].reload) * Math.PI) * 0.14 : 0;
    v.group.position.set(
      base.x + sway,
      base.y - sway2 - reloadDip - player.kick * 0.012,
      base.z + player.kick * 0.05,
    );
    v.group.rotation.x = (v.group.userData.baseRot ? v.group.userData.baseRot.x : 0) - player.kick * 0.05;
  }

  muzzleLight.intensity *= Math.max(0, 1 - dt * 14);
}

function updateMuzzle(dt) {
  for (const k of Object.keys(views)) {
    const v = views[k];
    if (v.spriteT > 0) {
      v.spriteT -= dt;
      if (v.spriteT <= 0) v.sprite.visible = false;
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    const prev = p.pos.clone();
    p.vel.y -= p.gravity * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.mesh.position.copy(p.pos);
    if (p.key === 'sausage') p.mesh.rotation.z += dt * 8;

    let hit = false;

    // враги: проверяем отрезок, чтобы не пролетать сквозь
    for (const e of enemies) {
      if (!e.alive) continue;
      const cy = 1.05 * e.cfg.scale;
      const center = new THREE.Vector3(e.group.position.x, cy, e.group.position.z);
      const t0 = closestT(prev, p.pos, center);
      const closest = prev.clone().lerp(p.pos, t0);
      if (closest.distanceTo(center) < 0.55 * e.cfg.scale + p.radius) {
        const impulse = p.vel.clone().normalize().multiplyScalar(p.key === 'banana' ? 2.2 : 5.5);
        const died = e.hurt(p.damage, impulse);
        blood(p.pos, p.key === 'sausage' ? 18 : 8);
        audio.hit();
        onHit(e, died);
        if (p.splash) explode(p.pos, p.splash, p.splashDamage);
        hit = true;
        break;
      }
    }

    if (!hit) {
      for (const c of world.colliders) {
        if (Math.abs(p.pos.x - c.x) < c.hw + 0.1 && Math.abs(p.pos.z - c.z) < c.hd + 0.1 && p.pos.y < 3) {
          hit = true;
          break;
        }
      }
    }
    if (!hit && (p.pos.y <= 0.04 || p.life <= 0 || Math.abs(p.pos.x) > ROOM.w / 2 || Math.abs(p.pos.z) > ROOM.l / 2)) hit = true;

    if (hit) {
      if (p.splash) explode(p.pos, p.splash, p.splashDamage);
      else { blood(p.pos, 4); audio.hit(); }
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      projectiles.splice(i, 1);
    }
  }
}

function closestT(a, b, p) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const len2 = ab.lengthSq();
  if (len2 < 1e-6) return 0;
  const t = new THREE.Vector3().subVectors(p, a).dot(ab) / len2;
  return Math.max(0, Math.min(1, t));
}

function explode(pos, radius, damage) {
  audio.boom();
  player.shake = Math.min(1.2, player.shake + 0.55);
  explodeMesh.position.copy(pos);
  explodeMesh.scale.setScalar(0.2);
  explodeMesh.material.opacity = 0.9;
  explodeMesh.visible = true;
  explodeMesh.userData.t = 0.32;
  explodeMesh.userData.max = 0.32;
  explodeMesh.userData.radius = radius;

  for (const e of enemies) {
    if (!e.alive) continue;
    const center = new THREE.Vector3(e.group.position.x, 1.0 * e.cfg.scale, e.group.position.z);
    const d = center.distanceTo(pos);
    if (d < radius) {
      const falloff = 1 - d / radius;
      const dir = center.clone().sub(pos).normalize();
      const died = e.hurt(damage * falloff, dir.multiplyScalar(7));
      onHit(e, died);
    }
  }
  blood(pos, 20, 0xffa040);
  for (const p of pickups) p.mesh.position.y += 0;
}

function onHit(e, died) {
  if (died) {
    state.kills++;
    state.combo++;
    state.comboT = 3.2;
    const mult = 1 + Math.min(2.5, (state.combo - 1) * 0.25);
    state.score += Math.round(e.cfg.score * mult);
    blood(e.group.position.clone().setY(1.2 * e.cfg.scale), 12);
    feed(`${e.cfg.name} — ${KILL_LINES[(Math.random() * KILL_LINES.length) | 0]}`);
    audio.splat();
    dropPickup(e.group.position);
  } else {
    markHit();
  }
}

function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const res = e.update(dt, player.pos, world.colliders);
    if (res === 'attack' && state.mode === 'playing') {
      if (player.invuln <= 0) {
        player.hp -= e.cfg.damage;
        player.hurtFlash = 1;
        player.shake = Math.min(1.2, player.shake + 0.45);
        player.invuln = 0.35;
        audio.hurt();
      }
    }
    if (res === 'gone') {
      e.dispose(scene);
      enemies.splice(i, 1);
    }
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    if (!p.visible) continue;
    const d = p.userData;
    d.life -= dt;
    if (d.life <= 0) { p.visible = false; continue; }
    d.v.y -= 11 * dt;
    p.position.addScaledVector(d.v, dt);
    if (p.position.y < 0.03) { p.position.y = 0.03; d.v.y = 0; d.v.x *= 0.7; d.v.z *= 0.7; }
    const k = d.life / d.max;
    p.scale.setScalar(0.4 + k * 0.9);
  }
  if (explodeMesh && explodeMesh.visible) {
    const d = explodeMesh.userData;
    d.t -= dt;
    const k = 1 - Math.max(0, d.t) / d.max;
    explodeMesh.scale.setScalar(0.3 + k * d.radius * 1.15);
    explodeMesh.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (d.t <= 0) explodeMesh.visible = false;
  }
}

function blood(pos, count, color = 0x8b0f0f) {
  let spawned = 0;
  for (const p of particles) {
    if (p.visible) continue;
    p.visible = true;
    p.position.copy(pos);
    p.scale.setScalar(1);
    p.material.color.setHex(color);
    p.userData.life = 0.5 + Math.random() * 0.7;
    p.userData.max = p.userData.life;
    p.userData.v.set(
      (Math.random() - 0.5) * 5,
      1.5 + Math.random() * 4,
      (Math.random() - 0.5) * 5,
    );
    if (++spawned >= count) break;
  }
}

// ---------- подбор -------------------------------------------------

function dropPickup(pos) {
  if (Math.random() > 0.16) return;
  const g = new THREE.Group();
  const b = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.035, 8, 14, Math.PI * 1.4),
    new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0x7a5c00, emissiveIntensity: 0.9, roughness: 0.5 }),
  );
  b.rotation.set(Math.PI / 2, 0, 0.6);
  g.add(b);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    color: 0xffe680, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.set(0.7, 0.7, 0.7);
  g.add(halo);
  g.position.set(pos.x, 0.45, pos.z);
  g.userData.noHit = true;
  scene.add(g);
  pickups.push({ mesh: g, t: Math.random() * 6.28, life: 16 });
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.life -= dt;
    p.t += dt;
    p.mesh.position.y = 0.45 + Math.sin(p.t * 2.4) * 0.09;
    p.mesh.rotation.y += dt * 2.2;
    const d = p.mesh.position.distanceTo(player.pos);
    if (state.mode === 'playing' && d < 1.25) {
      player.hp = Math.min(CFG.maxHp, player.hp + 22);
      audio.pickup();
      scene.remove(p.mesh);
      pickups.splice(i, 1);
      continue;
    }
    if (p.life <= 0) {
      scene.remove(p.mesh);
      pickups.splice(i, 1);
    }
  }
}

// ---------- волны и HUD ----------

function updateWaves(dt) {
  if (state.waveState === 'spawning') {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.spawnQueue.length) {
      state.spawnTimer = Math.max(0.22, 1.0 - state.wave * 0.06);
      if (enemies.length < CFG.maxAlive) spawnWaveEnemy();
    }
    if (!state.spawnQueue.length) state.waveState = 'fight';
  } else if (state.waveState === 'fight') {
    if (!enemies.length) {
      state.waveState = 'break';
      state.waveT = CFG.waveBreak;
      state.score += 250 + state.wave * 100;
      banner(`ВОЛНА ${state.wave} ЗАЧИЩЕНА`, `+${250 + state.wave * 100} очков`);
      audio.waveClear();
    }
  } else if (state.waveState === 'break') {
    state.waveT -= dt;
    if (state.waveT <= 0) nextWave();
  }
}

function banner(title, sub = '') {
  ui.banner.innerHTML = `<b>${title}</b><i>${sub}</i>`;
  ui.banner.classList.remove('hidden');
  ui.banner.style.opacity = '1';
  state.bannerT = 2.2;
}

function feed(text) {
  const el = document.createElement('div');
  el.className = 'feed-line';
  el.textContent = text;
  ui.feed.prepend(el);
  while (ui.feed.children.length > 5) ui.feed.lastChild.remove();
  setTimeout(() => { el.style.opacity = '0'; }, 2600);
  setTimeout(() => el.remove(), 3400);
}

let hitT = 0;
function markHit() {
  hitT = 0.1;
  ui.hitmark.classList.add('on');
}

let lastAmmo = '';
function updateHud(dt) {
  const w = WEAPONS[player.weapon];
  const hpPct = Math.max(0, player.hp / CFG.maxHp);
  ui.hpFill.style.transform = `scaleX(${hpPct.toFixed(3)})`;
  ui.hpFill.style.background = hpPct < 0.3 ? '#e03a2a' : hpPct < 0.6 ? '#e0a02a' : '#8ddc4a';
  ui.hpNum.textContent = String(Math.max(0, Math.round(player.hp)));
  ui.score.textContent = String(state.score);
  ui.wave.textContent = String(state.wave);

  const ammo = player.ammo[player.weapon];
  const ammoStr = w.mag === Infinity ? '∞' : `${ammo}`;
  const label = `${w.title} · ${ammoStr}`;
  if (label !== lastAmmo) {
    ui.ammo.textContent = ammoStr;
    ui.weaponName.textContent = w.title;
    lastAmmo = label;
  }

  ui.combo.textContent = state.combo > 1 ? `x${state.combo}` : '';
  ui.combo.classList.toggle('hidden', state.combo < 2);

  if (state.bannerT > 0) {
    state.bannerT -= dt;
    if (state.bannerT < 0.6) ui.banner.style.opacity = String(Math.max(0, state.bannerT / 0.6));
    if (state.bannerT <= 0) ui.banner.classList.add('hidden');
  }

  if (hitT > 0) {
    hitT -= dt;
    if (hitT <= 0) ui.hitmark.classList.remove('on');
  }

  const dmg = Math.max(player.hurtFlash, hpPct < 0.35 ? 0.25 + Math.sin(performance.now() * 0.006) * 0.1 : 0);
  ui.dmg.style.opacity = String(Math.min(1, dmg * 0.9));
  updateSlots();
}

function die() {
  state.mode = 'dead';
  state.best = Math.max(state.best, state.score);
  localStorage.setItem('banana-war-best', String(state.best));
  audio.death();
  document.exitPointerLock();
  setMode('dead');
}

// ---------- отладка -------------------------------------------------
