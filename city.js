import * as THREE from 'three';

const ROAD_GAP = 80;
const CITY_LIMIT = 320;
const palette = [0x293d4b, 0x384554, 0x4a4652, 0x334c4a, 0x56515a, 0x31445a];

function box(parent, size, position, color, material = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: .82, ...material }));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function makeCar(color, police = false) {
  const group = new THREE.Group();
  box(group, [2.4, .75, 4], [0, .72, 0], color, { metalness: .22, roughness: .42 });
  box(group, [1.75, .62, 1.8], [0, 1.36, -.22], police ? 0xb9c6cc : 0x18242e, { metalness: .2, roughness: .25 });
  for (const x of [-.87, .87]) for (const z of [-1.25, 1.25]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .3, 10), new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: .8 }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, .42, z); group.add(wheel);
  }
  return group;
}

export class City {
  constructor(scene) {
    this.scene = scene;
    this.traffic = [];
    this.props = [];
    this.buildings = [];
    this.windowInstances = [];
    this.createGround();
    this.createBlocks();
    this.createWindows();
    this.createRoadDetails();
    this.createLandmarks();
    this.createTraffic();
  }

  createGround() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(CITY_LIMIT * 2, CITY_LIMIT * 2), new THREE.MeshStandardMaterial({ color: 0x26343a, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.16; this.scene.add(ground);
    for (let x = -CITY_LIMIT; x <= CITY_LIMIT; x += ROAD_GAP) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(18, CITY_LIMIT * 2), new THREE.MeshStandardMaterial({ color: 0x20272e, roughness: .96 }));
      road.rotation.x = -Math.PI / 2; road.position.set(x, -.1, 0); this.scene.add(road);
    }
    for (let z = -CITY_LIMIT; z <= CITY_LIMIT; z += ROAD_GAP) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(CITY_LIMIT * 2, 18), new THREE.MeshStandardMaterial({ color: 0x20272e, roughness: .96 }));
      road.rotation.x = -Math.PI / 2; road.position.set(0, -.095, z); this.scene.add(road);
    }
  }

  createBlocks() {
    const random = (a, b) => a + Math.random() * (b - a);
    for (let x = -CITY_LIMIT + ROAD_GAP / 2; x < CITY_LIMIT; x += ROAD_GAP) {
      for (let z = -CITY_LIMIT + ROAD_GAP / 2; z < CITY_LIMIT; z += ROAD_GAP) {
        const w = random(16, 25), d = random(16, 25), h = random(12, 45);
        const building = new THREE.Group();
        const industrial = x >= 200 && z >= 200;
        const body = box(building, [w, h, d], [0, h / 2, 0], industrial ? 0x51565a : palette[Math.floor(Math.random() * palette.length)]);
        body.castShadow = true; body.receiveShadow = true;
        const roof = box(building, [w + .8, .45, d + .8], [0, h + .22, 0], 0x202a32);
        roof.castShadow = true;
        if (industrial) {
          for (const offset of [-w * .22, w * .22]) {
            const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3.8, 8), new THREE.MeshStandardMaterial({ color: 0x879196, metalness: .48, roughness: .52 }));
            silo.position.set(offset, h + 2.2, 0); silo.castShadow = true; building.add(silo);
          }
        }
        for (let y = 3; y < h - 1; y += 3.2) {
          for (let wx = -w / 2 + 1.3; wx < w / 2 - 1; wx += 3.4) {
            const color = Math.random() > .35 ? 0x75b5c4 : 0x26363c;
            this.windowInstances.push({ position: [x + wx, y, z + d / 2 + .05], rotation: 0, color });
            this.windowInstances.push({ position: [x + wx, y, z - d / 2 - .05], rotation: Math.PI, color });
          }
        }
        building.position.set(x, 0, z); this.scene.add(building); this.buildings.push(building);
        // A destructible street prop on each block edge.
        const prop = new THREE.Group();
        box(prop, [.65, 1.6, .65], [0, .8, 0], 0xff9a52, { emissive: 0x51200b, emissiveIntensity: .25 });
        prop.position.set(x + (Math.random() > .5 ? 13 : -13), 0, z + (Math.random() > .5 ? 13 : -13));
        this.scene.add(prop); this.props.push({ mesh: prop, active: true });
        if (Math.random() > .45) {
          const ramp = new THREE.Mesh(new THREE.BoxGeometry(7, .45, 5), new THREE.MeshStandardMaterial({ color: 0x4c5860, roughness: .9 }));
          ramp.position.set(x + 4, .22, z - 10); ramp.rotation.x = -.12; ramp.castShadow = true; this.scene.add(ramp);
        }
      }
    }
  }

  createWindows() {
    const geometry = new THREE.BoxGeometry(1.05, 1.1, .08);
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x15353a, emissiveIntensity: .45, roughness: .3 });
    const windows = new THREE.InstancedMesh(geometry, material, this.windowInstances.length);
    const transform = new THREE.Object3D();
    const rotation = new THREE.Quaternion();
    this.windowInstances.forEach((instance, index) => {
      transform.position.set(...instance.position);
      rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), instance.rotation);
      transform.quaternion.copy(rotation);
      transform.updateMatrix();
      windows.setMatrixAt(index, transform.matrix);
      windows.setColorAt(index, new THREE.Color(instance.color));
    });
    windows.instanceMatrix.needsUpdate = true;
    this.scene.add(windows);
    this.windowInstances = [];
  }

  createRoadDetails() {
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xd9c877 });
    for (let x = -CITY_LIMIT; x <= CITY_LIMIT; x += ROAD_GAP) {
      for (let z = -CITY_LIMIT; z < CITY_LIMIT; z += 13) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(.16, 5), lineMaterial);
        dash.rotation.x = -Math.PI / 2; dash.position.set(x, -.04, z); this.scene.add(dash);
      }
    }
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x303a40, roughness: .7 });
    for (let x = -CITY_LIMIT; x <= CITY_LIMIT; x += ROAD_GAP * 2) {
      for (let z = -CITY_LIMIT; z <= CITY_LIMIT; z += ROAD_GAP * 2) {
        const pole = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(.12, .17, 7, 7), poleMaterial); stem.position.y = 3.5; pole.add(stem);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe6a1 })); bulb.position.y = 7; pole.add(bulb);
        pole.position.set(x + 7, 0, z + 7); this.scene.add(pole);
      }
    }
  }

  createLandmarks() {
    const roundabout = new THREE.Group();
    const asphalt = new THREE.Mesh(new THREE.CircleGeometry(18, 32), new THREE.MeshStandardMaterial({ color: 0x20272e, roughness: .96 }));
    asphalt.rotation.x = -Math.PI / 2; asphalt.position.y = -.045; roundabout.add(asphalt);
    const island = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), new THREE.MeshStandardMaterial({ color: 0x526d54, roughness: 1 }));
    island.rotation.x = -Math.PI / 2; island.position.y = -.015; roundabout.add(island);
    const curb = new THREE.Mesh(new THREE.TorusGeometry(7.3, .42, 6, 28), new THREE.MeshStandardMaterial({ color: 0xd5b973, roughness: .8 }));
    curb.rotation.x = Math.PI / 2; curb.position.y = .08; roundabout.add(curb);
    roundabout.position.set(0, 0, 160); this.scene.add(roundabout);
  }

  createTraffic() {
    for (let i = 0; i < 13; i++) {
      const axis = Math.random() > .5 ? 'x' : 'z';
      const direction = Math.random() > .5 ? 1 : -1;
      const lane = Math.round((Math.random() * 6 - 3)) * ROAD_GAP;
      const car = makeCar([0x4da2a9, 0xd17846, 0xaaa88d, 0x785977, 0x51745d][i % 5]);
      car.position.set(axis === 'x' ? Math.random() * CITY_LIMIT * 2 - CITY_LIMIT : lane + (direction > 0 ? 2 : -2), 0, axis === 'z' ? Math.random() * CITY_LIMIT * 2 - CITY_LIMIT : lane + (direction > 0 ? -2 : 2));
      car.rotation.y = axis === 'x' ? direction > 0 ? -Math.PI / 2 : Math.PI / 2 : direction > 0 ? Math.PI : 0;
      this.scene.add(car); this.traffic.push({ mesh: car, axis, direction, lane, speed: 9 + Math.random() * 5 });
    }
  }

  update(dt) {
    for (const car of this.traffic) {
      car.mesh.position[car.axis] += car.direction * car.speed * dt;
      if (car.mesh.position[car.axis] > CITY_LIMIT) car.mesh.position[car.axis] = -CITY_LIMIT;
      if (car.mesh.position[car.axis] < -CITY_LIMIT) car.mesh.position[car.axis] = CITY_LIMIT;
    }
  }

  damageProp(position) {
    const prop = this.props.find(p => p.active && p.mesh.position.distanceTo(position) < 3);
    if (!prop) return false;
    prop.active = false; this.scene.remove(prop.mesh); return true;
  }

  isRoad(position) {
    const dx = Math.abs(position.x - Math.round(position.x / ROAD_GAP) * ROAD_GAP);
    const dz = Math.abs(position.z - Math.round(position.z / ROAD_GAP) * ROAD_GAP);
    return dx < 8 || dz < 8;
  }

  isWrongWay(position, rotation) {
    const playerForward = new THREE.Vector3(-Math.sin(rotation), 0, -Math.cos(rotation));
    const nearby = this.traffic.find(car => car.mesh.position.distanceTo(position) < 14);
    if (!nearby) return false;
    const trafficForward = nearby.axis === 'x'
      ? new THREE.Vector3(nearby.direction, 0, 0)
      : new THREE.Vector3(0, 0, nearby.direction);
    return playerForward.dot(trafficForward) < -.35;
  }
}

export { ROAD_GAP, CITY_LIMIT, makeCar };
