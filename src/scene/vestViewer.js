import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { createNameplateTexture } from './nameplateCanvas.js';
import { RING_SLOTS, createKeychainModel } from './keychains.js';
import {
  SLOT_CONFIGS,
  createSlotCanvasAndTexture,
  renderArtworkToSlot,
} from './artworkCanvas.js';

export const CAMERA_PRESETS = {
  front: { pos: [0, 0.0, 1.34], target: [0, -0.05, 0] },
  persp: { pos: [0.56, 0.10, 1.24], target: [0, -0.05, 0] },
  back: { pos: [0, 0.02, -1.34], target: [0, -0.05, 0] },
  chest: { pos: [0, 0.13, 0.68], target: [0, 0.12, 0] },
};

const SILVER_HARDWARE = { color: 0xd4d8de, metalness: 0.96, roughness: 0.18 };

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x09090b);

  // Dark photography room walls so chrome D-rings have authentic dark contrast bands
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(10, 8, 10),
    new THREE.MeshBasicMaterial({ color: 0x101014, side: THREE.BackSide })
  );
  envScene.add(box);

  // 4 bright softbox studio light panels for crisp metallic highlights
  const panelSpecs = [
    { pos: [-2.6, 2.2, 2.8], rot: [0.4, -0.7, 0], size: [2.2, 1.6], col: 0xfff8f0, mul: 3.4 },
    { pos: [2.8, 1.2, 2.6], rot: [0.2, 0.8, 0], size: [2.4, 1.8], col: 0xeef4ff, mul: 2.2 },
    { pos: [0.0, 3.6, 0.0], rot: [Math.PI * 0.5, 0, 0], size: [3.2, 2.4], col: 0xffffff, mul: 2.6 },
    { pos: [1.8, 1.8, -3.0], rot: [-0.3, 2.6, 0], size: [2.4, 1.8], col: 0xfff2ea, mul: 2.8 },
  ];

  for (const p of panelSpecs) {
    const col = new THREE.Color(p.col).multiplyScalar(p.mul);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    panel.position.set(...p.pos);
    panel.rotation.set(...p.rot);
    envScene.add(panel);
  }

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

function createFloorShadowDisc() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.65),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  disc.rotation.x = -Math.PI * 0.5;
  disc.position.set(0, -0.355, 0);
  return disc;
}

export function createVestViewer({ canvas, onProgress, onReady, onError, onUserInteract, onSlotDrag }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = createStudioEnvironment(renderer);
  const floorDisc = createFloorShadowDisc();
  scene.add(floorDisc);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 25);
  camera.position.set(...CAMERA_PRESETS.persp.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 0.30;
  controls.maxDistance = 2.4;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI - 0.35;
  controls.target.set(...CAMERA_PRESETS.persp.target);
  controls.autoRotateSpeed = 0.85;

  // Sculpted dark-stage 4-light fashion rig
  const keyLight = new THREE.DirectionalLight(0xfff6ee, 2.35);
  keyLight.position.set(-1.6, 1.5, 2.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdce6ff, 0.95);
  fillLight.position.set(1.8, 0.4, 1.8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xfff4ea, 1.75);
  rimLight.position.set(1.3, 1.6, -2.0);
  scene.add(rimLight);

  const topLight = new THREE.DirectionalLight(0xffffff, 0.85);
  topLight.position.set(0, 2.6, 0.2);
  scene.add(topLight);

  const hemiLight = new THREE.HemisphereLight(0xf6f0ee, 0x160b0e, 0.42);
  scene.add(hemiLight);

  const materials = {};
  const targetColors = {
    outer: new THREE.Color('#68091A'),
    trim: new THREE.Color('#68091A').multiplyScalar(0.93),
    webbing: new THREE.Color('#68091A').multiplyScalar(0.90),
    lining: new THREE.Color('#68091A').multiplyScalar(0.42),
    stitch: new THREE.Color('#68091A').multiplyScalar(0.38),
  };
  let currentBaseHex = '#68091A';
  let initialNameplateMap = null;
  let customNameplateTex = null;

  const slots = {
    front: {
      defaultMesh: null,
      customMesh: null,
      matName: 'Mat_Custom_Front_Logo',
      canvas: null,
      texture: null,
      sourceCanvas: null,
      transform: { offsetX: 0, offsetY: 0, scale: 1.0 },
    },
    back: {
      defaultMesh: null,
      customMesh: null,
      matName: 'Mat_Custom_Back_Design',
      canvas: null,
      texture: null,
      sourceCanvas: null,
      transform: { offsetX: 0, offsetY: 0, scale: 1.0 },
    },
  };

  let dragLogoSlot = null;
  let activeDrag = null;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  // D-ring keychain anchors and desired state
  const ringAnchors = new Map();
  const desiredKeychains = {
    'ring-1': 'none',
    'ring-2': 'none',
    'ring-3': 'none',
    'ring-4': 'none',
  };

  // Smooth camera glide state
  let camAnim = null;
  const _tmpOffset = new THREE.Vector3();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let autoRotateDesired = false;

  controls.addEventListener('start', () => {
    camAnim = null;
    controls.enableDamping = true;
    if (autoRotateDesired) {
      autoRotateDesired = false;
      controls.autoRotate = false;
      if (onUserInteract) onUserInteract();
    }
  });

  function updateSize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const ro = new ResizeObserver(updateSize);
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  updateSize();

  function applyTargetColorsImmediate() {
    if (materials.Mat_Vest_Maroon_Twill) materials.Mat_Vest_Maroon_Twill.color.copy(targetColors.outer);
    if (materials.Mat_Vest_Bias_Trim) materials.Mat_Vest_Bias_Trim.color.copy(targetColors.trim);
    if (materials.Mat_Vest_Webbing_Strap) materials.Mat_Vest_Webbing_Strap.color.copy(targetColors.webbing);
    if (materials.Mat_Vest_Maroon_Lining) materials.Mat_Vest_Maroon_Lining.color.copy(targetColors.lining);
    if (materials.Mat_Maroon_Topstitch) materials.Mat_Maroon_Topstitch.color.copy(targetColors.stitch);
  }

  function setFabricColor(hex) {
    currentBaseHex = hex;
    targetColors.outer.set(hex);
    targetColors.trim.set(hex).multiplyScalar(0.93);
    targetColors.webbing.set(hex).multiplyScalar(0.90);
    targetColors.lining.set(hex).multiplyScalar(0.42);
    targetColors.stitch.set(hex).multiplyScalar(0.38);
  }

  function applyDefaultSilverHardware() {
    for (const key of ['Mat_Silver_DRing', 'Mat_Zipper_Gunmetal']) {
      const m = materials[key];
      if (!m) continue;
      m.color.setHex(SILVER_HARDWARE.color);
      m.metalness = SILVER_HARDWARE.metalness;
      m.roughness = SILVER_HARDWARE.roughness;
      m.needsUpdate = true;
    }
  }

  function setSlotArtwork(slotKey, sourceCanvas, transform = { offsetX: 0, offsetY: 0, scale: 1.0 }) {
    const slot = slots[slotKey];
    if (!slot) return;
    const mat = materials[slot.matName];
    if (!mat) return;

    if (!slot.canvas || !slot.texture) {
      const created = createSlotCanvasAndTexture(slotKey);
      slot.canvas = created.canvas;
      slot.texture = created.texture;
    }

    slot.sourceCanvas = sourceCanvas;
    slot.transform = { ...transform };
    renderArtworkToSlot(slot.canvas, sourceCanvas, slotKey, slot.transform);
    slot.texture.needsUpdate = true;

    mat.map = slot.texture;
    mat.needsUpdate = true;

    if (slot.defaultMesh) slot.defaultMesh.visible = false;
    if (slot.customMesh) slot.customMesh.visible = true;
  }

  function updateSlotTransform(slotKey, transform) {
    const slot = slots[slotKey];
    if (!slot || !slot.sourceCanvas || !slot.canvas || !slot.texture) return;
    slot.transform = { ...slot.transform, ...transform };
    renderArtworkToSlot(slot.canvas, slot.sourceCanvas, slotKey, slot.transform);
    slot.texture.needsUpdate = true;
  }

  function resetSlotArtwork(slotKey) {
    const slot = slots[slotKey];
    if (!slot) return;
    if (slot.customMesh) slot.customMesh.visible = false;
    if (slot.defaultMesh) slot.defaultMesh.visible = true;
    slot.sourceCanvas = null;
    slot.transform = { offsetX: 0, offsetY: 0, scale: 1.0 };
    if (slot.canvas) {
      const ctx = slot.canvas.getContext('2d');
      ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height);
    }
    if (materials[slot.matName]) {
      materials[slot.matName].map = null;
      materials[slot.matName].needsUpdate = true;
    }
    if (dragLogoSlot === slotKey) {
      setDragLogoSlot(null);
    }
  }

  function setDragLogoSlot(slotKey) {
    dragLogoSlot = slotKey && slots[slotKey] ? slotKey : null;
    canvas.classList.toggle('is-drag-logo', Boolean(dragLogoSlot));
    if (!dragLogoSlot && activeDrag) {
      activeDrag = null;
      controls.enabled = true;
    }
  }

  function raycastSlotAtEvent(e, mesh) {
    if (!mesh || !mesh.visible) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(mesh, false);
    return hits.length > 0 ? hits[0] : null;
  }

  function handlePointerDown(e) {
    if (e.button !== 0 || !dragLogoSlot) return;
    const slot = slots[dragLogoSlot];
    if (!slot || !slot.customMesh || !slot.customMesh.visible || !slot.sourceCanvas) return;

    const hit = raycastSlotAtEvent(e, slot.customMesh);
    if (!hit || !hit.uv) return;

    e.stopImmediatePropagation();
    controls.enabled = false;
    activeDrag = {
      slotKey: dragLogoSlot,
      lastUv: hit.uv.clone(),
      pointerId: e.pointerId,
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  }

  function handlePointerMove(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const slot = slots[activeDrag.slotKey];
    if (!slot || !slot.customMesh) return;

    const hit = raycastSlotAtEvent(e, slot.customMesh);
    if (!hit || !hit.uv) return;

    const cfg = SLOT_CONFIGS[activeDrag.slotKey] || SLOT_CONFIGS.front;
    const du = hit.uv.x - activeDrag.lastUv.x;
    const dv = hit.uv.y - activeDrag.lastUv.y;
    activeDrag.lastUv.copy(hit.uv);

    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const offsetX = clamp(slot.transform.offsetX + du / cfg.maxShiftX);
    const offsetY = clamp(slot.transform.offsetY - dv / cfg.maxShiftY);

    updateSlotTransform(activeDrag.slotKey, { offsetX, offsetY });
    if (onSlotDrag) {
      onSlotDrag(activeDrag.slotKey, { offsetX, offsetY });
    }
  }

  function handlePointerUp(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    activeDrag = null;
    controls.enabled = true;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  }

  canvas.addEventListener('pointerdown', handlePointerDown, { capture: true });
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerup', handlePointerUp);
  canvas.addEventListener('pointercancel', handlePointerUp);

  function setNameplate(nameText, roleText) {
    const mat = materials.Mat_Nameplate_Embroidered;
    if (!mat) return;
    const cleanName = (nameText || '').trim();
    const cleanRole = (roleText || '').trim();
    if ((!cleanName || cleanName === '[Nama]') && (!cleanRole || cleanRole === 'Anggota') && initialNameplateMap) {
      mat.map = initialNameplateMap;
      mat.needsUpdate = true;
      if (customNameplateTex) {
        customNameplateTex.dispose();
        customNameplateTex = null;
      }
      return;
    }
    const prev = customNameplateTex;
    customNameplateTex = createNameplateTexture(cleanName || '[Nama]', cleanRole || 'Anggota');
    mat.map = customNameplateTex;
    mat.needsUpdate = true;
    if (prev) prev.dispose();
  }

  function glideCameraTo(toPos, toTarget) {
    if (prefersReducedMotion.matches) {
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.enableDamping = true;
      controls.update();
      camAnim = null;
      return;
    }

    const fromOffset = camera.position.clone().sub(controls.target);
    const toOffset = toPos.clone().sub(toTarget);
    const fromSph = new THREE.Spherical().setFromVector3(fromOffset);
    const toSph = new THREE.Spherical().setFromVector3(toOffset);

    let deltaTheta =
      ((((toSph.theta - fromSph.theta + Math.PI) % (Math.PI * 2)) + Math.PI * 2) %
        (Math.PI * 2)) -
      Math.PI;
    if (Math.abs(Math.abs(deltaTheta) - Math.PI) < 0.08) {
      deltaTheta = Math.PI;
    }

    const angleRatio = Math.abs(deltaTheta) / Math.PI;
    const duration = 0.78 + angleRatio * 0.42;

    controls.enableDamping = false;
    camAnim = {
      fromSph,
      toSph,
      deltaTheta,
      fromTarget: controls.target.clone(),
      toTarget,
      elapsed: 0,
      duration,
    };
  }

  function goToPreset(presetKey) {
    const preset = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.persp;
    glideCameraTo(new THREE.Vector3(...preset.pos), new THREE.Vector3(...preset.target));
  }

  function focusRing(ringId) {
    const anchor = ringAnchors.get(ringId);
    if (anchor) {
      const toTarget = anchor.anchorPos.clone().add(new THREE.Vector3(0, -0.042, 0));
      const toPos = toTarget
        .clone()
        .addScaledVector(anchor.normal, 0.40)
        .add(new THREE.Vector3(0, 0.025, 0));
      glideCameraTo(toPos, toTarget);
      return;
    }

    const slot = RING_SLOTS.find((s) => s.id === ringId) || RING_SLOTS[2];
    const yaw = slot.fallbackYaw;
    const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const toTarget = new THREE.Vector3(...slot.fallbackPos).add(new THREE.Vector3(0, -0.042, 0));
    const toPos = toTarget
      .clone()
      .addScaledVector(normal, 0.40)
      .add(new THREE.Vector3(0, 0.025, 0));
    glideCameraTo(toPos, toTarget);
  }

  function computeDRingAnchorPos(mesh, slot) {
    const posAttr = mesh?.geometry?.attributes?.position;
    if (!posAttr) return new THREE.Vector3(...slot.fallbackPos);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const v = new THREE.Vector3();

    for (let i = 0; i < posAttr.count; i += 1) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }

    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const sum = new THREE.Vector3();
    let count = 0;

    for (let i = 0; i < posAttr.count; i += 1) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const uFrac = slot.curveDir > 0 ? (v.x - minX) / spanX : (maxX - v.x) / spanX;
      const vFrac = (v.y - minY) / spanY;
      if (uFrac >= 0.55 && uFrac <= 0.88 && vFrac >= 0.0 && vFrac <= 0.22) {
        sum.add(v);
        count += 1;
      }
    }

    if (count > 0) {
      return sum.divideScalar(count);
    }
    return new THREE.Vector3(...slot.fallbackPos);
  }

  function computeClearancePitch(anchorPos, normal, yaw, colliderMeshes) {
    if (!colliderMeshes || colliderMeshes.length === 0) return 0.12;

    const tx = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const probeRay = new THREE.Raycaster();
    probeRay.far = 0.16;
    const dir = normal.clone().negate();
    let maxReqRad = 0.08;

    for (const dx of [-0.018, -0.008, 0, 0.008, 0.018]) {
      for (const dy of [-0.026, -0.048, -0.072, -0.095]) {
        const origin = anchorPos
          .clone()
          .addScaledVector(tx, dx)
          .add(new THREE.Vector3(0, dy, 0))
          .addScaledVector(normal, 0.09);
        probeRay.set(origin, dir);
        const hits = probeRay.intersectObjects(colliderMeshes, false);
        if (hits.length > 0) {
          const protrusion = hits[0].point.clone().sub(anchorPos).dot(normal);
          const reqRad = Math.atan2(Math.max(0, protrusion + 0.008), Math.abs(dy));
          if (reqRad > maxReqRad) maxReqRad = reqRad;
        }
      }
    }

    return THREE.MathUtils.clamp(maxReqRad, 0.08, 0.36);
  }

  function applyKeychainToAnchor(anchor, keychainId) {
    if (anchor.instance) {
      anchor.group.remove(anchor.instance.root);
      anchor.instance.dispose();
      anchor.instance = null;
    }

    const nextId = keychainId || 'none';
    anchor.currentId = nextId;
    if (nextId === 'none') return;

    const inst = createKeychainModel(nextId);
    if (!inst) return;

    anchor.group.add(inst.root);
    anchor.instance = inst;
    anchor.swayZ = 0;
    anchor.swayVelZ = anchor.slot.curveDir * 1.15;
    anchor.bounceX = 0.07;
    anchor.bounceVelX = 0.35;

    // Negative X rotation tilts the hanging -Y pendulum forward into +Z (away from vest/pocket)
    const initialBounce = prefersReducedMotion.matches ? 0 : anchor.bounceX;
    inst.pendulum.rotation.x = -(anchor.restPitchRad + initialBounce);
    inst.pendulum.rotation.z = 0;
  }

  function initRingAnchors(dringMeshes, colliderMeshes) {
    for (const anchor of ringAnchors.values()) {
      if (anchor.instance) anchor.instance.dispose();
      scene.remove(anchor.group);
    }
    ringAnchors.clear();

    for (const slot of RING_SLOTS) {
      const mesh = dringMeshes[slot.meshName];
      const anchorPos = computeDRingAnchorPos(mesh, slot);
      const yaw = slot.fallbackYaw;
      const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
      const restPitchRad = computeClearancePitch(anchorPos, normal, yaw, colliderMeshes);

      const group = new THREE.Group();
      group.name = `Keychain_Anchor_${slot.id}`;
      group.position.copy(anchorPos);
      group.rotation.y = yaw;
      scene.add(group);

      const anchor = {
        slot,
        group,
        anchorPos,
        normal,
        yaw,
        restPitchRad,
        currentId: 'none',
        instance: null,
        swayZ: 0,
        swayVelZ: 0,
        bounceX: 0,
        bounceVelX: 0,
      };
      ringAnchors.set(slot.id, anchor);

      if (desiredKeychains[slot.id] && desiredKeychains[slot.id] !== 'none') {
        applyKeychainToAnchor(anchor, desiredKeychains[slot.id]);
      }
    }
  }

  function setKeychain(ringId, keychainId) {
    if (!(ringId in desiredKeychains)) return;
    const nextId = keychainId || 'none';
    desiredKeychains[ringId] = nextId;
    const anchor = ringAnchors.get(ringId);
    if (anchor) {
      applyKeychainToAnchor(anchor, nextId);
    }
  }

  function clearAllKeychains() {
    for (const slot of RING_SLOTS) {
      setKeychain(slot.id, 'none');
    }
  }

  function captureViewCanvas({
    preset = null,
    width = 1400,
    height = 1600,
    includeFloorShadow = true,
  } = {}) {
    applyTargetColorsImmediate();

    const prevPixelRatio = renderer.getPixelRatio();
    const prevSize = renderer.getSize(new THREE.Vector2());
    const prevFloorVis = floorDisc.visible;

    const snapCam = camera.clone();
    snapCam.aspect = width / height;
    snapCam.updateProjectionMatrix();

    if (preset === 'front') {
      snapCam.position.set(0, 0.0, 1.34);
      snapCam.lookAt(0, -0.025, 0);
    } else if (preset === 'back') {
      snapCam.position.set(0, 0.02, -1.34);
      snapCam.lookAt(0, -0.025, 0);
    } else if (preset && CAMERA_PRESETS[preset]) {
      snapCam.position.set(...CAMERA_PRESETS[preset].pos);
      snapCam.lookAt(...CAMERA_PRESETS[preset].target);
    }

    floorDisc.visible = Boolean(includeFloorShadow);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.render(scene, snapCam);

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    out.getContext('2d').drawImage(canvas, 0, 0, width, height);

    floorDisc.visible = prevFloorVis;
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    camera.aspect = Math.max(1, prevSize.x) / Math.max(1, prevSize.y);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    return out;
  }

  function setAutoRotate(enabled) {
    autoRotateDesired = Boolean(enabled) && !prefersReducedMotion.matches;
    controls.autoRotate = autoRotateDesired;
  }

  // Load Draco-compressed vest GLB
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./draco/');
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  gltfLoader.load(
    './models/vest_kkn_web.glb',
    (gltf) => {
      const root = gltf.scene;
      const dringMeshes = {};
      const colliderMeshes = [];

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        if (obj.name.includes('Embroidery_Front_KKN')) {
          slots.front.defaultMesh = obj;
        } else if (obj.name.includes('Embroidery_Back_KKN')) {
          slots.back.defaultMesh = obj;
        } else if (obj.name.includes('Custom_Front_Logo_Slot')) {
          slots.front.customMesh = obj;
          obj.visible = false;
          obj.castShadow = false;
        } else if (obj.name.includes('Custom_Back_Design_Slot')) {
          slots.back.customMesh = obj;
          obj.visible = false;
          obj.castShadow = false;
        }

        if (obj.name.startsWith('DRing_')) {
          dringMeshes[obj.name] = obj;
        } else if (
          (obj.name.includes('Vest') || obj.name.includes('Pocket') || obj.name.includes('Webbing')) &&
          !obj.name.includes('Custom_')
        ) {
          colliderMeshes.push(obj);
        }

        const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matList) {
          if (!m || !m.name) continue;
          materials[m.name] = m;
          for (const slot of ['map', 'normalMap', 'roughnessMap']) {
            if (m[slot]) {
              m[slot].anisotropy = maxAniso;
              m[slot].needsUpdate = true;
            }
          }
          if (m.name === 'Mat_Nameplate_Embroidered' && m.map && !initialNameplateMap) {
            initialNameplateMap = m.map;
          }
          if (m.name === 'Mat_KKN_Embroidery') {
            m.alphaTest = 0.25;
            m.transparent = false;
            m.depthWrite = true;
            m.depthTest = true;
            m.side = THREE.DoubleSide;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -1;
            m.polygonOffsetUnits = -1;
            m.needsUpdate = true;
          }
          if (m.name === 'Mat_Custom_Front_Logo' || m.name === 'Mat_Custom_Back_Design') {
            m.transparent = true;
            m.alphaTest = 0.04;
            m.depthWrite = true;
            m.depthTest = true;
            m.roughness = 0.72;
            m.metalness = 0.0;
            m.side = THREE.FrontSide;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -1;
            m.polygonOffsetUnits = -1;
            m.needsUpdate = true;
          }
        }
      });

      scene.add(root);
      root.updateMatrixWorld(true);
      initRingAnchors(dringMeshes, colliderMeshes);
      setFabricColor(currentBaseHex);
      applyTargetColorsImmediate();
      applyDefaultSilverHardware();
      if (onReady) onReady();
    },
    (xhr) => {
      if (!onProgress) return;
      if (xhr.total > 0) {
        onProgress(Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)));
      } else {
        onProgress(60);
      }
    },
    (err) => {
      console.error('Failed to load 3D vest model:', err);
      if (onError) onError(err);
    }
  );

  // Render loop
  let rafId = 0;
  let lastTime = performance.now();

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Smooth cloth color transition
    const colorLerp = prefersReducedMotion.matches ? 1 : Math.min(1, dt * 10);
    if (materials.Mat_Vest_Maroon_Twill) materials.Mat_Vest_Maroon_Twill.color.lerp(targetColors.outer, colorLerp);
    if (materials.Mat_Vest_Bias_Trim) materials.Mat_Vest_Bias_Trim.color.lerp(targetColors.trim, colorLerp);
    if (materials.Mat_Vest_Webbing_Strap) materials.Mat_Vest_Webbing_Strap.color.lerp(targetColors.webbing, colorLerp);
    if (materials.Mat_Vest_Maroon_Lining) materials.Mat_Vest_Maroon_Lining.color.lerp(targetColors.lining, colorLerp);
    if (materials.Mat_Maroon_Topstitch) materials.Mat_Maroon_Topstitch.color.lerp(targetColors.stitch, colorLerp);

    // Smooth camera preset glide along spherical orbit arc with C2 quintic easing
    if (camAnim) {
      camAnim.elapsed += dt;
      const rawT = Math.min(1, camAnim.elapsed / camAnim.duration);
      const ease = rawT * rawT * rawT * (rawT * (6 * rawT - 15) + 10);

      const radius = THREE.MathUtils.lerp(camAnim.fromSph.radius, camAnim.toSph.radius, ease);
      const phi = THREE.MathUtils.lerp(camAnim.fromSph.phi, camAnim.toSph.phi, ease);
      const theta = camAnim.fromSph.theta + camAnim.deltaTheta * ease;

      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
      _tmpOffset.setFromSphericalCoords(radius, phi, theta);
      camera.position.copy(controls.target).add(_tmpOffset);
      camera.lookAt(controls.target);

      if (rawT >= 1) {
        camAnim = null;
        controls.enableDamping = true;
      }
    } else {
      controls.update();
    }

    // Subtle natural gravity pendulum sway on attached keychains
    let ringIdx = 0;
    for (const anchor of ringAnchors.values()) {
      if (anchor.instance) {
        const { pendulum } = anchor.instance;
        if (prefersReducedMotion.matches) {
          pendulum.rotation.x = -anchor.restPitchRad;
          pendulum.rotation.z = 0;
        } else {
          const accelZ = -52 * anchor.swayZ - 5.2 * anchor.swayVelZ;
          anchor.swayVelZ += accelZ * dt;
          anchor.swayZ += anchor.swayVelZ * dt;

          const accelX = -58 * anchor.bounceX - 7.0 * anchor.bounceVelX;
          anchor.bounceVelX += accelX * dt;
          anchor.bounceX += anchor.bounceVelX * dt;
          if (anchor.bounceX < 0) {
            anchor.bounceX = 0;
            if (anchor.bounceVelX < 0) anchor.bounceVelX = 0;
          }

          const breeze = Math.sin(now * 0.0014 + ringIdx * 1.7) * 0.011;
          pendulum.rotation.z = anchor.swayZ + breeze;
          pendulum.rotation.x = -(anchor.restPitchRad + anchor.bounceX);
        }
      }
      ringIdx += 1;
    }

    renderer.render(scene, camera);
  }

  rafId = requestAnimationFrame(animate);

  return {
    setFabricColor,
    setNameplate,
    setSlotArtwork,
    updateSlotTransform,
    resetSlotArtwork,
    setDragLogoSlot,
    goToPreset,
    focusRing,
    setKeychain,
    clearAllKeychains,
    captureViewCanvas,
    setAutoRotate,
    dispose() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      ro.disconnect();
      controls.dispose();
      dracoLoader.dispose();
      clearAllKeychains();
      if (customNameplateTex) customNameplateTex.dispose();
      if (slots.front.texture) slots.front.texture.dispose();
      if (slots.back.texture) slots.back.texture.dispose();
      renderer.dispose();
    },
  };
}
