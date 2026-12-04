const NAMES = { engine: 'Motor', drift: 'Kit de drift', nitro: 'Nitro', chassis: 'Chasis' };

export class GameUI {
  constructor() {
    this.el = {
      stars: document.querySelector('#stars'), money: document.querySelector('#money'),
      risk: document.querySelector('#riskMoney'), driftCounter: document.querySelector('#driftCounter'),
      driftPoints: document.querySelector('#driftPoints'), driftMultiplier: document.querySelector('#driftMultiplier'),
      health: document.querySelector('#healthFill'), healthText: document.querySelector('#healthText'),
      nitro: document.querySelector('#nitroFill'), speed: document.querySelector('#speedText'),
      title: document.querySelector('#missionTitle'), info: document.querySelector('#missionInfo'),
      toast: document.querySelector('#toast'), workshop: document.querySelector('#workshop'),
      upgradeList: document.querySelector('#upgradeList'), carList: document.querySelector('#carList'), map: document.querySelector('#minimap'),
      pause: document.querySelector('#pauseScreen'),
      start: document.querySelector('#startScreen')
    };
    this.money = 0; this.toastTimeout = 0; this.missionCallbacks = null;
    this.el.mapContext = this.el.map.getContext('2d');
  }

  setMissionCallbacks(callbacks) {
    this.missionCallbacks = callbacks;
    document.querySelectorAll('[data-mission]').forEach(button => button.addEventListener('click', () => callbacks.start(button.dataset.mission)));
  }
  setMoney(value) { this.money = Math.max(0, value); this.el.money.textContent = `$${Math.floor(this.money).toLocaleString('en-US')}`; }
  addMoney(value) { this.setMoney(this.money + value); }
  spend(value) { if (this.money < value) return false; this.setMoney(this.money - value); return true; }
  setRisk(value) { this.el.risk.textContent = `+$${Math.floor(value).toLocaleString('en-US')}`; }
  setMission(status) {
    if (!status) return;
    this.el.title.textContent = status.title; this.el.info.textContent = status.info;
    document.querySelectorAll('[data-mission]').forEach(b => b.classList.toggle('active', status.active && (
      (status.title === 'Entrega ilegal' && b.dataset.mission === 'delivery') ||
      (status.title === 'Recolecta paquetes' && b.dataset.mission === 'collect') ||
      (status.title === 'Escape extremo' && b.dataset.mission === 'survival') ||
      (status.title === 'Zona de Drift' && b.dataset.mission === 'drift') ||
      (status.title === 'Contrarreloj' && b.dataset.mission === 'timeTrial')
    )));
  }
  update(player, police, targets = [], drift = null, risk = 0) {
    const stars = Math.ceil(police.heat);
    this.el.stars.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${i < stars ? 'lit' : ''}">${i < stars ? '★' : '☆'}</span>`).join('');
    this.el.stars.classList.toggle('searching', police.evasion > 7 && police.heat > 0);
    this.el.health.style.width = `${Math.max(0, player.health / player.maxHealth * 100)}%`;
    this.el.health.style.background = player.health < 30 ? '#ff604d' : '#83f0bd';
    this.el.healthText.textContent = `${Math.round(player.health / player.maxHealth * 100)}%`;
    this.el.nitro.style.width = `${player.nitro / player.maxNitro * 100}%`;
    this.el.speed.textContent = `${Math.round(Math.abs(player.speed) * 3.6)} km/h`;
    this.setRisk(risk);
    this.el.driftCounter.classList.toggle('hidden', !drift || (!drift.active && drift.points === 0));
    if (drift) {
      this.el.driftPoints.textContent = Math.floor(drift.points).toLocaleString('en-US');
      this.el.driftMultiplier.textContent = `x${drift.multiplier}`;
    }
    this.drawMap(player, police, targets);
  }
  drawMap(player, police, targets) {
    const canvas = this.el.map, ctx = this.el.mapContext, size = canvas.width, scale = size / 160;
    ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#11191e'; ctx.fillRect(0, 0, size, size);
    const center = player.mesh.position;
    const mapPoint = (x, z) => [size / 2 + (x - center.x) * scale, size / 2 + (z - center.z) * scale];
    ctx.strokeStyle = '#48545b'; ctx.lineWidth = 5;
    for (let world = -320; world <= 320; world += 80) {
      let [x1, y1] = mapPoint(world, -500), [x2, y2] = mapPoint(world, 500);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      [x1, y1] = mapPoint(-500, world); [x2, y2] = mapPoint(500, world);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    for (const unit of police.units) {
      const [x, y] = mapPoint(unit.mesh.position.x, unit.mesh.position.z);
      ctx.fillStyle = '#ff4f68'; ctx.beginPath(); ctx.arc(x, y, 3.3, 0, Math.PI * 2); ctx.fill();
    }
    for (const target of targets) {
      const [x, y] = mapPoint(target.position.x, target.position.z);
      ctx.strokeStyle = `#${target.color.toString(16).padStart(6, '0')}`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.stroke();
    }
    const [px, py] = mapPoint(center.x, center.z);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-player.mesh.rotation.y); ctx.fillStyle = '#55e9f1';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 3); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  showToast(text) {
    this.el.toast.textContent = text; this.el.toast.classList.add('visible');
    clearTimeout(this.toastTimeout); this.toastTimeout = setTimeout(() => this.el.toast.classList.remove('visible'), 2300);
  }
  toggleWorkshop(force) { this.el.workshop.classList.toggle('hidden', force === undefined ? !this.isWorkshopOpen() : !force); }
  isWorkshopOpen() { return !this.el.workshop.classList.contains('hidden'); }
  showStart(show) { this.el.start.classList.toggle('hidden', !show); }
  showPause(show) { this.el.pause.classList.toggle('hidden', !show); }
  buildWorkshop(garage, onRepair, onBribe) {
    const list = this.el.upgradeList;
    for (const type of Object.keys(NAMES)) {
      const row = document.createElement('div'); row.className = 'upgrade';
      const label = document.createElement('span'); label.textContent = NAMES[type];
      const button = document.createElement('button');
      const refresh = () => { button.textContent = `NIV ${garage.levels[type]} → $${garage.upgradeCost(type)}`; button.disabled = garage.levels[type] >= 4; };
      refresh();
      button.addEventListener('click', () => {
        if (!garage.upgrade(type)) return this.showToast('Dinero insuficiente');
        refresh(); this.showToast(`${NAMES[type]} mejorado`);
      });
      row.append(label, button); list.append(row);
    }
    for (const car of garage.listCars()) {
      const row = document.createElement('div'); row.className = 'garage-car';
      const description = document.createElement('span');
      description.textContent = `${car.name} · ${car.speed} km/h · $${car.price.toLocaleString('en-US')}`;
      const button = document.createElement('button');
      const refresh = () => {
        const unlocked = garage.unlocked.has(car.id);
        button.textContent = unlocked ? (garage.current.id === car.id ? 'EQUIPADO' : 'ELEGIR') : 'COMPRAR';
        button.disabled = garage.current.id === car.id;
      };
      refresh();
      button.addEventListener('click', () => {
        const success = garage.unlocked.has(car.id) ? garage.select(car.id) : garage.purchase(car.id);
        if (!success) return this.showToast('Dinero insuficiente');
        this.el.paintColor.value = `#${garage.paint.toString(16).padStart(6, '0')}`;
        this.el.carList.querySelectorAll('button').forEach((item, index) => {
          const current = garage.listCars()[index];
          item.textContent = garage.unlocked.has(current.id) ? (garage.current.id === current.id ? 'EQUIPADO' : 'ELEGIR') : 'COMPRAR';
          item.disabled = garage.current.id === current.id;
        });
        this.showToast(`${car.name} listo`);
      });
      row.append(description, button); this.el.carList.append(row);
    }
    document.querySelector('#paintColor').addEventListener('input', event => garage.setPaint(parseInt(event.target.value.slice(1), 16)));
    document.querySelector('#smokeColor').addEventListener('input', event => garage.setSmoke(parseInt(event.target.value.slice(1), 16)));
    document.querySelector('#repairButton').addEventListener('click', () => {
      if (!this.spend(350)) return this.showToast('Dinero insuficiente');
      onRepair(); this.showToast('Vehículo reparado');
    });
    document.querySelector('#bribeButton').addEventListener('click', () => {
      if (!this.spend(800)) return this.showToast('Dinero insuficiente');
      onBribe(); this.showToast('Pintura nueva. Búsqueda reducida.');
    });
  }
}
