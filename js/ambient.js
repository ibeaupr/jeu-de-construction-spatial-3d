// Fonds vivants : nébuleuses qui défilent, étoiles filantes, comète, drones de chantier,
// le Voile qui poursuit le vaisseau, et la dissolution du vaisseau dans le Chœur.
import * as THREE from 'three';
import { SUN_DIR, radialTex } from './space.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Ambient {
  constructor(scene, ship, space, fx) {
    this.scene = scene; this.ship = ship; this.space = space; this.fx = fx; this.t = 0;
    const glow = radialTex();
    // Texture de nuage : amas de halos flous
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 46; i++) {
      const x = 128 + rnd(-70, 70) * Math.random(), y = 128 + rnd(-70, 70) * Math.random(), r = rnd(18, 62), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${rnd(0.04, 0.16)})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }
    const cloud = new THREE.CanvasTexture(c); cloud.colorSpace = THREE.SRGBColorSpace;
    const mat = (color, opacity) => new THREE.SpriteMaterial({ map: cloud, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

    // --- Nébuleuses lointaines
    this.nebulae = [];
    for (const col of [0x2a6f8f, 0x6a3f9a, 0x8f4a2a, 0x8f2a5a, 0x2a8f6a, 0x3a4fa0, 0x9a6a2a]) {
      const s = new THREE.Sprite(mat(col, rnd(0.16, 0.3))); const sz = rnd(1500, 2800);
      s.position.copy(new THREE.Vector3().randomDirection().multiplyScalar(3300)); s.scale.set(sz, sz, 1); s.material.rotation = rnd(0, 6.28);
      s.userData = { spin: rnd(-0.004, 0.004), base: s.material.opacity }; scene.add(s); this.nebulae.push(s);
    }

    // --- Étoiles filantes
    this.meteors = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xdfeaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      l.frustumCulled = false; l.userData = { life: 0 }; scene.add(l); this.meteors.push(l);
    }
    this.nextMeteor = 4;

    // --- Comète (chantier) : tête et queue de poussière, toujours à l'opposé du Soleil
    const N = 90; this.cometN = N; this.cp = new Float32Array(N * 3); this.cc = new Float32Array(N * 3);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(this.cp, 3)); cg.setAttribute('color', new THREE.BufferAttribute(this.cc, 3));
    this.comet = new THREE.Points(cg, new THREE.PointsMaterial({ map: glow, size: 26, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.comet.frustumCulled = false; scene.add(this.comet); this.cometT = Math.random();
    this.cometSeed = Array.from({ length: N }, () => [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);

    // --- Le Voile dans le sillage (traversée)
    this.wake = new THREE.Group(); scene.add(this.wake);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(mat(i % 3 ? 0xff2f6e : 0xffa05a, 0)); s.userData = { off: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-0.6, 0.6)), spin: rnd(-0.05, 0.05), k: rnd(0.6, 1.3) };
      this.wake.add(s);
    }

    // --- Petits drones de chantier autour des modules en construction
    this.bots = [];
    for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: i % 2 ? 0xffd27a : 0x9fe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(1.3, 1.3, 1); s.visible = false; scene.add(s); this.bots.push(s); }

    this.dissolving = null;
  }

  // Le vaisseau se défait en lumière (fin du Chœur)
  dissolve() { this.dissolving = { t: 0, next: 0.6 }; }
  restore() { this.dissolving = null; for (const v of this.ship.mods.values()) v.g.visible = true; this.ship.core.visible = this.ship.segGroup.visible = true; }

  // ctx : { trip, yard, speed, wake (0..1 approche, 2..3 traversée), L }
  update(dt, ctx) {
    this.t += dt; const t = this.t, ship = this.ship;
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(ship.root.quaternion);
    this.space.sky.rotation.y += dt * 0.0016; this.space.stars.rotation.y += dt * 0.0016;

    // Nébuleuses : immobiles au chantier, elles défilent vers l'arrière en route
    const drift = ctx.trip ? (14 + 40 * Math.min(ctx.speed, 8) / 8) * dt : 0;
    for (const n of this.nebulae) {
      n.material.rotation += n.userData.spin * dt;
      n.material.opacity = n.userData.base * (ctx.trip ? 1 : 0.55) * (0.85 + 0.15 * Math.sin(t * 0.2 + n.userData.base * 40));
      if (drift) {
        n.position.addScaledVector(axis, -drift);
        if (n.position.dot(axis) < -3400) { const lat = new THREE.Vector3().randomDirection().multiplyScalar(rnd(600, 2600)); lat.addScaledVector(axis, -lat.dot(axis)); n.position.copy(axis).multiplyScalar(3400).add(lat); }
      }
    }

    // Étoiles filantes
    this.nextMeteor -= dt;
    if (this.nextMeteor <= 0) {
      this.nextMeteor = rnd(3, 11); const m = this.meteors.find(x => x.userData.life <= 0);
      if (m) { const p = new THREE.Vector3().randomDirection().multiplyScalar(2400), v = new THREE.Vector3().randomDirection().cross(p).normalize().multiplyScalar(rnd(1400, 2600)); m.userData = { life: rnd(0.5, 0.9), max: 0, p, v }; m.userData.max = m.userData.life; }
    }
    for (const m of this.meteors) {
      const u = m.userData; if (u.life <= 0) { m.material.opacity = 0; continue; }
      u.life -= dt; u.p.addScaledVector(u.v, dt); const a = m.geometry.attributes.position;
      a.setXYZ(0, u.p.x, u.p.y, u.p.z); a.setXYZ(1, u.p.x - u.v.x * 0.11, u.p.y - u.v.y * 0.11, u.p.z - u.v.z * 0.11); a.needsUpdate = true;
      m.material.opacity = Math.sin(Math.PI * Math.max(0, u.life) / u.max) * 0.9;
    }

    // Comète
    this.comet.visible = !!ctx.yard;
    if (ctx.yard) {
      this.cometT = (this.cometT + dt * 0.004) % 1;
      const a = this.cometT * Math.PI * 2, head = new THREE.Vector3(Math.cos(a) * 1900, 500 + Math.sin(a * 2) * 500, Math.sin(a) * 1900);
      const tail = head.clone().sub(SUN_DIR.clone().multiplyScalar(3000)).normalize();
      for (let i = 0; i < this.cometN; i++) {
        const f = i / this.cometN, s = this.cometSeed[i], w = 6 + f * 120;
        this.cp[i * 3] = head.x + tail.x * f * 700 + s[0] * w; this.cp[i * 3 + 1] = head.y + tail.y * f * 700 + s[1] * w; this.cp[i * 3 + 2] = head.z + tail.z * f * 700 + s[2] * w;
        const b = Math.pow(1 - f, 2.2) * (i ? 0.5 : 2.2); this.cc[i * 3] = 0.6 * b; this.cc[i * 3 + 1] = 0.85 * b; this.cc[i * 3 + 2] = b;
      }
      this.comet.geometry.attributes.position.needsUpdate = this.comet.geometry.attributes.color.needsUpdate = true;
    }

    // Le Voile : loin derrière, puis de plus en plus près ; à 2 il nous traverse et passe devant
    const w = ctx.trip ? ctx.wake || 0 : 0;
    this.wake.visible = w > 0.001;
    if (this.wake.visible) {
      const pass = w >= 2 ? Math.min(1, w - 2) : 0, near = w >= 2 ? 1 : Math.min(1, w);
      const dist = w >= 2 ? THREE.MathUtils.lerp(-420, 2600, pass) : THREE.MathUtils.lerp(-3000, -620, near);
      const size = THREE.MathUtils.lerp(700, 2300, near) * (1 - 0.4 * pass), op = (0.1 + 0.4 * near) * (1 - 0.5 * pass);
      for (const s of this.wake.children) {
        const u = s.userData; s.position.copy(axis).multiplyScalar(dist + u.off.z * size * 0.5).addScaledVector(u.off, size * 0.42);
        const z = size * u.k; s.scale.set(z, z, 1); s.material.opacity = op * (0.75 + 0.25 * Math.sin(t * 0.6 + u.k * 9)); s.material.rotation += u.spin * dt;
      }
      // Pendant la traversée : la poussière rose coule autour de la coque
      const through = w >= 2 && w < 2.6;
      this.space.motes.material.opacity = through ? 0.9 : 0;
      if (through && Math.random() < 0.6) { const p = new THREE.Vector3().randomDirection().multiplyScalar(rnd(10, 45)).add(ship.root.position); this.fx.burst(p, 6, Math.random() < 0.5 ? 0xff4f8a : 0xffc27a, 10); }
    }

    // Drones de chantier
    let b = 0; const wp = new THREE.Vector3();
    for (const v of ship.mods.values()) {
      if (v.built || b >= this.bots.length) continue;
      v.g.localToWorld(wp.set(0, 4, 0));
      for (let k = 0; k < 2 && b < this.bots.length; k++, b++) {
        const s = this.bots[b], a = t * (0.9 + k * 0.5) + v.g.id + k * 3.1;
        s.visible = true; s.position.set(wp.x + Math.cos(a) * 5, wp.y + Math.sin(a * 1.3) * 3.5, wp.z + Math.sin(a) * 5); s.material.opacity = 0.7 + 0.3 * Math.sin(t * 9 + b);
      }
    }
    for (; b < this.bots.length; b++) this.bots[b].visible = false;

    // Dissolution : chaque module s'ouvre en lumière, l'un après l'autre
    const d = this.dissolving;
    if (d) {
      d.t += dt; d.next -= dt;
      const left = [...ship.mods.values()].filter(v => v.g.visible);
      if (d.next <= 0) {
        d.next = 0.32; const v = left[Math.floor(Math.random() * left.length)];
        if (v) { v.g.localToWorld(wp.set(0, 4, 0)); v.g.visible = false; this.fx.burst(wp, 70, 0xffd98a, 9); this.fx.burst(wp, 50, 0x7fe8d0, 14); this.fx.ring(wp, 0xffe2a8, 34); }
        else if (ship.core.visible) { ship.core.getWorldPosition(wp); ship.core.visible = ship.segGroup.visible = false; this.fx.flash(wp, 0xfff0c8, 120, 2500); this.fx.burst(wp, 200, 0xffe2a8, 26); this.fx.ring(wp, 0xffffff, 160); }
      }
      if (Math.random() < 0.7) { wp.copy(ship.root.position).add(new THREE.Vector3().randomDirection().multiplyScalar(rnd(4, 30))); this.fx.burst(wp, 4, 0xffe2a8, 5); }
    }
  }
}
