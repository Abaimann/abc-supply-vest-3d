import * as THREE from 'three';

export const RING_SLOTS = [
  {
    id: 'ring-1',
    label: 'Ring 1',
    positionLabel: 'Kiri luar',
    meshName: 'DRing_Right_Outer',
    curveDir: -1,
    fallbackPos: [-0.2025, -0.0797, 0.085],
    fallbackYaw: -0.40,
  },
  {
    id: 'ring-2',
    label: 'Ring 2',
    positionLabel: 'Kiri dalam',
    meshName: 'DRing_Right_Inner',
    curveDir: 1,
    fallbackPos: [-0.0545, -0.0797, 0.111],
    fallbackYaw: -0.04,
  },
  {
    id: 'ring-3',
    label: 'Ring 3',
    positionLabel: 'Kanan dalam',
    meshName: 'DRing_Left_Inner',
    curveDir: -1,
    fallbackPos: [0.0545, -0.0797, 0.111],
    fallbackYaw: 0.04,
  },
  {
    id: 'ring-4',
    label: 'Ring 4',
    positionLabel: 'Kanan luar',
    meshName: 'DRing_Left_Outer',
    curveDir: 1,
    fallbackPos: [0.2025, -0.0797, 0.085],
    fallbackYaw: 0.40,
  },
];

export const KEYCHAIN_CATALOG = [
  { id: 'strap', name: 'Strap', fullName: 'Strap Woven ABC' },
  { id: 'carabiner', name: 'Paracord', fullName: 'Carabiner Paracord' },
  { id: 'compass', name: 'Kompas', fullName: 'Kompas Mini Ekspedisi' },
  { id: 'whistle', name: 'Peluit', fullName: 'Peluit Survival Metal' },
  { id: 'acrylic', name: 'Akrilik', fullName: 'Ganci Akrilik Emblem' },
  { id: 'leather', name: 'Kulit', fullName: 'Ganci Kulit & Kunci' },
];

function createResourceTracker() {
  const geos = [];
  const mats = [];
  const texs = [];
  return {
    geo(g) {
      geos.push(g);
      return g;
    },
    mat(m) {
      mats.push(m);
      return m;
    },
    tex(t) {
      texs.push(t);
      return t;
    },
    mesh(geometry, material, { castShadow = true, receiveShadow = true } = {}) {
      geos.push(geometry);
      if (Array.isArray(material)) {
        for (const m of material) {
          if (!mats.includes(m)) mats.push(m);
        }
      } else if (material && !mats.includes(material)) {
        mats.push(material);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      return mesh;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

/**
 * Normalize planar XY UVs of an ExtrudeGeometry or ShapeGeometry into [0, 1]
 * so CanvasTextures with default flipY=true map cleanly upright.
 */
function normalizePlanarUVs(geometry) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const pos = geometry.attributes.position;
  const spanX = Math.max(1e-6, bb.max.x - bb.min.x);
  const spanY = Math.max(1e-6, bb.max.y - bb.min.y);
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uvs[i * 2] = (pos.getX(i) - bb.min.x) / spanX;
    uvs[i * 2 + 1] = (pos.getY(i) - bb.min.y) / spanY;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

/**
 * Creates top split ring wrapped around D-ring wire at origin (0, 0, 0) in root,
 * and returns a pendulum group pivoted cleanly at the bottom of the top ring.
 */
function createBaseRig(metalMat, track, { ringRadius = 0.0044, wireRadius = 0.00095 } = {}) {
  const root = new THREE.Group();

  // Offset downward so inner top of jump ring rests cleanly on the 1.85 mm D-ring wire
  const ringCenterY = 0.00185 - (ringRadius - wireRadius);
  const topRing = track.mesh(new THREE.TorusGeometry(ringRadius, wireRadius, 12, 26), metalMat);
  topRing.rotation.y = Math.PI * 0.5;
  topRing.position.set(0, ringCenterY, 0);
  root.add(topRing);

  const pendulum = new THREE.Group();
  pendulum.position.set(0, ringCenterY - ringRadius, 0);
  root.add(pendulum);

  return { root, pendulum };
}

/**
 * Shared swivel snap hook hardware inside pendulum coordinates (from y = 0 down to y = -0.017).
 */
function addSwivelClasp(pendulum, metalMat, track) {
  const claspGroup = new THREE.Group();

  // Top eyelet interlocking with the bottom wire of topRing
  const eyelet = track.mesh(new THREE.TorusGeometry(0.0031, 0.0008, 10, 20), metalMat);
  eyelet.position.set(0, -0.0031, 0);
  claspGroup.add(eyelet);

  // Swivel collar barrel
  const collar = track.mesh(new THREE.CylinderGeometry(0.0021, 0.0024, 0.0036, 14), metalMat);
  collar.position.set(0, -0.0074, 0);
  claspGroup.add(collar);

  const flange = track.mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0014, 14), metalMat);
  flange.position.set(0, -0.0094, 0);
  claspGroup.add(flange);

  // Lower D-bail / snap loop
  const lowerBail = track.mesh(new THREE.TorusGeometry(0.0034, 0.00085, 10, 20), metalMat);
  lowerBail.rotation.y = Math.PI * 0.5;
  lowerBail.position.set(0, -0.0132, 0);
  claspGroup.add(lowerBail);

  // Side thumb trigger stud
  const trigger = track.mesh(new THREE.BoxGeometry(0.0014, 0.0028, 0.0014), metalMat);
  trigger.position.set(0.0025, -0.0115, 0);
  claspGroup.add(trigger);

  pendulum.add(claspGroup);
  return -0.0165;
}

/* ============================================================================
 * 1. STRAP WOVEN ABC
 * ============================================================================ */
function makeStrapTexture({ front = true } = {}) {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep obsidian woven nylon base
  ctx.fillStyle = '#15161a';
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal ballistic nylon ribbing
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, y, w, 3);
  }

  // Subtle vertical twill columns
  for (let x = 0; x < w; x += 14) {
    ctx.fillStyle = x % 28 === 0 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(x, 0, 6, h);
  }

  // Warm gold-amber edge accent stripes
  ctx.fillStyle = '#d9a938';
  ctx.fillRect(26, 0, 12, h);
  ctx.fillRect(w - 38, 0, 12, h);

  // Stitched inner border ticks
  ctx.fillStyle = 'rgba(244, 240, 232, 0.55)';
  for (let y = 24; y < h - 24; y += 26) {
    ctx.fillRect(54, y, 5, 14);
    ctx.fillRect(w - 59, y, 5, 14);
  }

  // Crisp woven lettering rotated along strap axis
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-Math.PI * 0.5);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Emblem diamond accent
  ctx.fillStyle = '#f0c441';
  ctx.beginPath();
  ctx.moveTo(-360, 0);
  ctx.lineTo(-332, -24);
  ctx.lineTo(-304, 0);
  ctx.lineTo(-332, 24);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(360, 0);
  ctx.lineTo(332, -24);
  ctx.lineTo(304, 0);
  ctx.lineTo(332, 24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f5f5f7';
  ctx.font = '800 84px "League Spartan", "Segoe UI", sans-serif';
  ctx.fillText(front ? 'ABC SUPPLY' : 'ABC UTILITY', 0, -28);

  ctx.fillStyle = '#f0c441';
  ctx.font = '700 42px "Hanken Grotesk", "Segoe UI", sans-serif';
  ctx.fillText(front ? 'FIELD UTILITY' : 'EST. 2025 // SPEC', 0, 42);
  ctx.restore();

  // Top clamp shadow
  const gradTop = ctx.createLinearGradient(0, 0, 0, 90);
  gradTop.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  gradTop.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradTop;
  ctx.fillRect(0, 0, w, 90);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildStrapKeychain() {
  const track = createResourceTracker();
  const gunmetal = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.85, roughness: 0.30 })
  );
  const silverRivet = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xd6dae0, metalness: 0.94, roughness: 0.20 })
  );
  const { root, pendulum } = createBaseRig(gunmetal, track);
  addSwivelClasp(pendulum, gunmetal, track);

  // Metal crimp clamp securing folded nylon webbing
  const clampGeo = new THREE.BoxGeometry(0.025, 0.009, 0.0056);
  const clamp = track.mesh(clampGeo, gunmetal);
  clamp.position.set(0, -0.019, 0);
  pendulum.add(clamp);

  // Twin brushed silver rivets on front and back of crimp clamp
  const rivetGeo = new THREE.CylinderGeometry(0.0017, 0.0017, 0.0066, 12);
  rivetGeo.rotateX(Math.PI * 0.5);
  track.geo(rivetGeo);
  for (const rx of [-0.0075, 0.0075]) {
    const rivet = track.mesh(rivetGeo, silverRivet);
    rivet.position.set(rx, -0.019, 0);
    pendulum.add(rivet);
  }

  // Woven strap body with gentle S-drape curvature along length
  const strapGeo = new THREE.BoxGeometry(0.023, 0.084, 0.0026, 1, 18, 1);
  const pos = strapGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const t = (0.042 - y) / 0.084; // 0 top -> 1 bottom
    const drapeZ = Math.sin(t * Math.PI) * 0.0022;
    pos.setZ(i, pos.getZ(i) + drapeZ);
  }
  strapGeo.computeVertexNormals();

  const texFront = track.tex(makeStrapTexture({ front: true }));
  const texBack = track.tex(makeStrapTexture({ front: false }));
  const sideMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x18191d, roughness: 0.88, metalness: 0.05 })
  );
  const frontMat = track.mat(
    new THREE.MeshStandardMaterial({ map: texFront, roughness: 0.84, metalness: 0.04 })
  );
  const backMat = track.mat(
    new THREE.MeshStandardMaterial({ map: texBack, roughness: 0.84, metalness: 0.04 })
  );

  const strap = track.mesh(strapGeo, [sideMat, sideMat, sideMat, sideMat, frontMat, backMat]);
  strap.position.set(0, -0.062, 0);
  pendulum.add(strap);

  return { root, pendulum, dispose: () => track.dispose() };
}

/* ============================================================================
 * 2. CARABINER PARACORD
 * ============================================================================ */
function makeParacordTexture(baseHex, fleckHex) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 4;
  for (let i = -size; i < size * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  ctx.fillStyle = fleckHex;
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function buildCarabinerKeychain() {
  const track = createResourceTracker();
  const charcoalMetal = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x22252b, metalness: 0.84, roughness: 0.34 })
  );
  const silverGate = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.95, roughness: 0.18 })
  );
  const brassBeadMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xc59a4a, metalness: 0.92, roughness: 0.24 })
  );

  const { root, pendulum } = createBaseRig(charcoalMetal, track, {
    ringRadius: 0.0042,
    wireRadius: 0.0009,
  });

  // Top interlock ring of carabiner body
  const topEye = track.mesh(new THREE.TorusGeometry(0.0029, 0.0008, 10, 18), charcoalMetal);
  topEye.position.set(0, -0.0028, 0);
  pendulum.add(topEye);

  // Sculpted beveled C-shaped D-carabiner frame with opening on +X side for spring gate
  const carShape = new THREE.Shape();
  carShape.moveTo(0.0035, 0.0115);
  carShape.quadraticCurveTo(0.002, 0.0155, -0.003, 0.0155);
  carShape.bezierCurveTo(-0.0115, 0.0155, -0.0115, -0.0155, -0.003, -0.0155);
  carShape.quadraticCurveTo(0.0025, -0.0155, 0.0042, -0.011);
  carShape.lineTo(0.0018, -0.0092);
  carShape.quadraticCurveTo(0.0002, -0.012, -0.003, -0.012);
  carShape.bezierCurveTo(-0.0074, -0.012, -0.0074, 0.012, -0.003, 0.012);
  carShape.quadraticCurveTo(0.0002, 0.012, 0.0016, 0.0096);
  carShape.closePath();

  const carGeo = new THREE.ExtrudeGeometry(carShape, {
    depth: 0.0024,
    bevelEnabled: true,
    bevelThickness: 0.0007,
    bevelSize: 0.0007,
    bevelSegments: 2,
    curveSegments: 18,
  });
  carGeo.translate(0, 0, -0.0012);
  const carabinerMesh = track.mesh(carGeo, charcoalMetal);
  carabinerMesh.position.set(0.001, -0.0195, 0);
  pendulum.add(carabinerMesh);

  // Spring gate rod & upper hinge nose
  const gateRod = track.mesh(new THREE.CylinderGeometry(0.00125, 0.00125, 0.022, 12), silverGate);
  gateRod.position.set(0.0045, -0.0195, 0);
  gateRod.rotation.z = 0.04;
  pendulum.add(gateRod);

  const gateSleeve = track.mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.007, 12), charcoalMetal);
  gateSleeve.position.set(0.0044, -0.019, 0);
  gateSleeve.rotation.z = 0.04;
  pendulum.add(gateSleeve);

  // Paracord woven materials (Olive Drab + Tactical Black)
  const oliveTex = track.tex(makeParacordTexture('#3e4d34', 'rgba(130, 150, 95, 0.25)'));
  const blackTex = track.tex(makeParacordTexture('#1b1d20', 'rgba(255, 255, 255, 0.14)'));
  const oliveMat = track.mat(
    new THREE.MeshStandardMaterial({ map: oliveTex, roughness: 0.88, metalness: 0.03 })
  );
  const blackMat = track.mat(
    new THREE.MeshStandardMaterial({ map: blackTex, roughness: 0.90, metalness: 0.03 })
  );

  // Twin vertical inner core cords looping around bottom bar of carabiner
  const coreGeo = new THREE.CylinderGeometry(0.0021, 0.0021, 0.060, 12);
  track.geo(coreGeo);
  for (const cx of [-0.0022, 0.0022]) {
    const core = track.mesh(coreGeo, blackMat);
    core.position.set(cx, -0.061, 0);
    pendulum.add(core);
  }

  // Alternating cobra-weave paracord knots (9 stacked wraps)
  const knotGeo = new THREE.CapsuleGeometry(0.0028, 0.0076, 6, 12);
  knotGeo.rotateZ(Math.PI * 0.5);
  track.geo(knotGeo);
  for (let i = 0; i < 9; i += 1) {
    const y = -0.038 - i * 0.0054;
    const mat = i % 2 === 0 ? oliveMat : blackMat;
    const wrap = track.mesh(knotGeo, mat);
    wrap.position.set(0, y, 0);
    wrap.rotation.z = i % 2 === 0 ? 0.06 : -0.06;
    pendulum.add(wrap);
  }

  // Fluted brass tactical lanyard bead near bottom
  const beadPts = [
    new THREE.Vector2(0.0030, -0.0052),
    new THREE.Vector2(0.0052, -0.0044),
    new THREE.Vector2(0.0056, -0.0018),
    new THREE.Vector2(0.0043, 0.0),
    new THREE.Vector2(0.0056, 0.0018),
    new THREE.Vector2(0.0052, 0.0044),
    new THREE.Vector2(0.0030, 0.0052),
  ];
  const beadGeo = new THREE.LatheGeometry(beadPts, 20);
  const bead = track.mesh(beadGeo, brassBeadMat);
  bead.position.set(0, -0.089, 0);
  pendulum.add(bead);

  // Two short knotted tail strands below bead
  const tailGeo = new THREE.CylinderGeometry(0.0020, 0.0018, 0.015, 10);
  const capGeo = new THREE.SphereGeometry(0.0022, 10, 8);
  track.geo(tailGeo);
  track.geo(capGeo);
  for (const s of [-1, 1]) {
    const tail = track.mesh(tailGeo, s < 0 ? oliveMat : blackMat);
    tail.position.set(s * 0.0028, -0.099, s * 0.0008);
    tail.rotation.z = s * 0.14;
    pendulum.add(tail);

    const endCap = track.mesh(capGeo, charcoalMetal);
    endCap.position.set(s * 0.0038, -0.106, s * 0.0008);
    pendulum.add(endCap);
  }

  return { root, pendulum, dispose: () => track.dispose() };
}

/* ============================================================================
 * 3. KOMPAS MINI EKSPEDISI
 * ============================================================================ */
function makeCompassDialTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size * 0.5;

  // Deep midnight-navy dial plate
  const bgGrad = ctx.createRadialGradient(c, c, 24, c, c, c);
  bgGrad.addColorStop(0, '#162033');
  bgGrad.addColorStop(1, '#0c111a');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  // Concentric ivory instrumentation rings
  ctx.strokeStyle = 'rgba(240, 235, 225, 0.36)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(240, 235, 225, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 152, 0, Math.PI * 2);
  ctx.stroke();

  // 36 degree tick marks (major every 30 deg)
  for (let i = 0; i < 36; i += 1) {
    const ang = (i * 10 * Math.PI) / 180;
    const isMajor = i % 3 === 0;
    const rOut = 234;
    const rIn = isMajor ? 202 : 216;
    ctx.strokeStyle = i === 0 ? '#e03a2d' : isMajor ? '#f2ede2' : 'rgba(240, 235, 225, 0.45)';
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(ang) * rIn, c - Math.cos(ang) * rIn);
    ctx.lineTo(c + Math.sin(ang) * rOut, c - Math.cos(ang) * rOut);
    ctx.stroke();
  }

  // Faint compass rose star in background
  ctx.fillStyle = 'rgba(240, 235, 225, 0.12)';
  for (let k = 0; k < 4; k += 1) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.lineTo(18, -18);
    ctx.lineTo(0, 0);
    ctx.lineTo(-18, -18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Bold cardinal markers
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 50px "League Spartan", "Segoe UI", sans-serif';
  ctx.fillStyle = '#e64234';
  ctx.fillText('N', c, c - 156);
  ctx.fillStyle = '#f2ede2';
  ctx.fillText('S', c, c + 158);
  ctx.fillText('E', c + 158, c);
  ctx.fillText('W', c - 158, c);

  // Micro expedition label
  ctx.fillStyle = 'rgba(218, 178, 92, 0.85)';
  ctx.font = '700 20px "Hanken Grotesk", "Segoe UI", sans-serif';
  ctx.fillText('ABC EXPEDITION', c, c + 78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildCompassKeychain() {
  const track = createResourceTracker();
  const antiqueBrass = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xc59a4a, metalness: 0.92, roughness: 0.24 })
  );
  const darkGripMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.55, roughness: 0.52 })
  );
  const redEnamel = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xd93426, metalness: 0.25, roughness: 0.30 })
  );
  const silverNeedle = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xeaf0f6, metalness: 0.85, roughness: 0.22 })
  );
  const glassDomeMat = track.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.04,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    })
  );

  const { root, pendulum } = createBaseRig(antiqueBrass, track);
  addSwivelClasp(pendulum, antiqueBrass, track);

  // Crown stem & bail connecting swivel clasp to compass housing
  const crownStem = track.mesh(new THREE.CylinderGeometry(0.0024, 0.0028, 0.006, 14), antiqueBrass);
  crownStem.position.set(0, -0.020, 0);
  pendulum.add(crownStem);

  // Machined round compass housing (Lathe around Z -> rotate X +90 deg so face points +Z)
  const housingPts = [
    new THREE.Vector2(0.0, -0.0043),
    new THREE.Vector2(0.0150, -0.0043),
    new THREE.Vector2(0.0176, -0.0032),
    new THREE.Vector2(0.0178, 0.0030),
    new THREE.Vector2(0.0160, 0.0044),
    new THREE.Vector2(0.0144, 0.0044),
    new THREE.Vector2(0.0144, 0.0026),
  ];
  const housingGeo = new THREE.LatheGeometry(housingPts, 36);
  housingGeo.rotateX(Math.PI * 0.5);
  const housing = track.mesh(housingGeo, antiqueBrass);
  housing.position.set(0, -0.039, 0);
  pendulum.add(housing);

  // Knurled dark outer bezel grip ring
  const bezelGrip = track.mesh(new THREE.CylinderGeometry(0.0180, 0.0180, 0.0040, 36, 1, true), darkGripMat);
  bezelGrip.rotation.x = Math.PI * 0.5;
  bezelGrip.position.set(0, -0.039, 0);
  pendulum.add(bezelGrip);

  // Printed dial plate inside bezel
  const dialTex = track.tex(makeCompassDialTexture());
  const dialMat = track.mat(
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.55, metalness: 0.10 })
  );
  const dial = track.mesh(new THREE.CircleGeometry(0.0144, 48), dialMat);
  dial.position.set(0, -0.039, 0.0030);
  pendulum.add(dial);

  // Dual-tone 3D floating compass needle
  const needleGroup = new THREE.Group();
  needleGroup.position.set(0, -0.039, 0.0037);
  needleGroup.rotation.z = -0.48; // ~28 deg dynamic heading

  const nShape = new THREE.Shape();
  nShape.moveTo(0, 0.0108);
  nShape.lineTo(0.0019, 0);
  nShape.lineTo(-0.0019, 0);
  nShape.closePath();
  const nGeo = new THREE.ExtrudeGeometry(nShape, { depth: 0.0005, bevelEnabled: false });
  needleGroup.add(track.mesh(nGeo, redEnamel));

  const sShape = new THREE.Shape();
  sShape.moveTo(0, -0.0108);
  sShape.lineTo(-0.0019, 0);
  sShape.lineTo(0.0019, 0);
  sShape.closePath();
  const sGeo = new THREE.ExtrudeGeometry(sShape, { depth: 0.0005, bevelEnabled: false });
  needleGroup.add(track.mesh(sGeo, silverNeedle));

  const pivotCap = track.mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.0009, 14), antiqueBrass);
  pivotCap.rotation.x = Math.PI * 0.5;
  pivotCap.position.z = 0.0003;
  needleGroup.add(pivotCap);

  pendulum.add(needleGroup);

  // Clear watch-glass dome lens over dial (tucks flush inside 14.4 mm bezel lip)
  const domeGeo = new THREE.SphereGeometry(0.0144, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  domeGeo.rotateX(Math.PI * 0.5);
  domeGeo.scale(1, 1, 0.16);
  const dome = track.mesh(domeGeo, glassDomeMat, { castShadow: false, receiveShadow: false });
  dome.position.set(0, -0.039, 0.0034);
  pendulum.add(dome);

  return { root, pendulum, dispose: () => track.dispose() };
}

/* ============================================================================
 * 4. PELUIT SURVIVAL METAL
 * ============================================================================ */
function makeWhistleDecalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(20, 22, 26, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 54px "League Spartan", "Segoe UI", sans-serif';
  ctx.fillText('SOS', 128, 220);
  ctx.fillRect(68, 260, 120, 5);
  ctx.font = '700 32px "Hanken Grotesk", "Segoe UI", sans-serif';
  ctx.fillText('ABC 120dB', 128, 302);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildWhistleKeychain() {
  const track = createResourceTracker();
  const titanium = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xcfd5dc, metalness: 0.90, roughness: 0.22 })
  );
  const safetyOrange = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xd95f18, metalness: 0.65, roughness: 0.28 })
  );
  const slotVoidMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x111216, metalness: 0.15, roughness: 0.78 })
  );

  const { root, pendulum } = createBaseRig(titanium, track);

  // Top interlock link into stainless ball chain
  const topBallEye = track.mesh(new THREE.TorusGeometry(0.0026, 0.0007, 10, 18), titanium);
  topBallEye.position.set(0, -0.0024, 0);
  pendulum.add(topBallEye);

  // 7-bead stainless ball chain (y = -0.006 down to -0.024)
  const beadGeo = new THREE.SphereGeometry(0.00145, 10, 8);
  const linkGeo = new THREE.CylinderGeometry(0.0005, 0.0005, 0.0032, 6);
  track.geo(beadGeo);
  track.geo(linkGeo);
  for (let i = 0; i < 6; i += 1) {
    const by = -0.0062 - i * 0.0032;
    const bead = track.mesh(beadGeo, titanium);
    bead.position.set(0, by, 0);
    pendulum.add(bead);

    if (i < 5) {
      const link = track.mesh(linkGeo, titanium);
      link.position.set(0, by - 0.0016, 0);
      pendulum.add(link);
    }
  }

  // Top bail loop on whistle head
  const whistleBail = track.mesh(new THREE.TorusGeometry(0.0026, 0.00075, 10, 18), titanium);
  whistleBail.rotation.y = Math.PI * 0.5;
  whistleBail.position.set(0, -0.0245, 0);
  pendulum.add(whistleBail);

  // Dual-barrel extruded brushed titanium whistle main body
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.0076, 0.022);
  bodyShape.lineTo(0.0076, 0.022);
  bodyShape.lineTo(0.0076, -0.016);
  bodyShape.quadraticCurveTo(0.0076, -0.022, 0.0028, -0.022);
  bodyShape.lineTo(-0.0028, -0.022);
  bodyShape.quadraticCurveTo(-0.0076, -0.022, -0.0076, -0.016);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.0056,
    bevelEnabled: true,
    bevelThickness: 0.0011,
    bevelSize: 0.0009,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.0028);
  const bodyMesh = track.mesh(bodyGeo, titanium);
  bodyMesh.position.set(0, -0.048, 0);
  pendulum.add(bodyMesh);

  // Center longitudinal ridge splitting the dual acoustic chambers
  const ridge = track.mesh(new THREE.BoxGeometry(0.0022, 0.041, 0.0080), titanium);
  ridge.position.set(0, -0.048, 0);
  pendulum.add(ridge);

  // Safety-orange anodized lower collar & tapered mouthpiece lip
  const collarRing = track.mesh(new THREE.BoxGeometry(0.0172, 0.0052, 0.0086), safetyOrange);
  collarRing.position.set(0, -0.068, 0);
  pendulum.add(collarRing);

  const mouthpiece = track.mesh(new THREE.BoxGeometry(0.0148, 0.0095, 0.0062), safetyOrange);
  mouthpiece.position.set(0, -0.0745, 0);
  pendulum.add(mouthpiece);

  // Twin acoustic air-chamber slots on front (+Z) & back (-Z)
  const slotGeo = new THREE.BoxGeometry(0.0044, 0.0076, 0.0083);
  track.geo(slotGeo);
  for (const sx of [-0.0040, 0.0040]) {
    const slotMesh = track.mesh(slotGeo, slotVoidMat);
    slotMesh.position.set(sx, -0.036, 0);
    pendulum.add(slotMesh);
  }

  // Front laser-etched decal
  const decalTex = track.tex(makeWhistleDecalTexture());
  const decalMat = track.mat(
    new THREE.MeshStandardMaterial({
      map: decalTex,
      transparent: true,
      roughness: 0.4,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const decal = track.mesh(new THREE.PlaneGeometry(0.013, 0.025), decalMat, {
    castShadow: false,
    receiveShadow: false,
  });
  decal.position.set(0, -0.053, 0.0041);
  pendulum.add(decal);

  return { root, pendulum, dispose: () => track.dispose() };
}

/* ============================================================================
 * 5. GANCI AKRILIK EMBLEM
 * ============================================================================ */
function makeAcrylicEmblemTexture() {
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Crisp white die-cut backing rim
  ctx.fillStyle = '#f6f7f9';
  ctx.fillRect(0, 0, w, h);

  // Obsidian interior shield background
  ctx.fillStyle = '#12151e';
  ctx.beginPath();
  ctx.roundRect(22, 22, w - 44, h - 44, 34);
  ctx.fill();

  // Warm gold outer hairline rule
  ctx.strokeStyle = '#f0c441';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(38, 38, w - 76, h - 76, 24);
  ctx.stroke();

  // Golden sunrise circle
  const cx = w * 0.56;
  const cy = 225;
  ctx.fillStyle = '#f2b938';
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.fill();

  // Twin alpine mountain peaks
  ctx.fillStyle = '#edf2f7';
  ctx.beginPath();
  ctx.moveTo(84, 330);
  ctx.lineTo(208, 178);
  ctx.lineTo(286, 268);
  ctx.lineTo(348, 200);
  ctx.lineTo(430, 330);
  ctx.closePath();
  ctx.fill();

  // Mountain shadow facets
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(208, 178);
  ctx.lineTo(255, 330);
  ctx.lineTo(175, 330);
  ctx.closePath();
  ctx.fill();

  // Emerald foreground hill
  ctx.fillStyle = '#1f8a5b';
  ctx.beginPath();
  ctx.moveTo(64, 344);
  ctx.quadraticCurveTo(256, 290, 448, 344);
  ctx.lineTo(448, 376);
  ctx.lineTo(64, 376);
  ctx.closePath();
  ctx.fill();

  // Bold emblem typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 76px "League Spartan", "Segoe UI", sans-serif';
  ctx.fillText('ABC CREW', w * 0.5, 452);

  ctx.fillStyle = '#f0c441';
  ctx.font = '700 32px "Hanken Grotesk", "Segoe UI", sans-serif';
  ctx.fillText('FIELD EDITION', w * 0.5, 520);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createShieldShape(wHalf, hHalf, cornerR) {
  const s = new THREE.Shape();
  const yTop = hHalf;
  const yBot = -hHalf;
  s.moveTo(-wHalf + cornerR, yTop);
  s.lineTo(wHalf - cornerR, yTop);
  s.quadraticCurveTo(wHalf, yTop, wHalf, yTop - cornerR);
  s.lineTo(wHalf, yBot + cornerR * 1.4);
  s.quadraticCurveTo(wHalf * 0.92, yBot + cornerR * 0.4, 0, yBot);
  s.quadraticCurveTo(-wHalf * 0.92, yBot + cornerR * 0.4, -wHalf, yBot + cornerR * 1.4);
  s.lineTo(-wHalf, yTop - cornerR);
  s.quadraticCurveTo(-wHalf, yTop, -wHalf + cornerR, yTop);
  return s;
}

function buildAcrylicKeychain() {
  const track = createResourceTracker();
  const chromeMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xe1e5eb, metalness: 0.96, roughness: 0.14 })
  );
  const acrylicShellMat = track.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const { root, pendulum } = createBaseRig(chromeMat, track);
  addSwivelClasp(pendulum, chromeMat, track);

  // 2 short alternating chain links between clasp and acrylic eyelet
  const linkA = track.mesh(new THREE.TorusGeometry(0.0026, 0.0007, 10, 16), chromeMat);
  linkA.position.set(0, -0.0175, 0);
  pendulum.add(linkA);

  const linkB = track.mesh(new THREE.TorusGeometry(0.0026, 0.0007, 10, 16), chromeMat);
  linkB.rotation.y = Math.PI * 0.5;
  linkB.position.set(0, -0.0215, 0);
  pendulum.add(linkB);

  // Top grommet eyelet collar on the acrylic tag
  const grommet = track.mesh(new THREE.TorusGeometry(0.0028, 0.0009, 10, 18), chromeMat);
  grommet.position.set(0, -0.0255, 0);
  pendulum.add(grommet);

  // Die-cut rounded shield acrylic outer slab
  const slabShape = createShieldShape(0.0178, 0.0215, 0.0055);
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
    depth: 0.0036,
    bevelEnabled: true,
    bevelThickness: 0.0007,
    bevelSize: 0.0007,
    bevelSegments: 3,
    curveSegments: 16,
  });
  slabGeo.translate(0, 0, -0.0018);
  const slabMesh = track.mesh(slabGeo, acrylicShellMat, {
    castShadow: false,
    receiveShadow: true,
  });
  slabMesh.position.set(0, -0.0475, 0);
  pendulum.add(slabMesh);

  // Opaque UV-printed internal emblem core (front & back faces inset slightly inside clear acrylic)
  const emblemTex = track.tex(makeAcrylicEmblemTexture());
  const emblemMat = track.mat(
    new THREE.MeshStandardMaterial({
      map: emblemTex,
      roughness: 0.32,
      metalness: 0.05,
      side: THREE.FrontSide,
    })
  );

  const plateShape = createShieldShape(0.0156, 0.0192, 0.0046);
  const coreWhiteMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.38, metalness: 0.04 })
  );
  const coreGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.0007,
    bevelEnabled: false,
    curveSegments: 16,
  });
  coreGeo.translate(0, 0, -0.00035);
  const coreMesh = track.mesh(coreGeo, coreWhiteMat);
  coreMesh.position.set(0, -0.0475, 0);
  pendulum.add(coreMesh);

  const frontPlateGeo = normalizePlanarUVs(new THREE.ShapeGeometry(plateShape, 16));
  const frontPlate = track.mesh(frontPlateGeo, emblemMat);
  frontPlate.position.set(0, -0.0475, 0.00042);
  pendulum.add(frontPlate);

  const backPlateGeo = normalizePlanarUVs(new THREE.ShapeGeometry(plateShape, 16));
  const backPlate = track.mesh(backPlateGeo, emblemMat);
  backPlate.position.set(0, -0.0475, -0.00042);
  backPlate.rotation.y = Math.PI;
  pendulum.add(backPlate);

  return { root, pendulum, dispose: () => track.dispose() };
}

/* ============================================================================
 * 6. GANCI KULIT & KUNCI
 * ============================================================================ */
function makeLeatherFobTexture() {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich saddle-cognac leather base
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#854925');
  grad.addColorStop(0.5, '#783f1f');
  grad.addColorStop(1, '#663418');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Deterministic pebbled grain texture
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i += 1) {
    const px = nextRand() * w;
    const py = nextRand() * h;
    const r = 1.5 + nextRand() * 3.5;
    ctx.fillStyle = nextRand() > 0.5 ? 'rgba(255, 220, 180, 0.055)' : 'rgba(24, 10, 4, 0.14)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Burnished dark outer crease edge
  ctx.strokeStyle = 'rgba(32, 12, 4, 0.55)';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Cream heavy saddle-stitch perimeter ticks
  ctx.strokeStyle = '#ece2d0';
  ctx.lineWidth = 7;
  ctx.setLineDash([20, 14]);
  ctx.beginPath();
  ctx.roundRect(42, 46, w - 84, h - 92, 60);
  ctx.stroke();
  ctx.setLineDash([]);

  // Debossed dark monogram "ABC"
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(28, 12, 4, 0.82)';
  ctx.font = '800 94px "League Spartan", "Segoe UI", sans-serif';
  ctx.fillText('ABC', w * 0.5, h * 0.52);

  ctx.strokeStyle = 'rgba(28, 12, 4, 0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.60);
  ctx.lineTo(w * 0.75, h * 0.60);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildKeyMesh(bowType, material, track) {
  // Miniature physical key modeled around top hanging hole at (0, 0, 0), blade extending downward along -Y
  const s = new THREE.Shape();
  if (bowType === 'hex') {
    s.moveTo(-0.0048, 0.0022);
    s.lineTo(0.0048, 0.0022);
    s.lineTo(0.0076, -0.0032);
    s.lineTo(0.0052, -0.0092);
    s.lineTo(0.0022, -0.0108);
    // Blade with jagged bitting teeth
    s.lineTo(0.0022, -0.016);
    s.lineTo(0.0036, -0.0175);
    s.lineTo(0.0018, -0.0195);
    s.lineTo(0.0038, -0.022);
    s.lineTo(0.0020, -0.0245);
    s.lineTo(0.0036, -0.027);
    s.lineTo(0.0016, -0.0305);
    s.lineTo(0.0, -0.0322);
    s.lineTo(-0.0022, -0.0305);
    s.lineTo(-0.0022, -0.0108);
    s.lineTo(-0.0052, -0.0092);
    s.lineTo(-0.0076, -0.0032);
    s.closePath();
  } else {
    s.moveTo(-0.0042, 0.0025);
    s.quadraticCurveTo(0, 0.0042, 0.0042, 0.0025);
    s.quadraticCurveTo(0.0082, -0.0028, 0.0056, -0.0086);
    s.lineTo(0.0022, -0.0104);
    // Reverse side bitting profile
    s.lineTo(0.0022, -0.0285);
    s.lineTo(0.0, -0.0305);
    s.lineTo(-0.0024, -0.0282);
    s.lineTo(-0.0040, -0.0256);
    s.lineTo(-0.0022, -0.0232);
    s.lineTo(-0.0038, -0.0204);
    s.lineTo(-0.0020, -0.0176);
    s.lineTo(-0.0036, -0.0154);
    s.lineTo(-0.0022, -0.0104);
    s.lineTo(-0.0056, -0.0086);
    s.quadraticCurveTo(-0.0082, -0.0028, -0.0042, 0.0025);
  }

  // Eye hole at top of key bow so it visibly hooks on the lower brass split ring
  const hole = new THREE.Path();
  hole.absarc(0, -0.0016, 0.0022, 0, Math.PI * 2, true);
  s.holes.push(hole);

  const keyGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.0012,
    bevelEnabled: true,
    bevelThickness: 0.00025,
    bevelSize: 0.00025,
    bevelSegments: 1,
    curveSegments: 14,
  });
  keyGeo.translate(0, 0, -0.0006);
  return track.mesh(keyGeo, material);
}

function buildLeatherKeychain() {
  const track = createResourceTracker();
  const antiqueBrass = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xc59a4a, metalness: 0.92, roughness: 0.25 })
  );
  const nickelSilver = track.mat(
    new THREE.MeshStandardMaterial({ color: 0xd0d5dc, metalness: 0.94, roughness: 0.20 })
  );
  const leatherTex = track.tex(makeLeatherFobTexture());
  const leatherMat = track.mat(
    new THREE.MeshStandardMaterial({
      map: leatherTex,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  const { root, pendulum } = createBaseRig(antiqueBrass, track);
  addSwivelClasp(pendulum, antiqueBrass, track);

  // Folded saddle-stitched leather teardrop fob (y = -0.015 down to -0.065)
  const fobShape = new THREE.Shape();
  fobShape.moveTo(-0.0062, 0.024);
  fobShape.lineTo(0.0062, 0.024);
  fobShape.quadraticCurveTo(0.0102, 0.004, 0.0098, -0.012);
  fobShape.quadraticCurveTo(0.0092, -0.024, 0, -0.024);
  fobShape.quadraticCurveTo(-0.0092, -0.024, -0.0098, -0.012);
  fobShape.quadraticCurveTo(-0.0102, 0.004, -0.0062, 0.024);
  fobShape.closePath();

  const fobGeo = normalizePlanarUVs(
    new THREE.ExtrudeGeometry(fobShape, {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.0007,
      bevelSize: 0.0007,
      bevelSegments: 2,
      curveSegments: 16,
    })
  );
  fobGeo.translate(0, 0, -0.0021);
  const fob = track.mesh(fobGeo, leatherMat);
  fob.position.set(0, -0.039, 0);
  pendulum.add(fob);

  // Domed antique-brass rivet stud near top of leather fob
  const rivet = track.mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.0062, 16), antiqueBrass);
  rivet.rotation.x = Math.PI * 0.5;
  rivet.position.set(0, -0.023, 0);
  pendulum.add(rivet);

  // Lower brass split ring at bottom of leather fob
  const splitRing = track.mesh(new THREE.TorusGeometry(0.0095, 0.00105, 12, 26), antiqueBrass);
  splitRing.position.set(0, -0.066, 0);
  pendulum.add(splitRing);

  // Twin miniature fanned metal keys (1 antique brass + 1 brushed nickel-silver)
  const brassKey = buildKeyMesh('hex', antiqueBrass, track);
  brassKey.position.set(-0.0025, -0.073, -0.0004);
  brassKey.rotation.set(0, 0.12, -0.25);
  pendulum.add(brassKey);

  const silverKey = buildKeyMesh('round', nickelSilver, track);
  silverKey.position.set(0.0028, -0.073, 0.0020);
  silverKey.rotation.set(0, -0.14, 0.28);
  pendulum.add(silverKey);

  return { root, pendulum, dispose: () => track.dispose() };
}

const BUILDERS = {
  strap: buildStrapKeychain,
  carabiner: buildCarabinerKeychain,
  compass: buildCompassKeychain,
  whistle: buildWhistleKeychain,
  acrylic: buildAcrylicKeychain,
  leather: buildLeatherKeychain,
};

export function createKeychainModel(typeId) {
  const buildFn = BUILDERS[typeId];
  if (!buildFn) return null;
  return buildFn();
}
