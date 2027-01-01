// Décor en 3D : cale sèche autour du vaisseau, station orbitale, astéroïdes,
// navettes et drones qui remplacent les simples points lumineux quand ils passent près.
import * as THREE from 'three';
import { getModel, loadModels } from './shipview.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Props {
  constructor(scene, ship, space) {
    this.scene = scene; this.ship = ship; this.space = space; this.ready = false; this.t = 0;
    this.yard = new THREE.Group(); scene.add(this.yard);       // tout ce qui reste à quai
    this.rocks = []; this.craft = []; this.dock = [];
  }

  // À appeler une fois les modèles chargés
  async build() {
    if (this.started) return; this.started = true;
    await loadModels(['dock', 'station', 'asteroid', 'shuttle', 'drone']);
    this.ready = true;
    // Cale sèche : deux portiques de part et d'autre du vaisseau
    for (const [y, rz] of [[-44, 0], [44, Math.PI]]) {
      const m = getModel('dock'); if (!m) break;
      m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.5); } });
      m.position.set(0, y, 0); m.rotation.z = rz; this.yard.add(m); this.dock.push(m);
      const lamp = new THREE.PointLight(0xfff0d0, 90, 110, 1.6); lamp.position.set(0, y * 0.8, 12); this.yard.add(lamp);
    }
    // Station orbitale au loin
    this.station = getModel('station');
    if (this.station) { this.station.position.set(-330, -70, 260); this.station.rotation.set(0.5, 0.4, 0.2); this.yard.add(this.station); }
    // Astéroïdes : un champ lointain qui dérive
    for (let i = 0; i < 12; i++) {
      const m = getModel('asteroid'); if (!m) break;
      const s = rnd(5, 34); m.scale.setScalar(s);
      m.userData = { spin: new THREE.Vector3(rnd(-0.1, 0.1), rnd(-0.1, 0.1), rnd(-0.1, 0.1)), home: new THREE.Vector3().randomDirection().multiplyScalar(rnd(260, 900)) };
      m.position.copy(m.userData.home); m.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); this.scene.add(m); this.rocks.push(m);
    }
    // Navettes et drones : un modèle par point lumineux, visible seulement de près
    this.space.drones.slice(0, 12).forEach(sp => {
      const ship3d = getModel('shuttle'), drone3d = getModel('drone');
      if (!ship3d || !drone3d) return;
      ship3d.visible = drone3d.visible = false; this.scene.add(ship3d, drone3d);
      this.craft.push({ sp, ship3d, drone3d, last: new THREE.Vector3() });
    });
  }

  // ctx : { yard (chantier ou titre), trip, speed, leaving (0..1 pendant le lancement) }
  update(dt, ctx) {
    if (!this.ready) return; this.t += dt;
    // La cale reste en arrière quand le vaisseau part
    this.yard.visible = ctx.yard || ctx.leaving > 0;
    if (ctx.leaving > 0) this.yard.position.z = -ctx.leaving * ctx.leaving * 900; else this.yard.position.z = 0;
    const half = this.ship.radius - 22 + 14;
    for (const d of this.dock) d.scale.setScalar(Math.max(0.8, half / 34));
    if (this.station) this.station.rotation.z += dt * 0.02;

    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(this.ship.root.quaternion);
    for (const r of this.rocks) {
      const u = r.userData; r.rotation.x += u.spin.x * dt; r.rotation.y += u.spin.y * dt; r.rotation.z += u.spin.z * dt;
      if (ctx.trip) {         // en route, ils défilent vers l'arrière et reviennent par l'avant
        r.position.addScaledVector(axis, -(20 + 90 * Math.min(ctx.speed, 8) / 8) * dt);
        if (r.position.dot(axis) < -1000) { const lat = new THREE.Vector3().randomDirection().multiplyScalar(rnd(140, 700)); lat.addScaledVector(axis, -lat.dot(axis)); r.position.copy(axis).multiplyScalar(rnd(1000, 1800)).add(lat); }
      } else if (ctx.yard) r.position.lerp(u.home, Math.min(1, dt * 0.5));
      r.visible = ctx.yard || ctx.trip;
    }

    for (const c of this.craft) {
      const sp = c.sp, task = sp.userData.task, near = sp.visible && sp.position.length() < 240;
      const m = task === 'shuttle' ? c.ship3d : c.drone3d, other = task === 'shuttle' ? c.drone3d : c.ship3d;
      other.visible = false; m.visible = near && ctx.yard;
      if (m.visible) {
        const dir = sp.position.clone().sub(c.last);
        m.position.copy(sp.position);
        if (dir.lengthSq() > 1e-6) m.lookAt(sp.position.clone().add(dir));
      }
      c.last.copy(sp.position);
    }
  }
}
