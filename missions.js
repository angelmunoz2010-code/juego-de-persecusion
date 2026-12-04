import * as THREE from 'three';

const COLORS = { delivery: 0x53e8d0, collect: 0xffb451, survival: 0xc18cff, drift: 0xff5e9c, timeTrial: 0x63a9ff };

function marker(scene, position, color, radius = 2) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.TorusGeometry(radius, .13, 8, 24), new THREE.MeshBasicMaterial({ color, emissive: color }));
  base.rotation.x = Math.PI / 2; base.position.y = .2; group.add(base);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .8, 7, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .24, side: THREE.DoubleSide }));
  beam.position.y = 3.7; group.add(beam);
  const light = new THREE.PointLight(color, 18, 14); light.position.y = 2; group.add(light);
  group.position.set(position.x, 0, position.z); scene.add(group);
  return group;
}

export class MissionSystem {
  constructor(scene, city, onReward) {
    this.scene = scene; this.city = city; this.onReward = onReward; this.active = null; this.clock = 0;
    this.markers = []; this.packages = []; this.completed = 0;
  }

  clear() {
    for (const object of this.markers) this.scene.remove(object);
    for (const object of this.packages) this.scene.remove(object);
    this.markers = []; this.packages = [];
  }

  start(type, playerPosition) {
    this.clear(); this.clock = 0;
    const randomPoint = () => {
      const road = () => Math.round((Math.random() * 6 - 3)) * 80;
      return new THREE.Vector3(road(), 0, road());
    };
    if (type === 'delivery') {
      let from = randomPoint(), to = randomPoint();
      if (from.distanceTo(to) < 90) to.x += 160;
      if (from.distanceTo(playerPosition) < 24) from.z -= 80;
      this.active = { type, phase: 'pickup', from, to, time: 55, reward: 950 };
      this.markers.push(marker(this.scene, from, COLORS.delivery, 2.6));
    } else if (type === 'collect') {
      const center = randomPoint();
      this.active = { type, center, time: 75, reward: 1200, found: 0 };
      for (let i = 0; i < 5; i++) {
        const pos = center.clone().add(new THREE.Vector3((i - 2) * 9, 0, i % 2 ? 9 : -8));
        const packageGroup = marker(this.scene, pos, COLORS.collect, .85);
        const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(.9, .65, .65), new THREE.MeshStandardMaterial({ color: 0x9b692f, metalness: .55, roughness: .36 }));
        caseMesh.position.y = .65; packageGroup.add(caseMesh); this.packages.push(packageGroup);
      }
    } else if (type === 'drift') {
      const center = randomPoint();
      this.active = { type, center, time: 70, reward: 1800, target: 850 };
      this.markers.push(marker(this.scene, center, COLORS.drift, 11));
    } else if (type === 'timeTrial') {
      const checkpoints = [];
      for (let i = 0; i < 5; i++) checkpoints.push(randomPoint());
      if (checkpoints[0].distanceTo(playerPosition) < 30) checkpoints[0].x += 160;
      this.active = { type, checkpoints, checkpoint: 0, time: 75, reward: 1200 };
      this.markers.push(marker(this.scene, checkpoints[0], COLORS.timeTrial, 3));
    } else {
      this.active = { type, time: 60, reward: 1700, phase: 'survive' };
    }
    return this.active;
  }

  update(dt, player, wanted, driftStatus) {
    if (!this.active) return null;
    const mission = this.active; this.clock += dt;
    if (mission.type === 'survival' && wanted.heat < 3) wanted.addHeat(3 - wanted.heat);
    if (mission.type !== 'survival') mission.time -= dt;
    if (mission.type === 'drift' && player.mesh.position.distanceTo(mission.center) < 30 && driftStatus && driftStatus.active) {
      mission.progress = (mission.progress || 0) + driftStatus.earned;
      if (mission.progress >= mission.target) return this.finish(mission.reward, 'Zona de Drift completada');
    }
    if (mission.type === 'timeTrial') {
      const checkpoint = mission.checkpoints[mission.checkpoint];
      if (driftStatus && driftStatus.active && player.mesh.position.distanceTo(checkpoint) < 8) {
        mission.checkpoint++;
        mission.time += 8;
        mission.reward += 250;
        this.scene.remove(this.markers.pop());
        if (mission.checkpoint >= mission.checkpoints.length) return this.finish(mission.reward, 'Contrarreloj completada');
        this.markers.push(marker(this.scene, mission.checkpoints[mission.checkpoint], COLORS.timeTrial, 3));
      }
    }
    if (mission.type === 'delivery') {
      const destination = mission.phase === 'pickup' ? mission.from : mission.to;
      if (player.mesh.position.distanceTo(destination) < 7) {
        if (mission.phase === 'pickup') {
          mission.phase = 'dropoff'; this.scene.remove(this.markers.pop());
          this.markers.push(marker(this.scene, mission.to, COLORS.delivery, 2.6));
        } else return this.finish(mission.reward + Math.max(0, Math.round(mission.time * 8)), 'Entrega completada');
      }
    }
    if (mission.type === 'collect') {
      for (let i = this.packages.length - 1; i >= 0; i--) {
        if (player.mesh.position.distanceTo(this.packages[i].position) < 4) {
          this.scene.remove(this.packages[i]); this.packages.splice(i, 1); mission.found++;
        }
      }
      if (mission.found >= 5) return this.finish(mission.reward, 'Paquetes asegurados');
    }
    if (mission.type === 'survival' && this.clock >= mission.time) return this.finish(mission.reward, 'Escape extremo superado');
    if (mission.type !== 'survival' && mission.time <= 0) return this.fail('Se acabó el tiempo');
    return this.status();
  }

  finish(reward, message) {
    this.clear(); this.active = null; this.onReward(reward, message); this.completed++;
    return { title: message, info: `+$${reward} · Elige otra misión cuando quieras.`, active: false };
  }
  fail(message) { this.clear(); this.active = null; return { title: message, info: 'La misión falló. Puedes intentarlo de nuevo.', active: false }; }
  status() {
    const m = this.active;
    if (m.type === 'delivery') return { title: 'Entrega ilegal', info: `${m.phase === 'pickup' ? 'Ve al punto de recogida' : 'Lleva el paquete al destino'} · ${Math.ceil(m.time)} s`, active: true };
    if (m.type === 'collect') return { title: 'Recolecta paquetes', info: `${m.found}/5 maletines · ${Math.ceil(m.time)} s`, active: true };
    if (m.type === 'drift') return { title: 'Zona de Drift', info: `${Math.floor(m.progress || 0)}/${m.target} puntos · ${Math.ceil(m.time)} s`, active: true };
    if (m.type === 'timeTrial') return { title: 'Contrarreloj', info: `Checkpoint ${m.checkpoint + 1}/${m.checkpoints.length} · derrapa · ${Math.ceil(m.time)} s`, active: true };
    return { title: 'Escape extremo', info: `${Math.max(0, Math.ceil(m.time - this.clock))} s · Mantén 3 estrellas`, active: true };
  }

  mapTargets() {
    if (!this.active) return [];
    if (this.active.type === 'delivery') {
      const target = this.active.phase === 'pickup' ? this.active.from : this.active.to;
      return [{ position: target, color: COLORS.delivery }];
    }
    if (this.active.type === 'drift') return [{ position: this.active.center, color: COLORS.drift }];
    if (this.active.type === 'timeTrial') return [{ position: this.active.checkpoints[this.active.checkpoint], color: COLORS.timeTrial }];
    return this.packages.map(object => ({ position: object.position, color: COLORS.collect }));
  }
}
