// «Болванчики» — армия, которая лезет из темноты. Глаза-кругляши, каска, дубина.

import * as THREE from 'three';

const SKIN = new THREE.MeshStandardMaterial({ color: 0xd8a172, roughness: 0.78, metalness: 0.02 });
const EYE = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.32, metalness: 0.0 });
const PUPIL = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.25, metalness: 0.1 });
const HELMET = new THREE.MeshStandardMaterial({ color: 0x4f5b45, roughness: 0.55, metalness: 0.35 });
const BOOT = new THREE.MeshStandardMaterial({ color: 0x25211c, roughness: 0.85, metalness: 0.05 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x6d4a24, roughness: 0.82, metalness: 0.02 });

export const TYPES = {
  grunt: {
    hp: 60, speed: 3.1, scale: 1.0, damage: 11, score: 100,
    uniform: 0x3f4a36, name: 'болванчик',
  },
  runner: {
    hp: 32, speed: 5.2, scale: 0.82, damage: 7, score: 150,
    uniform: 0x7a2f36, name: 'шустрик',
  },
  brute: {
    hp: 210, speed: 2.1, scale: 1.42, damage: 24, score: 400,
    uniform: 0x33414f, name: 'толстяк',
  },
};

export class Grunt {
  constructor(scene, typeKey, position) {
    const T = TYPES[typeKey] || TYPES.grunt;
    this.type = typeKey || 'grunt';
    this.cfg = T;
    this.hp = T.hp;
    this.maxHp = T.hp;
    this.speed = T.speed;
    this.alive = true;
    this.dying = false;
    this.deadT = 0;
    this.gone = false;
    this.attackCd = 0.4 + Math.random() * 0.5;
    this.stepPhase = Math.random() * 6.28;
    this.hurtT = 0;
    this.flashT = 0;
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3();
    this.radius = 0.42 * T.scale;

    const g = new THREE.Group();
    g.position.copy(position);
    g.position.y = 0;
    g.scale.setScalar(T.scale);

    const uniform = new THREE.MeshStandardMaterial({
      color: T.uniform, roughness: 0.72, metalness: 0.08,
    });
    this.uniformMat = uniform;

    // торс
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.72, 12), uniform);
    torso.position.y = 0.92;
    torso.castShadow = true;
    g.add(torso);

    // жилет
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.44, 0.30), HELMET);
    vest.position.set(0, 1.02, 0.03);
    g.add(vest);

    // голова
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), SKIN);
    head.position.y = 1.44;
    head.castShadow = true;
    g.add(head);

    // глаза-кругляши
    for (const x of [-0.075, 0.075]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), EYE);
      eye.position.set(x, 1.47, 0.148);
      g.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), PUPIL);
      pupil.position.set(x * 0.92, 1.465, 0.203);
      g.add(pupil);
    }

    // каска
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.208, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), HELMET);
    helmet.position.y = 1.50;
    helmet.scale.set(1.05, 1.0, 1.05);
    g.add(helmet);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.028, 16), HELMET);
    brim.position.y = 1.465;
    g.add(brim);

    // брови — чтобы морда была злая, а не милая
    for (const x of [-0.075, 0.075]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.02), PUPIL);
      brow.position.set(x, 1.545, 0.165);
      brow.rotation.z = x < 0 ? -0.42 : 0.42;
      g.add(brow);
    }
    // рот
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.016, 0.02), PUPIL);
    mouth.position.set(0, 1.375, 0.178);
    g.add(mouth);

    // руки
    this.arms = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.235, 1.235, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.42, 10), uniform);
      arm.position.y = -0.21;
      pivot.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), SKIN);
      hand.position.y = -0.44;
      pivot.add(hand);
      pivot.rotation.z = side * 0.10;
      g.add(pivot);
      this.arms.push(pivot);
    }

    // дубина в правой руке
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.60, 10), WOOD);
    bat.position.set(0, -0.50, 0.10);
    bat.rotation.set(1.25, 0, 0);
    this.arms[1].add(bat);
    this.bat = bat;
    this.batRest = 1.25;

    // ноги
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.62, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.55, 8), uniform);
      leg.position.y = -0.275;
      hip.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.22), BOOT);
      boot.position.set(0, -0.56, 0.04);
      hip.add(boot);
      g.add(hip);
      this.legs.push(hip);
    }

    this.group = g;
    scene.add(g);
  }

  /** @returns {'walk'|'attack'|'dead'|'gone'} */
  update(dt, playerPos, colliders) {
    if (!this.alive) return this.updateDead(dt);

    this.attackCd -= dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.uniformMat.emissive = new THREE.Color(0xff5533);
      this.uniformMat.emissiveIntensity = Math.max(0, this.flashT) * 2.2;
    }

    const toP = new THREE.Vector3().subVectors(playerPos, this.group.position);
    toP.y = 0;
    const dist = toP.length();
    const dir = dist > 0.001 ? toP.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);

    // разбегаемся, чтобы не слипаться
    let moving = true;
    const wantSpeed = (this.attackCd > 0 && dist < 1.9) ? this.speed * 0.15 : this.speed;
    this.vel.lerp(dir.multiplyScalar(wantSpeed), Math.min(1, dt * 6));
    this.group.position.addScaledVector(this.vel, dt);

    // поворот на игрока
    const targetYaw = Math.atan2(toP.x, toP.z);
    let dy = targetYaw - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.group.rotation.y += dy * Math.min(1, dt * 7);

    // ходьба
    const sp = this.vel.length();
    this.stepPhase += dt * (2.2 + sp * 2.6);
    const swing = Math.sin(this.stepPhase);
    this.legs[0].rotation.x = swing * 0.55;
    this.legs[1].rotation.x = -swing * 0.55;
    this.arms[0].rotation.x = -swing * 0.42;
    this.arms[1].rotation.x = swing * 0.30 - 0.25;
    this.group.position.y = Math.abs(Math.sin(this.stepPhase)) * 0.045 * (0.5 + sp * 0.4);
    this.group.rotation.z = Math.sin(this.stepPhase) * 0.02;

    // удар дубиной
    if (this.attackCd <= 0 && dist < 1.65) {
      this.attackCd = 1.15;
      this.bat.rotation.x = 0.12;
      this.swingT = 0.2;
      return 'attack';
    }
    if (this.swingT > 0) {
      this.swingT -= dt;
      if (this.swingT <= 0) this.bat.rotation.x = this.batRest;
    }

    this.pushOut(colliders);
    return 'walk';
  }

  updateDead(dt) {
    if (this.gone) return 'gone';
    this.deadT += dt;
    this.group.position.addScaledVector(this.vel, dt);
    this.vel.y -= 13 * dt;
    this.vel.multiplyScalar(1 - Math.min(1, dt * 0.9));
    this.group.position.y = Math.max(0.0, this.group.position.y + this.vel.y * dt);
    if (this.group.position.y <= 0 && this.vel.y < 0) {
      this.vel.y *= -0.35;
      this.vel.x *= 0.7;
      this.vel.z *= 0.7;
      if (Math.abs(this.vel.y) < 0.6) this.vel.y = 0;
    }
    this.group.rotation.x += this.spin.x * dt;
    this.group.rotation.z += this.spin.z * dt;
    this.spin.multiplyScalar(1 - Math.min(1, dt * 1.6));

    if (this.deadT > 1.4) {
      const k = Math.min(1, (this.deadT - 1.4) / 1.2);
      this.group.scale.setScalar(Math.max(0.001, this.cfg.scale * (1 - k)));
      if (k >= 1) {
        this.gone = true;
        return 'gone';
      }
    }
    return 'dead';
  }

  hurt(dmg, impulse) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.flashT = 0.14;
    this.vel.addScaledVector(impulse, 0.55 / this.cfg.scale);
    if (this.hp <= 0) {
      this.kill(impulse);
      return true;
    }
    return false;
  }

  kill(impulse) {
    if (!this.alive) return;
    this.alive = false;
    this.deadT = 0;
    this.vel.copy(impulse).multiplyScalar(0.9);
    this.vel.y = 3.2 + Math.random() * 1.4;
    this.spin.set(
      (Math.random() - 0.5) * 9,
      0,
      (Math.random() - 0.5) * 9,
    );
  }

  pushOut(colliders) {
    const p = this.group.position;
    const r = this.radius;
    for (const c of colliders) {
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const ox = Math.abs(dx) - (c.hw + r);
      const oz = Math.abs(dz) - (c.hd + r);
      if (ox < 0 && oz < 0) {
        if (ox > oz) p.x += (dx > 0 ? -ox : ox);
        else p.z += (dz > 0 ? -oz : oz);
      }
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.uniformMat.dispose();
  }
}
