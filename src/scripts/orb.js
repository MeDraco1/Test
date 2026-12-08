/**
 * INVORA particle orb — an interactive WebGL sphere inspired by the
 * Motion.dev particle-orb experience, rebuilt from scratch for INVORA.
 *
 * Structure: a crisp spherical shell of thousands of gold/cream points with a
 * sparse outer halo, and a tilted inner core cloud that counter-rotates.
 * The whole sphere slowly rotates, tilts toward the cursor with spring
 * physics, receives "throw" momentum from cursor velocity, and dimples away
 * from the pointer while hovered. On load, particles gather from a scattered
 * cloud into the sphere (chaos → order).
 *
 * Degrades gracefully: reduced motion renders one static frame; missing WebGL
 * leaves the canvas blank (the hero video still carries the scene).
 */
import * as THREE from 'three';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

const PALETTE = [
  new THREE.Color('#fffbe8'), // cream
  new THREE.Color('#f4efd3'), // champagne
  new THREE.Color('#d3c17d'), // gold
  new THREE.Color('#b8a35f'), // deep gold
];

function makeDistribution(isMobile) {
  const shellCount = isMobile ? 5200 : 9500;
  const haloCount = isMobile ? 700 : 1200;
  const coreCount = isMobile ? 2200 : 3800;
  const total = shellCount + haloCount + coreCount;

  const base = new Float32Array(total * 3);
  const seed = new Float32Array(total);
  const size = new Float32Array(total);
  const tint = new Float32Array(total);
  const dim = new Float32Array(total);

  let i = 0;
  const put = (x, y, z, s, t, d, jitterSeed) => {
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    seed[i] = jitterSeed ?? Math.random();
    size[i] = s;
    tint[i] = t;
    dim[i] = d;
    i++;
  };

  // Shell — fibonacci sphere for an even, crafted distribution.
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let n = 0; n < shellCount; n++) {
    const y = 1 - (n / (shellCount - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * n;
    const radial = 1 + (Math.random() - 0.5) * 0.028;
    put(
      Math.cos(theta) * r * radial,
      y * radial,
      Math.sin(theta) * r * radial,
      0.5 + Math.random() * 0.85,
      Math.random() < 0.72 ? Math.random() * 0.45 : 0.45 + Math.random() * 0.55,
      0.85 + Math.random() * 0.15,
      n / shellCount,
    );
  }

  // Halo — sparse loose particles drifting outside the shell.
  for (let n = 0; n < haloCount; n++) {
    const dir = new THREE.Vector3().randomDirection();
    const d = 1.06 + Math.pow(Math.random(), 1.6) * 0.5;
    put(dir.x * d, dir.y * d, dir.z * d, 0.4 + Math.random() * 0.6, Math.random() * 0.4, 0.5 + Math.random() * 0.25, Math.random());
  }

  // Core — a flat-ish swirling galaxy cloud on a tilted plane.
  const tilt = new THREE.Euler(0.9, 0.35, 0.55);
  for (let n = 0; n < coreCount; n++) {
    const arm = n % 3;
    const t = Math.pow(Math.random(), 0.62);
    const angle = t * Math.PI * 3.1 + arm * ((Math.PI * 2) / 3) + (Math.random() - 0.5) * 0.55 * (1.15 - t);
    const radius = 0.1 + t * 0.52;
    const p = new THREE.Vector3(
      Math.cos(angle) * radius + (Math.random() - 0.5) * 0.045,
      (Math.random() - 0.5) * 0.16 * (1.25 - t),
      Math.sin(angle) * radius + (Math.random() - 0.5) * 0.045,
    );
    p.applyEuler(tilt);
    put(p.x, p.y, p.z, 0.5 + Math.random() * 0.8, 0.25 + Math.random() * 0.75, 0.32 + Math.random() * 0.22, Math.random());
  }

  return { base, seed, size, tint, dim, total };
}

const VERT = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTint;
  attribute float aDim;
  attribute vec3 aScatter;

  uniform float uTime;
  uniform float uEntrance;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform vec3 uPointerDir;
  uniform float uPush;

  varying float vAlpha;
  varying float vTint;
  varying float vSeed;

  // spring-ish ease for the entrance gather
  float gatherEase(float t) {
    return 1.0 - pow(1.0 - t, 3.0) * cos(t * 4.2);
  }

  void main() {
    vTint = aTint;
    vSeed = aSeed;
    float layerDim = aDim;

    float delay = aSeed * 0.45;
    float p = clamp((uEntrance - delay) / 0.55, 0.0, 1.0);
    float gathered = gatherEase(p);

    vec3 pos = mix(aScatter, position, gathered);

    // gentle breathing drift along the surface normal
    vec3 nrm = normalize(position);
    float breathe = sin(uTime * (0.55 + aSeed * 0.85) + aSeed * 43.7) * 0.014;
    pos += nrm * breathe * gathered;

    // pointer dimple — particles shy away from the cursor
    if (uPush > 0.001 && gathered > 0.5) {
      vec3 toParticle = normalize(pos + vec3(0.0001));
      float focus = dot(toParticle, uPointerDir);
      float falloff = smoothstep(0.62, 0.985, focus);
      pos = mix(pos, pos + toParticle * 0.16, falloff * uPush * gathered);
    }

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float depth = clamp(-mv.z, 0.4, 4.0);
    gl_PointSize = aSize * uPixelRatio * uScale * (0.62 / depth) * (0.35 + 0.65 * gathered);

    // front particles shine, back particles recede; subtle twinkle
    float facing = clamp(normalize(mv.xyz).z * -1.0 * 0.5 + 0.62, 0.1, 1.0);
    float twinkle = 0.74 + 0.26 * sin(uTime * (0.8 + aSeed * 2.6) + aSeed * 91.0);
    vAlpha = facing * twinkle * gathered * layerDim;
  }
`;

const FRAG = /* glsl */ `
  precision mediump float;

  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vTint;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float falloff = smoothstep(0.5, 0.06, d);
    if (falloff < 0.01) discard;

    vec3 color = vTint < 0.5
      ? mix(uColorA, uColorB, vTint * 2.0)
      : mix(uColorB, uColorC, (vTint - 0.5) * 2.0);

    // warm highlight for a few bright stars
    if (vSeed > 0.985) color = mix(color, vec3(1.0, 0.99, 0.94), 0.55);

    gl_FragColor = vec4(color, falloff * vAlpha * uOpacity);
  }
`;

/** Small critically-damped-ish spring integrator. */
function spring(current, velocity, target, stiffness, damping, dt) {
  const force = (target - current) * stiffness - velocity * damping;
  const v = velocity + force * dt;
  return [current + v * dt, v];
}

export function initOrb(canvas) {
  if (!canvas) return;

  // Probe WebGL quietly first so a missing GPU leaves no console errors behind.
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) {
    canvas.remove();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    canvas.remove();
    return;
  }

  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const data = makeDistribution(isMobile);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
  camera.position.z = 3.1;

  const scatter = new Float32Array(data.total * 3);
  for (let n = 0; n < data.total; n++) {
    const dir = new THREE.Vector3().randomDirection();
    const d = 2.1 + Math.random() * 2.4;
    scatter[n * 3] = dir.x * d;
    scatter[n * 3 + 1] = dir.y * d;
    scatter[n * 3 + 2] = dir.z * d;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.base, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(data.seed, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(data.tint, 1));
  geometry.setAttribute('aDim', new THREE.BufferAttribute(data.dim, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uEntrance: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uScale: { value: 1 },
      uPointerDir: { value: new THREE.Vector3(0, 0, 1) },
      uPush: { value: 0 },
      uOpacity: { value: 0.8 },
      uColorA: { value: PALETTE[0] },
      uColorB: { value: PALETTE[2] },
      uColorC: { value: PALETTE[3] },
    },
  });

  const points = new THREE.Points(geometry, material);
  const orbGroup = new THREE.Group();
  orbGroup.add(points);
  scene.add(orbGroup);

  // ---- sizing -------------------------------------------------------------
  const hero = canvas.parentElement;
  let orbRadiusPx = 300;