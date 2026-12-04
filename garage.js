import * as THREE from 'three';

const CARS = [
  { id: 'street', name: 'Coupé callejero', price: 0, speed: 35, drift: 1, durability: 100, color: 0xe94e48 },
  { id: 'sport', name: 'Sport japonés', price: 4500, speed: 42, drift: 1.18, durability: 112, color: 0x31a7a5 },
  { id: 'muscle', name: 'Muscle V8', price: 7200, speed: 46, drift: .92, durability: 132, color: 0xe8a13f },
  { id: 'super', name: 'Superdeportivo', price: 12000, speed: 53, drift: 1.08, durability: 105, color: 0x8865ed }
];
const UPGRADE_COSTS = { engine: 650, drift: 550, nitro: 800, chassis: 700 };

export class Garage {
  constructor(player, ui) {
    this.player = player;
    this.ui = ui;
    this.unlocked = new Set(['street']);
    this.current = CARS[0];
    this.levels = { engine: 0, drift: 0, nitro: 0, chassis: 0 };
    this.paint = this.current.color;
    this.smokeColor = 0xbfc7ca;
    this.applyCar();
  }

  applyCar() {
    this.player.setCarProfile(this.current);
    this.player.setPaint(this.paint);
    this.player.smokeColor = this.smokeColor;
  }

  select(id) {
    const car = CARS.find(item => item.id === id);
    if (!car || !this.unlocked.has(id)) return false;
    this.current = car;
    this.paint = car.color;
    this.applyCar();
    return true;
  }

  purchase(id) {
    const car = CARS.find(item => item.id === id);
    if (!car || this.unlocked.has(id) || !this.ui.spend(car.price)) return false;
    this.unlocked.add(id);
    this.current = car;
    this.paint = car.color;
    this.applyCar();
    return true;
  }

  upgrade(type) {
    if (!Object.prototype.hasOwnProperty.call(UPGRADE_COSTS, type) || this.levels[type] >= 4) return false;
    const price = UPGRADE_COSTS[type] + this.levels[type] * 350;
    if (!this.ui.spend(price)) return false;
    this.levels[type]++;
    if (type === 'engine') this.player.engineLevel = this.levels.engine;
    if (type === 'drift') this.player.driftKit = this.levels.drift;
    if (type === 'nitro') {
      this.player.nitroLevel = 1 + this.levels.nitro;
      this.player.maxNitro = 100 + this.levels.nitro * 20;
    }
    if (type === 'chassis') {
      this.player.armor = this.levels.chassis;
      this.player.maxHealth += 8;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 8);
    }
    return true;
  }

  setPaint(color) {
    this.paint = Number(color);
    this.player.setPaint(this.paint);
  }

  setSmoke(color) {
    this.smokeColor = Number(color);
    this.player.smokeColor = this.smokeColor;
  }

  listCars() { return CARS; }
  upgradeCost(type) { return UPGRADE_COSTS[type] + this.levels[type] * 350; }
}
