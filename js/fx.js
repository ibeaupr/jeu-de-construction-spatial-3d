// Effets spéciaux : reflets d'objectif, couronne solaire, étincelles, ondes de choc,
// feux de navigation, lueur des moteurs sur la coque, traînées de vitesse.
import * as THREE from 'three';
import { SUN_DIR, radialTex } from './space.js';

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const additive = (map, color, opacity = 1) => new THREE.SpriteMaterial({ map, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });

export class FX {
  constructor(scene, camera, ship, space) {
    this.scene = scene; this.camera = camera; this.ship = ship; this.space = space; this.t = 0;
    const glow = radialTex();
    // Textures : rayons d'étoile, trait anamorphique, halo hexagonal, anneau
    const rays = tex(256, 256, (g, w) => {
      g.translate(w / 2, w / 2);
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2, len = 40 + Math.random() * 88, gr = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
        gr.addColorStop(0, `rgba(255,255,255,${0.12 + Math.random() * 0.3})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = gr; g.lineWidth = 0.6 + Math.random() * 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
      }
    });
    const streak = tex(512, 32, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, w, h);
    });
    const hex = tex(128, 128, (g, w) => {
      g.translate(w / 2, w / 2); g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i * Math.PI / 3) * 54, Math.sin(i * Math.PI / 3) * 54); g.closePath();
      const gr = g.createRadialGradient(0, 0, 10, 0, 0, 56); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(0.85, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,.1)');
      g.fillStyle = gr; g.fill();
    });
    const ring = tex(128, 128, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 40, w / 2, w / 2, 62); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });

    // --- Couronne solaire : rayons tournants
    this.corona = new THREE.Sprite(additive(rays, 0xffd2a0, 0.5)); this.corona.material.depthTest = true;
    this.corona2 = new THREE.Sprite(additive(rays, 0xffb070, 0.35)); this.corona2.material.depthTest = true;
    scene.add(this.corona, this.corona2);

    // --- Reflets d'objectif, fixés devant la caméra
    scene.add(camera);
    this.flare = new THREE.Group(); camera.add(this.flare);
    const el = (map, color, t, size) => { const s = new THREE.Sprite(additive(map, color, 0)); s.userData = { t, size }; s.renderOrder = 20; this.flare.add(s); return s; };
    this.streak = el(streak, 0x9fc4ff, 0, [8, 0.2]);
    this.star = el(rays, 0xfff1dc, 0, [3.2, 3.2]);
    this.ghosts = [el(hex, 0xff9a5a, 0.45, [0.35, 0.35]), el(glow, 0x7fd4e8, 0.75, [0.22, 0.22]), el(hex, 0x8f7bff, 1.25, [0.55, 0.55]), el(glow, 0xff5d8f, 1.5, [0.3, 0.3]), el(hex, 0x7fe8b0, 1.85, [0.8, 0.8])];
    this.flareVis = 0;

    // --- Étincelles
    const N = 500; this.N = N; this.head = 0;
    this.pp = new Float32Array(N * 3); this.pc = new Float32Array(N * 3); this.pv = new Float32Array(N * 3); this.pl = new Float32Array(N); this.pcol = new Float32Array(N * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pc, 3));
    this.sparks = new THREE.Points(pg, new THREE.PointsMaterial({ map: glow, size: 1.1, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false; scene.add(this.sparks);

    // --- Ondes de choc et éclairs
    this.rings = []; for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(additive(ring, 0xffffff, 0)); s.material.depthTest = true; s.visible = false; scene.add(s); this.rings.push(s); }
    this.flashes = []; for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(additive(glow, 0xffffff, 0)); s.visible = false; scene.add(s); this.flashes.push(s); }

    // --- Feux de navigation et lueur des moteurs
    const nav = (color, x) => { const s = new THREE.Sprite(additive(glow, color, 1)); s.material.depthTest = true; s.position.set(x, 0, 0); s.scale.set(2.2, 2.2, 1); ship.root.add(s); return s; };
    this.navR = nav(0xff2a2a, 3.1); this.navG = nav(0x2aff6a, -3.1); this.strobe = nav(0xffffff, 0); this.strobe.scale.set(5, 5, 1);
    this.engineLight = new THREE.PointLight(0xff7aa8, 0, 160, 1.6); ship.root.add(this.engineLight);
    this.flashLight = new THREE.PointLight(0xbfe0ff, 0, 90, 1.8); scene.add(this.flashLight);

    // --- Traînées de vitesse (traversée)
    const L = 220; this.lp = new Float32Array(L * 6);
    for (let i = 0; i < L; i++) this.resetLine(i, true);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.lp, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false; ship.root.add(this.lines);
  }
  resetLine(i, anywhere) {
    const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 110, z = anywhere ? (Math.random() - 0.5) * 500 : 250, len = 4 + Math.random() * 14, p = this.lp;
    p[i * 6] = p[i * 6 + 3] = Math.cos(a) * r; p[i * 6 + 1] = p[i * 6 + 4] = Math.sin(a) * r; p[i * 6 + 2] = z; p[i * 6 + 5] = z + len;
  }

  // Gerbe d'étincelles à une position du monde
  burst(pos, n = 30, color = 0xbfe6ff, speed = 9) {
    const c = new THREE.Color(color), v = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const i = this.head = (this.head + 1) % this.N; v.randomDirection().multiplyScalar(speed * (0.25 + Math.random()));
      this.pp.set([pos.x, pos.y, pos.z], i * 3); this.pv.set([v.x, v.y, v.z], i * 3); this.pcol.set([c.r, c.g, c.b], i * 3); this.pl[i] = 0.5 + Math.random() * 0.9;
    }
  }
  // Onde de choc lumineuse
  ring(pos, color = 0x8fdcff, size = 26) {
    const s = this.rings.find(r => !r.visible) || this.rings[0];
    s.position.copy(pos); s.material.color.set(color); s.userData = { t: 0, size }; s.visible = true;
  }
  // Éclair bref qui illumine la coque
  flash(pos, color = 0xffffff, size = 30, light = 900) {
    const s = this.flashes.find(r => !r.visible) || this.flashes[0];
    s.position.copy(pos); s.material.color.set(color); s.userData = { t: 0, size }; s.visible = true;
    this.flashLight.position.copy(pos); this.flashLight.color.set(color); this.flashLight.intensity = light;
  }
  // Fin de chantier : onde, éclair et gerbe
  built(pos) { this.ring(pos); this.flash(pos, 0xbfe6ff, 22, 300); this.burst(pos, 70, 0xbfe6ff, 12); }
  // Impact de poussière sur l'avant du vaisseau
  impact() {
    const p = new THREE.Vector3(0, 0, this.ship.radius - 12).add(new THREE.Vector3().randomDirection().multiplyScalar(5)); this.ship.root.localToWorld(p);
    this.flash(p, 0xffd9a0, 34, 700); this.ring(p, 0xffb070, 30); this.burst(p, 90, 0xffc27a, 22);
  }

  // ctx : { L (éclat du Soleil 0..1), thrust 0..1, trip (bool), speed, arrival (bool) }
  update(dt, ctx) {
    this.t += dt; const t = this.t, cam = this.camera, sun = this.space.sun;
    // Couronne
    const k = sun.scale.x, cs = (900 + 1500 * ctx.L) * k;
    for (const [c, dir, m] of [[this.corona, 1, 1], [this.corona2, -1, 1.5]]) {
      c.position.copy(sun.position); c.scale.set(cs * m, cs * m, 1); c.material.rotation += dt * 0.012 * dir;
      c.material.color.copy(this.space.glow.material.color); c.visible = sun.visible && k > 0.1;
    }
    this.corona.material.opacity = 0.14 + 0.24 * ctx.L; this.corona2.material.opacity = 0.07 + 0.15 * ctx.L;

    // Reflets d'objectif : visibles quand le Soleil est dans le champ et non masqué par le vaisseau
    const ndc = sun.position.clone().project(cam);
    let vis = ndc.z < 1 && Math.abs(ndc.x) < 1.15 && Math.abs(ndc.y) < 1.15 ? 1 : 0;
    if (vis) {
      const o = cam.position, d = sun.position.clone().sub(o).normalize(), w = new THREE.Vector3();
      for (const v of this.ship.mods.values()) { v.g.getWorldPosition(w); w.addScaledVector(d, 0); const s = w.sub(o), along = s.dot(d); if (along > 0 && s.lengthSq() - along * along < 30) { vis = 0; break; } }
      const e = this.space.earth; if (vis && e.visible) { const s = e.position.clone().sub(o), along = s.dot(d); if (along > 0 && s.lengthSq() - along * along < 250 * 250) vis = 0; }
    }
    this.flareVis += (vis - this.flareVis) * Math.min(1, dt * 8);
    const power = this.flareVis * (0.25 + 0.75 * ctx.L) * Math.min(1, k * 1.5), tint = this.space.glow.material.color;
    const place = (s, x, y) => { const p = new THREE.Vector3(x, y, 0.5).unproject(cam); cam.worldToLocal(p); p.multiplyScalar(6 / -p.z); s.position.copy(p); s.scale.set(s.userData.size[0], s.userData.size[1], 1); };
    place(this.streak, ndc.x, ndc.y); this.streak.material.opacity = power * 0.75;
    place(this.star, ndc.x, ndc.y); this.star.material.opacity = power * 0.55; this.star.material.rotation = t * 0.03; this.star.material.color.copy(tint);
    for (const g of this.ghosts) { place(g, ndc.x * (1 - g.userData.t), ndc.y * (1 - g.userData.t)); g.material.opacity = power * 0.13; }

    // Étincelles
    const pp = this.pp, pv = this.pv, pl = this.pl, pc = this.pc, col = this.pcol;
    for (let i = 0; i < this.N; i++) {
      if (pl[i] <= 0) { pc[i * 3] = pc[i * 3 + 1] = pc[i * 3 + 2] = 0; continue; }
      pl[i] -= dt; const f = Math.max(0, Math.min(1, pl[i] * 2));
      for (let a = 0; a < 3; a++) { pp[i * 3 + a] += pv[i * 3 + a] * dt; pv[i * 3 + a] *= 1 - 0.8 * dt; pc[i * 3 + a] = col[i * 3 + a] * f; }
    }
    this.sparks.geometry.attributes.position.needsUpdate = this.sparks.geometry.attributes.color.needsUpdate = true;
    // Soudures et pannes crachent des étincelles
    const w = new THREE.Vector3();
    for (const v of this.ship.mods.values()) {
      if (!v.built && v.weld.material.opacity > 0.5 && Math.random() < 0.5) { v.weld.getWorldPosition(w); this.burst(w, 3, 0xcfe8ff, 6); }
      else if (v.alert.visible && Math.random() < dt * 2.5) { v.alert.getWorldPosition(w); this.burst(w, 8, 0xffa040, 8); }
    }

    // Ondes et éclairs
    for (const s of this.rings) if (s.visible) { const u = s.userData; u.t += dt * 1.6; const sz = u.size * (0.15 + u.t); s.scale.set(sz, sz, 1); s.material.opacity = Math.max(0, 1 - u.t); if (u.t >= 1) s.visible = false; }
    for (const s of this.flashes) if (s.visible) { const u = s.userData; u.t += dt * 3.2; const sz = u.size * (0.5 + u.t); s.scale.set(sz, sz, 1); s.material.opacity = Math.max(0, 1 - u.t); if (u.t >= 1) s.visible = false; }
    this.flashLight.intensity *= Math.max(0, 1 - dt * 7);

    // Feux de navigation : rouge à bâbord, vert à tribord, stroboscope blanc à l'arrière
    const zc = this.ship.core.position.z, tail = -(this.ship.radius - 22) - 4;
    this.navR.position.z = this.navG.position.z = zc; this.strobe.position.set(0, 2.4, tail + 6);
    const blink = 0.55 + 0.45 * Math.sin(t * 2.2); this.navR.material.opacity = this.navG.material.opacity = blink;
    this.strobe.material.opacity = (t % 1.6) < 0.07 || ((t + 0.22) % 1.6) < 0.07 ? 1 : 0;

    // Moteurs : lumière rose sur la coque, avec scintillement
    this.engineLight.position.set(0, 0, tail - 8);
    this.engineLight.intensity = ctx.thrust * 700 * (0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 13));

    // Traînées de vitesse
    const target = ctx.trip ? 0.12 + 0.1 * Math.min(ctx.speed, 8) / 8 : ctx.thrust > 0.5 ? 0.2 : 0;
    const lm = this.lines.material; lm.opacity += (target - lm.opacity) * Math.min(1, dt * 2);
    this.lines.visible = lm.opacity > 0.005;
    if (this.lines.visible) {
      const sp = (60 + 260 * Math.min(ctx.speed || 1, 8) / 8) * dt, p = this.lp;
      for (let i = 0; i < p.length / 6; i++) { p[i * 6 + 2] -= sp; p[i * 6 + 5] -= sp; if (p[i * 6 + 5] < -250) this.resetLine(i, false); }
      this.lines.geometry.attributes.position.needsUpdate = true;
    }
  }
}

// Passe finale : vignettage, légère aberration chromatique, grain
export const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmount: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uAmount; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c=vUv-0.5; float r2=dot(c,c); vec2 off=c*r2*0.012*uAmount;
      vec3 col=vec3(texture2D(tDiffuse,vUv+off).r, texture2D(tDiffuse,vUv).g, texture2D(tDiffuse,vUv-off).b);
      col*=1.0-0.55*smoothstep(0.18,0.75,r2)*uAmount;
      col+=(hash(vUv*vec2(1920.0,1080.0)+uTime)-0.5)*0.022*uAmount;
      gl_FragColor=vec4(col,1.0);
    }`,
};
