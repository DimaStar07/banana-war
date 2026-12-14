// Смешное оружие. Всё процедурное: банан, член-пушка, сосиска-гранатомёт.

import * as THREE from 'three';
import { glowSprite } from './textures.js';

export const WEAPONS = {
  banana: {
    key: 'banana',
    title: 'БАНАН',
    subtitle: 'стреляет косточками',
    damage: 22,
    speed: 62,
    gravity: 4,
    interval: 0.11,
    spread: 0.014,
    pellets: 1,
    mag: Infinity,
    reload: 0,
    kick: 0.55,
    ammoText: '∞',
    sound: 'seed',
    color: 0xffd83a,
  },
  dick: {
    key: 'dick',
    title: 'ЧЛЕН-ПУШКА',
    subtitle: 'плюёт белком, больно',
    damage: 58,
    speed: 38,
    gravity: 5,
    interval: 0.85,
    spread: 0.006,
    pellets: 1,
    mag: 6,
    reload: 1.5,
    kick: 1.0,
    splash: 1.9,
    splashDamage: 26,
    ammoText: '6',
    sound: 'goo',
    color: 0xf2e8d8,
  },
  sausage: {
    key: 'sausage',
    title: 'СОСИСКА',
    subtitle: 'гранатомёт, взрывается',
    damage: 95,
    speed: 27,
    gravity: 13,
    interval: 1.3,
    spread: 0.0,
    pellets: 1,
    mag: 3,
    reload: 2.4,
    kick: 1.6,
    splash: 3.2,
    splashDamage: 70,
    ammoText: '3',
    sound: 'launch',
    color: 0xc4462f,
  },
};

function mat(color, rough = 0.6, metal = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function bananaModel() {
  const g = new THREE.Group();
  const yellow = mat(0xd8b022, 0.72);
  const tip = mat(0x6b4b1c, 0.8);

  const pts = [
    new THREE.Vector3(0, 0, 0.16),
    new THREE.Vector3(0, 0.055, 0.02),
    new THREE.Vector3(0, 0.085, -0.12),
    new THREE.Vector3(0, 0.02, -0.26),
    new THREE.Vector3(0, -0.06, -0.32),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const body = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.031, 10, false), yellow);
  g.add(body);

  // кончики
  const tipA = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.05, 8), tip);
  tipA.position.set(0, 0.005, 0.185);
  tipA.rotation.x = -Math.PI / 2;
  g.add(tipA);
  const tipB = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.045, 8), tip);
  tipB.position.set(0, -0.065, -0.335);
  tipB.rotation.x = Math.PI / 2;
  g.add(tipB);

  // «приклад» — вторая половинка кожуры
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.05), mat(0x2a2416, 0.85));
  grip.position.set(0, -0.055, 0.14);
  g.add(grip);

  return { group: g, muzzle: new THREE.Vector3(0, -0.062, -0.36) };
}

function dickModel() {
  const g = new THREE.Group();
  const skin = mat(0xe3a184, 0.62);
  const darker = mat(0xc98a6f, 0.7);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.30, 14), skin);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, -0.13);
  g.add(shaft);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.066, 16, 12), skin);
  head.scale.set(1, 1, 0.92);
  head.position.set(0, 0, -0.30);
  g.add(head);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 18), darker);
  lip.position.set(0, 0, -0.255);
  g.add(lip);

  // «база» — чтобы читалось как оружие, а не как что-то непонятное
  for (const side of [-1, 1]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), darker);
    ball.position.set(side * 0.042, -0.012, 0.02);
    g.add(ball);
  }
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.07), mat(0x1e1c1a, 0.85));
  grip.position.set(0, -0.10, 0.01);
  grip.rotation.x = -0.22;
  g.add(grip);

  return { group: g, muzzle: new THREE.Vector3(0, 0, -0.38) };
}

function sausageModel() {
  const g = new THREE.Group();
  const skin = mat(0xb8442c, 0.72);
  const skin2 = mat(0x9a3324, 0.78);
  const steel = mat(0x3a3d42, 0.45, 0.6);

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 16), skin);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0, -0.12);
  g.add(tube);

  // перевязки
  for (const z of [-0.28, -0.02, 0.10]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.03, 16), skin2);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0, z);
    g.add(ring);
  }

  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.08, 16), steel);
  mouth.rotation.x = Math.PI / 2;
  mouth.position.set(0, 0, -0.39);
  g.add(mouth);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), mat(0x1e1c1a, 0.85));
  grip.position.set(0, -0.13, -0.04);
  grip.rotation.x = -0.2;
  g.add(grip);

  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 12), steel);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.10, -0.14);
  g.add(scope);

  return { group: g, muzzle: new THREE.Vector3(0, 0, -0.44) };
}

/** Все модели оружия, каждая в своей группе на слое 1 (первый план). */
export function buildWeaponModels(camera) {
  const views = {
    banana: bananaModel(),
    dick: dickModel(),
    sausage: sausageModel(),
  };

  const holder = new THREE.Group();
  for (const key of Object.keys(views)) {
    const v = views[key];
    v.group.visible = false;
    v.group.traverse((o) => {
      o.layers.set(1);
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
    });
    holder.add(v.group);
  }
  camera.add(holder);
  camera.layers.enable(1);
  return views;
}

/** Снаряд: вид зависит от оружия. */
export function projectileMesh(key) {
  if (key === 'banana') {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 8, 6),
      mat(0x3b2f1c, 0.9),
    );
    return m;
  }
  if (key === 'dick') {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf7f1e4, roughness: 0.25, metalness: 0.0, emissive: 0x2a2418, emissiveIntensity: 0.6 }),
    );
    return m;
  }
  const m = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.16, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xa83a26, roughness: 0.7, emissive: 0x2a0a04, emissiveIntensity: 0.8 }),
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

export function muzzleSprite(color = 0xfff0c0) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSprite(),
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    opacity: 0.95,
  }));
  s.scale.set(0.42, 0.42, 0.42);
  return s;
}
