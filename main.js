import * as THREE from 'three';
import { City } from './city.js';
import { PlayerCar } from './car.js';
import { PoliceSystem } from './police.js';
import { MissionSystem } from './missions.js';
import { DriftSystem } from './driftSystem.js';
import { Garage } from './garage.js';
import { GameUI } from './ui.js';

const viewport = document.querySelector('#viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101820);
scene.fog = new THREE.Fog(0x101820, 95, 360);
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .1, 650);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9cbdcf, 0x292a30, 2.1));
const sun = new THREE.DirectionalLight(0xffd5a2, 2.6); sun.position.set(-70, 120, 55); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -110; sun.shadow.camera.right = 110; sun.shadow.camera.top = 110; sun.shadow.camera.bottom = -110; scene.add(sun);
const city = new City(scene);
const player = new PlayerCar(scene);
const police = new PoliceSystem(scene);
const ui = new GameUI();
const drift = new DriftSystem(scene);
const garage = new Garage(player, ui);
const missions = new MissionSystem(scene, city, (reward, message) => {
  if (police.heat > 0) riskMoney += reward;
  else ui.addMoney(reward);
  ui.showToast(`${message} · +$${reward}${police.heat > 0 ? ' en riesgo' : ''}`);
});
ui.setMissionCallbacks({ start: type => { const mission = missions.start(type, player.mesh.position); ui.setMission(missions.status()); ui.showToast(`${mission.type === 'delivery' ? 'Entrega ilegal' : mission.type === 'collect' ? 'Recolecta paquetes' : mission.type === 'drift' ? 'Zona de Drift' : mission.type === 'timeTrial' ? 'Contrarreloj' : 'Escape extremo'} iniciada`); } });

const keys = new Set();
let running = false, paused = false, cameraMode = 0, cameraPosition = new THREE.Vector3(), cameraLook = new THREE.Vector3();
let patrolNearMissCooldown = 0, repairCooldown = 0, illegalDriftCooldown = 0, riskMoney = 0, driftState = null, nitroActive = false;
const clock = new THREE.Clock();
let audio = null;

function startAudio() {
  if (audio) { audio.context.resume(); return; }
  const context = new AudioContext();
  const engineOsc = context.createOscillator(), engineGain = context.createGain();
  engineOsc.type = 'sawtooth'; engineGain.gain.value = .018; engineOsc.connect(engineGain).connect(context.destination); engineOsc.start();
  const sirenOsc = context.createOscillator(), sirenGain = context.createGain();
  sirenOsc.type = 'square'; sirenGain.gain.value = 0; sirenOsc.connect(sirenGain).connect(context.destination); sirenOsc.start();
  const tireOsc = context.createOscillator(), tireGain = context.createGain();
  tireOsc.type = 'sawtooth'; tireOsc.frequency.value = 180; tireGain.gain.value = 0; tireOsc.connect(tireGain).connect(context.destination); tireOsc.start();
  const turboOsc = context.createOscillator(), turboGain = context.createGain();
  turboOsc.type = 'triangle'; turboOsc.frequency.value = 95; turboGain.gain.value = 0; turboOsc.connect(turboGain).connect(context.destination); turboOsc.start();
  audio = { context, engineOsc, engineGain, sirenOsc, sirenGain, tireOsc, tireGain, turboOsc, turboGain };
}
function playImpact() {
  if (!audio) return;
  const osc = audio.context.createOscillator(), gain = audio.context.createGain();
  osc.type = 'triangle'; osc.frequency.setValueAtTime(120, audio.context.currentTime); osc.frequency.exponentialRampToValueAtTime(42, audio.context.currentTime + .17);
  gain.gain.setValueAtTime(.14, audio.context.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.context.currentTime + .19);
  osc.connect(gain).connect(audio.context.destination); osc.start(); osc.stop(audio.context.currentTime + .2);
}
function updateAudio() {
  if (!audio) return;
  const t = audio.context.currentTime;
  audio.engineOsc.frequency.setTargetAtTime(48 + Math.abs(player.speed) * 7.5, t, .08);
  const pursuitDistance = police.units.reduce((nearest, unit) => Math.min(nearest, unit.mesh.position.distanceTo(player.mesh.position)), 100);
  audio.sirenOsc.frequency.setTargetAtTime(570 + Math.sin(t * (2.1 + (100 - pursuitDistance) * .02)) * 150, t, .05);
  audio.sirenGain.gain.setTargetAtTime(police.heat > 0 ? .022 : 0, t, .2);
  audio.engineGain.gain.setTargetAtTime(.012 + Math.min(.035, Math.abs(player.speed) / 900), t, .1);
  audio.tireOsc.frequency.setTargetAtTime(170 + Math.min(150, Math.abs(player.speed) * 2), t, .05);
  audio.tireGain.gain.setTargetAtTime(driftState && driftState.active ? .018 : 0, t, .08);
  audio.turboGain.gain.setTargetAtTime(nitroActive ? .025 : 0, t, .06);
  audio.turboOsc.frequency.setTargetAtTime(85 + Math.abs(player.speed) * 2.5, t, .07);
}

function updateCamera(dt) {
  const yaw = player.mesh.rotation.y;
  let offset;
  if (cameraMode === 0) offset = new THREE.Vector3(Math.sin(yaw) * 9, 5.3, Math.cos(yaw) * 9);
  else if (cameraMode === 1) offset = new THREE.Vector3(Math.sin(yaw) * 13, 8.5, Math.cos(yaw) * 13);
  else offset = new THREE.Vector3(-Math.sin(yaw) * 1.4, 2.25, -Math.cos(yaw) * 2.3);
  const desired = player.mesh.position.clone().add(offset);
  cameraPosition.lerp(desired, 1 - Math.exp(-dt * 4.2)); camera.position.copy(cameraPosition);
  const look = player.mesh.position.clone().add(new THREE.Vector3(-Math.sin(yaw) * 4, 1.4, -Math.cos(yaw) * 4));
  cameraLook.lerp(look, 1 - Math.exp(-dt * 5)); camera.lookAt(cameraLook);
  camera.fov = 65 + Math.min(7, Math.abs(player.speed) * .15); camera.updateProjectionMatrix();
}

function toggleCamera() { cameraMode = (cameraMode + 1) % 3; ui.showToast(`Cámara ${cameraMode === 0 ? 'persecución' : cameraMode === 1 ? 'abierta' : 'capó'}`); }
function workshop() { if (running && !paused) ui.toggleWorkshop(); }
function handleKey(event, down) {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) event.preventDefault();
  if (down && !keys.has(key)) {
    if (key === 'c' && running) toggleCamera();
    if ((key === 'm' || key === 'g') && running) workshop();
    if (key === 'tab' && running && !ui.isWorkshopOpen()) {
      paused = !paused;
      ui.showPause(paused);
    }
    if (key === 'r' && running && !paused && !ui.isWorkshopOpen() && repairCooldown <= 0) {
      if (player.health >= player.maxHealth) ui.showToast('El auto ya está en buen estado');
      else if (ui.spend(350)) {
        player.repair(); repairCooldown = 4; ui.showToast('Reparación rápida · -$350');
      } else ui.showToast('Necesitas $350 en el banco para reparar');
    }
    if (key === 'escape' && ui.isWorkshopOpen()) ui.toggleWorkshop(false);
    if (key === 'escape' && paused) { paused = false; ui.showPause(false); }
  }
  down ? keys.add(key) : keys.delete(key);
}
window.addEventListener('keydown', e => handleKey(e, true));
window.addEventListener('keyup', e => handleKey(e, false));
window.addEventListener('blur', () => keys.clear());
document.querySelector('#startButton').addEventListener('click', () => {
  running = true; ui.showStart(false); startAudio(); clock.getDelta(); ui.showToast('Muévete para llamar la atención de las patrullas');
});
document.querySelector('#closeWorkshop').addEventListener('click', () => ui.toggleWorkshop(false));
document.querySelector('#resumeButton').addEventListener('click', () => { paused = false; ui.showPause(false); });
ui.buildWorkshop(garage, () => player.repair(), () => police.lowerHeat(2));

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .045);
  repairCooldown = Math.max(0, repairCooldown - dt);
  illegalDriftCooldown = Math.max(0, illegalDriftCooldown - dt);
  if (running && !paused && !ui.isWorkshopOpen()) {
    const input = {
      forward: keys.has('w') || keys.has('arrowup'), backward: keys.has('s') || keys.has('arrowdown'),
      left: keys.has('a') || keys.has('arrowleft'), right: keys.has('d') || keys.has('arrowright'),
      handbrake: keys.has(' '), nitro: keys.has('shift')
    };
    nitroActive = input.nitro && player.nitro > 0 && player.nitroLevel > 0 && player.speed > 2;
    city.update(dt);
    const events = player.update(dt, input, city);
    for (const event of events) {
      police.addHeat(event.heat); playImpact();
      if (event.type === 'traffic') ui.showToast('Choque con tráfico civil · +búsqueda');
      else if (event.type === 'property') ui.showToast('Mobiliario urbano destruido · +búsqueda');
    }
    driftState = drift.update(dt, player, input, events);
    if (driftState.reward > 0) {
      if (driftState.points > 1200 && illegalDriftCooldown <= 0) {
        police.addHeat(.5); illegalDriftCooldown = 8;
      }
      if (police.heat > 0) {
        riskMoney += driftState.reward;
        ui.showToast(`Derrape: +$${driftState.reward} en riesgo`);
      } else {
        ui.addMoney(driftState.reward);
        ui.showToast(`Derrape limpio: +$${driftState.reward} asegurados`);
      }
    }
    if (driftState.lost > 0) ui.showToast(`¡Choque! Combo perdido: ${driftState.lost} puntos`);
    patrolNearMissCooldown = Math.max(0, patrolNearMissCooldown - dt);
    if (patrolNearMissCooldown === 0 && Math.abs(player.speed) > 26 &&
        police.units.some(unit => unit.mesh.position.distanceTo(player.mesh.position) < 19)) {
      police.addHeat(.6); patrolNearMissCooldown = 3.5;
      ui.showToast('Exceso de velocidad frente a la policía');
    }
    if (Math.abs(player.speed) > 12 && city.isWrongWay(player.mesh.position, player.mesh.rotation.y) &&
        Math.random() < dt * .55) police.addHeat(.08);
    const chase = police.update(dt, player);
    if (chase.hit) playImpact();
    if (chase.hardHit && driftState && driftState.active) {
      const lost = drift.crash();
      driftState = { active: false, points: lost, multiplier: 1, reward: 0, lost, score: drift.totalScore };
      ui.showToast(`Impacto policial · combo perdido: ${lost} puntos`);
    }
    if (chase.confiscated && riskMoney > 0) {
      ui.showToast(`La policía confiscó $${Math.floor(riskMoney).toLocaleString('en-US')}`);
      riskMoney = 0;
    }
    if (chase.secured && riskMoney > 0) {
      ui.addMoney(riskMoney);
      ui.showToast(`¡Evasión! $${Math.floor(riskMoney).toLocaleString('en-US')} asegurados`);
      riskMoney = 0;
    }
    if (police.heat > 0) riskMoney += dt * .75 * Math.ceil(police.heat);
    const missionStatus = missions.update(dt, player, police, driftState);
    if (missionStatus) ui.setMission(missionStatus);
    if (player.health <= 0) {
      player.repair(); player.mesh.position.set(0, 0, 5); player.speed = 0;
      if (riskMoney > 0) ui.showToast(`Vehículo remolcado · se perdieron $${Math.floor(riskMoney).toLocaleString('en-US')}`);
      riskMoney = 0; drift.crash();
      police.lowerHeat(2); ui.showToast('Vehículo remolcado y reparado · búsqueda reducida');
    }
    updateAudio();
  }
  updateCamera(dt);
  ui.update(player, police, missions.mapTargets(), driftState, riskMoney);
  renderer.render(scene, camera);
}

cameraPosition.copy(player.mesh.position).add(new THREE.Vector3(0, 5, 10));
cameraLook.copy(player.mesh.position);
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
});
frame();
