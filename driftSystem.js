import * as THREE from 'three';

const MARK_LIMIT = 500;
const SMOKE_LIMIT = 90;

export class DriftSystem {
  constructor(scene) {
    this.scene = scene;
    this.marks = [];
    this.smoke = [];
    this.active = false;
    this.duration = 0;
    this.points = 0;
    this.totalScore = 0;
    this.multiplier = 1;
    this.markPositions = [new THREE.Vector3(), new THREE.Vector3()];
    this.smokeGeometry = new THREE.SphereGeometry(.22, 6, 5);
  }

  update(dt, player, input, collisions = []) {
    this.updateEffects(dt);
    const forward = new THREE.Vector3(-Math.sin(player.mesh.rotation.y), 0, -Math.cos(player.mesh.rotation.y));
    const velocity = player.velocity || forward.clone().multiplyScalar(player.speed);
    const velocityLength = velocity.length();
    const angle = velocityLength > .1
      ? Math.abs(Math.atan2(forward.x * velocity.z - forward.z * velocity.x, forward.dot(velocity)))
      : 0;
    const drifting = Math.abs(player.speed) > 8 && angle > .2 && (input.handbrake || angle > .42);
    const crashed = collisions.some(event => event.impact >= 17);
    let reward = 0, lost = 0, earned = 0, comboPoints = this.points;

    if (crashed && this.active) {
      lost = Math.floor(this.points);
      this.resetCombo();
    } else if (drifting) {
      this.active = true;
      this.duration += dt;
      this.multiplier = angle > .9 && this.duration > 2.5 ? 5 : angle > .68 && this.duration > 1.8 ? 3 : angle > .42 && this.duration > .8 ? 2 : 1;
      earned = Math.abs(player.speed) * angle * this.multiplier * dt * 1.8;
      this.points += earned;
      this.totalScore += earned;
      this.addTireMarks(player);
      this.addSmoke(player);
    } else if (this.active) {
      comboPoints = this.points;
      reward = Math.floor(this.points / 2);
      this.resetCombo();
    }

    return {
      active: this.active,
      points: Math.floor(this.active ? this.points : comboPoints),
      multiplier: this.multiplier,
      reward,
      lost,
      earned,
      score: Math.floor(this.totalScore)
    };
  }

  resetCombo() {
    this.active = false;
    this.duration = 0;
    this.points = 0;
    this.multiplier = 1;
    this.lastMarks = null;
  }

  crash() {
    const lost = Math.floor(this.points);
    this.resetCombo();
    return lost;
  }

  addTireMarks(player) {
    const positions = this.markPositions;
    for (let i = 0; i < 2; i++) {
      const local = new THREE.Vector3(i === 0 ? -.88 : .88, .04, 1.35);
      positions[i].copy(player.mesh.localToWorld(local));
    }
    if (this.lastMarks && this.lastMarks.every((point, i) => point.distanceTo(positions[i]) < .42)) return;
    for (let i = 0; i < 2; i++) {
      const from = this.lastMarks ? this.lastMarks[i] : positions[i];
      const to = positions[i];
      const length = from.distanceTo(to);
      if (length < .08) continue;
      const mark = new THREE.Mesh(
        new THREE.BoxGeometry(.13, .012, length),
        new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: .76 })
      );
      mark.position.copy(from).add(to).multiplyScalar(.5);
      mark.position.y = .035;
      mark.lookAt(to);
      mark.rotateY(Math.PI);
      this.scene.add(mark);
      this.marks.push(mark);
      if (this.marks.length > MARK_LIMIT) {
        const old = this.marks.shift();
        this.scene.remove(old);
        old.geometry.dispose();
        old.material.dispose();
      }
    }
    this.lastMarks = positions.map(point => point.clone());
  }

  addSmoke(player) {
    if (this.smoke.length > SMOKE_LIMIT - 2) return;
    const color = player.smokeColor || 0xbfc7ca;
    for (const x of [-.88, .88]) {
      const smoke = new THREE.Mesh(this.smokeGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .34 }));
      smoke.position.copy(player.mesh.localToWorld(new THREE.Vector3(x, .55, 1.35)));
      smoke.userData.age = 0;
      smoke.userData.life = .8 + Math.random() * .65;
      smoke.userData.drift = new THREE.Vector3((Math.random() - .5) * 1.1, .6 + Math.random() * .7, (Math.random() - .5) * 1.1);
      this.scene.add(smoke);
      this.smoke.push(smoke);
    }
  }

  updateEffects(dt) {
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const particle = this.smoke[i];
      particle.userData.age += dt;
      particle.position.addScaledVector(particle.userData.drift, dt);
      particle.scale.multiplyScalar(1 + dt * .9);
      particle.material.opacity = .34 * Math.max(0, 1 - particle.userData.age / particle.userData.life);
      if (particle.userData.age >= particle.userData.life) {
        this.scene.remove(particle);
        particle.material.dispose();
        this.smoke.splice(i, 1);
      }
    }
  }
}
