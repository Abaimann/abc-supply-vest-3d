import { createVestViewer } from './scene/vestViewer.js';
import { processUploadedArtwork } from './scene/removeBackground.js';
import { RING_SLOTS, KEYCHAIN_CATALOG } from './scene/keychains.js';
import {
  composeMockupCanvas,
  downloadCanvasAsPng,
  buildMockupFilename,
} from './scene/mockupExporter.js';

const state = {
  preset: 'persp',
  colorName: 'Merah Maroon',
  colorHex: '#68091A',
  name: '[Nama]',
  role: 'Anggota',
  autoRotate: false,
};

const initialColorParam = new URLSearchParams(window.location.search).get('color');
if (initialColorParam) {
  const matchedSwatch = Array.from(document.querySelectorAll('.swatch-btn')).find(
    (btn) => btn.dataset.color.toLowerCase() === initialColorParam.trim().toLowerCase()
  );
  if (matchedSwatch) {
    state.colorHex = matchedSwatch.dataset.color;
    state.colorName = matchedSwatch.dataset.name;
  }
}

function createEmptySlotState() {
  return {
    rawImage: null,
    fileName: '',
    processedCanvas: null,
    wasAlreadyTransparent: false,
    bgRemoved: false,
    removeBg: true,
    bgTolerance: 32,
    offsetX: 0,
    offsetY: 0,
    scale: 1.0,
  };
}

const slotState = {
  front: createEmptySlotState(),
  back: createEmptySlotState(),
};

let activeArtTab = 'front';
let dragLogoEnabled = false;
let activeRingId = 'ring-3';
const ringKeychains = {
  'ring-1': 'none',
  'ring-2': 'none',
  'ring-3': 'none',
  'ring-4': 'none',
};

const canvas = document.getElementById('vest-canvas');
const loadingBox = document.getElementById('stage-loading');
const loadingBar = document.getElementById('loading-bar');
const loadingText = document.getElementById('loading-text');
const errorBox = document.getElementById('stage-error');

const colorReadout = document.getElementById('color-readout');
const btnAutoRotate = document.getElementById('btn-autorotate');

const inputName = document.getElementById('input-name');
const inputRole = document.getElementById('input-role');

const labelUploadArt = document.getElementById('label-upload-art');
const inputFrontLogo = document.getElementById('input-front-logo');
const inputBackDesign = document.getElementById('input-back-design');
const btnResetArt = document.getElementById('btn-reset-art');
const artStatus = document.getElementById('art-status');
const chkRemoveBg = document.getElementById('chk-remove-bg');
const rangeBgTol = document.getElementById('range-bg-tol');
const valBgTol = document.getElementById('val-bg-tol');
const btnDragLogo = document.getElementById('btn-drag-logo');
const btnCenterArt = document.getElementById('btn-center-art');
const rangePosX = document.getElementById('range-pos-x');
const valPosX = document.getElementById('val-pos-x');
const rangePosY = document.getElementById('range-pos-y');
const valPosY = document.getElementById('val-pos-y');
const rangeScale = document.getElementById('range-scale');
const valScale = document.getElementById('val-scale');

const ringPosReadout = document.getElementById('ring-pos-readout');
const btnFocusRing = document.getElementById('btn-focus-ring');
const btnRemoveGanci = document.getElementById('btn-remove-ganci');
const btnClearAllGanci = document.getElementById('btn-clear-all-ganci');
const ganciStatus = document.getElementById('ganci-status');
const ringTabs = document.querySelectorAll('[data-ring-id]');
const ganciBtns = document.querySelectorAll('[data-ganci]');

const btnOpenDownload = document.getElementById('btn-open-download');
const exportDialog = document.getElementById('export-dialog');
const btnCloseExport = document.getElementById('btn-close-export');
const btnCancelExport = document.getElementById('btn-cancel-export');
const btnConfirmDownload = document.getElementById('btn-confirm-download');
const exportPreviewFrame = document.getElementById('export-preview-frame');
const exportPreviewCanvas = document.getElementById('export-preview-canvas');
const exportModeBtns = document.querySelectorAll('[data-export-mode]');
const chkExportTransparent = document.getElementById('chk-export-transparent');
const exportMetaText = document.getElementById('export-meta-text');

const exportState = {
  mode: 'dual',
  transparent: false,
  renderedCanvas: null,
};

function syncGanciControls() {
  const slotMeta = RING_SLOTS.find((r) => r.id === activeRingId) || RING_SLOTS[2];
  const activeGanci = ringKeychains[activeRingId] || 'none';
  const attachedCount = Object.values(ringKeychains).filter((id) => id && id !== 'none').length;

  if (ringPosReadout) {
    ringPosReadout.textContent = slotMeta.positionLabel;
  }

  ringTabs.forEach((btn) => {
    const rid = btn.dataset.ringId;
    btn.setAttribute('aria-pressed', String(rid === activeRingId));
    const hasGanci = Boolean(ringKeychains[rid] && ringKeychains[rid] !== 'none');
    btn.classList.toggle('has-ganci', hasGanci);
  });

  ganciBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.ganci === activeGanci));
  });

  if (btnRemoveGanci) {
    btnRemoveGanci.disabled = activeGanci === 'none';
  }
  if (btnClearAllGanci) {
    btnClearAllGanci.hidden = attachedCount < 2;
  }

  if (ganciStatus) {
    const ganciMeta = KEYCHAIN_CATALOG.find((g) => g.id === activeGanci);
    const statusLabel = ganciMeta ? ganciMeta.fullName : 'Belum dipasang';
    const otherCount = attachedCount - (activeGanci !== 'none' ? 1 : 0);
    ganciStatus.textContent =
      otherCount > 0
        ? `${slotMeta.label}: ${statusLabel} (+${otherCount} ring lain)`
        : `${slotMeta.label}: ${statusLabel}`;
  }
}

function syncArtControls() {
  const s = slotState[activeArtTab];
  const hasCustom = Boolean(s.rawImage);

  document.querySelectorAll('[data-art-tab]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.artTab === activeArtTab));
  });

  if (activeArtTab === 'front') {
    labelUploadArt.setAttribute('for', 'input-front-logo');
    labelUploadArt.textContent = hasCustom ? 'Ganti logo depan' : 'Unggah logo depan';
  } else {
    labelUploadArt.setAttribute('for', 'input-back-design');
    labelUploadArt.textContent = hasCustom ? 'Ganti desain belakang' : 'Unggah desain belakang';
  }

  btnResetArt.hidden = !hasCustom;
  chkRemoveBg.checked = s.removeBg;
  rangeBgTol.value = String(s.bgTolerance);
  valBgTol.textContent = String(s.bgTolerance);
  rangeBgTol.disabled = !hasCustom || !s.removeBg || s.wasAlreadyTransparent;

  const pctX = Math.round(s.offsetX * 100);
  const pctY = Math.round(s.offsetY * 100);
  const pctScale = Math.round(s.scale * 100);

  rangePosX.value = String(pctX);
  valPosX.textContent = pctX > 0 ? `+${pctX}` : String(pctX);
  rangePosY.value = String(pctY);
  valPosY.textContent = pctY > 0 ? `+${pctY}` : String(pctY);
  rangeScale.value = String(pctScale);
  valScale.textContent = `${pctScale}%`;

  rangePosX.disabled = !hasCustom;
  rangePosY.disabled = !hasCustom;
  rangeScale.disabled = !hasCustom;
  btnCenterArt.disabled = !hasCustom;
  btnDragLogo.disabled = !hasCustom;

  if (!hasCustom && dragLogoEnabled) {
    dragLogoEnabled = false;
  }
  const activeDragSlot = dragLogoEnabled && hasCustom ? activeArtTab : null;
  btnDragLogo.setAttribute('aria-pressed', String(Boolean(activeDragSlot)));
  viewer.setDragLogoSlot(activeDragSlot);

  if (!hasCustom) {
    artStatus.textContent = 'Bawaan: KKN Desa Penari';
  } else if (s.bgRemoved) {
    artStatus.textContent = `Aktif: ${s.fileName} (latar dihapus)`;
  } else {
    artStatus.textContent = `Aktif: ${s.fileName}`;
  }
}

function syncUI() {
  colorReadout.textContent = `Aktif: ${state.colorName}`;

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === state.preset));
  });

  document.querySelectorAll('.swatch-btn').forEach((btn) => {
    const match = btn.dataset.color.toLowerCase() === state.colorHex.toLowerCase();
    btn.setAttribute('aria-pressed', String(match));
  });

  btnAutoRotate.setAttribute('aria-pressed', String(state.autoRotate));
  syncArtControls();
  syncGanciControls();
}

const viewer = createVestViewer({
  canvas,
  onProgress(pct) {
    loadingBar.style.transform = `scaleX(${Math.max(0.05, pct / 100)})`;
    loadingText.textContent = `Memuat model 3D rompi (${pct}%)`;
  },
  onReady() {
    loadingBox.hidden = true;
    if (btnOpenDownload) btnOpenDownload.disabled = false;
    viewer.setFabricColor(state.colorHex);
    syncUI();
  },
  onError() {
    loadingBox.hidden = true;
    errorBox.hidden = false;
  },
  onUserInteract() {
    state.autoRotate = false;
    syncUI();
  },
  onSlotDrag(slotKey, { offsetX, offsetY }) {
    const s = slotState[slotKey];
    if (!s) return;
    s.offsetX = offsetX;
    s.offsetY = offsetY;
    if (slotKey === activeArtTab) {
      syncArtControls();
    }
  },
});

function reprocessAndApplySlot(slotKey) {
  const s = slotState[slotKey];
  if (!s.rawImage) return;
  const result = processUploadedArtwork(s.rawImage, {
    removeBg: s.removeBg,
    tolerance: s.bgTolerance,
  });
  s.processedCanvas = result.canvas;
  s.wasAlreadyTransparent = result.wasAlreadyTransparent;
  s.bgRemoved = result.bgRemoved;
  viewer.setSlotArtwork(slotKey, s.processedCanvas, {
    offsetX: s.offsetX,
    offsetY: s.offsetY,
    scale: s.scale,
  });
}

function handleFileSelection(file, slotKey) {
  if (!file) return;
  const objectUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(objectUrl);
    const s = slotState[slotKey];
    s.rawImage = img;
    s.fileName = file.name;
    s.offsetX = 0;
    s.offsetY = 0;
    s.scale = 1.0;

    activeArtTab = slotKey;
    reprocessAndApplySlot(slotKey);

    if (slotKey === 'back') {
      state.preset = 'back';
      viewer.goToPreset('back');
    } else if (state.preset === 'back') {
      state.preset = 'persp';
      viewer.goToPreset('persp');
    }

    syncUI();
  };
  img.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    artStatus.textContent = 'Gagal membaca gambar. Gunakan PNG, JPG, WEBP, atau SVG.';
  };
  img.src = objectUrl;
}

// Camera presets (desktop nav & thumbnails) + reset & auto-rotate
document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.preset = btn.dataset.preset;
    viewer.goToPreset(state.preset);
    syncUI();
  });
});

document.getElementById('btn-reset-cam').addEventListener('click', () => {
  state.preset = 'persp';
  state.autoRotate = false;
  viewer.setAutoRotate(false);
  viewer.goToPreset('persp');
  syncUI();
});

btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  viewer.setAutoRotate(state.autoRotate);
  syncUI();
});

// 8 curated fabric color swatches
document.querySelectorAll('.swatch-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.colorHex = btn.dataset.color;
    state.colorName = btn.dataset.name;
    viewer.setFabricColor(state.colorHex);
    syncUI();
  });
});

// Live nameplate embroidery inputs (debounced slightly for smooth typing)
let npTimer = 0;
function scheduleNameplateUpdate() {
  clearTimeout(npTimer);
  npTimer = setTimeout(() => {
    state.name = inputName.value.trim() || '[Nama]';
    state.role = inputRole.value.trim() || 'Anggota';
    viewer.setNameplate(state.name, state.role);
    syncUI();
  }, 80);
}

inputName.addEventListener('input', scheduleNameplateUpdate);
inputRole.addEventListener('input', scheduleNameplateUpdate);

// Front / Back artwork tab switching
document.querySelectorAll('[data-art-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTab = btn.dataset.artTab;
    if (nextTab === activeArtTab) return;
    activeArtTab = nextTab;
    if (nextTab === 'back') {
      state.preset = 'back';
      viewer.goToPreset('back');
    } else if (state.preset === 'back') {
      state.preset = 'persp';
      viewer.goToPreset('persp');
    }
    syncUI();
  });
});

inputFrontLogo.addEventListener('change', (e) => {
  handleFileSelection(e.target.files?.[0], 'front');
});

inputBackDesign.addEventListener('change', (e) => {
  handleFileSelection(e.target.files?.[0], 'back');
});

chkRemoveBg.addEventListener('change', () => {
  const s = slotState[activeArtTab];
  s.removeBg = chkRemoveBg.checked;
  if (s.rawImage) {
    reprocessAndApplySlot(activeArtTab);
  }
  syncArtControls();
});

let bgTolTimer = 0;
rangeBgTol.addEventListener('input', () => {
  const s = slotState[activeArtTab];
  s.bgTolerance = Number(rangeBgTol.value);
  valBgTol.textContent = String(s.bgTolerance);
  clearTimeout(bgTolTimer);
  bgTolTimer = setTimeout(() => {
    if (s.rawImage && s.removeBg) {
      reprocessAndApplySlot(activeArtTab);
      syncArtControls();
    }
  }, 40);
});

rangePosX.addEventListener('input', () => {
  const s = slotState[activeArtTab];
  s.offsetX = Number(rangePosX.value) / 100;
  viewer.updateSlotTransform(activeArtTab, { offsetX: s.offsetX });
  const pctX = Number(rangePosX.value);
  valPosX.textContent = pctX > 0 ? `+${pctX}` : String(pctX);
});

rangePosY.addEventListener('input', () => {
  const s = slotState[activeArtTab];
  s.offsetY = Number(rangePosY.value) / 100;
  viewer.updateSlotTransform(activeArtTab, { offsetY: s.offsetY });
  const pctY = Number(rangePosY.value);
  valPosY.textContent = pctY > 0 ? `+${pctY}` : String(pctY);
});

rangeScale.addEventListener('input', () => {
  const s = slotState[activeArtTab];
  s.scale = Number(rangeScale.value) / 100;
  viewer.updateSlotTransform(activeArtTab, { scale: s.scale });
  valScale.textContent = `${rangeScale.value}%`;
});

btnDragLogo.addEventListener('click', () => {
  if (!slotState[activeArtTab].rawImage) return;
  dragLogoEnabled = !dragLogoEnabled;
  syncArtControls();
});

btnCenterArt.addEventListener('click', () => {
  const s = slotState[activeArtTab];
  if (!s.rawImage) return;
  s.offsetX = 0;
  s.offsetY = 0;
  s.scale = 1.0;
  viewer.updateSlotTransform(activeArtTab, {
    offsetX: 0,
    offsetY: 0,
    scale: 1.0,
  });
  syncArtControls();
});

btnResetArt.addEventListener('click', () => {
  const fresh = createEmptySlotState();
  slotState[activeArtTab] = fresh;
  if (activeArtTab === 'front') {
    inputFrontLogo.value = '';
  } else {
    inputBackDesign.value = '';
  }
  dragLogoEnabled = false;
  viewer.resetSlotArtwork(activeArtTab);
  syncArtControls();
});

// Keychain (Ganci) ring selection, catalog toggles, camera focus & detach controls
ringTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const rid = btn.dataset.ringId;
    if (!rid || rid === activeRingId) return;
    activeRingId = rid;
    syncGanciControls();
  });
});

ganciBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const chosenId = btn.dataset.ganci;
    if (!chosenId) return;
    const nextId = ringKeychains[activeRingId] === chosenId ? 'none' : chosenId;
    ringKeychains[activeRingId] = nextId;
    viewer.setKeychain(activeRingId, nextId);
    if (nextId !== 'none' && state.preset === 'back') {
      state.preset = 'front';
      viewer.goToPreset('front');
    }
    syncUI();
  });
});

btnFocusRing?.addEventListener('click', () => {
  state.preset = '';
  viewer.focusRing(activeRingId);
  syncUI();
});

btnRemoveGanci?.addEventListener('click', () => {
  if (ringKeychains[activeRingId] === 'none') return;
  ringKeychains[activeRingId] = 'none';
  viewer.setKeychain(activeRingId, 'none');
  syncGanciControls();
});

btnClearAllGanci?.addEventListener('click', () => {
  for (const slot of RING_SLOTS) {
    ringKeychains[slot.id] = 'none';
  }
  viewer.clearAllKeychains();
  syncGanciControls();
});

function collectMockupMeta() {
  const hasFrontCustom = Boolean(slotState.front.rawImage);
  const hasBackCustom = Boolean(slotState.back.rawImage);
  let artworkSummary = 'Depan & belakang bawaan';
  if (hasFrontCustom && hasBackCustom) {
    artworkSummary = 'Logo depan & belakang kustom';
  } else if (hasFrontCustom) {
    artworkSummary = 'Logo depan kustom';
  } else if (hasBackCustom) {
    artworkSummary = 'Desain belakang kustom';
  }

  const attached = RING_SLOTS.filter((slot) => ringKeychains[slot.id] && ringKeychains[slot.id] !== 'none');
  let ganciSummary = 'Tanpa ganci';
  if (attached.length === 1) {
    const slot = attached[0];
    const meta = KEYCHAIN_CATALOG.find((g) => g.id === ringKeychains[slot.id]);
    ganciSummary = `${meta ? meta.fullName : ringKeychains[slot.id]} (${slot.label})`;
  } else if (attached.length > 1) {
    ganciSummary = `${attached.length} ganci terpasang`;
  }

  return {
    colorName: state.colorName,
    colorHex: state.colorHex,
    name: state.name,
    role: state.role,
    artworkSummary,
    ganciSummary,
  };
}

function refreshExportPreview() {
  if (!exportPreviewCanvas) return;
  const fullCanvas = composeMockupCanvas({
    viewer,
    mode: exportState.mode,
    transparent: exportState.transparent,
    meta: collectMockupMeta(),
  });
  exportState.renderedCanvas = fullCanvas;

  const previewW = Math.min(960, fullCanvas.width);
  const previewH = Math.round((fullCanvas.height / fullCanvas.width) * previewW);
  exportPreviewCanvas.width = previewW;
  exportPreviewCanvas.height = previewH;
  const pCtx = exportPreviewCanvas.getContext('2d');
  pCtx.clearRect(0, 0, previewW, previewH);
  pCtx.drawImage(fullCanvas, 0, 0, previewW, previewH);

  exportPreviewFrame?.classList.toggle('is-transparent', exportState.transparent);

  exportModeBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.exportMode === exportState.mode));
  });
  if (chkExportTransparent) {
    chkExportTransparent.checked = exportState.transparent;
  }
  if (exportMetaText) {
    const kind = exportState.transparent
      ? 'PNG latar transparan'
      : exportState.mode === 'dual'
        ? 'PNG lembar spesifikasi'
        : 'PNG tangkapan studio';
    exportMetaText.textContent = `${fullCanvas.width} × ${fullCanvas.height} px · ${kind}`;
  }
}

btnOpenDownload?.addEventListener('click', () => {
  if (!exportDialog) return;
  refreshExportPreview();
  exportDialog.showModal();
});

exportModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextMode = btn.dataset.exportMode;
    if (!nextMode || nextMode === exportState.mode) return;
    exportState.mode = nextMode;
    refreshExportPreview();
  });
});

chkExportTransparent?.addEventListener('change', () => {
  exportState.transparent = chkExportTransparent.checked;
  refreshExportPreview();
});

btnConfirmDownload?.addEventListener('click', async () => {
  if (!exportState.renderedCanvas) return;
  btnConfirmDownload.disabled = true;
  const prevLabel = btnConfirmDownload.textContent;
  btnConfirmDownload.textContent = 'Mengunduh...';
  try {
    const filename = buildMockupFilename({
      mode: exportState.mode,
      transparent: exportState.transparent,
      colorName: state.colorName,
    });
    await downloadCanvasAsPng(exportState.renderedCanvas, filename);
    exportDialog?.close();
  } catch (err) {
    console.error('Gagal mengunduh mockup:', err);
    if (exportMetaText) {
      exportMetaText.textContent = 'Gagal membuat file PNG. Coba ulangi.';
    }
  } finally {
    btnConfirmDownload.disabled = false;
    btnConfirmDownload.textContent = prevLabel;
  }
});

btnCloseExport?.addEventListener('click', () => exportDialog?.close());
btnCancelExport?.addEventListener('click', () => exportDialog?.close());
exportDialog?.addEventListener('click', (e) => {
  if (e.target === exportDialog) exportDialog.close();
});

document.getElementById('btn-retry-load').addEventListener('click', () => {
  window.location.reload();
});

syncUI();
