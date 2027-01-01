// Décor spatial : ciel, Soleil mourant, Terre qui gèle, Voile de noctiles, drones.
import * as THREE from 'three';

export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<6;i++){s+=a*snoise(p);p=p*2.03+vec3(11.7);a*=0.5;}return s;}
`;

const DIR = /* glsl */`
vec3 dirFromUv(vec2 uv){ float lon=(uv.x-0.5)*6.2831853, lat=(uv.y-0.5)*3.14159265;
  return vec3(cos(lat)*cos(lon), sin(lat), -cos(lat)*sin(lon)); }
`;

// Rend un shader procédural une seule fois dans une texture équirectangulaire.
function bake(renderer, body, w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; ${NOISE} ${DIR} void main(){ vec3 d=dirFromUv(vUv); ${body} }`,
    depthTest: false, depthWrite: false,
  });
  const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const old = renderer.getRenderTarget(), tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(old);
  renderer.toneMapping = tm; mat.dispose();
  return rt.texture;
}

export const SUN_DIR = new THREE.Vector3(0.72, 0.38, 0.58).normalize();
const EARTH_POS = new THREE.Vector3(0.75, -0.45, -0.48).normalize().multiplyScalar(820);

export class Space {
  constructor(renderer, scene, lowPower) {
    this.scene = scene; this.t = 0;
    const big = lowPower ? 1024 : 2048;

    // --- Ciel : Voie lactée cuite en texture + étoiles ponctuelles
    const skyTex = bake(renderer, `
      vec3 ax=normalize(vec3(0.35,0.9,0.25)); float b=dot(d,ax);
      float band=exp(-b*b*14.0);
      float n=fbm(d*3.0)*0.5+0.5; float dust=smoothstep(0.35,0.75,fbm(d*5.0+3.0)*0.5+0.5);
      vec3 c=mix(vec3(0.10,0.13,0.24),vec3(0.30,0.22,0.16),n)*band*(0.35+0.9*n)*(1.0-0.75*dust*band);
      c+=vec3(0.012,0.016,0.03)*(0.5+0.5*fbm(d*1.5));
      float s=snoise(d*260.0); c+=vec3(0.9,0.92,1.0)*pow(max(s,0.0),14.0)*(0.25+band);
      gl_FragColor=vec4(c*0.62,1.0);`, big, big / 2);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }));
    scene.add(this.sky);

    const N = 3200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(4200); v.toArray(pos, i * 3);
      const k = Math.pow(Math.random(), 6);
      siz[i] = 1.1 + k * 3.2;
      c.setHSL(Math.random() < 0.55 ? 0.6 : 0.08, 0.55 * Math.random(), 0.72).multiplyScalar(0.5 + k * 3).toArray(col, i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: { uPx: { value: renderer.getPixelRatio() } }, vertexColors: true, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aSize; uniform float uPx; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uPx; }',
      fragmentShader: 'precision mediump float; varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); gl_FragColor=vec4(vC*smoothstep(0.5,0.05,d),1.0); }',
    }));
    scene.add(this.stars);

    // --- Soleil : granulation animée, filaments sombres du Voile
    this.sunU = { uTime: { value: 0 }, uL: { value: 1 }, uGain: { value: 1 }, uTint: { value: new THREE.Color(1, 0.86, 0.62) } };
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), new THREE.ShaderMaterial({
      uniforms: this.sunU,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position/150.0; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `precision highp float; uniform float uTime,uL,uGain; uniform vec3 uTint; varying vec3 vP,vN,vV; ${NOISE}
        void main(){
          float mu=max(dot(normalize(vN),normalize(vV)),0.0);
          float gran=fbm(vP*6.0+vec3(0.0,uTime*0.05,0.0))*0.5+0.5;
          float veil=fbm(vP*2.2+vec3(uTime*0.02,0.0,7.0))*0.5+0.5;
          float cover=smoothstep(uL*1.15-0.25,uL*1.15+0.1,veil+0.15*gran);
          vec3 hot=uTint*(0.75+0.5*gran);
          vec3 c=hot*(0.35+0.65*pow(mu,0.5));
          c=mix(c,c*vec3(0.22,0.03,0.06),cover*0.95);
          gl_FragColor=vec4(c*(0.75+1.15*uL)*uGain,1.0);
        }`,
    }));
    this.sun.position.copy(SUN_DIR).multiplyScalar(3000);
    scene.add(this.sun);
    const glowTex = radialTex();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, color: 0xffc98a }));
    this.glow.position.copy(this.sun.position); this.glow.renderOrder = -1;
    scene.add(this.glow);

    // --- Terre : relief, nuages, villes et glace cuits ; éclairage et gel calculés en direct
    const earthTex = bake(renderer, `
      float h=fbm(d*1.7+vec3(3.1))+0.22*fbm(d*7.0);
      vec3 w=d*3.2+vec3(fbm(d*2.0+5.0),fbm(d*2.0+9.0),0.0)*0.9;
      float cl=fbm(w)*0.5+0.5;
      float city=pow(max(snoise(d*38.0)*0.5+0.5,0.0),3.0)*smoothstep(0.1,0.5,fbm(d*5.0+20.0)*0.5+0.5);
      float det=fbm(d*9.0+40.0)*0.5+0.5;
      gl_FragColor=vec4(h*0.5+0.5,cl,city,det);`, big, big / 2);
    this.earthU = { uMap: { value: earthTex }, uSun: { value: SUN_DIR.clone() }, uL: { value: 1 }, uIce: { value: 0 }, uTime: { value: 0 }, uAlien: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.95, 0.88) } };
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(250, 96, 64), new THREE.ShaderMaterial({
      uniforms: this.earthU,
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vLat; void main(){ vUv=uv; vLat=normal.y; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; uniform sampler2D uMap; uniform vec3 uSun,uSunCol; uniform float uL,uIce,uTime,uAlien; varying vec2 vUv; varying vec3 vN,vW; varying float vLat;
        void main(){
          vec4 t=texture2D(uMap,vUv); vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
          float h=t.r; float land=smoothstep(0.52,0.545,h);
          float lat=abs(vLat);
          float edge=mix(0.9,-0.25,uIce);
          float ice=smoothstep(edge-0.04,edge+0.06,lat+(t.a-0.5)*0.28+(h-0.5)*0.25*land);
          vec3 sea=mix(vec3(0.004,0.03,0.09),vec3(0.02,0.11,0.2),smoothstep(0.42,0.54,h));
          vec3 veg=mix(vec3(0.04,0.11,0.03),vec3(0.3,0.23,0.12),smoothstep(0.35,0.75,t.a+0.4*(0.5-lat)));
          vec3 rock=mix(veg,vec3(0.32,0.3,0.28),smoothstep(0.68,0.8,h));
          vec3 seaA=mix(vec3(0.05,0.02,0.07),vec3(0.2,0.07,0.16),smoothstep(0.42,0.54,h));
          vec3 vegA=mix(vec3(0.02,0.13,0.12),vec3(0.42,0.17,0.07),t.a);
          sea=mix(sea,seaA,uAlien); rock=mix(rock,vegA,uAlien);
          vec3 alb=mix(sea,rock,land);
          alb=mix(alb,mix(vec3(0.62,0.72,0.82),vec3(0.86,0.9,0.95),t.a),ice);
          float ndl=dot(N,uSun); float day=smoothstep(-0.12,0.3,ndl);
          vec3 H=normalize(uSun+V); float spec=pow(max(dot(N,H),0.0),60.0)*(1.0-land)*(1.0-ice)*0.9;
          float cl=smoothstep(0.52,0.8,texture2D(uMap,vUv+vec2(uTime*0.0012,0.0)).g);
          vec3 lit=uSunCol*(0.18+0.95*uL);
          vec3 c=(alb*(1.0-cl*0.9)+vec3(cl)*0.85)*max(ndl,0.0)*lit+spec*lit;
          float cities=smoothstep(0.25,0.6,t.b)*land*(1.0-ice)*(1.0-day)*(1.0-uAlien);
          c+=vec3(1.0,0.62,0.25)*cities*1.6*smoothstep(0.2,0.6,uL);
          float rim=pow(1.0-max(dot(N,V),0.0),3.0);
          c+=mix(vec3(0.25,0.5,1.0),vec3(0.9,0.35,0.3),uAlien)*rim*(0.15+0.85*day)*(0.3+0.7*uL)*0.9;
          gl_FragColor=vec4(c,1.0);
        }`,
    }));
    this.earth.position.copy(EARTH_POS); this.earth.rotation.z = 0.41;
    scene.add(this.earth);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 16), new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1 }));
    this.moon.position.set(1500, 420, -1700); scene.add(this.moon);

    // --- Le Voile : rivière de poussière vivante entre le Soleil et nous
    const VN = lowPower ? 2500 : 6000, vp = new Float32Array(VN * 3), vs = new Float32Array(VN);
    const a = SUN_DIR.clone().multiplyScalar(2800), b = new THREE.Vector3(600, -900, -2400), m = new THREE.Vector3(1900, -300, -500);
    const curve = new THREE.QuadraticBezierCurve3(a, m, b);
    for (let i = 0; i < VN; i++) {
      const t = Math.pow(Math.random(), 0.8), p = curve.getPoint(t), w = 60 + 380 * t;
      p.add(new THREE.Vector3().randomDirection().multiplyScalar(w * Math.pow(Math.random(), 2)));
      p.toArray(vp, i * 3); vs[i] = t;
    }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.BufferAttribute(vp, 3)); vg.setAttribute('aT', new THREE.BufferAttribute(vs, 1));
    this.veilU = { uReach: { value: 0 }, uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } };
    this.veil = new THREE.Points(vg, new THREE.ShaderMaterial({
      uniforms: this.veilU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aT; uniform float uReach,uTime,uPx; varying float vA; void main(){ vA=smoothstep(uReach,uReach-0.25,aT)*(0.55+0.45*sin(uTime*1.3+aT*90.0)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=(1.4+2.0*fract(aT*57.0))*uPx; }',
      fragmentShader: 'precision mediump float; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); gl_FragColor=vec4(vec3(1.0,0.22,0.42)*vA*smoothstep(0.5,0.1,d)*0.9,1.0); }',
    }));
    scene.add(this.veil);

    // --- Poussière de noctiles autour du chantier (tempêtes)
    const MN = 260, mp = new Float32Array(MN * 3);
    for (let i = 0; i < MN * 3; i++) mp[i] = (Math.random() - 0.5) * 160;
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: glowTex, size: 1.6, color: 0xff3f6e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(this.motes);

    // --- Drones : petites lumières en va-et-vient
    this.drones = [];
    const cols = { mine: 0xffb347, ice: 0x7fd4e8, harvest: 0xff4f7d, shuttle: 0xffffff };
    this.targets = { mine: new THREE.Vector3(-500, 300, 500), ice: new THREE.Vector3(200, 500, -600), harvest: SUN_DIR.clone().multiplyScalar(700), shuttle: EARTH_POS.clone().multiplyScalar(0.72) };
    for (let i = 0; i < 26; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.userData = { t: Math.random(), speed: 0.03 + Math.random() * 0.02, off: new THREE.Vector3().randomDirection().multiplyScalar(40), task: null, cols };
      sp.visible = false; scene.add(sp); this.drones.push(sp);
    }

    // --- Reflets et ciels détaillés
    this.renderer = renderer; this.skies = {}; this.skyKind = 'yard';
    this.makeEnv(null); this.loadSkies();

    // --- Lumières
    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 3.2);
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(120);
    this.sunLight.castShadow = !lowPower;
    const sh = this.sunLight.shadow; sh.mapSize.set(2048, 2048); sh.bias = -0.0006; sh.normalBias = 0.05;
    Object.assign(sh.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 20, far: 260 });
    scene.add(this.sunLight, this.sunLight.target);
    this.fill = new THREE.HemisphereLight(0x4a628c, 0x141a28, 0.42);
    scene.add(this.fill);
    this.earthLight = new THREE.DirectionalLight(0x4f7fd0, 0.5);
    this.earthLight.position.copy(EARTH_POS).normalize().multiplyScalar(100);
    scene.add(this.earthLight);
  }

  // Carte d'environnement pour les reflets : le ciel du moment, la lueur du Soleil, le clair de Terre
  makeEnv(img) {
    const ec = document.createElement('canvas'); ec.width = 512; ec.height = 256;
    const eg = ec.getContext('2d'); eg.fillStyle = '#0b111c'; eg.fillRect(0, 0, 512, 256);
    if (img) { eg.globalAlpha = 0.7; eg.drawImage(img, 0, 0, 512, 256); eg.globalAlpha = 0.18; eg.fillStyle = '#31425e'; eg.fillRect(0, 0, 512, 256); eg.globalAlpha = 1; }
    const spot = (d, r, c0, c1) => { const x = (Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * 512, y = (0.5 - Math.asin(d.y) / Math.PI) * 256;
      for (const ox of [-512, 0, 512]) { const g = eg.createRadialGradient(x + ox, y, 0, x + ox, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); eg.fillStyle = g; eg.fillRect(0, 0, 512, 256); } };
    spot(EARTH_POS.clone().normalize(), 140, 'rgba(70,120,200,.75)', 'rgba(70,120,200,0)');
    spot(SUN_DIR, 92, 'rgba(255,236,205,1)', 'rgba(255,170,90,0)'); spot(SUN_DIR, 24, 'rgba(255,255,255,1)', 'rgba(255,255,255,.6)');
    const et = new THREE.CanvasTexture(ec); et.mapping = THREE.EquirectangularReflectionMapping; et.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(this.renderer), old = this.scene.environment;
    this.scene.environment = pm.fromEquirectangular(et).texture; pm.dispose(); et.dispose(); if (old) old.dispose();
    if (this.scene.environmentIntensity === undefined || !old) this.scene.environmentIntensity = 1.6;
  }
  // Ciels peints (chantier, traversée, arrivée), chargés après le premier affichage
  loadSkies() {
    const L = new THREE.TextureLoader();
    for (const k of ['yard', 'trip', 'end']) L.load(`env/sky_${k}.jpg`, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; this.skies[k] = t; if (k === this.skyKind) this.applySky(); }, undefined, () => {});
  }
  setSky(kind) { if (kind !== this.skyKind) { this.skyKind = kind; this.applySky(); } }
  applySky() {
    const t = this.skies[this.skyKind]; if (!t) return;
    this.sky.material.map = t; this.sky.material.color.setScalar(this.skyKind === 'yard' ? 0.7 : 0.8); this.sky.material.needsUpdate = true;
    this.makeEnv(t.image);
  }

  // L : luminosité solaire 0..1 ; assign : drones par tâche
  setYard(L, assign, earthOpen, storm) {
    const dim = 1 - L;
    this.sunU.uL.value = L; this.earthU.uL.value = L; this.sunU.uGain.value = 1;
    this.earthU.uIce.value = THREE.MathUtils.clamp(dim / 0.75, 0, 1);
    this.sunU.uTint.value.setRGB(1, 0.86 - 0.42 * dim, 0.62 - 0.5 * dim);
    this.earthU.uSunCol.value.setRGB(1, 0.95 - 0.3 * dim, 0.88 - 0.45 * dim);
    this.sunLight.color.setRGB(1, 0.945 - 0.35 * dim, 0.86 - 0.5 * dim);
    this.sunLight.intensity = 0.4 + 1.7 * L;
    this.earthLight.intensity = 0.15 + 0.4 * L; this.scene.environmentIntensity = 0.28 + 0.42 * L;
    const g = 700 + 1500 * L; this.glow.scale.set(g, g, 1);
    this.glow.material.color.setRGB(1, 0.78 - 0.4 * dim, 0.54 - 0.4 * dim);
    this.glow.material.opacity = 0.1 + 0.26 * L;
    this.veilU.uReach.value = 0.2 + dim * 1.4;
    this.motes.material.opacity = storm ? 0.8 : Math.max(0, (dim - 0.6) * 2.5);
    const list = [];
    for (const k of ['mine', 'ice', 'harvest']) for (let i = 0; i < assign[k]; i++) list.push(k);
    if (earthOpen) list.push('shuttle', 'shuttle', 'shuttle');
    this.drones.forEach((d, i) => {
      const task = list[i] || null; d.visible = !!task;
      if (task && task !== d.userData.task) { d.material.color.setHex(d.userData.cols[task]); }
      d.userData.task = task;
    });
  }

  update(dt, speed) {
    this.t += dt;
    this.sunU.uTime.value = this.t; this.earthU.uTime.value = this.t; this.veilU.uTime.value = this.t;
    this.earth.rotation.y += dt * 0.012;
    const mp = this.motes.geometry.attributes.position;
    if (this.motes.material.opacity > 0.01) {
      for (let i = 0; i < mp.count; i++) {
        let x = mp.getX(i) - SUN_DIR.x * dt * 14, y = mp.getY(i) - SUN_DIR.y * dt * 14, z = mp.getZ(i) - SUN_DIR.z * dt * 14;
        if (Math.abs(x) > 80) x = -Math.sign(x) * 80; if (Math.abs(y) > 80) y = -Math.sign(y) * 80; if (Math.abs(z) > 80) z = -Math.sign(z) * 80;
        mp.setXYZ(i, x, y, z);
      }
      mp.needsUpdate = true;
    }
    for (const d of this.drones) {
      if (!d.visible) continue;
      const u = d.userData; u.t = (u.t + dt * u.speed * (0.4 + 0.6 * Math.min(speed, 3))) % 1;
      const k = u.t < 0.5 ? u.t * 2 : 2 - u.t * 2, e = k * k * (3 - 2 * k);
      d.position.copy(this.targets[u.task]).multiplyScalar(e).addScaledVector(u.off, 0.25 + Math.sin(e * Math.PI));
      const s = 1.1 + e * 5; d.scale.set(s, s, 1);
      d.material.opacity = 1 - e * 0.75;
    }
  }

  // Mise en scène du voyage puis de l'arrivée
  setCruise(k) {          // k : 0 départ → 1 espace profond
    this.earth.visible = k < 0.6; this.moon.visible = k < 0.3; this.veil.visible = k < 0.5;
    this.earth.position.copy(EARTH_POS).multiplyScalar(1 + k * 8);
    const s = Math.max(0.02, 1 - k * 1.15); this.sun.scale.setScalar(s);
    const g = (700 + 1500 * this.sunU.uL.value) * Math.max(0.05, 1 - k); this.glow.scale.set(g, g, 1);
    this.sunLight.intensity = (0.4 + 1.7 * this.sunU.uL.value) * Math.max(0.06, 1 - k);
    this.earthLight.intensity = 0.3 * (1 - k); this.motes.material.opacity = 0;
    this.drones.forEach(d => d.visible = false);
    this.sun.position.copy(SUN_DIR).multiplyScalar(3000).applyAxisAngle(new THREE.Vector3(0, 1, 0), k * 1.2).setZ(this.sun.position.z - k * 1500);
    this.glow.position.copy(this.sun.position);
  }
  setArrival(kind) {      // 'barnard' : naine rouge vivante ; 'alpha' : étoile déjà voilée
    const red = kind === 'barnard';
    this.sun.scale.setScalar(red ? 1.5 : 0.9);
    this.sun.position.copy(SUN_DIR).multiplyScalar(3000); this.glow.position.copy(this.sun.position);
    this.sunU.uL.value = red ? 1 : 0.3;
    this.sunU.uTint.value.setRGB(1, red ? 0.24 : 0.5, red ? 0.09 : 0.2); this.sunU.uGain.value = red ? 0.62 : 1;
    this.glow.material.color.setRGB(1, red ? 0.3 : 0.25, red ? 0.14 : 0.2);
    const g = red ? 2600 : 1000; this.glow.scale.set(g, g, 1); this.glow.material.opacity = 0.3;
    this.sunLight.color.setRGB(1, red ? 0.5 : 0.45, red ? 0.32 : 0.35); this.sunLight.intensity = red ? 2.1 : 0.9;
    this.earth.visible = true; this.earth.position.copy(EARTH_POS);
    this.earthU.uAlien.value = 1; this.earthU.uIce.value = red ? 0.12 : 0.85; this.earthU.uL.value = red ? 1 : 0.3;
    this.earthU.uSunCol.value.setRGB(1, red ? 0.62 : 0.5, red ? 0.45 : 0.4);
    this.earthLight.color.setHex(red ? 0xb04a5a : 0x403050); this.earthLight.intensity = 0.4;
    this.veil.visible = !red; this.veilU.uReach.value = 1.4; this.moon.visible = false;
  }
}

export function radialTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
