'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { RING_SLOTS, KEYCHAIN_CATALOG } from '@/scene/keychains.js';

type ArtSlotKey = 'front' | 'back';
type RingId = 'ring-1' | 'ring-2' | 'ring-3' | 'ring-4';
type ExportMode = 'dual' | 'current';
type ColorMode = '1_warna' | '2_warna';
type ColorZone = 'upper' | 'lower' | 'pocket' | 'webbing';
type PocketSource = 'upper' | 'lower';
type NameplateStyle = 'patch' | 'direct';

interface ColorConfigPayload {
  mode: ColorMode;
  upperHex: string;
  lowerHex: string;
  pocketHex: string;
  webbingHex: string;
}

interface SlotData {
  rawImage: HTMLImageElement | null;
  fileName: string;
  processedCanvas: HTMLCanvasElement | null;
  wasAlreadyTransparent: boolean;
  bgRemoved: boolean;
  removeBg: boolean;
  bgTolerance: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}

interface ViewerApi {
  setColorConfig: (config: ColorConfigPayload) => void;
  setFabricColor: (hex: string) => void;
  setNameplate: (name: string, role: string, style?: NameplateStyle) => void;
  setSlotArtwork: (
    slotKey: ArtSlotKey,
    sourceCanvas: HTMLCanvasElement,
    transform: { offsetX: number; offsetY: number; scale: number }
  ) => void;
  updateSlotTransform: (
    slotKey: ArtSlotKey,
    transform: Partial<{ offsetX: number; offsetY: number; scale: number }>
  ) => void;
  resetSlotArtwork: (slotKey: ArtSlotKey) => void;
  setDragLogoSlot: (slotKey: ArtSlotKey | null) => void;
  goToPreset: (presetKey: string) => void;
  focusRing: (ringId: string) => void;
  setKeychain: (ringId: string, keychainId: string) => void;
  clearAllKeychains: () => void;
  captureViewCanvas: (opts?: {
    preset?: string | null;
    width?: number;
    height?: number;
    includeFloorShadow?: boolean;
  }) => HTMLCanvasElement;
  setAutoRotate: (enabled: boolean) => void;
  dispose: () => void;
}

const SWATCH_LIST = [
  { color: '#A69374', name: 'Khaki', cls: 'swatch--khaki' },
  { color: '#16243D', name: 'Navy Blue', cls: 'swatch--navy' },
  { color: '#B81D24', name: 'Merah Cabe', cls: 'swatch--chili' },
  { color: '#1B439B', name: 'Biru Benhur', cls: 'swatch--benhur' },
  { color: '#68091A', name: 'Merah Maroon', cls: 'swatch--maroon' },
  { color: '#3E4249', name: 'Abu Tua', cls: 'swatch--dark-gray' },
  { color: '#263523', name: 'Hijau Army Tua', cls: 'swatch--dark-army' },
  { color: '#4A231E', name: 'Coklat Mahogany', cls: 'swatch--mahogany' },
];

function findSwatch(hex: string) {
  return (
    SWATCH_LIST.find((s) => s.color.toLowerCase() === String(hex || '').toLowerCase()) ||
    SWATCH_LIST[4]
  );
}

function pickContrastingLower(upperHex: string): string {
  return upperHex.toLowerCase() === '#a69374' ? '#68091A' : '#A69374';
}

function createEmptySlot(): SlotData {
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

export default function VestConfigurator() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<ViewerApi | null>(null);
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);
  const exportDialogRef = useRef<HTMLDialogElement | null>(null);
  const exportPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportedFullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const npTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bgTolTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeArtTabRef = useRef<ArtSlotKey>('front');

  const [loadPct, setLoadPct] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [preset, setPreset] = useState('persp');
  const [colorMode, setColorMode] = useState<ColorMode>('1_warna');
  const [activeZone, setActiveZone] = useState<ColorZone>('upper');
  const [upperHex, setUpperHex] = useState('#68091A');
  const [lowerHex, setLowerHex] = useState('#68091A');
  const [pocketSource, setPocketSource] = useState<PocketSource>('lower');
  const [webbingSource, setWebbingSource] = useState<PocketSource>('upper');
  const [autoRotate, setAutoRotate] = useState(false);

  const [nameInput, setNameInput] = useState('[Nama]');
  const [roleInput, setRoleInput] = useState('Anggota');
  const [nameplateStyle, setNameplateStyle] = useState<NameplateStyle>('patch');

  const [activeRingId, setActiveRingId] = useState<RingId>('ring-3');
  const [ringKeychains, setRingKeychains] = useState<Record<RingId, string>>({
    'ring-1': 'none',
    'ring-2': 'none',
    'ring-3': 'none',
    'ring-4': 'none',
  });

  const [activeArtTab, setActiveArtTab] = useState<ArtSlotKey>('front');
  const [slots, setSlots] = useState<Record<ArtSlotKey, SlotData>>({
    front: createEmptySlot(),
    back: createEmptySlot(),
  });
  const [dragLogoEnabled, setDragLogoEnabled] = useState(false);
  const [artError, setArtError] = useState('');

  const [exportMode, setExportMode] = useState<ExportMode>('dual');
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportMetaText, setExportMetaText] = useState(
    '2400 × 1500 px · PNG lembar spesifikasi'
  );
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    activeArtTabRef.current = activeArtTab;
  }, [activeArtTab]);

  // Mount Three.js viewer dynamically (keeps heavy WebGL loader out of initial JS parse)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialColor = new URLSearchParams(window.location.search).get('color');
    const matched = initialColor
      ? SWATCH_LIST.find((s) => s.color.toLowerCase() === initialColor.trim().toLowerCase())
      : null;

    if (matched) {
      setUpperHex(matched.color);
      setLowerHex(matched.color);
    }

    let cancelled = false;
    let mountedViewer: ViewerApi | null = null;

    void import('@/scene/vestViewer.js')
      .then(({ createVestViewer }) => {
        if (cancelled) return;
        const viewer = createVestViewer({
          canvas,
          onProgress(pct: number) {
            setLoadPct(pct);
          },
          onReady() {
            setIsReady(true);
            const startHex = matched ? matched.color : '#68091A';
            viewer.setColorConfig({
              mode: '1_warna',
              upperHex: startHex,
              lowerHex: startHex,
              pocketHex: startHex,
              webbingHex: startHex,
            });
          },
          onError() {
            setLoadError(true);
          },
          onUserInteract() {
            setAutoRotate(false);
          },
          onSlotDrag(slotKey: ArtSlotKey, coords: { offsetX: number; offsetY: number }) {
            setSlots((prev) => ({
              ...prev,
              [slotKey]: {
                ...prev[slotKey],
                offsetX: coords.offsetX,
                offsetY: coords.offsetY,
              },
            }));
          },
        }) as ViewerApi;

        mountedViewer = viewer;
        viewerRef.current = viewer;
      })
      .catch((err) => {
        console.error('Failed to initialize 3D viewer module:', err);
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      if (npTimerRef.current) clearTimeout(npTimerRef.current);
      if (bgTolTimerRef.current) clearTimeout(bgTolTimerRef.current);
      if (mountedViewer) mountedViewer.dispose();
      viewerRef.current = null;
    };
  }, []);

  // Sync color configuration to viewer (pocket & ring strap colors strictly follow upper or lower vest color)
  useEffect(() => {
    if (!isReady) return;
    const syncedLower = colorMode === '2_warna' ? lowerHex : upperHex;
    const syncedPocket =
      colorMode === '2_warna'
        ? pocketSource === 'upper'
          ? upperHex
          : lowerHex
        : upperHex;
    const syncedWebbing =
      colorMode === '2_warna'
        ? webbingSource === 'upper'
          ? upperHex
          : lowerHex
        : upperHex;
    viewerRef.current?.setColorConfig({
      mode: colorMode,
      upperHex,
      lowerHex: syncedLower,
      pocketHex: syncedPocket,
      webbingHex: syncedWebbing,
    });
  }, [isReady, colorMode, upperHex, lowerHex, pocketSource, webbingSource]);

  // Sync drag mode to viewer
  useEffect(() => {
    const currentSlot = slots[activeArtTab];
    const shouldDrag = dragLogoEnabled && Boolean(currentSlot.rawImage);
    viewerRef.current?.setDragLogoSlot(shouldDrag ? activeArtTab : null);
  }, [dragLogoEnabled, activeArtTab, slots]);

  const handlePreset = (nextPreset: string) => {
    setPreset(nextPreset);
    viewerRef.current?.goToPreset(nextPreset);
  };

  const handleResetCam = () => {
    setPreset('persp');
    setAutoRotate(false);
    viewerRef.current?.setAutoRotate(false);
    viewerRef.current?.goToPreset('persp');
  };

  const handleToggleAutoRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    viewerRef.current?.setAutoRotate(next);
  };

  const handleColorModeChange = (nextMode: ColorMode) => {
    if (nextMode === colorMode) return;
    setColorMode(nextMode);
    if (nextMode === '2_warna') {
      if (lowerHex.toLowerCase() === upperHex.toLowerCase()) {
        setLowerHex(pickContrastingLower(upperHex));
      }
      setActiveZone('upper');
    } else {
      setActiveZone('upper');
    }
  };

  const handleColorPick = (hex: string) => {
    if (colorMode === '1_warna') {
      setUpperHex(hex);
      setLowerHex(hex);
      return;
    }

    if (activeZone === 'lower') {
      setLowerHex(hex);
    } else {
      setUpperHex(hex);
    }
  };

  const scheduleNameplate = (
    nextName: string,
    nextRole: string,
    nextStyle: NameplateStyle = nameplateStyle
  ) => {
    if (npTimerRef.current) clearTimeout(npTimerRef.current);
    npTimerRef.current = setTimeout(() => {
      viewerRef.current?.setNameplate(
        nextName.trim() || '[Nama]',
        nextRole.trim(),
        nextStyle
      );
    }, 80);
  };

  const handleNameplateStyleChange = (nextStyle: NameplateStyle) => {
    setNameplateStyle(nextStyle);
    if (npTimerRef.current) clearTimeout(npTimerRef.current);
    viewerRef.current?.setNameplate(
      nameInput.trim() || '[Nama]',
      roleInput.trim(),
      nextStyle
    );
  };

  const applyProcessedArtwork = useCallback(
    async (slotKey: ArtSlotKey, slotData: SlotData) => {
      if (!slotData.rawImage || !viewerRef.current) return slotData;
      const { processUploadedArtwork } = await import('@/scene/removeBackground.js');
      const result = processUploadedArtwork(slotData.rawImage, {
        removeBg: slotData.removeBg,
        tolerance: slotData.bgTolerance,
      }) as {
        canvas: HTMLCanvasElement;
        wasAlreadyTransparent: boolean;
        bgRemoved: boolean;
      };

      viewerRef.current?.setSlotArtwork(slotKey, result.canvas, {
        offsetX: slotData.offsetX,
        offsetY: slotData.offsetY,
        scale: slotData.scale,
      });

      return {
        ...slotData,
        processedCanvas: result.canvas,
        wasAlreadyTransparent: result.wasAlreadyTransparent,
        bgRemoved: result.bgRemoved,
      };
    },
    []
  );

  const handleFileChange = (file: File | undefined, slotKey: ArtSlotKey) => {
    if (!file) return;
    setArtError('');
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const updatedBase: SlotData = {
        ...slots[slotKey],
        rawImage: img,
        fileName: file.name,
        offsetX: 0,
        offsetY: 0,
        scale: 1.0,
      };
      setSlots((prev) => ({ ...prev, [slotKey]: updatedBase }));
      void applyProcessedArtwork(slotKey, updatedBase).then((processed) => {
        setSlots((prev) => ({ ...prev, [slotKey]: processed }));
      });
      setActiveArtTab(slotKey);
      if (slotKey === 'back') {
        setPreset('back');
        viewerRef.current?.goToPreset('back');
      } else if (preset === 'back') {
        setPreset('persp');
        viewerRef.current?.goToPreset('persp');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setArtError('Gagal membaca gambar. Gunakan PNG, JPG, WEBP, atau SVG.');
    };
    img.src = objectUrl;
  };

  const handleToggleRemoveBg = (checked: boolean) => {
    const target = { ...slots[activeArtTab], removeBg: checked };
    setSlots((prev) => ({ ...prev, [activeArtTab]: target }));
    if (target.rawImage) {
      const tabSnap = activeArtTab;
      void applyProcessedArtwork(tabSnap, target).then((updated) => {
        setSlots((prev) => ({ ...prev, [tabSnap]: updated }));
      });
    }
  };

  const handleBgTolChange = (val: number) => {
    const tabSnap = activeArtTabRef.current;
    const snapSlot = { ...slots[tabSnap], bgTolerance: val };
    setSlots((prev) => ({
      ...prev,
      [tabSnap]: snapSlot,
    }));
    if (bgTolTimerRef.current) clearTimeout(bgTolTimerRef.current);
    bgTolTimerRef.current = setTimeout(() => {
      if (!snapSlot.rawImage || !snapSlot.removeBg) return;
      void applyProcessedArtwork(tabSnap, snapSlot).then((updated) => {
        setSlots((prev) => ({ ...prev, [tabSnap]: updated }));
      });
    }, 40);
  };

  const handleArtTransform = (field: 'offsetX' | 'offsetY' | 'scale', val: number) => {
    setSlots((prev) => ({
      ...prev,
      [activeArtTab]: { ...prev[activeArtTab], [field]: val },
    }));
    viewerRef.current?.updateSlotTransform(activeArtTab, { [field]: val });
  };

  const handleCenterArt = () => {
    if (!slots[activeArtTab].rawImage) return;
    setSlots((prev) => ({
      ...prev,
      [activeArtTab]: { ...prev[activeArtTab], offsetX: 0, offsetY: 0, scale: 1.0 },
    }));
    viewerRef.current?.updateSlotTransform(activeArtTab, {
      offsetX: 0,
      offsetY: 0,
      scale: 1.0,
    });
  };

  const handleResetArt = () => {
    setSlots((prev) => ({ ...prev, [activeArtTab]: createEmptySlot() }));
    if (activeArtTab === 'front' && frontInputRef.current) frontInputRef.current.value = '';
    if (activeArtTab === 'back' && backInputRef.current) backInputRef.current.value = '';
    setDragLogoEnabled(false);
    setArtError('');
    viewerRef.current?.resetSlotArtwork(activeArtTab);
  };

  const handleGanciToggle = (chosenId: string) => {
    const nextId = ringKeychains[activeRingId] === chosenId ? 'none' : chosenId;
    setRingKeychains((prev) => ({ ...prev, [activeRingId]: nextId }));
    viewerRef.current?.setKeychain(activeRingId, nextId);
    if (nextId !== 'none' && preset === 'back') {
      setPreset('front');
      viewerRef.current?.goToPreset('front');
    }
  };

  const handleRemoveGanci = () => {
    if (ringKeychains[activeRingId] === 'none') return;
    setRingKeychains((prev) => ({ ...prev, [activeRingId]: 'none' }));
    viewerRef.current?.setKeychain(activeRingId, 'none');
  };

  const handleClearAllGanci = () => {
    setRingKeychains({
      'ring-1': 'none',
      'ring-2': 'none',
      'ring-3': 'none',
      'ring-4': 'none',
    });
    viewerRef.current?.clearAllKeychains();
  };

  const handleFocusRing = () => {
    setPreset('');
    viewerRef.current?.focusRing(activeRingId);
  };

  const collectMockupMeta = useCallback(() => {
    const hasFront = Boolean(slots.front.rawImage);
    const hasBack = Boolean(slots.back.rawImage);
    let artworkSummary = 'Depan & belakang bawaan';
    if (hasFront && hasBack) artworkSummary = 'Logo depan & belakang kustom';
    else if (hasFront) artworkSummary = 'Logo depan kustom';
    else if (hasBack) artworkSummary = 'Desain belakang kustom';

    const attached = RING_SLOTS.filter((r) => ringKeychains[r.id as RingId] !== 'none');
    let ganciSummary = 'Tanpa ganci';
    if (attached.length === 1) {
      const slot = attached[0];
      const meta = KEYCHAIN_CATALOG.find((g) => g.id === ringKeychains[slot.id as RingId]);
      ganciSummary = `${meta ? meta.fullName : ringKeychains[slot.id as RingId]} (${slot.label})`;
    } else if (attached.length > 1) {
      ganciSummary = `${attached.length} ganci terpasang`;
    }

    const effLowerHex = colorMode === '2_warna' ? lowerHex : upperHex;
    const effPocketHex =
      colorMode === '2_warna'
        ? pocketSource === 'upper'
          ? upperHex
          : lowerHex
        : upperHex;
    const effWebbingHex =
      colorMode === '2_warna'
        ? webbingSource === 'upper'
          ? upperHex
          : lowerHex
        : upperHex;
    const upperSw = findSwatch(upperHex);
    const lowerSw = findSwatch(effLowerHex);
    const pocketSw = findSwatch(effPocketHex);
    const webbingSw = findSwatch(effWebbingHex);
    const customPocket =
      colorMode === '2_warna' &&
      pocketSource === 'upper' &&
      upperHex.toLowerCase() !== lowerHex.toLowerCase();

    const combinedColorName =
      colorMode === '2_warna'
        ? `${upperSw.name} / ${lowerSw.name}${customPocket ? ` · Kantong ${pocketSw.name}` : ''}`
        : upperSw.name;

    return {
      colorMode,
      upperColorName: upperSw.name,
      upperColorHex: upperSw.color,
      lowerColorName: lowerSw.name,
      lowerColorHex: lowerSw.color,
      pocketColorName: pocketSw.name,
      pocketColorHex: pocketSw.color,
      webbingColorName: webbingSw.name,
      webbingColorHex: webbingSw.color,
      hasCustomPocket: customPocket,
      colorName: combinedColorName,
      colorHex: upperSw.color,
      name: nameInput.trim() || '[Nama]',
      role: roleInput.trim(),
      nameplateStyle,
      artworkSummary,
      ganciSummary,
    };
  }, [slots, ringKeychains, colorMode, upperHex, lowerHex, pocketSource, webbingSource, nameInput, roleInput, nameplateStyle]);

  const refreshExportPreview = useCallback(
    async (mode: ExportMode, transparent: boolean) => {
      const viewer = viewerRef.current;
      const previewCanvas = exportPreviewCanvasRef.current;
      if (!viewer || !previewCanvas) return;

      const { composeMockupCanvas } = await import('@/scene/mockupExporter.js');
      const fullCanvas = composeMockupCanvas({
        viewer,
        mode,
        transparent,
        meta: collectMockupMeta(),
      }) as HTMLCanvasElement;

      exportedFullCanvasRef.current = fullCanvas;
      const previewW = Math.min(960, fullCanvas.width);
      const previewH = Math.round((fullCanvas.height / fullCanvas.width) * previewW);
      previewCanvas.width = previewW;
      previewCanvas.height = previewH;
      const pCtx = previewCanvas.getContext('2d');
      if (pCtx) {
        pCtx.clearRect(0, 0, previewW, previewH);
        pCtx.drawImage(fullCanvas, 0, 0, previewW, previewH);
      }

      const kind = transparent
        ? 'PNG latar transparan'
        : mode === 'dual'
          ? 'PNG lembar spesifikasi'
          : 'PNG tangkapan studio';
      setExportMetaText(`${fullCanvas.width} × ${fullCanvas.height} px · ${kind}`);
    },
    [collectMockupMeta]
  );

  const handleOpenDownload = () => {
    exportDialogRef.current?.showModal();
    void refreshExportPreview(exportMode, exportTransparent);
  };

  const handleConfirmDownload = async () => {
    const fullCanvas = exportedFullCanvasRef.current;
    if (!fullCanvas) return;
    setIsDownloading(true);
    try {
      const { buildMockupFilename, downloadCanvasAsPng } = await import(
        '@/scene/mockupExporter.js'
      );
      const effLowerHex = colorMode === '2_warna' ? lowerHex : upperHex;
      const effPocketHex =
        colorMode === '2_warna'
          ? pocketSource === 'upper'
            ? upperHex
            : lowerHex
          : upperHex;
      const upperSw = findSwatch(upperHex);
      const lowerSw = findSwatch(effLowerHex);
      const pocketSw = findSwatch(effPocketHex);
      const customPocket =
        colorMode === '2_warna' &&
        pocketSource === 'upper' &&
        upperHex.toLowerCase() !== lowerHex.toLowerCase();
      const exportName =
        colorMode === '2_warna'
          ? `${upperSw.name}-${lowerSw.name}${customPocket ? `-kantong-${pocketSw.name}` : ''}`
          : upperSw.name;
      const filename = buildMockupFilename({
        mode: exportMode,
        transparent: exportTransparent,
        colorMode,
        colorName: exportName,
      });
      await downloadCanvasAsPng(fullCanvas, filename);
      exportDialogRef.current?.close();
    } catch (err) {
      console.error('Gagal mengunduh mockup:', err);
      setExportMetaText('Gagal membuat file PNG. Coba ulangi.');
    } finally {
      setIsDownloading(false);
    }
  };

  const effLowerHex = colorMode === '2_warna' ? lowerHex : upperHex;
  const effPocketHex =
    colorMode === '2_warna'
      ? pocketSource === 'upper'
        ? upperHex
        : lowerHex
      : upperHex;
  const effWebbingHex =
    colorMode === '2_warna'
      ? webbingSource === 'upper'
        ? upperHex
        : lowerHex
      : upperHex;
  const upperSwatch = findSwatch(upperHex);
  const lowerSwatch = findSwatch(effLowerHex);
  const pocketSwatch = findSwatch(effPocketHex);
  const webbingSwatch = findSwatch(effWebbingHex);

  const selectedHexForActiveZone =
    colorMode === '2_warna' && activeZone === 'lower' ? lowerHex : upperHex;

  const activeZoneLabel =
    colorMode === '1_warna'
      ? 'Warna kain'
      : activeZone === 'upper'
        ? 'Warna atas'
        : activeZone === 'lower'
          ? 'Warna bawah'
          : activeZone === 'pocket'
            ? 'Warna kantong'
            : 'Warna tali ring';

  const isTwoChoiceZone =
    colorMode === '2_warna' && (activeZone === 'pocket' || activeZone === 'webbing');
  const activeTwoChoiceSource = activeZone === 'webbing' ? webbingSource : pocketSource;

  const colorReadoutText =
    colorMode === '1_warna'
      ? `1 Warna · ${upperSwatch.name}`
      : `2 Warna · Atas: ${upperSwatch.name} · Bawah: ${lowerSwatch.name} · Kantong: ${pocketSwatch.name} · Tali Ring: ${webbingSwatch.name}`;

  const currentSlot = slots[activeArtTab];
  const hasCustomArt = Boolean(currentSlot.rawImage);
  const pctX = Math.round(currentSlot.offsetX * 100);
  const pctY = Math.round(currentSlot.offsetY * 100);
  const pctScale = Math.round(currentSlot.scale * 100);

  const activeRingMeta = RING_SLOTS.find((r) => r.id === activeRingId) || RING_SLOTS[2];
  const activeGanci = ringKeychains[activeRingId];
  const attachedGanciCount = Object.values(ringKeychains).filter((v) => v !== 'none').length;
  const activeGanciMeta = KEYCHAIN_CATALOG.find((g) => g.id === activeGanci);
  const otherGanciCount = attachedGanciCount - (activeGanci !== 'none' ? 1 : 0);
  const ganciStatusText =
    otherGanciCount > 0
      ? `${activeRingMeta.label}: ${activeGanciMeta ? activeGanciMeta.fullName : 'Belum dipasang'} (+${otherGanciCount} ring lain)`
      : `${activeRingMeta.label}: ${activeGanciMeta ? activeGanciMeta.fullName : 'Belum dipasang'}`;

  const artStatusText = artError
    ? artError
    : !hasCustomArt
      ? 'Bawaan: KKN Desa Penari'
      : currentSlot.bgRemoved
        ? `Aktif: ${currentSlot.fileName} (latar dihapus)`
        : `Aktif: ${currentSlot.fileName}`;

  return (
    <div className="app-shell">
      <div className="stage-backdrop" aria-hidden="true" />

      <header className="topbar">
        <div className="container topbar__inner">
          <Link className="wordmark" href="/">
            ABC SUPPLY
          </Link>

          <nav className="topbar__nav" aria-label="Sudut tampilan dan kontrol kamera">
            <button
              type="button"
              className="nav-btn"
              aria-pressed={preset === 'front'}
              onClick={() => handlePreset('front')}
            >
              Depan
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-pressed={preset === 'back'}
              onClick={() => handlePreset('back')}
            >
              Belakang
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-pressed={preset === 'chest'}
              onClick={() => handlePreset('chest')}
            >
              Detail dada
            </button>
            <button
              type="button"
              className="nav-btn"
              id="btn-autorotate"
              aria-pressed={autoRotate}
              onClick={handleToggleAutoRotate}
            >
              Putar otomatis
            </button>
          </nav>

          <div className="topbar__actions">
            <Link className="nav-btn nav-btn--home" href="/">
              Menu
            </Link>
            <Link className="nav-btn nav-btn--home" href="/pembayaran">
              Bayar
            </Link>
            <button
              type="button"
              className="btn-download-trigger"
              id="btn-open-download"
              disabled={!isReady}
              onClick={handleOpenDownload}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 3v12m0 0l-4-4m4 4l4-4" />
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
              <span>Unduh<span className="download-label-suffix"> mockup</span></span>
            </button>
            <button
              type="button"
              className="icon-btn"
              id="btn-reset-cam"
              aria-label="Reset kamera ke sudut awal"
              title="Reset sudut kamera"
              onClick={handleResetCam}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main id="stage" className="stage-wrap">
        <div className="canvas-layer">
          <canvas
            ref={canvasRef}
            id="vest-canvas"
            aria-label="Model 3D interaktif Rompi ABC Supply"
          />

          {!isReady && !loadError && (
            <div className="stage-status" id="stage-loading" role="status" aria-live="polite">
              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-bar"
                  style={{ transform: `scaleX(${Math.max(0.05, loadPct / 100)})` }}
                />
              </div>
              <p className="status-label">Memuat model 3D rompi ({loadPct}%)</p>
            </div>
          )}

          {loadError && (
            <div className="stage-status" id="stage-error" role="alert">
              <p className="status-label">Model 3D tidak dapat dimuat di browser ini.</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => window.location.reload()}
              >
                Muat ulang halaman
              </button>
            </div>
          )}
        </div>

        <div className="container hud-container">
          <section className="hud-left" aria-label="Identitas produk, spesifikasi bahan, dan sudut kamera">
            <div className="hero-block">
              <h1 className="hero-title">
                BUAT
                <br />
                MOCK UP
                <br />
                VEST
              </h1>
              <p className="hero-sub">
                Rompi utilitas kain Ripstop dengan furing jaring dan bordir timbul kustom.
              </p>
              <p className="drag-hint">Geser untuk putar 360° · gulir untuk zoom</p>
            </div>

            <section className="panel-card left-specs" aria-label="Spesifikasi bahan">
              <h2 className="panel-title">Spesifikasi bahan</h2>
              <div className="panel-body">
                <ul className="spec-list">
                  <li><span>Kain luar</span><span>Ripstop</span></li>
                  <li><span>Furing dalam</span><span>Jaring (mesh)</span></li>
                  <li><span>Saku depan</span><span>4 cargo bellows + flap</span></li>
                  <li><span>Resleting</span><span>Vislon hitam penuh</span></li>
                  <li><span>Bordir</span><span>Timbul 3D depan &amp; punggung</span></li>
                </ul>
              </div>
            </section>

            <div className="vault-block">
              <span className="section-label">Sudut pandang</span>
              <div className="thumb-grid" role="group" aria-label="Pilihan sudut kamera">
                <button type="button" className="thumb-btn" aria-pressed={preset === 'front'} onClick={() => handlePreset('front')}>
                  <img src="/thumbs/thumb_front.webp" alt="Tampak depan" width={60} height={60} loading="lazy" decoding="async" />
                  <span>Depan</span>
                </button>
                <button type="button" className="thumb-btn" aria-pressed={preset === 'persp'} onClick={() => handlePreset('persp')}>
                  <img src="/thumbs/thumb_persp.webp" alt="Tampak 3/4" width={60} height={60} loading="lazy" decoding="async" />
                  <span>3/4</span>
                </button>
                <button type="button" className="thumb-btn" aria-pressed={preset === 'back'} onClick={() => handlePreset('back')}>
                  <img src="/thumbs/thumb_back.webp" alt="Tampak belakang" width={60} height={60} loading="lazy" decoding="async" />
                  <span>Belakang</span>
                </button>
                <button type="button" className="thumb-btn" aria-pressed={preset === 'chest'} onClick={() => handlePreset('chest')}>
                  <img src="/thumbs/thumb_chest.webp" alt="Detail dada" width={60} height={60} loading="lazy" decoding="async" />
                  <span>Dada</span>
                </button>
              </div>
            </div>
          </section>

          <aside className="hud-right" aria-label="Kustomisasi bordir nama, gantungan kunci, serta unggah dan atur posisi logo">
            <section className="panel-card" aria-label="Bordir nama">
              <h2 className="panel-title">Bordir nama</h2>
              <div className="panel-body">
                <div className="slot-tabs" role="group" aria-label="Gaya bordir nama dan jabatan">
                  <button
                    type="button"
                    className="slot-tab"
                    aria-pressed={nameplateStyle === 'patch'}
                    onClick={() => handleNameplateStyleChange('patch')}
                  >
                    Patch hitam
                  </button>
                  <button
                    type="button"
                    className="slot-tab"
                    aria-pressed={nameplateStyle === 'direct'}
                    onClick={() => handleNameplateStyleChange('direct')}
                  >
                    Bordir langsung
                  </button>
                </div>
                <div className="field-row-2">
                  <div className="field-group">
                    <label htmlFor="input-name">Nama di dada</label>
                    <input
                      id="input-name"
                      className="text-input"
                      type="text"
                      value={nameInput}
                      maxLength={18}
                      placeholder="[Nama]"
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        scheduleNameplate(e.target.value, roleInput, nameplateStyle);
                      }}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="input-role">Jabatan</label>
                    <input
                      id="input-role"
                      className="text-input"
                      type="text"
                      value={roleInput}
                      maxLength={16}
                      placeholder="Anggota (opsional)"
                      onChange={(e) => {
                        setRoleInput(e.target.value);
                        scheduleNameplate(nameInput, e.target.value, nameplateStyle);
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="panel-card" aria-label="Gantungan kunci">
              <h2 className="panel-title">Gantungan kunci (Ganci)</h2>
              <div className="panel-body">
                <p className="panel-note">
                  Catatan: Fitur gantungan kunci ini hanya seru-seruan (simulasi tampilan saja).
                </p>
                <div className="slider-head">
                  <span className="field-label">Posisi ring</span>
                  <span className="num" id="ring-pos-readout">{activeRingMeta.positionLabel}</span>
                </div>
                <div className="ring-tabs" role="group" aria-label="Pilih ring D di rompi">
                  {RING_SLOTS.map((r) => {
                    const rid = r.id as RingId;
                    const hasGanci = ringKeychains[rid] !== 'none';
                    return (
                      <button
                        key={rid}
                        type="button"
                        className={`ring-tab${hasGanci ? ' has-ganci' : ''}`}
                        data-ring-id={rid}
                        aria-pressed={activeRingId === rid}
                        title={`Ring ${r.positionLabel.toLowerCase()}`}
                        onClick={() => setActiveRingId(rid)}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>

                <div className="ganci-grid" role="group" aria-label="Pilihan gantungan kunci">
                  <button type="button" className="ganci-btn" data-ganci="strap" aria-pressed={activeGanci === 'strap'} onClick={() => handleGanciToggle('strap')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <circle cx="12" cy="5" r="2.5" />
                      <path d="M9 9h6v11l-3-2-3 2V9z" />
                    </svg>
                    <span>Strap</span>
                  </button>
                  <button type="button" className="ganci-btn" data-ganci="carabiner" aria-pressed={activeGanci === 'carabiner'} onClick={() => handleGanciToggle('carabiner')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M10 3h4a4 4 0 0 1 4 4v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V7a4 4 0 0 1 4-4z" />
                      <path d="M18 8v3" />
                      <path d="M10 17v4m4-4v4" />
                    </svg>
                    <span>Paracord</span>
                  </button>
                  <button type="button" className="ganci-btn" data-ganci="compass" aria-pressed={activeGanci === 'compass'} onClick={() => handleGanciToggle('compass')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <circle cx="12" cy="14" r="7" />
                      <path d="M12 3v4" />
                      <polygon points="15,11 13,15 9,17 11,13" />
                    </svg>
                    <span>Kompas</span>
                  </button>
                  <button type="button" className="ganci-btn" data-ganci="whistle" aria-pressed={activeGanci === 'whistle'} onClick={() => handleGanciToggle('whistle')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <rect x="8" y="8" width="8" height="12" rx="2" />
                      <path d="M12 3v5" />
                      <path d="M10 12h4" />
                    </svg>
                    <span>Peluit</span>
                  </button>
                  <button type="button" className="ganci-btn" data-ganci="acrylic" aria-pressed={activeGanci === 'acrylic'} onClick={() => handleGanciToggle('acrylic')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <circle cx="12" cy="4.5" r="2" />
                      <path d="M7 8h10v8l-5 5-5-5V8z" />
                    </svg>
                    <span>Akrilik</span>
                  </button>
                  <button type="button" className="ganci-btn" data-ganci="leather" aria-pressed={activeGanci === 'leather'} onClick={() => handleGanciToggle('leather')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M9 4h6l1.5 8a4.5 4.5 0 0 1-9 0L9 4z" />
                      <circle cx="12" cy="17.5" r="2.5" />
                    </svg>
                    <span>Kulit</span>
                  </button>
                </div>

                <div className="art-action-row">
                  <button type="button" className="btn-mode-toggle" id="btn-focus-ring" onClick={handleFocusRing}>
                    Lihat ring
                  </button>
                  <button type="button" className="btn-reset-art" id="btn-remove-ganci" disabled={activeGanci === 'none'} onClick={handleRemoveGanci}>
                    Lepas
                  </button>
                  <button type="button" className="btn-reset-art" id="btn-clear-all-ganci" hidden={attachedGanciCount < 2} onClick={handleClearAllGanci}>
                    Lepas semua
                  </button>
                </div>
                <p className="upload-status" id="ganci-status">{ganciStatusText}</p>
              </div>
            </section>

            <section className="panel-card" aria-label="Unggah logo dan atur posisi">
              <h2 className="panel-title">Logo depan &amp; desain belakang</h2>
              <div className="panel-body">
                <div className="slot-tabs" role="group" aria-label="Pilih sisi logo">
                  <button
                    type="button"
                    className="slot-tab"
                    aria-pressed={activeArtTab === 'front'}
                    onClick={() => {
                      setActiveArtTab('front');
                      if (preset === 'back') {
                        setPreset('persp');
                        viewerRef.current?.goToPreset('persp');
                      }
                    }}
                  >
                    Logo depan
                  </button>
                  <button
                    type="button"
                    className="slot-tab"
                    aria-pressed={activeArtTab === 'back'}
                    onClick={() => {
                      setActiveArtTab('back');
                      setPreset('back');
                      viewerRef.current?.goToPreset('back');
                    }}
                  >
                    Desain belakang
                  </button>
                </div>

                <div className="upload-controls">
                  <label
                    className="upload-btn"
                    htmlFor={activeArtTab === 'front' ? 'input-front-logo' : 'input-back-design'}
                  >
                    {activeArtTab === 'front'
                      ? hasCustomArt ? 'Ganti logo depan' : 'Unggah logo depan'
                      : hasCustomArt ? 'Ganti desain belakang' : 'Unggah desain belakang'}
                  </label>
                  <input
                    ref={frontInputRef}
                    id="input-front-logo"
                    className="sr-only"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => handleFileChange(e.target.files?.[0], 'front')}
                  />
                  <input
                    ref={backInputRef}
                    id="input-back-design"
                    className="sr-only"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => handleFileChange(e.target.files?.[0], 'back')}
                  />
                  <button type="button" className="btn-reset-art" hidden={!hasCustomArt} onClick={handleResetArt}>
                    Reset
                  </button>
                </div>
                <p className="upload-status">{artStatusText}</p>

                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={currentSlot.removeBg}
                    onChange={(e) => handleToggleRemoveBg(e.target.checked)}
                  />
                  <span>Hapus background otomatis</span>
                </label>

                <div className="slider-stack">
                  <div className="slider-row">
                    <div className="slider-head">
                      <label htmlFor="range-bg-tol">Sensitivitas hapus latar</label>
                      <span className="num">{currentSlot.bgTolerance}</span>
                    </div>
                    <input
                      id="range-bg-tol"
                      className="range-input"
                      type="range"
                      min={10}
                      max={80}
                      value={currentSlot.bgTolerance}
                      disabled={!hasCustomArt || !currentSlot.removeBg || currentSlot.wasAlreadyTransparent}
                      onChange={(e) => handleBgTolChange(Number(e.target.value))}
                    />
                  </div>

                  <div className="art-action-row">
                    <button
                      type="button"
                      className="btn-mode-toggle"
                      aria-pressed={dragLogoEnabled && hasCustomArt}
                      disabled={!hasCustomArt}
                      onClick={() => setDragLogoEnabled((v) => !v)}
                    >
                      Geser di model 3D
                    </button>
                    <button
                      type="button"
                      className="btn-reset-art"
                      disabled={!hasCustomArt}
                      onClick={handleCenterArt}
                    >
                      Tengah
                    </button>
                  </div>

                  <div className="slider-row">
                    <div className="slider-head">
                      <label htmlFor="range-pos-x">Geser kiri / kanan</label>
                      <span className="num">{pctX > 0 ? `+${pctX}` : pctX}</span>
                    </div>
                    <input
                      id="range-pos-x"
                      className="range-input"
                      type="range"
                      min={-100}
                      max={100}
                      value={pctX}
                      disabled={!hasCustomArt}
                      onChange={(e) => handleArtTransform('offsetX', Number(e.target.value) / 100)}
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-head">
                      <label htmlFor="range-pos-y">Geser bawah / atas</label>
                      <span className="num">{pctY > 0 ? `+${pctY}` : pctY}</span>
                    </div>
                    <input
                      id="range-pos-y"
                      className="range-input"
                      type="range"
                      min={-100}
                      max={100}
                      value={pctY}
                      disabled={!hasCustomArt}
                      onChange={(e) => handleArtTransform('offsetY', Number(e.target.value) / 100)}
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-head">
                      <label htmlFor="range-scale">Ukuran logo</label>
                      <span className="num">{pctScale}%</span>
                    </div>
                    <input
                      id="range-scale"
                      className="range-input"
                      type="range"
                      min={40}
                      max={150}
                      value={pctScale}
                      disabled={!hasCustomArt}
                      onChange={(e) => handleArtTransform('scale', Number(e.target.value) / 100)}
                    />
                  </div>
                </div>
              </div>
            </section>
          </aside>

          <section className="hud-bottom" aria-label="Pilihan warna kain dan kantong">
            <div className="color-dock">
              <div className="color-dock__top">
                <div className="dock-seg" role="group" aria-label="Mode warna vest">
                  <button
                    type="button"
                    className="dock-seg-btn"
                    aria-pressed={colorMode === '1_warna'}
                    onClick={() => handleColorModeChange('1_warna')}
                  >
                    1 Warna
                  </button>
                  <button
                    type="button"
                    className="dock-seg-btn"
                    aria-pressed={colorMode === '2_warna'}
                    onClick={() => handleColorModeChange('2_warna')}
                  >
                    2 Warna
                  </button>
                </div>

                {colorMode === '2_warna' && (
                  <>
                    <span className="dock-divider" aria-hidden="true" />
                    <div className="dock-zones" role="group" aria-label="Bagian yang diwarnai">
                      <button
                        type="button"
                        className="dock-zone-btn"
                        aria-pressed={activeZone === 'upper'}
                        onClick={() => setActiveZone('upper')}
                      >
                        <span className={`zone-dot ${upperSwatch.cls}`} aria-hidden="true" />
                        <span>Atas</span>
                      </button>
                      <button
                        type="button"
                        className="dock-zone-btn"
                        aria-pressed={activeZone === 'lower'}
                        onClick={() => setActiveZone('lower')}
                      >
                        <span className={`zone-dot ${lowerSwatch.cls}`} aria-hidden="true" />
                        <span>Bawah</span>
                      </button>
                      <button
                        type="button"
                        className="dock-zone-btn"
                        aria-pressed={activeZone === 'pocket'}
                        onClick={() => setActiveZone('pocket')}
                      >
                        <span className={`zone-dot ${pocketSwatch.cls}`} aria-hidden="true" />
                        <span>Kantong</span>
                      </button>
                      <button
                        type="button"
                        className="dock-zone-btn"
                        aria-pressed={activeZone === 'webbing'}
                        onClick={() => setActiveZone('webbing')}
                      >
                        <span className={`zone-dot ${webbingSwatch.cls}`} aria-hidden="true" />
                        <span>Tali Ring</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="color-dock__swatches">
                <span className="color-dock__label">{activeZoneLabel}</span>
                {isTwoChoiceZone ? (
                  <div
                    className="pocket-choice-list"
                    role="group"
                    aria-label={`Pilih ${activeZoneLabel.toLowerCase()} dari 2 warna vest`}
                  >
                    <button
                      type="button"
                      className="pocket-choice-btn"
                      aria-pressed={activeTwoChoiceSource === 'upper'}
                      onClick={() =>
                        activeZone === 'webbing'
                          ? setWebbingSource('upper')
                          : setPocketSource('upper')
                      }
                    >
                      <span className={`pocket-choice-swatch ${upperSwatch.cls}`} aria-hidden="true" />
                      <span>{upperSwatch.name} (Atas)</span>
                    </button>
                    <button
                      type="button"
                      className="pocket-choice-btn"
                      aria-pressed={activeTwoChoiceSource === 'lower'}
                      onClick={() =>
                        activeZone === 'webbing'
                          ? setWebbingSource('lower')
                          : setPocketSource('lower')
                      }
                    >
                      <span className={`pocket-choice-swatch ${lowerSwatch.cls}`} aria-hidden="true" />
                      <span>{lowerSwatch.name} (Bawah)</span>
                    </button>
                  </div>
                ) : (
                  <div
                    className="swatch-list"
                    role="group"
                    aria-label={`Palet 8 warna untuk ${activeZoneLabel.toLowerCase()}`}
                  >
                    {SWATCH_LIST.map((sw) => (
                      <button
                        key={sw.color}
                        type="button"
                        className={`swatch-btn ${sw.cls}`}
                        aria-pressed={sw.color.toLowerCase() === selectedHexForActiveZone.toLowerCase()}
                        aria-label={`${activeZoneLabel}: ${sw.name}`}
                        title={sw.name}
                        onClick={() => handleColorPick(sw.color)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <span className="color-active-readout">{colorReadoutText}</span>
          </section>
        </div>
      </main>

      <dialog
        ref={exportDialogRef}
        className="export-dialog"
        id="export-dialog"
        aria-labelledby="export-dialog-title"
        onClick={(e) => {
          if (e.target === exportDialogRef.current) exportDialogRef.current?.close();
        }}
      >
        <div className="export-dialog__head">
          <h2 className="export-dialog__title" id="export-dialog-title">
            Unduh mockup vest
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Tutup dialog unduh"
            onClick={() => exportDialogRef.current?.close()}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="export-dialog__body">
          <div
            className={`export-preview-frame${exportTransparent ? ' is-transparent' : ''}`}
            id="export-preview-frame"
          >
            <canvas
              ref={exportPreviewCanvasRef}
              id="export-preview-canvas"
              aria-label="Pratinjau gambar mockup"
            />
          </div>

          <div className="slot-tabs" role="group" aria-label="Pilih format tampilan mockup">
            <button
              type="button"
              className="slot-tab"
              aria-pressed={exportMode === 'dual'}
              onClick={() => {
                setExportMode('dual');
                refreshExportPreview('dual', exportTransparent);
              }}
            >
              Depan &amp; belakang
            </button>
            <button
              type="button"
              className="slot-tab"
              aria-pressed={exportMode === 'current'}
              onClick={() => {
                setExportMode('current');
                refreshExportPreview('current', exportTransparent);
              }}
            >
              Sudut saat ini
            </button>
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={exportTransparent}
              onChange={(e) => {
                setExportTransparent(e.target.checked);
                refreshExportPreview(exportMode, e.target.checked);
              }}
            />
            <span>Latar transparan (PNG tanpa background)</span>
          </label>

          <p className="upload-status" id="export-meta-text">{exportMetaText}</p>

          <div className="export-dialog__actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportDialogRef.current?.close()}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn-download-primary"
              id="btn-confirm-download"
              disabled={isDownloading}
              onClick={handleConfirmDownload}
            >
              {isDownloading ? 'Mengunduh...' : 'Unduh PNG'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
