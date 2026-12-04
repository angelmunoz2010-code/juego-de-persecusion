import * as THREE from 'three';

function makePlayerCar() {
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xe94e48, metalness: .55, roughness: .32 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, .72, 4.25), paint); body.position.y = .72; body.castShadow = true; car.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, .63, 1.9), new THREE.MeshStandardMaterial({ color: 0x172b37, metalness: .35, roughness: .2 }));
  cabin.position.set(0, 1.37, -.2); cabin.castShadow = true; car.add(cabin);
  const wheels = [];
  for (const x of [-.88, .88]) for (const z of [-1.35, 1.35]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .3, 12), new THREE.MeshStandardMaterial({ color: 0x101419, roughness: .85 }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, .43, z); wheel.castShadow = true; car.add(wheel); wheels.push(wheel);
  }
  const brakeMaterial = new THREE.MeshBasicMaterial({ color: 0xff281c });
  for (const x of [-.69, .69]) {
    const brake = new THREE.Mesh(new THREE.BoxGeometry(.4, .16, .08), brakeMaterial); brake.position.set(x, .83, 2.15); car.add(brake);
  }
  const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xe4f8ff });
  for (const x of [-.72, .72]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.42, .18, .08), headlightMaterial); lamp.position.set(x, .85, -2.15); car.add(lamp);
  }
  const headlights = [];
  for (const x of [-.72, .72]) {
    const light = new THREE.SpotLight(0xcceeff, 35, 55, .4, .5, 1.2);
    light.position.set(x, 1.1, -1.7); light.target.position.set(x, .1, -18); car.add(light, light.target); headlights.push(light);
  }
  car.position.set(0, 0, 5);
  return { mesh: car, wheels, headlights, paint };
}

export class PlayerCar {
  constructor(scene) {
    const built = makePlayerCar();
    this.mesh = built.mesh; this.wheels = built.wheels; this.headlights = built.headlights; this.paintMaterial = built.paint; scene.add(this.mesh);
    this.speed = 0; this.health = 100; this.maxHealth = 100; this.nitro = 0; this.maxNitro = 100;
    this.engine = 0; this.engineLevel = 0; this.grip = 1; this.driftKit = 0; this.armor = 0; this.nitroLevel = 0; this.hitCooldown = 0; this.handbrake = false;
    this.smokeColor = 0xbfc7ca; this.carProfile = { speed: 35, drift: 1, durability: 100 }; this.velocity = new THREE.Vector3();
    this.nitroLevel = 1;
  }

  update(dt, input, city) {
    const acceleration = 22 + this.engineLevel * 4;
    const maxSpeed = this.carProfile.speed + this.engineLevel * 5 + (input.nitro && this.nitro > 0 ? 12 + this.nitroLevel * 2 : 0);
    const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    this.handbrake = input.handbrake;
    if (throttle) this.speed += throttle * acceleration * dt;
    else this.speed *= Math.max(0, 1 - dt * (input.handbrake ? 1.35 : 0.32));
    if (input.handbrake && throttle === 0) this.speed *= Math.max(0, 1 - dt * .7);
    this.speed = THREE.MathUtils.clamp(this.speed, -13, maxSpeed);
    if (input.nitro && this.nitro > 0 && this.speed > 2) {
      this.speed = Math.min(maxSpeed, this.speed + 17 * dt); this.nitro = Math.max(0, this.nitro - 24 * dt);
    } else this.nitro = Math.min(this.maxNitro, this.nitro + 5.5 * dt);

    const steering = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const speedFactor = Math.min(1, Math.abs(this.speed) / 5);
    const drift = input.handbrake ? 1.75 : 1;
    this.mesh.rotation.y += steering * (1.75 + speedFactor * .65) * dt * Math.sign(this.speed || 1) * drift;
    const forward = new THREE.Vector3(-Math.sin(this.mesh.rotation.y), 0, -Math.cos(this.mesh.rotation.y));
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    const velocity = forward.multiplyScalar(this.speed);
    const driftFactor = this.carProfile.drift * (1 + this.driftKit * .12);
    const lateral = input.handbrake
      ? steering * Math.abs(this.speed) * (.44 * driftFactor)
      : steering * Math.abs(this.speed) * (.07 + this.driftKit * .012) / Math.max(.45, this.grip);
    velocity.add(side.multiplyScalar(lateral));
    this.velocity.copy(velocity);
    const previous = this.mesh.position.clone();
    this.mesh.position.addScaledVector(velocity, dt);
    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x, -315, 315);
    this.mesh.position.z = THREE.MathUtils.clamp(this.mesh.position.z, -315, 315);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    const events = [];
    if (this.hitCooldown === 0) {
      const traffic = city.traffic.find(c => c.mesh.position.distanceTo(this.mesh.position) < 3.2);
      if (traffic) {
        const impact = Math.abs(this.speed);
        this.damage(13); this.speed *= -.3; this.hitCooldown = 1.1; events.push({ type: 'traffic', heat: 1, damage: 13, impact });
        traffic.mesh.position.x += forward.x * 5; traffic.mesh.position.z += forward.z * 5;
      } else if (city.damageProp(this.mesh.position)) {
        const impact = Math.abs(this.speed);
        this.damage(5); this.speed *= .72; this.hitCooldown = .8; events.push({ type: 'property', heat: 1, damage: 5, impact });
      } else {
        const blocked = city.buildings.some(b => Math.abs(this.mesh.position.x - b.position.x) < 14 && Math.abs(this.mesh.position.z - b.position.z) < 14);
        if (blocked) {
          const impact = Math.abs(this.speed);
          this.mesh.position.copy(previous); this.speed *= -.25; this.damage(3); this.hitCooldown = .8;
          events.push({ type: 'collision', heat: .5, damage: 3, impact });
        }
      }
    }
    for (const wheel of this.wheels) wheel.rotation.x += this.speed * dt / .43;
    this.headlights.forEach(light => { light.intensity = 30 + Math.abs(this.speed) * .18; });
    this.engine = Math.abs(this.speed) / Math.max(1, this.carProfile.speed);
    return events;
  }

  damage(amount) {
    const actual = Math.max(1, amount * (1 - this.armor * .09) * (100 / this.carProfile.durability));
    this.health = Math.max(0, this.health - actual);
    if (this.health === 0) this.speed = 0;
  }

  repair() { this.health = this.maxHealth; }
  setCarProfile(profile) {
    this.carProfile = profile;
    this.maxHealth = profile.durability + this.armor * 8;
    this.health = Math.min(this.health, this.maxHealth);
  }
  setPaint(color) { this.paintMaterial.color.setHex(color); }
  upgrade(kind) {
    if (kind === 'engine') this.engineLevel = Math.min(4, this.engineLevel + 1);
    if (kind === 'drift') this.driftKit = Math.min(4, this.driftKit + 1);
    if (kind === 'tires') this.grip = Math.min(2.5, this.grip + .3);
    if (kind === 'armor') { this.armor = Math.min(5, this.armor + 1); this.maxHealth += 8; this.health = Math.min(this.maxHealth, this.health + 8); }
    if (kind === 'nitro') { this.nitroLevel = Math.min(4, this.nitroLevel + 1); this.maxNitro = 100 + this.nitroLevel * 15; }
  }
}
