import * as THREE from 'three';
import { makeCar } from './city.js';

export class PoliceSystem {
  constructor(scene) {
    this.scene = scene; this.units = []; this.heat = 0; this.evasion = 0; this.survivalSeconds = 0;
    this.heli = null; this.barricades = []; this.lastDamage = 0; this.arrestTimer = 0;
    this.lastPlayerPosition = new THREE.Vector3(0, 0, 5);
  }

  addHeat(amount = 1) {
    this.heat = THREE.MathUtils.clamp(this.heat + amount, 0, 5);
    this.refresh();
  }

  lowerHeat(amount = 1) { this.heat = Math.max(0, this.heat - amount); this.refresh(); }

  refresh() {
    const stars = Math.ceil(this.heat);
    const desired = stars === 0 ? 0 : stars === 1 ? 1 : stars === 2 ? 3 : stars === 3 ? 4 : stars === 4 ? 5 : 6;
    while (this.units.length < desired) this.spawnUnit(stars >= 4 && this.units.length >= 3);
    while (this.units.length > desired) {
      const unit = this.units.pop(); this.scene.remove(unit.mesh);
    }
    if (stars >= 4) {
      for (let i = 3; i < this.units.length; i++) {
        const unit = this.units[i];
        if (!unit.swat) {
          unit.swat = true;
          unit.speed = 13;
          unit.mesh.children[0].material.color.setHex(0x26313b);
        }
      }
    }
    if (stars >= 3 && !this.barricades.length) this.createBarricades();
    if (stars < 3) { for (const b of this.barricades) this.scene.remove(b); this.barricades = []; }
    if (stars >= 5 && !this.heli) this.createHelicopter();
    if (stars < 5 && this.heli) { this.scene.remove(this.heli.group); this.heli = null; }
  }

  spawnUnit(swat) {
    const group = makeCar(swat ? 0x26313b : 0xe6e9e9, true);
    const red = new THREE.PointLight(0xff183c, 0, 18), blue = new THREE.PointLight(0x1979ff, 0, 18);
    red.position.set(-.65, 2.2, 0); blue.position.set(.65, 2.2, 0); group.add(red, blue);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, .18, .06), new THREE.MeshBasicMaterial({ color: 0x192a52 }));
    stripe.position.set(0, 1.12, -2.02); group.add(stripe);
    const spawnAngle = Math.random() * Math.PI * 2;
    group.position.set(
      THREE.MathUtils.clamp(this.lastPlayerPosition.x + Math.cos(spawnAngle) * 28, -300, 300),
      0,
      THREE.MathUtils.clamp(this.lastPlayerPosition.z + Math.sin(spawnAngle) * 28, -300, 300)
    );
    group.rotation.y = Math.atan2(
      -(this.lastPlayerPosition.x - group.position.x),
      -(this.lastPlayerPosition.z - group.position.z)
    );
    this.scene.add(group);
    this.units.push({ mesh: group, red, blue, swat, phase: Math.random() * 6, speed: swat ? 13 : 17 + Math.random() * 3 });
  }

  createBarricades() {
    for (const z of [-80, 80]) {
      const group = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, .55), new THREE.MeshStandardMaterial({ color: 0xf0a33d }));
      bar.position.y = .6; group.add(bar);
      for (let i = -2; i <= 2; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.12, .58), new THREE.MeshBasicMaterial({ color: 0x242a30 }));
        stripe.position.set(i * 1.3, .6, -.02); group.add(stripe);
      }
      group.position.set(0, 0, z); this.scene.add(group); this.barricades.push(group);
    }
  }

  createHelicopter() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), new THREE.MeshStandardMaterial({ color: 0x35434a, metalness: .4, roughness: .4 }));
    body.scale.set(1.7, .65, .8); group.add(body);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(9, .08, .18), new THREE.MeshBasicMaterial({ color: 0x14191c })); rotor.position.y = 1.5; group.add(rotor);
    const spotlight = new THREE.SpotLight(0xd8f2ff, 190, 110, .36, .55, 1.3); spotlight.position.set(0, -.3, 0);
    const target = new THREE.Object3D(); target.position.set(0, -24, 0); group.add(spotlight, target); spotlight.target = target;
    group.position.y = 34; this.scene.add(group); this.heli = { group, rotor, spotlight, target };
  }

  update(dt, player) {
    this.lastPlayerPosition.copy(player.mesh.position);
    if (this.heat <= 0) { this.survivalSeconds = 0; return { seen: false, hit: false }; }
    const target = player.mesh.position;
    let seen = false, hit = false, hardHit = false, confiscated = false;
    this.survivalSeconds += dt;
    this.units.forEach((unit, index) => {
      unit.phase += dt;
      const pos = unit.mesh.position;
      const toPlayer = new THREE.Vector3().subVectors(target, pos);
      const desiredYaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      let angle = desiredYaw - unit.mesh.rotation.y;
      angle = Math.atan2(Math.sin(angle), Math.cos(angle));
      unit.mesh.rotation.y += THREE.MathUtils.clamp(angle, -dt * (unit.swat ? 1.6 : 2.4), dt * (unit.swat ? 1.6 : 2.4));
      const forward = new THREE.Vector3(-Math.sin(unit.mesh.rotation.y), 0, -Math.cos(unit.mesh.rotation.y));
      const distance = toPlayer.length();
      const speed = unit.speed * (distance > 16 ? 1 : .6) * (this.heat >= 2 ? 1.12 : 1);
      pos.addScaledVector(forward, speed * dt);

      // Keep police units separate and solid against the player.
      const carLength = unit.swat ? 3.5 : 3.3;
      this.units.forEach((other, otherIndex) => {
        if (otherIndex === index) return;
        const separation = pos.clone().sub(other.mesh.position);
        separation.y = 0;
        const gap = separation.length();
        if (gap > 0 && gap < 3.25) {
          pos.addScaledVector(separation.normalize(), (3.25 - gap) * dt * 4);
        }
      });

      const playerGap = pos.clone().sub(target);
      playerGap.y = 0;
      const playerDistance = playerGap.length();
      if (playerDistance < carLength + .2) {
        const normal = playerGap.lengthSq() > .0001
          ? playerGap.normalize()
          : new THREE.Vector3(Math.sin(unit.mesh.rotation.y), 0, Math.cos(unit.mesh.rotation.y));
        const closingSpeed = player.velocity ? player.velocity.dot(normal) : 0;
        if (closingSpeed >= 17) hardHit = true;
        const overlap = carLength - playerDistance;
        if (overlap > 0) {
          pos.addScaledVector(normal, overlap * .65);
          target.addScaledVector(normal, -overlap * .35);
        }
        if (closingSpeed > .5) player.speed *= .82;
        if (this.lastDamage <= 0) {
          player.damage(unit.swat ? 14 : 8); hit = true; this.lastDamage = 1.1;
        }
      }
      const fovVisible = distance < (unit.swat ? 70 : 58) && forward.dot(toPlayer.normalize()) > -.4;
      if (fovVisible) seen = true;
      const flash = Math.sin(unit.phase * 9) > 0;
      unit.red.intensity = flash ? 32 : 1; unit.blue.intensity = flash ? 1 : 32;
    });
    target.x = THREE.MathUtils.clamp(target.x, -315, 315);
    target.z = THREE.MathUtils.clamp(target.z, -315, 315);

    for (const barricade of this.barricades) {
      if (Math.abs(target.x - barricade.position.x) < 4.2 &&
          Math.abs(target.z - barricade.position.z) < 1.2) {
        const normal = new THREE.Vector3(0, 0, target.z < barricade.position.z ? 1 : -1);
        const closingSpeed = player.velocity ? player.velocity.dot(normal) : 0;
        if (closingSpeed >= 17) hardHit = true;
        const side = target.z >= barricade.position.z ? 1 : -1;
        target.z = barricade.position.z + side * 1.2;
        if (closingSpeed > .5) player.speed *= .82;
        hit = true;
        if (this.lastDamage <= 0) {
          player.damage(12);
          this.lastDamage = 1.1;
        }
      }
    }
    this.lastDamage = Math.max(0, this.lastDamage - dt);
    const boxedIn = this.units.some(unit => unit.mesh.position.distanceTo(target) < 5.2);
    this.arrestTimer = boxedIn && Math.abs(player.speed) < 3.5 ? this.arrestTimer + dt : Math.max(0, this.arrestTimer - dt * 2);
    if (this.arrestTimer >= 2.2) {
      confiscated = true;
      this.arrestTimer = 0;
      this.heat = Math.max(1, this.heat - .65);
      this.refresh();
    }
    if (this.heli) {
      this.heli.group.position.set(target.x + Math.sin(performance.now() * .0002) * 18, 34, target.z + Math.cos(performance.now() * .0002) * 18);
      this.heli.group.lookAt(target.x, 0, target.z);
      this.heli.rotor.rotation.y += dt * 30;
      this.heli.target.position.set(target.x - this.heli.group.position.x, -28, target.z - this.heli.group.position.z);
      if (this.heli.group.position.distanceTo(target) < 42 && Math.abs(player.speed) < 28) seen = true;
    }
    if (seen) this.evasion = 0; else this.evasion += dt;
    let secured = false;
    if (this.evasion > 8) {
      this.heat = Math.max(0, this.heat - dt * .65);
      if (this.heat === 0) {
        secured = true;
        this.evasion = 0;
      }
      this.refresh();
    }
    return { seen, hit, hardHit, secured, confiscated };
  }
}
