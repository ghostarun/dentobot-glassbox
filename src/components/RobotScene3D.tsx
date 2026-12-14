import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Play,
  Pause,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Axis3d,
  Radar,
  Crosshair,
  Route,
  Eye,
  AlertTriangle,
  Sparkles,
  Sliders,
  X,
  ScanLine,
  Radio,
  Wrench
} from 'lucide-react';
import {
  ACTIVE_JOINTS,
  COMMERCIAL_BURR_PROFILES_MM,
  CORE_MATH,
  HARD_CLINICAL_OPENING_CAP_MM,
  HARDWARE_PROFILES,
  SCENARIO_PRESETS,
  STUDY_TEETH_DATA,
  ScenarioPreset,
  JointVector5,
  HardwareProfileId,
  BurrLengthPresetMm,
  findScenarioPreset,
  formatJointDisplay
} from '../data/dentobotData';
import {
  computeV31ForwardKinematics,
  computeV31ForwardKinematicsInto,
  createV31FKScratch
} from '../data/v31Kinematics3D';

export type CameraPresetKey = 'overview' | 'oral' | 'lipslab' | 'topdown';

export interface SceneExternalOverride {
  hardwareProfile?: HardwareProfileId;
  burrLengthMm?: BurrLengthPresetMm;
  jawOpeningMm?: number;
  camera?: CameraPresetKey;
}

export interface RobotScene3DProps {
  activePresetId?: string;
  onPresetChange?: (presetId: string) => void;
  manualSelectSignal?: number;
  externalOverride?: SceneExternalOverride | null;
  compact?: boolean;
  height?: number;
}

const SCALE_M_TO_SCENE = 10; // 100 mm = 1.0 scene unit (1 mm = 0.01 scene units)

// Proper right-handed rotation (det = +1) mapping URDF base_link -> intuitive Three.js studio frame:
// X_base (anterior/forehead) -> +Z_three
// Y_base (left-right)        -> +X_three
// -Z_base (superior/up)      -> +Y_three
const BASE_TO_STUDIO = new THREE.Matrix4().set(
  0, 1, 0, 0,
  0, 0, -1, 0,
  1, 0, 0, 0,
  0, 0, 0, 1
);

// Offset so the dental arches & robot arm sit nicely centered around origin (0, 0, 0)
const SCENE_CENTER_OFFSET = new THREE.Vector3(0.05, 1.08, 0.25);
const UP_Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_HINGE_AXIS = new THREE.Vector3(1, 0, 0);
const SCRATCH_LINK_DIR = new THREE.Vector3();

function urdfMetersToStudioVec(posM: THREE.Vector3): THREE.Vector3 {
  return posM
    .clone()
    .multiplyScalar(SCALE_M_TO_SCENE)
    .applyMatrix4(BASE_TO_STUDIO)
    .add(SCENE_CENTER_OFFSET);
}

function urdfMatrixToStudioVecInto(mat: THREE.Matrix4, out: THREE.Vector3): THREE.Vector3 {
  return out
    .setFromMatrixPosition(mat)
    .multiplyScalar(SCALE_M_TO_SCENE)
    .applyMatrix4(BASE_TO_STUDIO)
    .add(SCENE_CENTER_OFFSET);
}

function urdfMmToStudioVec(mm: readonly [number, number, number]): THREE.Vector3 {
  return urdfMetersToStudioVec(new THREE.Vector3(mm[0] / 1000, mm[1] / 1000, mm[2] / 1000));
}

function urdfMmToStudioVecInto(
  mm: readonly [number, number, number],
  out: THREE.Vector3
): THREE.Vector3 {
  return out
    .set(mm[0] / 1000, mm[1] / 1000, mm[2] / 1000)
    .multiplyScalar(SCALE_M_TO_SCENE)
    .applyMatrix4(BASE_TO_STUDIO)
    .add(SCENE_CENTER_OFFSET);
}

function urdfDirToStudioDir(dir: readonly [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(dir[0], dir[1], dir[2]).applyMatrix4(BASE_TO_STUDIO).normalize();
}

function urdfDirToStudioDirInto(
  dir: readonly [number, number, number],
  out: THREE.Vector3
): THREE.Vector3 {
  return out.set(dir[0], dir[1], dir[2]).applyMatrix4(BASE_TO_STUDIO).normalize();
}

function lerpJoints(a: JointVector5, b: JointVector5, t: number): JointVector5 {
  const s = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
    a[3] + (b[3] - a[3]) * s,
    a[4] + (b[4] - a[4]) * s
  ];
}

function lerpJointsInto(
  a: JointVector5,
  b: JointVector5,
  t: number,
  out: JointVector5
): JointVector5 {
  const s = Math.max(0, Math.min(1, t));
  out[0] = a[0] + (b[0] - a[0]) * s;
  out[1] = a[1] + (b[1] - a[1]) * s;
  out[2] = a[2] + (b[2] - a[2]) * s;
  out[3] = a[3] + (b[3] - a[3]) * s;
  out[4] = a[4] + (b[4] - a[4]) * s;
  return out;
}

function normalizeBurrPresetMm(mm: number): BurrLengthPresetMm {
  if (mm >= 16.5) return 18;
  if (mm >= 13.5) return 15;
  if (mm >= 11.0) return 12;
  if (mm >= 8.5) return 10;
  return 7;
}

// True 3D minimum distance from segment AB to axis-aligned box [boxCenter ± boxHalf]
function segmentToAabbDistance(
  a: THREE.Vector3,
  b: THREE.Vector3,
  boxCenter: THREE.Vector3,
  boxHalf: THREE.Vector3
): number {
  let minD = Infinity;
  const p = new THREE.Vector3();
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    p.lerpVectors(a, b, i / steps);
    const dx = Math.max(0, Math.abs(p.x - boxCenter.x) - boxHalf.x);
    const dy = Math.max(0, Math.abs(p.y - boxCenter.y) - boxHalf.y);
    const dz = Math.max(0, Math.abs(p.z - boxCenter.z) - boxHalf.z);
    const d = Math.hypot(dx, dy, dz);
    if (d < minD) minD = d;
  }
  return minD;
}

interface StageTheme3D {
  fogHex: number;
  bgHex: number | null;
  gridCenterHex: number;
  gridLineHex: number;
  accentHex: number;
  rimHex: number;
  passHex: number;
  haltHex: number;
  shadowOpacity: number;
}

const STAGE_THEMES_3D: Record<string, StageTheme3D> = {
  'ivory-atelier': {
    fogHex: 0xe9e5dc,
    bgHex: 0xece8df,
    gridCenterHex: 0xbcb5a6,
    gridLineHex: 0xd8d2c5,
    accentHex: 0xc84b31,
    rimHex: 0xc84b31,
    passHex: 0x1f6f54,
    haltHex: 0xb91c1c,
    shadowOpacity: 0.16
  },
  'braun-titanium': {
    fogHex: 0x141413,
    bgHex: 0x131312,
    gridCenterHex: 0x3b3834,
    gridLineHex: 0x242220,
    accentHex: 0xe85d2a,
    rimHex: 0xe85d2a,
    passHex: 0x52a675,
    haltHex: 0xe04646,
    shadowOpacity: 0.36
  },
  'kyoto-sage': {
    fogHex: 0x0b120f,
    bgHex: 0x0b120f,
    gridCenterHex: 0x213b30,
    gridLineHex: 0x14241d,
    accentHex: 0x52b788,
    rimHex: 0xd4a373,
    passHex: 0x52b788,
    haltHex: 0xe06055,
    shadowOpacity: 0.36
  },
  'blueprint-studio': {
    fogHex: 0xe8eef5,
    bgHex: 0xeaf0f7,
    gridCenterHex: 0x9cb3cf,
    gridLineHex: 0xcad7e6,
    accentHex: 0x1d4ed8,
    rimHex: 0x0f766e,
    passHex: 0x0f766e,
    haltHex: 0xdc2626,
    shadowOpacity: 0.16
  },
  'obsidian-cyan': {
    fogHex: 0x060a14,
    bgHex: null,
    gridCenterHex: 0x1e3a5f,
    gridLineHex: 0x0f1a2e,
    accentHex: 0x38bdf8,
    rimHex: 0x38bdf8,
    passHex: 0x34d399,
    haltHex: 0xfb7185,
    shadowOpacity: 0.36
  }
};

function getActiveStageTheme3D(): StageTheme3D {
  const id =
    typeof document !== 'undefined'
      ? document.documentElement.dataset.theme ?? 'braun-titanium'
      : 'braun-titanium';
  return STAGE_THEMES_3D[id] ?? STAGE_THEMES_3D['braun-titanium'];
}

// Zero-allocation cylinder connector between studio points pA and pB
function createLinkCylinder(
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  mesh: THREE.Mesh,
  minLength = 0.01,
  radialScale = 1.0
) {
  SCRATCH_LINK_DIR.subVectors(pB, pA);
  const rawLen = SCRATCH_LINK_DIR.length();
  const len = Math.max(rawLen, minLength);
  mesh.position.copy(pA).addScaledVector(SCRATCH_LINK_DIR, 0.5);
  mesh.scale.set(radialScale, len, radialScale);
  if (rawLen > 1e-6) {
    SCRATCH_LINK_DIR.multiplyScalar(1 / rawLen);
  } else {
    SCRATCH_LINK_DIR.set(0, 1, 0);
  }
  mesh.quaternion.setFromUnitVectors(UP_Y_AXIS, SCRATCH_LINK_DIR);
}

function createAxisTriad(size = 0.28): THREE.Group {
  const g = new THREE.Group();
  const radius = size * 0.032;
  const makeAxis = (color: number, dir: THREE.Vector3) => {
    const geom = new THREE.CylinderGeometry(radius, radius, size, 10);
    const mat = new THREE.MeshBasicMaterial({ color });
    const shaft = new THREE.Mesh(geom, mat);
    shaft.position.copy(dir).multiplyScalar(size * 0.5);
    shaft.quaternion.setFromUnitVectors(UP_Y_AXIS, dir);
    const tipGeom = new THREE.ConeGeometry(radius * 2.5, size * 0.22, 10);
    const tip = new THREE.Mesh(tipGeom, mat);
    tip.position.copy(dir).multiplyScalar(size);
    tip.quaternion.setFromUnitVectors(UP_Y_AXIS, dir);
    const axisGroup = new THREE.Group();
    axisGroup.add(shaft, tip);
    return axisGroup;
  };
  g.add(makeAxis(0xfb7185, new THREE.Vector3(1, 0, 0))); // X
  g.add(makeAxis(0x34d399, new THREE.Vector3(0, 1, 0))); // Y
  g.add(makeAxis(0x38bdf8, new THREE.Vector3(0, 0, 1))); // Z
  return g;
}

/**
 * Procedural Studio Light-Box Environment Map via PMREMGenerator.
 * Produces rich brushed-titanium & glass reflections with ZERO external HDR downloads.
 */
function createProceduralStudioEnv(renderer: THREE.WebGLRenderer): {
  pmrem: THREE.PMREMGenerator;
  renderTarget: THREE.WebGLRenderTarget;
} {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x070d1a);

  const shellGeo = new THREE.BoxGeometry(16, 10, 16);
  const shellMat = new THREE.MeshBasicMaterial({ color: 0x0b1528, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(shellGeo, shellMat));

  const topSoftboxGeo = new THREE.PlaneGeometry(8, 5);
  const topSoftboxMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
  const topSoftbox = new THREE.Mesh(topSoftboxGeo, topSoftboxMat);
  topSoftbox.position.set(0, 4.8, 0.5);
  topSoftbox.rotation.x = Math.PI / 2;
  envScene.add(topSoftbox);

  const leftRimGeo = new THREE.PlaneGeometry(7, 2.2);
  const leftRimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
  const leftRim = new THREE.Mesh(leftRimGeo, leftRimMat);
  leftRim.position.set(-7.5, 1.4, 0);
  leftRim.rotation.y = Math.PI / 2;
  envScene.add(leftRim);

  const rightRimGeo = new THREE.PlaneGeometry(7, 2.0);
  const rightRimMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7, side: THREE.DoubleSide });
  const rightRim = new THREE.Mesh(rightRimGeo, rightRimMat);
  rightRim.position.set(7.5, 0.8, 1.0);
  rightRim.rotation.y = -Math.PI / 2;
  envScene.add(rightRim);

  const frontFillGeo = new THREE.PlaneGeometry(5, 2.2);
  const frontFillMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, side: THREE.DoubleSide });
  const frontFill = new THREE.Mesh(frontFillGeo, frontFillMat);
  frontFill.position.set(0, 1.8, 7.6);
  frontFill.rotation.y = Math.PI;
  envScene.add(frontFill);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const renderTarget = pmrem.fromScene(envScene, 0.04);

  [shellGeo, topSoftboxGeo, leftRimGeo, rightRimGeo, frontFillGeo].forEach((g) => g.dispose());
  [shellMat, topSoftboxMat, leftRimMat, rightRimMat, frontFillMat].forEach((m) => m.dispose());

  return { pmrem, renderTarget };
}

/**
 * Procedural soft radial glow sprite for milling micro-sparks & cooling mist.
 */
function createParticleSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.32, 'rgba(224, 242, 254, 0.85)');
    grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    label: 'Overview',
    pos: [2.35, 1.05, 2.55],
    target: [-0.08, -0.05, -0.02]
  },
  oral: {
    label: 'Oral Cavity Close-Up',
    pos: [0.34, -0.06, 1.88],
    target: [-0.02, -0.18, -0.36]
  },
  lipslab: {
    label: 'Lip-Slab Gap Zoom',
    pos: [1.18, -0.34, 1.18],
    target: [0.06, -0.42, -0.12]
  },
  topdown: {
    label: 'Top-Down Arch',
    pos: [0.02, 2.58, 0.24],
    target: [0.0, -0.18, -0.42]
  }
};

type PhaseName =
  | 'HOME'
  | 'MANUAL JOG'
  | 'P1 · APPROACH'
  | 'P2 · ENTRY'
  | 'P3 · MILLING'
  | 'P4 · RETRACT'
  | 'FAIL-CLOSED HALT';

interface AutoTourBeat {
  id: string;
  presetId: string;
  shortTitle: string;
  camera: CameraPresetKey;
  jawOpeningMm: number;
  playTrajectory: boolean;
  initialPlayClock: number;
}

const AUTO_TOUR_BEATS: readonly AutoTourBeat[] = [
  {
    id: 'tour-fdi11',
    presetId: 'fdi_11',
    shortTitle: 'FDI 11 · Synthetic Study',
    camera: 'overview',
    jawOpeningMm: 40.0,
    playTrajectory: false,
    initialPlayClock: 0
  },
  {
    id: 'tour-fdi31',
    presetId: 'fdi_31',
    shortTitle: 'FDI 31 · 0.088 mm Home Graze',
    camera: 'lipslab',
    jawOpeningMm: 40.0,
    playTrajectory: true,
    initialPlayClock: 0.22
  },
  {
    id: 'tour-w744',
    presetId: 'w744_unlock',
    shortTitle: 'Sensitivity (> 40 mm Diag)',
    camera: 'oral',
    jawOpeningMm: 45.0,
    playTrajectory: true,
    initialPlayClock: 1.68
  },
  {
    id: 'tour-fdi34',
    presetId: 'fdi_34',
    shortTitle: 'FDI 34 · 10° Tilt Study',
    camera: 'overview',
    jawOpeningMm: 40.0,
    playTrajectory: false,
    initialPlayClock: 0
  }
];

const AUTO_TOUR_INTERVAL_MS = 6000;
const BURR_LENGTH_OPTIONS: readonly BurrLengthPresetMm[] = COMMERCIAL_BURR_PROFILES_MM;

function describeXrayDepth(mm: number): string {
  if (mm >= -44) return 'OptraGate Portal';
  if (mm >= -53) return 'Lip-Slab Pinch Zone';
  if (mm >= -72) return 'Anterior Roots / Incisors';
  return 'Posterior Premolar Roots';
}

export const RobotScene3D: React.FC<RobotScene3DProps> = ({
  activePresetId: controlledPresetId,
  onPresetChange,
  manualSelectSignal,
  externalOverride,
  compact = false,
  height = 580
}) => {
  const [internalPresetId, setInternalPresetId] = useState<string>(controlledPresetId ?? 'fdi_31');
  const activePresetId = controlledPresetId ?? internalPresetId;

  const activePreset: ScenarioPreset = useMemo(
    () => findScenarioPreset(activePresetId),
    [activePresetId]
  );

  const [jawOpeningMm, setJawOpeningMm] = useState<number>(activePreset.jawOpeningMm);
  const [hardwareProfile, setHardwareProfile] = useState<HardwareProfileId>('v31_frozen');
  const [burrLengthMm, setBurrLengthMm] = useState<BurrLengthPresetMm>(() =>
    normalizeBurrPresetMm(activePreset.burrLengthMm)
  );
  const [showTriads, setShowTriads] = useState<boolean>(true);
  const [showSafetyHalo, setShowSafetyHalo] = useState<boolean>(true);
  const [showFiducials, setShowFiducials] = useState<boolean>(true);
  const [showTrajectory, setShowTrajectory] = useState<boolean>(true);
  const [xrayEnabled, setXrayEnabled] = useState<boolean>(false);
  const [xraySliceMm, setXraySliceMm] = useState<number>(-48.0);
  const [autoTour, setAutoTour] = useState<boolean>(false);
  const [autoTourIndex, setAutoTourIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePhase, setActivePhase] = useState<PhaseName>('HOME');
  const [liveJoints, setLiveJoints] = useState<JointVector5>(activePreset.jointsSi);
  const [liveTcpMm, setLiveTcpMm] = useState<[number, number, number]>([0, 0, 0]);
  const [hoveredTooth, setHoveredTooth] = useState<string | null>(null);
  const [selectedFdiOverride, setSelectedFdiOverride] = useState<string | null>(activePreset.fdi);
  const [activeCameraView, setActiveCameraView] = useState<CameraPresetKey>('overview');
  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);
  const [sceneRebuildNonce, setSceneRebuildNonce] = useState<number>(0);

  // Inline Live Joint Override Drawer state
  const [jointDrawerOpen, setJointDrawerOpen] = useState<boolean>(false);
  const [manualOverride, setManualOverride] = useState<boolean>(false);
  const [manualJoints, setManualJoints] = useState<JointVector5>([...activePreset.jointsSi]);

  // Refs to coordinate Auto-Tour vs manual user interactions without race conditions
  const autoTourRef = useRef<boolean>(false);
  const tourDrivenPresetRef = useRef<string | null>(null);
  const pendingPlayClockRef = useRef<number | null>(null);
  const wasPlayingRef = useRef<boolean>(false);

  useEffect(() => {
    autoTourRef.current = autoTour;
    if (!autoTour) {
      tourDrivenPresetRef.current = null;
    }
  }, [autoTour]);

  // DB-06 fix: stopping an active Auto-Tour also stops tour-started trajectory playback cleanly
  const stopAutoTour = useCallback(() => {
    if (autoTourRef.current) {
      autoTourRef.current = false;
      tourDrivenPresetRef.current = null;
      setAutoTour(false);
      setIsPlaying(false);
    }
  }, []);

  const cameraTransitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
    targetLook: new THREE.Vector3(...CAMERA_PRESETS.overview.target)
  });

  const moveCameraView = useCallback((view: CameraPresetKey) => {
    const preset = CAMERA_PRESETS[view];
    setActiveCameraView(view);
    cameraTransitionRef.current.targetPos.set(...preset.pos);
    cameraTransitionRef.current.targetLook.set(...preset.target);
    cameraTransitionRef.current.active = true;
  }, []);

  // Sync preset changes into jaw opening, burr length, hardware profile & reset manual override
  useEffect(() => {
    const isTourDriven = autoTourRef.current && tourDrivenPresetRef.current === activePreset.id;
    if (isTourDriven) {
      setSelectedFdiOverride(activePreset.fdi);
      setHardwareProfile('v31_frozen');
      setBurrLengthMm(normalizeBurrPresetMm(activePreset.burrLengthMm));
      setManualOverride(false);
      setManualJoints([...activePreset.jointsSi]);
      return;
    }
    if (autoTourRef.current) {
      autoTourRef.current = false;
      tourDrivenPresetRef.current = null;
      setAutoTour(false);
    }
    setJawOpeningMm(externalOverride?.jawOpeningMm ?? activePreset.jawOpeningMm);
    setHardwareProfile(externalOverride?.hardwareProfile ?? 'v31_frozen');
    setBurrLengthMm(
      externalOverride?.burrLengthMm ?? normalizeBurrPresetMm(activePreset.burrLengthMm)
    );
    if (externalOverride?.camera) {
      moveCameraView(externalOverride.camera);
    }
    setSelectedFdiOverride(activePreset.fdi);
    setIsPlaying(false);
    setManualOverride(false);
    setManualJoints([...activePreset.jointsSi]);
    setActivePhase(activePreset.verdict === 'REFUSE' ? 'FAIL-CLOSED HALT' : 'HOME');
  }, [activePreset, externalOverride, moveCameraView]);

  // DB-05 fix: explicit manualSelectSignal (DefenseDeck "Prove It Live →", Beat Card, Comparator)
  // deterministically stops Auto-Tour and resets TMJ / burr / hardware state even if activePresetId already matched!
  const lastManualSignalRef = useRef<number | undefined>(manualSelectSignal);
  useEffect(() => {
    if (manualSelectSignal !== undefined && manualSelectSignal !== lastManualSignalRef.current) {
      lastManualSignalRef.current = manualSelectSignal;
      stopAutoTour();
      setIsPlaying(false);
      setManualOverride(false);
      setManualJoints([...activePreset.jointsSi]);
      setSelectedFdiOverride(activePreset.fdi);
      setJawOpeningMm(externalOverride?.jawOpeningMm ?? activePreset.jawOpeningMm);
      setHardwareProfile(externalOverride?.hardwareProfile ?? 'v31_frozen');
      setBurrLengthMm(
        externalOverride?.burrLengthMm ?? normalizeBurrPresetMm(activePreset.burrLengthMm)
      );
      if (externalOverride?.camera) {
        moveCameraView(externalOverride.camera);
      }
    }
  }, [manualSelectSignal, activePreset, externalOverride, moveCameraView, stopAutoTour]);

  const selectPreset = useCallback(
    (id: string) => {
      setInternalPresetId(id);
      onPresetChange?.(id);
    },
    [onPresetChange]
  );

  const selectPresetManual = useCallback(
    (id: string) => {
      stopAutoTour();
      setIsPlaying(false);
      setManualOverride(false);
      const next = findScenarioPreset(id);
      setJawOpeningMm(next.jawOpeningMm);
      setHardwareProfile('v31_frozen');
      setBurrLengthMm(normalizeBurrPresetMm(next.burrLengthMm));
      setSelectedFdiOverride(next.fdi);
      setManualJoints([...next.jointsSi]);
      selectPreset(id);
    },
    [selectPreset, stopAutoTour]
  );

  // Stable callback refs so Three.js WebGL mount effect NEVER tears down on prop identity changes (DB-06)
  const selectPresetRef = useRef(selectPreset);
  const stopAutoTourRef = useRef(stopAutoTour);
  useEffect(() => {
    selectPresetRef.current = selectPreset;
    stopAutoTourRef.current = stopAutoTour;
  }, [selectPreset, stopAutoTour]);

  // Live URDF FK for current manual joints (for real-time clearance & TCP telemetry)
  const manualFkResult = useMemo(
    () => (manualOverride ? computeV31ForwardKinematics(manualJoints) : null),
    [manualOverride, manualJoints]
  );

  const activeHwMeta = useMemo(
    () => HARDWARE_PROFILES.find((p) => p.id === hardwareProfile) ?? HARDWARE_PROFILES[0],
    [hardwareProfile]
  );

  // Compute live dynamic clearance & verdict across TMJ jaw opening, Hardware Co-Design profile, 5 Tool Profiles & J1..J5 jog
  const liveSafetyState = useMemo(() => {
    const isNonClinicalSensitivity = jawOpeningMm > HARD_CLINICAL_OPENING_CAP_MM;
    const hwLabel =
      hardwareProfile === 'v32_frustum'
        ? 'aerotor_stem'
        : hardwareProfile === 'v31_minus3mm'
          ? 'pneumatic_spindle (-3mm)'
          : 'pneumatic_spindle-Copy';

    if (jawOpeningMm > 48.0) {
      return {
        verdict: 'REFUSE' as const,
        clearanceMm: 0.0,
        baselineV31ClearanceMm: 0.0,
        badge: `NON-CLINICAL HYPER-EXTENSION · ${jawOpeningMm.toFixed(1)} mm > 40.0 mm CAP`,
        blockingPair: 'TMJ_hard_clinical_opening_cap (40.0 mm max)',
        isCollision: true
      };
    }

    if (jawOpeningMm < 20.0 && !manualOverride) {
      if (activePreset.fdi !== null) {
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: 0.0,
          baselineV31ClearanceMm: 0.0,
          badge: `INSUFFICIENT APERTURE · ${jawOpeningMm.toFixed(1)} mm < 20.0 mm`,
          blockingPair: `${hwLabel} ↔ opposing_dental_arch`,
          isCollision: true
        };
      }
      const standbyClr = Math.max(0.5, activePreset.minClearanceMm * (jawOpeningMm / 40.0 + 0.25));
      return {
        verdict: 'STANDBY' as const,
        clearanceMm: standbyClr,
        baselineV31ClearanceMm: standbyClr,
        badge: `SAFE STANDBY · PORTAL CLOSED (${jawOpeningMm.toFixed(1)} mm)`,
        blockingPair: null,
        isCollision: false
      };
    }

    // Manual J1..J5 jog mode: true 3D segment-to-lip_slab distance using active morphed housing radius & burr length
    if (manualOverride && manualFkResult) {
      const burrAxis = urdfDirToStudioDir(manualFkResult.burrAxisUnit);
      const tcpStudio = urdfMmToStudioVec(manualFkResult.tcpMm);
      const burrExtraStudio = (burrLengthMm - 7.0) * 0.01;
      const burrStudio = tcpStudio.clone().addScaledVector(burrAxis, -(burrLengthMm * 0.01));
      const spStudio = urdfMmToStudioVec(manualFkResult.spindleOriginMm).addScaledVector(
        burrAxis,
        -burrExtraStudio
      );

      const enteredOralCavity =
        manualFkResult.burrOriginMm[0] < -42.0 || manualFkResult.tcpMm[0] < -45.0;
      if (enteredOralCavity && jawOpeningMm < 20.0) {
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: 0.0,
          baselineV31ClearanceMm: 0.0,
          badge: `LIVE JOG REFUSAL · MOUTH APERTURE ${jawOpeningMm.toFixed(1)} mm`,
          blockingPair: `${hwLabel} ↔ opposing_dental_arch`,
          isCollision: true
        };
      }

      const portalCenterWorld = urdfMmToStudioVec([-42, 0, 117]);
      const deltaDropStudio = -((jawOpeningMm - 40.0) / 100.0) * 0.72;
      const lipSlabCenter = new THREE.Vector3(
        portalCenterWorld.x,
        portalCenterWorld.y - 0.35 + deltaDropStudio,
        portalCenterWorld.z + 0.03
      );
      const lipSlabHalf = new THREE.Vector3(0.42, 0.025, 0.04);

      const rawSegDist = segmentToAabbDistance(spStudio, burrStudio, lipSlabCenter, lipSlabHalf);
      const v31SegDistMm = Math.max(0.0, (rawSegDist - 0.068) * 100.0);
      const morphedSegDistMm = (rawSegDist - activeHwMeta.spindleRadiusStudio) * 100.0;
      const tcpDistMm =
        (segmentToAabbDistance(burrStudio, tcpStudio, lipSlabCenter, lipSlabHalf) - 0.01) * 100.0;
      const estimatedClearance = Math.max(0.0, Math.min(morphedSegDistMm, tcpDistMm, 14.5));

      if (estimatedClearance < 1.0) {
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: estimatedClearance,
          baselineV31ClearanceMm: Math.min(v31SegDistMm, tcpDistMm, 14.5),
          badge: `LIVE JOG REFUSAL · ${estimatedClearance.toFixed(3)} mm < 1.000 mm`,
          blockingPair: `${hwLabel} ↔ dentobot_mouth_barrier_lip_slab`,
          isCollision: true
        };
      }
      return {
        verdict: 'PASS' as const,
        clearanceMm: estimatedClearance,
        baselineV31ClearanceMm: Math.min(v31SegDistMm, tcpDistMm, 14.5),
        badge: `LIVE JOG CLEAR · ${estimatedClearance.toFixed(3)} mm ≥ 1.000 mm`,
        blockingPair: null,
        isCollision: false
      };
    }

    // Hardware Co-Design radial & contra-angle clearance delta at lip_slab
    const hwGainMm =
      hardwareProfile === 'v31_minus3mm'
        ? 3.0
        : hardwareProfile === 'v32_frustum'
          ? 2.062
          : 0.0;

    const fdi = activePreset.fdi;

    // 1. Home / Draft Zero standby pose
    if (!fdi || activePreset.id === 'draft_zero') {
      const baseClr = 4.82 + (jawOpeningMm - 40.0) * 0.05;
      const clr = Math.max(1.2, baseClr + hwGainMm + (burrLengthMm - 7) * 0.13);
      return {
        verdict: 'STANDBY' as const,
        clearanceMm: clr,
        baselineV31ClearanceMm: baseClr,
        badge:
          hardwareProfile === 'v31_frozen'
            ? activePreset.badgeText
            : `SAFE STANDBY · ${activeHwMeta.shortLabel.toUpperCase()}`,
        blockingPair: null,
        isCollision: false
      };
    }

    // 2. FDI 11 — Upper Right Central Incisor (Synthetic Geometry Study across 7/10/12/15/18 mm commercial tool profiles)
    if (fdi === '11') {
      const lipBase = 1.673 + Math.min(0, jawOpeningMm - 40.0) * 0.075 + Math.max(0, jawOpeningMm - 40.0) * 0.03;
      const lipClr = Math.max(0.0, lipBase + hwGainMm * 0.55);
      const colletBonus = hardwareProfile === 'v32_frustum' ? 0.22 : hardwareProfile === 'v31_minus3mm' ? 0.15 : 0.0;
      const colletClr =
        burrLengthMm <= 7
          ? 0.42 + colletBonus
          : burrLengthMm <= 10
            ? 1.18 + colletBonus
            : 2.25 + colletBonus;
      const effClr = Math.max(0.0, Math.min(lipClr, colletClr));

      if (effClr < 1.0) {
        const isColletHit = colletClr < lipClr;
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: effClr,
          baselineV31ClearanceMm: Math.min(lipBase, burrLengthMm >= 12 ? 2.25 : 0.42),
          badge: isColletHit
            ? `COLLET REFUSAL (${burrLengthMm} mm TOOL) · ${effClr.toFixed(3)} mm < 1.000 mm`
            : `APERTURE TIGHT REFUSAL · ${effClr.toFixed(3)} mm < 1.000 mm`,
          blockingPair: isColletHit
            ? `${hwLabel} (collet) ↔ crown_fdi_11 (synthetic geometry)`
            : `${hwLabel} ↔ dentobot_mouth_barrier_lip_slab`,
          isCollision: true
        };
      }
      return {
        verdict: 'PASS' as const,
        clearanceMm: effClr,
        baselineV31ClearanceMm: Math.min(lipBase, 1.673),
        badge: isNonClinicalSensitivity
          ? `NON-CLINICAL SENSITIVITY (> 40 mm) · ${effClr.toFixed(3)} mm (${burrLengthMm} mm TOOL)`
          : `SYNTHETIC STUDY PASS · ${effClr.toFixed(3)} mm (${burrLengthMm} mm TOOL)`,
        blockingPair: null,
        isCollision: false
      };
    }

    // 3. FDI 14 — Upper Right First Premolar (Synthetic Geometry Benchmark)
    if (fdi === '14') {
      const slope14 = 0.0264;
      const v31Base = Math.max(0.0, 0.78 + (jawOpeningMm - 40.0) * slope14);
      const burrDelta = (burrLengthMm - 10) * 0.11;
      const effClr = Math.max(0.0, v31Base + hwGainMm + burrDelta);

      if (effClr < 1.0) {
        const deficit = 1.0 - effClr;
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: effClr,
          baselineV31ClearanceMm: v31Base,
          badge: `SYNTHETIC REFUSAL · ${effClr.toFixed(3)} mm (${deficit.toFixed(3)} mm DEFICIT)`,
          blockingPair: `${hwLabel} ↔ dentobot_mouth_barrier_lip_slab`,
          isCollision: true
        };
      }
      return {
        verdict: 'PASS' as const,
        clearanceMm: effClr,
        baselineV31ClearanceMm: v31Base,
        badge: isNonClinicalSensitivity
          ? `NON-CLINICAL SENSITIVITY (> 40 mm) · ${effClr.toFixed(3)} mm`
          : `SYNTHETIC CLEAR · ${effClr.toFixed(3)} mm (${burrLengthMm} mm TOOL)`,
        blockingPair: null,
        isCollision: false
      };
    }

    // 4. FDI 31 — Historical 0.088 mm Home-pose lip_slab graze (0.912 mm clearance @ 40 mm; PE/EN/TG +7.93..+9.89 mm)
    if (fdi === '31') {
      const slope31 = (1.812 - 0.912) / 5.0;
      const v31LipBase = Math.max(0.0, 0.912 + (jawOpeningMm - 40.0) * slope31);
      const burrDelta = (burrLengthMm - 7) * 0.1;
      const lipClr = Math.max(0.0, v31LipBase + hwGainMm + burrDelta);

      if (lipClr < 1.0) {
        const grazeMm = Math.max(0.0, 1.0 - lipClr);
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: lipClr,
          baselineV31ClearanceMm: v31LipBase,
          badge: `FAIL-CLOSED REFUSAL · ${grazeMm.toFixed(3)} mm HOME GRAZE`,
          blockingPair: `${hwLabel} ↔ dentobot_mouth_barrier_lip_slab (Home @ 16.2 mm)`,
          isCollision: true
        };
      }

      if (activePreset.id === 'fdi_31_w744' && hardwareProfile === 'v31_frozen' && burrLengthMm < 10) {
        return {
          verdict: 'REFUSE' as const,
          clearanceMm: lipClr,
          baselineV31ClearanceMm: v31LipBase,
          badge: `NON-CLINICAL DIAG (> 40 mm) · 7 mm COLLET CONTACT`,
          blockingPair: 'pneumatic_spindle-Copy (collet) ↔ crown_fdi_31 (synthetic)',
          isCollision: true
        };
      }

      return {
        verdict: isNonClinicalSensitivity ? ('UNLOCK' as const) : ('PASS' as const),
        clearanceMm: lipClr,
        baselineV31ClearanceMm: v31LipBase,
        badge: isNonClinicalSensitivity
          ? `NON-CLINICAL SENSITIVITY (> 40 mm CAP) · ${lipClr.toFixed(3)} mm`
          : `SYNTHETIC CLEAR · ${lipClr.toFixed(3)} mm @ 40.0 mm (${burrLengthMm} mm TOOL)`,
        blockingPair: null,
        isCollision: false
      };
    }

    // 5. Mandibular synthetic benchmarks (distinct per-tooth 40.0 mm baselines — zero 0.088 mm cloning!)
    const base40Mm = fdi === '34' ? 0.359 : fdi === '44' ? 0.58 : 0.62;
    const target45Mm = fdi === '34' ? 1.156 : fdi === '44' ? 1.565 : 1.791;
    const slopeLower = (target45Mm - base40Mm) / 5.0;
    const v31Base = Math.max(0.0, base40Mm + (jawOpeningMm - 40.0) * slopeLower);
    const burrDelta = (burrLengthMm - 7) * 0.1;
    const effClr = Math.max(0.0, v31Base + hwGainMm + burrDelta);

    if (effClr < 1.0) {
      return {
        verdict: 'REFUSE' as const,
        clearanceMm: effClr,
        baselineV31ClearanceMm: v31Base,
        badge: `SYNTHETIC REFUSAL · ${effClr.toFixed(3)} mm < 1.000 mm`,
        blockingPair: `${hwLabel} ↔ dentobot_mouth_barrier_lip_slab`,
        isCollision: true
      };
    }

    if (!isNonClinicalSensitivity) {
      return {
        verdict: 'PASS' as const,
        clearanceMm: effClr,
        baselineV31ClearanceMm: v31Base,
        badge: `SYNTHETIC CLEAR · ${effClr.toFixed(3)} mm @ ${jawOpeningMm.toFixed(1)} mm (${burrLengthMm} mm TOOL)`,
        blockingPair: null,
        isCollision: false
      };
    }

    return {
      verdict: 'UNLOCK' as const,
      clearanceMm: effClr,
      baselineV31ClearanceMm: v31Base,
      badge: `NON-CLINICAL SENSITIVITY (> 40 mm CAP) · ${effClr.toFixed(3)} mm`,
      blockingPair: null,
      isCollision: false
    };
  }, [
    activePreset,
    jawOpeningMm,
    hardwareProfile,
    burrLengthMm,
    manualOverride,
    manualFkResult,
    activeHwMeta
  ]);

  // Keep non-playing telemetry phase synchronized with live TMJ & manual jog state
  useEffect(() => {
    if (!isPlaying) {
      if (liveSafetyState.isCollision) {
        setActivePhase('FAIL-CLOSED HALT');
      } else if (manualOverride) {
        setActivePhase('MANUAL JOG');
      } else {
        setActivePhase('HOME');
      }
    }
  }, [isPlaying, liveSafetyState.isCollision, manualOverride]);

  // Refs for Three.js imperative animation loop
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    targetJoints: activePreset.jointsSi as JointVector5,
    currentJoints: [...activePreset.jointsSi] as JointVector5,
    jawOpeningMm,
    hardwareProfile,
    burrLengthMm,
    showTriads,
    showSafetyHalo,
    showFiducials,
    showTrajectory,
    xrayEnabled,
    xraySliceMm,
    isPlaying,
    playClock: 0,
    isCollision: liveSafetyState.isCollision,
    selectedFdi: selectedFdiOverride,
    manualOverride: false
  });

  useEffect(() => {
    stateRef.current.targetJoints = manualOverride ? manualJoints : activePreset.jointsSi;
    stateRef.current.jawOpeningMm = jawOpeningMm;
    stateRef.current.hardwareProfile = hardwareProfile;
    stateRef.current.burrLengthMm = burrLengthMm;
    stateRef.current.showTriads = showTriads;
    stateRef.current.showSafetyHalo = showSafetyHalo;
    stateRef.current.showFiducials = showFiducials;
    stateRef.current.showTrajectory = showTrajectory;
    stateRef.current.xrayEnabled = xrayEnabled;
    stateRef.current.xraySliceMm = xraySliceMm;
    stateRef.current.isPlaying = isPlaying;
    stateRef.current.isCollision = liveSafetyState.isCollision;
    stateRef.current.selectedFdi = selectedFdiOverride;
    stateRef.current.manualOverride = manualOverride;
    if (pendingPlayClockRef.current !== null) {
      stateRef.current.playClock = pendingPlayClockRef.current;
      pendingPlayClockRef.current = null;
    } else if (isPlaying && !wasPlayingRef.current) {
      stateRef.current.playClock = 0;
    }
    wasPlayingRef.current = isPlaying;
  }, [
    activePreset,
    manualOverride,
    manualJoints,
    jawOpeningMm,
    hardwareProfile,
    burrLengthMm,
    showTriads,
    showSafetyHalo,
    showFiducials,
    showTrajectory,
    xrayEnabled,
    xraySliceMm,
    isPlaying,
    liveSafetyState.isCollision,
    selectedFdiOverride
  ]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Hands-Free Booth / Lab Auto-Tour Cycle (every 6s across 4 signature clinical beats)
  useEffect(() => {
    if (!autoTour) return;
    const beat = AUTO_TOUR_BEATS[autoTourIndex % AUTO_TOUR_BEATS.length];
    tourDrivenPresetRef.current = beat.presetId;
    pendingPlayClockRef.current = beat.initialPlayClock;

    selectPresetRef.current(beat.presetId);
    setJawOpeningMm(beat.jawOpeningMm);
    setHardwareProfile('v31_frozen');
    setBurrLengthMm(normalizeBurrPresetMm(findScenarioPreset(beat.presetId).burrLengthMm));
    setManualOverride(false);
    setJointDrawerOpen(false);
    setIsPlaying(beat.playTrajectory);
    moveCameraView(beat.camera);

    const timer = window.setTimeout(() => {
      if (autoTourRef.current) {
        setAutoTourIndex((prev) => (prev + 1) % AUTO_TOUR_BEATS.length);
      }
    }, AUTO_TOUR_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [autoTour, autoTourIndex, moveCameraView]);

  const toggleAutoTour = useCallback(() => {
    if (autoTourRef.current) {
      stopAutoTour();
    } else {
      setManualOverride(false);
      setJointDrawerOpen(false);
      autoTourRef.current = true;
      setAutoTourIndex(0);
      setAutoTour(true);
    }
  }, [stopAutoTour]);

  const handleManualJointChange = (jointIdx: number, nextSi: number) => {
    stopAutoTour();
    setIsPlaying(false);
    setManualOverride(true);
    setManualJoints((prev) => {
      const next = [...prev] as JointVector5;
      next[jointIdx] = nextSi;
      return next;
    });
  };

  const resetManualJoints = () => {
    setManualOverride(false);
    setManualJoints([...activePreset.jointsSi]);
  };

  // Build & run Three.js scene — stabilized mount dependency [sceneRebuildNonce] (DB-06)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 900;
    const h = container.clientHeight || 580;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a14, 0.082);

    const camera = new THREE.PerspectiveCamera(40, width / h, 0.05, 60);
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    setWebglContextLost(false);

    // Longitudinal Surgical X-Ray Clipping Plane (clips anterior tissue with P.z > worldSliceZ)
    const xrayClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 100);
    const xrayClipPlanes = [xrayClipPlane];
    const clippedMaterials: THREE.Material[] = [];
    const registerClippedMat = <T extends THREE.Material>(m: T): T => {
      m.clippingPlanes = xrayClipPlanes;
      clippedMaterials.push(m);
      return m;
    };

    // Procedural Studio PBR Environment Map
    const { pmrem, renderTarget: envRenderTarget } = createProceduralStudioEnv(renderer);
    scene.environment = envRenderTarget.texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.85;
    controls.maxDistance = 6.5;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.update();
    controlsRef.current = controls;

    const cancelCameraTransition = () => {
      cameraTransitionRef.current.active = false;
      stopAutoTourRef.current();
    };
    controls.addEventListener('start', cancelCameraTransition);

    // Studio Lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.45);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.05);
    keyLight.position.set(3.6, 5.4, 4.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -2.6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x38bdf8, 1.55);
    cyanRim.position.set(-4.2, 2.8, -2.6);
    scene.add(cyanRim);

    const emeraldRim = new THREE.DirectionalLight(0x34d399, 0.85);
    emeraldRim.position.set(2.8, 1.2, -3.8);
    scene.add(emeraldRim);

    const warmUnder = new THREE.PointLight(0x38bdf8, 0.55, 8);
    warmUnder.position.set(0.4, -1.6, 1.8);
    scene.add(warmUnder);

    // Subtle Studio Floor Grid + Soft Shadow Receiver Plane
    const grid = new THREE.GridHelper(6.5, 26, 0x1e3a5f, 0x0f1a2e);
    grid.position.y = -1.22;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.34;
    scene.add(grid);

    const shadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.ShadowMaterial({ opacity: 0.36 })
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = -1.225;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    // PBR Materials
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.84,
      roughness: 0.21,
      envMapIntensity: 1.35
    });
    const darkServoMat = new THREE.MeshStandardMaterial({
      color: 0x162033,
      metalness: 0.52,
      roughness: 0.36,
      envMapIntensity: 1.05
    });
    const steelRailMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.55
    });
    const cyanRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.72,
      metalness: 0.35,
      roughness: 0.18
    });
    const spindleMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.16,
      metalness: 0.86,
      roughness: 0.18,
      envMapIntensity: 1.45
    });
    const frustumMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x0284c7,
      emissiveIntensity: 0.24,
      metalness: 0.9,
      roughness: 0.14,
      envMapIntensity: 1.55
    });
    const ghostWireMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const burrMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.58,
      metalness: 0.94,
      roughness: 0.1,
      envMapIntensity: 1.65
    });

    // ---------- 1. FOREHEAD MOUNT BASE PLATFORM ----------
    const baseGroup = new THREE.Group();
    const baseOriginStudio = urdfMmToStudioVec([0, 0, 0]);
    const foreheadBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.042, 16, 48, Math.PI * 0.68),
      new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        metalness: 0.4,
        roughness: 0.28,
        clearcoat: 0.5,
        transparent: true,
        opacity: 0.72
      })
    );
    foreheadBand.position.copy(baseOriginStudio).add(new THREE.Vector3(0, 0.12, -0.58));
    foreheadBand.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.16);
    foreheadBand.castShadow = true;
    baseGroup.add(foreheadBand);

    const mountBracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.18), darkServoMat);
    mountBracket.position.copy(baseOriginStudio).add(new THREE.Vector3(0, 0.04, 0.02));
    mountBracket.castShadow = true;
    mountBracket.receiveShadow = true;
    baseGroup.add(mountBracket);

    const mountGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.028, 0.19), cyanRingMat);
    mountGlowStrip.position.copy(baseOriginStudio).add(new THREE.Vector3(0, 0.11, 0.02));
    baseGroup.add(mountGlowStrip);
    scene.add(baseGroup);

    // ---------- 2. ARTICULATED 5-DOF R-P-P-R-R ROBOT ARM ----------
    const robotGroup = new THREE.Group();
    scene.add(robotGroup);

    const makeServoBox = (scale = 1) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.18 * scale, 0.22 * scale, 0.16 * scale),
        darkServoMat
      );
      body.castShadow = true;
      body.receiveShadow = true;
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068 * scale, 0.068 * scale, 0.045 * scale, 20),
        titaniumMat
      );
      collar.position.y = 0.11 * scale;
      collar.castShadow = true;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.072 * scale, 0.011 * scale, 10, 24),
        cyanRingMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.115 * scale;
      g.add(body, collar, ring);
      return g;
    };

    const j1Servo = makeServoBox(1.1);
    const j2Carriage = makeServoBox(0.95);
    const j3Carriage = makeServoBox(0.92);
    const j4WristServo = makeServoBox(0.8);
    const j5PitchServo = makeServoBox(0.75);
    robotGroup.add(j1Servo, j2Carriage, j3Carriage, j4WristServo, j5PitchServo);

    const unitCyl = new THREE.CylinderGeometry(0.036, 0.036, 1, 16);
    const thinRailCyl = new THREE.CylinderGeometry(0.022, 0.022, 1, 14);
    const thickBoomCyl = new THREE.CylinderGeometry(0.042, 0.034, 1, 16);

    const linkBaseToMotor = new THREE.Mesh(unitCyl, titaniumMat);
    const linkJ1ToJ2Rail = new THREE.Mesh(thinRailCyl, steelRailMat);
    const linkJ1ToJ2RailB = new THREE.Mesh(thinRailCyl, titaniumMat);
    const linkJ2ToJ3Rail = new THREE.Mesh(thickBoomCyl, steelRailMat);
    const linkJ3ToWrist = new THREE.Mesh(thickBoomCyl, titaniumMat);
    const linkWristToJ4 = new THREE.Mesh(unitCyl, titaniumMat);
    const linkJ4ToJ5 = new THREE.Mesh(unitCyl, titaniumMat);
    const linkJ5ToSpindle = new THREE.Mesh(thinRailCyl, titaniumMat);

    const allLinks = [
      linkBaseToMotor,
      linkJ1ToJ2Rail,
      linkJ1ToJ2RailB,
      linkJ2ToJ3Rail,
      linkJ3ToWrist,
      linkWristToJ4,
      linkJ4ToJ5,
      linkJ5ToSpindle
    ];
    allLinks.forEach((lnk) => {
      lnk.castShadow = true;
      lnk.receiveShadow = true;
    });
    robotGroup.add(...allLinks);

    // End-Effector Hardware Co-Design Meshes:
    // (a) v3.1 Monolithic Spindle (pneumatic_spindle-Copy: 11.2->13.6 mm Ø, radially slimmed 0.5588x for Housing -3 mm)
    const spindleCylGeo = new THREE.CylinderGeometry(0.056, 0.068, 1, 22);
    const spindleMesh = new THREE.Mesh(spindleCylGeo, spindleMat);
    spindleMesh.castShadow = true;
    spindleMesh.receiveShadow = true;

    // (b) Ghosted v3.1 silhouette wireframe shown during Housing -3 mm & v3.2 Frustum morphing
    const v31GhostSpindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.068, 1, 14, 2, true),
      ghostWireMat
    );
    v31GhostSpindle.visible = false;

    // (c) v3.2 Contra-Angle Tapered Frustum (aerotor_stem 6.2->4.5 mm Ø + 12.5 x 13.65 mm spindle_head + 6.0 mm nose)
    const v32FrustumGroup = new THREE.Group();
    v32FrustumGroup.visible = false;
    const v32AerotorStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0225, 0.031, 1, 20),
      frustumMat
    );
    v32AerotorStem.castShadow = true;
    const v32TurbineHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.0625, 1, 22),
      frustumMat
    );
    v32TurbineHead.castShadow = true;
    const v32NoseCollet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.032, 1, 16),
      titaniumMat
    );
    v32FrustumGroup.add(v32AerotorStem, v32TurbineHead, v32NoseCollet);

    // (d) Modular Surgical Burr (live 7.0 / 9.0 / 11.0 mm protruding length)
    const burrMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 1, 14), burrMat);
    burrMesh.castShadow = true;
    const tcpTipSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );

    // Laser Drilling Axis Vector (+Z of dentobot_drill_tcp)
    const drillAxisGeo = new THREE.BufferGeometry();
    const drillAxisPos = new THREE.BufferAttribute(new Float32Array(2 * 3), 3);
    drillAxisGeo.setAttribute('position', drillAxisPos);
    const drillAxisMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9
    });
    const drillAxisLine = new THREE.Line(drillAxisGeo, drillAxisMat);
    drillAxisLine.frustumCulled = false;

    // Volumetric Laser Alignment Cone
    const LASER_CONE_LEN = 0.42;
    const laserOuterMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const laserOuterCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.072, LASER_CONE_LEN, 24, 1, true),
      laserOuterMat
    );
    const laserInnerMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const laserInnerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.019, LASER_CONE_LEN * 0.92, 16, 1, true),
      laserInnerMat
    );

    robotGroup.add(
      spindleMesh,
      v31GhostSpindle,
      v32FrustumGroup,
      burrMesh,
      tcpTipSphere,
      drillAxisLine,
      laserOuterCone,
      laserInnerCone
    );

    // ---------- 2B. PRE-ALLOCATED MICRO-SPARK / COOLING-MIST PARTICLE EMITTER (P3 MILLING) ----------
    const PARTICLE_COUNT = 64;
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleColors = new Float32Array(PARTICLE_COUNT * 3);
    const particleGeo = new THREE.BufferGeometry();
    const particlePosAttr = new THREE.BufferAttribute(particlePositions, 3);
    const particleColAttr = new THREE.BufferAttribute(particleColors, 3);
    particleGeo.setAttribute('position', particlePosAttr);
    particleGeo.setAttribute('color', particleColAttr);

    const particleSpriteTex = createParticleSpriteTexture();
    const particleMat = new THREE.PointsMaterial({
      size: 0.068,
      map: particleSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    const millingParticles = new THREE.Points(particleGeo, particleMat);
    millingParticles.visible = false;
    millingParticles.frustumCulled = false;
    scene.add(millingParticles);

    const particlePool = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: (i / PARTICLE_COUNT) * 0.6,
      maxLife: 0.35 + (i % 7) * 0.055,
      isSpark: i % 3 === 0
    }));

    // ---------- 3. SWEPT-SEGMENT SAFETY ENVELOPE (1.000 mm FLOOR HALO) ----------
    const safetyHaloGroup = new THREE.Group();
    const haloMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.16,
      roughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const spindleHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.105, 1, 24, 1, true),
      haloMat
    );
    const burrHalo = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), haloMat);
    safetyHaloGroup.add(spindleHalo, burrHalo);
    scene.add(safetyHaloGroup);

    // ---------- 4. TRANSLUCENT UPPER & LOWER DENTAL ARCHES + JAW-ANGLE-CALIBRATED SEAT ----------
    const OCCLUSAL_Z_MM = 100.0;
    const UPPER_INCISOR_TIP_MM: [number, number, number] = [-62.0, 0.0, OCCLUSAL_Z_MM];
    const LOWER_INCISOR_CLOSED_TIP_MM: [number, number, number] = [-63.5, 0.0, OCCLUSAL_Z_MM];
    const TMJ_PIVOT_MM: [number, number, number] = [-150.0, 0.0, 68.0];
    const TMJ_INCISOR_RADIUS_MM = Math.hypot(
      LOWER_INCISOR_CLOSED_TIP_MM[0] - TMJ_PIVOT_MM[0],
      LOWER_INCISOR_CLOSED_TIP_MM[2] - TMJ_PIVOT_MM[2]
    );
    const computeJawAngleRad = (openingMm: number) => {
      const clamped = Math.max(0, Math.min(60, openingMm));
      return 2 * Math.asin(Math.min(0.99, clamped / (2 * TMJ_INCISOR_RADIUS_MM)));
    };
    const NOMINAL_JAW_ANGLE_40MM = computeJawAngleRad(40.0);

    const patientJawSeatGroup = new THREE.Group();
    scene.add(patientJawSeatGroup);

    const upperArchGroup = new THREE.Group();
    const tmjPivotPos = urdfMmToStudioVec(TMJ_PIVOT_MM);

    const lowerArchPivot = new THREE.Group();
    lowerArchPivot.position.copy(tmjPivotPos);
    const lowerArchInner = new THREE.Group();
    lowerArchInner.position.copy(tmjPivotPos).negate();
    lowerArchPivot.add(lowerArchInner);

    patientJawSeatGroup.add(upperArchGroup, lowerArchPivot);

    const upperIncisorTipLocal = urdfMmToStudioVec(UPPER_INCISOR_TIP_MM);
    const lowerIncisorTipAnchor = new THREE.Object3D();
    lowerIncisorTipAnchor.position.copy(urdfMmToStudioVec(LOWER_INCISOR_CLOSED_TIP_MM));
    lowerArchInner.add(lowerIncisorTipAnchor);

    lowerArchPivot.rotation.x = NOMINAL_JAW_ANGLE_40MM;
    lowerArchPivot.updateMatrixWorld(true);
    const lowerTipAt40Local = new THREE.Vector3();
    lowerIncisorTipAnchor.getWorldPosition(lowerTipAt40Local);

    const caliperGeo = new THREE.BufferGeometry();
    const caliperPos = new THREE.BufferAttribute(new Float32Array(2 * 3), 3);
    caliperGeo.setAttribute('position', caliperPos);
    const caliperMat = registerClippedMat(
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    const caliperLine = new THREE.Line(caliperGeo, caliperMat);
    caliperLine.frustumCulled = false;
    patientJawSeatGroup.add(caliperLine);

    const upperGumMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.22,
        roughness: 0.3,
        metalness: 0.05,
        clearcoat: 0.35,
        transparent: true,
        opacity: 0.27,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    const lowerGumMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        emissive: 0x064e3b,
        emissiveIntensity: 0.24,
        roughness: 0.3,
        metalness: 0.05,
        clearcoat: 0.35,
        transparent: true,
        opacity: 0.27,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    // DB-04 fix: depthWrite: false prevents DoubleSide crown faces from occluding internal root cones / burr when X-Ray sliced
    const crownMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        emissive: 0x1e293b,
        emissiveIntensity: 0.14,
        roughness: 0.2,
        metalness: 0.1,
        clearcoat: 0.65,
        envMapIntensity: 1.2,
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    const rootMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x0284c7,
        emissiveIntensity: 0.28,
        roughness: 0.25,
        metalness: 0.05,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const sharedRootGeo = new THREE.ConeGeometry(0.02, 0.095, 10);

    const upperCrownPositions: THREE.Vector3[] = [];
    const lowerCrownClosedPositions: THREE.Vector3[] = [];

    const buildArchGeometry = (isUpper: boolean, targetParent: THREE.Group) => {
      const archCurvePoints: THREE.Vector3[] = [];
      const toothCount = 12;
      for (let i = 0; i < toothCount; i++) {
        const theta = -Math.PI * 0.44 + (i / (toothCount - 1)) * (Math.PI * 0.88);
        const isIncisor = i >= 4 && i <= 7;
        const crownRadius = isIncisor ? 0.036 : 0.044;
        const crownBodyLen = isIncisor ? 0.055 : 0.045;
        const crownHalfMm = (crownRadius + crownBodyLen * 0.5) * 100;

        const xMm = (isUpper ? -96.0 : -97.5) + Math.cos(theta) * 34.0;
        const yMm = Math.sin(theta) * (isUpper ? 52.0 : 49.0);
        const curveOfSpeeMm = Math.abs(Math.sin(theta)) * 2.5;
        const zMm = isUpper
          ? OCCLUSAL_Z_MM - crownHalfMm - curveOfSpeeMm
          : OCCLUSAL_Z_MM + crownHalfMm - curveOfSpeeMm;
        const pos = urdfMmToStudioVec([xMm, yMm, zMm]);
        archCurvePoints.push(pos);
        if (isUpper) upperCrownPositions.push(pos.clone());
        else lowerCrownClosedPositions.push(pos.clone());

        const crown = new THREE.Mesh(
          new THREE.CapsuleGeometry(crownRadius, crownBodyLen, 6, 12),
          crownMat
        );
        crown.position.copy(pos);
        targetParent.add(crown);

        const root = new THREE.Mesh(sharedRootGeo, rootMat);
        root.position.set(pos.x, pos.y + (isUpper ? 0.072 : -0.072), pos.z);
        if (!isUpper) root.rotation.x = Math.PI;
        targetParent.add(root);
      }

      const curve = new THREE.CatmullRomCurve3(archCurvePoints);
      const gumTube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 36, 0.052, 12, false),
        isUpper ? upperGumMat : lowerGumMat
      );
      gumTube.position.y += isUpper ? 0.068 : -0.068;
      targetParent.add(gumTube);
    };

    buildArchGeometry(true, upperArchGroup);
    buildArchGeometry(false, lowerArchInner);

    // DB-03 fix: store per-tooth closed/local crown slot + exact URDF TCP so lower-arch seat
    // dynamically tracks TMJ opening angle (25..50 mm), landing 45.0 mm (w744_unlock) P3 sparks right on the crown!
    const FDI_TO_CROWN_IDX: Record<string, number> = {
      '11': 6,
      '14': 9,
      '31': 5,
      '34': 2,
      '42': 7,
      '44': 9
    };
    const toothSeatInfoByFdi: Record<
      string,
      { jaw: 'upper' | 'lower'; localSlotPos: THREE.Vector3; exactFkPos: THREE.Vector3 }
    > = {};

    const clickableToothMeshes: THREE.Mesh[] = [];
    const toothRingByFdi: Record<string, THREE.Mesh> = {};

    for (const tooth of STUDY_TEETH_DATA) {
      const idx = FDI_TO_CROWN_IDX[tooth.fdi] ?? 5;
      const localSlotPos =
        tooth.jaw === 'upper'
          ? upperCrownPositions[idx].clone()
          : lowerCrownClosedPositions[idx].clone();
      const exactFkPos = urdfMmToStudioVec(tooth.tcpBaseMm);
      toothSeatInfoByFdi[tooth.fdi] = { jaw: tooth.jaw, localSlotPos, exactFkPos };

      const isFdi31 = tooth.fdi === '31';
      const markerColor = isFdi31 ? 0xfb7185 : tooth.jaw === 'upper' ? 0x38bdf8 : 0x34d399;

      // DB-04 fix: attach xrayClipPlanes to all tooth markers, pulse rings & axis stubs
      const markerSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 18, 18),
        registerClippedMat(
          new THREE.MeshStandardMaterial({
            color: markerColor,
            emissive: markerColor,
            emissiveIntensity: 0.72,
            roughness: 0.2
          })
        )
      );
      markerSphere.position.copy(localSlotPos);
      markerSphere.userData = { fdi: tooth.fdi, presetId: tooth.presetId, label: tooth.label };

      const pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(0.062, 0.082, 24),
        registerClippedMat(
          new THREE.MeshBasicMaterial({
            color: markerColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.75,
            depthWrite: false
          })
        )
      );
      pulseRing.position.copy(localSlotPos);
      toothRingByFdi[tooth.fdi] = pulseRing;

      const axisDir = urdfDirToStudioDir(tooth.burrAxisUnit);
      const axisStubGeo = new THREE.BufferGeometry().setFromPoints([
        localSlotPos.clone().addScaledVector(axisDir, -0.14),
        localSlotPos.clone().addScaledVector(axisDir, 0.08)
      ]);
      const axisStub = new THREE.Line(
        axisStubGeo,
        registerClippedMat(
          new THREE.LineBasicMaterial({ color: markerColor, transparent: true, opacity: 0.45 })
        )
      );

      if (tooth.jaw === 'upper') {
        upperArchGroup.add(markerSphere, pulseRing, axisStub);
      } else {
        lowerArchInner.add(markerSphere, pulseRing, axisStub);
      }
      clickableToothMeshes.push(markerSphere);
    }

    // ---------- 5. OPTRAGATE 70mm MOUTH-PORTAL RING + LIP_SLAB BARRIER ----------
    const portalGroup = new THREE.Group();
    const portalCenter = urdfMmToStudioVec([-42, 0, 117]);
    portalGroup.position.copy(portalCenter);

    const optraMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.36,
        roughness: 0.2,
        clearcoat: 0.5,
        envMapIntensity: 1.15,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const optraRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 16, 48), optraMat);
    optraRing.scale.set(1.18, 0.86, 1.0);
    portalGroup.add(optraRing);

    const lipSlabMat = registerClippedMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfb7185,
        emissive: 0xfb7185,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const lipSlabMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.14), lipSlabMat);
    lipSlabMesh.position.set(0, -0.34, 0.03);
    lipSlabMesh.rotation.x = -0.32;
    portalGroup.add(lipSlabMesh);

    const lipSlabBorderMat = registerClippedMat(
      new THREE.LineBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.85
      })
    );
    // DB-06 fix: dispose temporary source PlaneGeometry after constructing EdgesGeometry
    const lipEdgeSrcGeo = new THREE.PlaneGeometry(0.84, 0.14);
    const lipSlabBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(lipEdgeSrcGeo),
      lipSlabBorderMat
    );
    lipEdgeSrcGeo.dispose();
    lipSlabBorder.position.copy(lipSlabMesh.position);
    lipSlabBorder.rotation.copy(lipSlabMesh.rotation);
    portalGroup.add(lipSlabBorder);

    // ---------- 5B. GLOWING CYAN SURGICAL X-RAY SLICE-PLANE INDICATOR RING ----------
    const xraySliceGroup = new THREE.Group();
    xraySliceGroup.visible = false;

    const xrayRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.94,
      depthWrite: false
    });
    const xrayOuterRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.011, 14, 64), xrayRingMat);
    xrayOuterRing.scale.set(1.18, 0.88, 1.0);

    const xrayGlowRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const xrayGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.028, 12, 64),
      xrayGlowRingMat
    );
    xrayGlowRing.scale.set(1.18, 0.88, 1.0);

    const xrayPlaneDiscMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.065,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const xrayPlaneDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), xrayPlaneDiscMat);
    xrayPlaneDisc.scale.set(1.18, 0.88, 1.0);

    const xrayTicksGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.74, 0, 0),
      new THREE.Vector3(-0.62, 0, 0),
      new THREE.Vector3(0.62, 0, 0),
      new THREE.Vector3(0.74, 0, 0),
      new THREE.Vector3(0, -0.57, 0),
      new THREE.Vector3(0, -0.46, 0),
      new THREE.Vector3(0, 0.46, 0),
      new THREE.Vector3(0, 0.57, 0)
    ]);
    const xrayTicksMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85
    });
    const xrayTicks = new THREE.LineSegments(xrayTicksGeo, xrayTicksMat);

    xraySliceGroup.add(xrayOuterRing, xrayGlowRing, xrayPlaneDisc, xrayTicks);
    patientJawSeatGroup.add(xraySliceGroup);

    const collisionBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 16),
      registerClippedMat(
        new THREE.MeshBasicMaterial({
          color: 0xfb7185,
          transparent: true,
          opacity: 0.9,
          depthWrite: false
        })
      )
    );
    collisionBeacon.position.set(0.16, -0.26, 0.05);
    portalGroup.add(collisionBeacon);
    patientJawSeatGroup.add(portalGroup);

    // ---------- 6. 1.0mm COMPOSITE FIDUCIAL SPHERES (U1..U4, L1..L4) + REGISTRATION RAYS ----------
    const fiducialRaysGroup = new THREE.Group();
    const upperFiducialGroup = new THREE.Group();
    const lowerFiducialGroup = new THREE.Group();
    upperArchGroup.add(upperFiducialGroup);
    lowerArchInner.add(lowerFiducialGroup);

    const fiducialCoordsMm: { label: string; mm: [number, number, number]; upper: boolean }[] = [
      { label: 'U1', mm: [-59, 34, 89], upper: true },
      { label: 'U2', mm: [-56, 12, 88], upper: true },
      { label: 'U3', mm: [-57, -14, 88], upper: true },
      { label: 'U4', mm: [-65, -36, 90], upper: true },
      { label: 'L1', mm: [-62, 32, 112], upper: false },
      { label: 'L2', mm: [-59, 10, 113], upper: false },
      { label: 'L3', mm: [-60, -14, 113], upper: false },
      { label: 'L4', mm: [-68, -36, 111], upper: false }
    ];

    const upperFidMat = registerClippedMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85
      })
    );
    const lowerFidMat = registerClippedMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x34d399,
        emissiveIntensity: 0.85
      })
    );
    const rayMat = registerClippedMat(
      new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28
      })
    );

    const dynamicFiducialRays: { sphere: THREE.Mesh; posAttr: THREE.BufferAttribute }[] = [];

    fiducialCoordsMm.forEach((f) => {
      const p = urdfMmToStudioVec(f.mm);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 14, 14),
        f.upper ? upperFidMat : lowerFidMat
      );
      sphere.position.copy(p);

      if (f.upper) {
        upperFiducialGroup.add(sphere);
      } else {
        lowerFiducialGroup.add(sphere);
      }
      const rayGeo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(new Float32Array(2 * 3), 3);
      posAttr.setXYZ(0, baseOriginStudio.x, baseOriginStudio.y, baseOriginStudio.z);
      posAttr.setXYZ(1, p.x, p.y, p.z);
      rayGeo.setAttribute('position', posAttr);
      const ray = new THREE.Line(rayGeo, rayMat);
      ray.frustumCulled = false;
      fiducialRaysGroup.add(ray);
      dynamicFiducialRays.push({ sphere, posAttr });
    });
    scene.add(fiducialRaysGroup);

    // Sync Three.js stage palette dynamically whenever the user switches color theme profiles
    const applyStageTheme = () => {
      const t = getActiveStageTheme3D();
      scene.background = t.bgHex !== null ? new THREE.Color(t.bgHex) : null;
      (scene.fog as THREE.FogExp2).color.setHex(t.fogHex);
      cyanRim.color.setHex(t.rimHex);
      emeraldRim.color.setHex(t.passHex);
      warmUnder.color.setHex(t.accentHex);
      (shadowFloor.material as THREE.ShadowMaterial).opacity = t.shadowOpacity;
      cyanRingMat.color.setHex(t.accentHex);
      cyanRingMat.emissive.setHex(t.accentHex);
      optraMat.color.setHex(t.accentHex);
      optraMat.emissive.setHex(t.accentHex);
    };
    applyStageTheme();
    const themeObserver = new MutationObserver(applyStageTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });

    // ---------- 7. COORDINATE FRAME TRIADS ----------
    const triadsGroup = new THREE.Group();
    const cbctTriad = createAxisTriad(0.32);
    cbctTriad.position.set(-0.95, -0.78, -0.65);
    const baseTriad = createAxisTriad(0.32);
    baseTriad.position.copy(baseOriginStudio);
    const tcpTriad = createAxisTriad(0.24);
    triadsGroup.add(cbctTriad, baseTriad, tcpTriad);
    scene.add(triadsGroup);

    // ---------- 8. 4-PHASE CLINICAL TRAJECTORY RIBBON ----------
    const TRAJ_SEGMENTS = 18;
    const TRAJ_POINT_COUNT = TRAJ_SEGMENTS + 1;
    const trajGroup = new THREE.Group();
    const trajCurveMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85
    });
    const trajLineGeo = new THREE.BufferGeometry();
    const trajLinePos = new THREE.BufferAttribute(new Float32Array(TRAJ_POINT_COUNT * 3), 3);
    trajLineGeo.setAttribute('position', trajLinePos);
    const trajLine = new THREE.Line(trajLineGeo, trajCurveMat);
    trajLine.frustumCulled = false;
    trajGroup.add(trajLine);

    const breadcrumbMeshes: THREE.Mesh[] = [];
    const breadMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65
    });
    for (let i = 0; i < 10; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), breadMat);
      trajGroup.add(dot);
      breadcrumbMeshes.push(dot);
    }
    scene.add(trajGroup);

    // ---------- RAYCASTER FOR CLICKABLE 3D STUDY TEETH (PLANE-FILTERED FOR X-RAY, DB-04) ----------
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getVisibleToothHits = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const rawHits = raycaster.intersectObjects(clickableToothMeshes, false);
      if (!stateRef.current.xrayEnabled) return rawHits;
      return rawHits.filter((hit) => xrayClipPlane.distanceToPoint(hit.point) >= 0);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const hits = getVisibleToothHits(e);
      if (hits.length > 0) {
        const fdi = hits[0].object.userData.fdi as string;
        setHoveredTooth(`FDI ${fdi} — ${hits[0].object.userData.label}`);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredTooth(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;
      const hits = getVisibleToothHits(e);
      if (hits.length > 0) {
        stopAutoTourRef.current();
        setIsPlaying(false);
        const { fdi, presetId } = hits[0].object.userData as { fdi: string; presetId: string };
        setSelectedFdiOverride(fdi);
        const toothObj = STUDY_TEETH_DATA.find((t) => t.fdi === fdi);
        if (toothObj) {
          stateRef.current.targetJoints = toothObj.jointsSi;
        }
        selectPresetRef.current(presetId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer handles dynamic container width/height changes without WebGL teardown
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const nh = container.clientHeight;
      if (w > 0 && nh > 0) {
        camera.aspect = w / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(w, nh);
      }
    });
    resizeObserver.observe(container);

    // ---------- PRE-ALLOCATED ZERO-GC ANIMATION LOOP & CONTEXT RECOVERY (DB-06) ----------
    const draftZero = CORE_MATH.kinematics.precomputed_v31_poses.draft_zero
      .joints_si as JointVector5;
    const fkScratch = createV31FKScratch();
    const trajFkScratch = createV31FKScratch();

    const pBase = urdfMmToStudioVec([0, 0, 0]);
    const pMotor = new THREE.Vector3();
    const pJ2 = new THREE.Vector3();
    const pJ3 = new THREE.Vector3();
    const pWrist = new THREE.Vector3();
    const pJ4 = new THREE.Vector3();
    const pJ5 = new THREE.Vector3();
    const pSpindle = new THREE.Vector3();
    const pBurr = new THREE.Vector3();
    const pTcp = new THREE.Vector3();
    const pBurrEff = new THREE.Vector3();
    const pSpindleEff = new THREE.Vector3();
    const pHeadBack = new THREE.Vector3();
    const pHeadMid = new THREE.Vector3();
    const pNoseBack = new THREE.Vector3();
    const burrAxisStudio = new THREE.Vector3();
    const pRailMotorB = new THREE.Vector3();
    const pRailJ2B = new THREE.Vector3();
    const axisEnd = new THREE.Vector3();
    const tmpWorldVec = new THREE.Vector3();
    const desiredSeatVec = new THREE.Vector3();
    const slotAtAngleVec = new THREE.Vector3();
    const negYUnit = new THREE.Vector3(0, -1, 0);
    const tangentA = new THREE.Vector3();
    const tangentB = new THREE.Vector3();
    const trajPtScratch = new THREE.Vector3();
    const breadcrumbTargetIndices = Array.from({ length: 10 }, (_, idx) =>
      Math.min(TRAJ_SEGMENTS, Math.round(((idx + 1) / 11) * TRAJ_SEGMENTS))
    );

    const desiredJointsBuf: JointVector5 = [...stateRef.current.currentJoints];
    const preEntryBuf: JointVector5 = [0, 0, 0, 0, 0];
    const entryBuf: JointVector5 = [0, 0, 0, 0, 0];
    const qInterpBuf: JointVector5 = [0, 0, 0, 0, 0];

    const lastReportedJoints: JointVector5 = [NaN, NaN, NaN, NaN, NaN];
    const lastReportedTcpMm: [number, number, number] = [NaN, NaN, NaN];
    let lastReportedPhase: PhaseName | '' = '';

    let rafId = 0;
    let isContextLost = false;
    let lastTime = performance.now();
    let uiThrottle = 0;
    let lastTrajKey = '';

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      cancelAnimationFrame(rafId);
      setWebglContextLost(true);
    };

    const onContextRestored = () => {
      isContextLost = false;
      setWebglContextLost(false);
      setSceneRebuildNonce((n) => n + 1);
    };

    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const animate = (now: number) => {
      if (isContextLost) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const st = stateRef.current;

      // Smooth damped camera preset transitions
      const camTr = cameraTransitionRef.current;
      if (camTr.active) {
        const camLerp = 1 - Math.exp(-dt * 6.5);
        camera.position.lerp(camTr.targetPos, camLerp);
        controls.target.lerp(camTr.targetLook, camLerp);
        if (
          camera.position.distanceTo(camTr.targetPos) < 0.008 &&
          controls.target.distanceTo(camTr.targetLook) < 0.008
        ) {
          camera.position.copy(camTr.targetPos);
          controls.target.copy(camTr.targetLook);
          camTr.active = false;
        }
      }

      // Determine desired joint configuration without heap allocations
      let phaseLabel: PhaseName = st.isCollision
        ? 'FAIL-CLOSED HALT'
        : st.manualOverride
          ? 'MANUAL JOG'
          : 'HOME';

      if (st.isPlaying) {
        st.playClock += dt * 0.42;
        const cycle = st.playClock % 4.0;

        if (st.isCollision) {
          const p = Math.min(cycle, 0.58);
          lerpJointsInto(draftZero, st.targetJoints, p / 0.9, desiredJointsBuf);
          phaseLabel = cycle >= 0.52 ? 'FAIL-CLOSED HALT' : 'P1 · APPROACH';
        } else {
          lerpJointsInto(draftZero, st.targetJoints, 0.78, preEntryBuf);
          lerpJointsInto(draftZero, st.targetJoints, 0.93, entryBuf);
          if (cycle < 1.0) {
            lerpJointsInto(draftZero, preEntryBuf, cycle, desiredJointsBuf);
            phaseLabel = 'P1 · APPROACH';
          } else if (cycle < 2.0) {
            lerpJointsInto(preEntryBuf, entryBuf, cycle - 1.0, desiredJointsBuf);
            phaseLabel = 'P2 · ENTRY';
          } else if (cycle < 3.0) {
            lerpJointsInto(entryBuf, st.targetJoints, cycle - 2.0, desiredJointsBuf);
            phaseLabel = 'P3 · MILLING';
          } else {
            lerpJointsInto(st.targetJoints, draftZero, cycle - 3.0, desiredJointsBuf);
            phaseLabel = 'P4 · RETRACT';
          }
        }
      } else {
        desiredJointsBuf[0] = st.targetJoints[0];
        desiredJointsBuf[1] = st.targetJoints[1];
        desiredJointsBuf[2] = st.targetJoints[2];
        desiredJointsBuf[3] = st.targetJoints[3];
        desiredJointsBuf[4] = st.targetJoints[4];
      }

      const blend = Math.min(1, dt * (st.manualOverride ? 14.0 : 6.5));
      lerpJointsInto(st.currentJoints, desiredJointsBuf, blend, st.currentJoints);

      // Zero-allocation URDF v3.1 Forward Kinematics
      computeV31ForwardKinematicsInto(st.currentJoints, fkScratch);

      urdfMatrixToStudioVecInto(fkScratch.frames.motor, pMotor);
      urdfMatrixToStudioVecInto(fkScratch.frames.Component5, pJ2);
      urdfMatrixToStudioVecInto(fkScratch.frames.ihope, pJ3);
      urdfMatrixToStudioVecInto(fkScratch.frames.Component7, pWrist);
      urdfMatrixToStudioVecInto(fkScratch.frames.Component8, pJ4);
      urdfMatrixToStudioVecInto(fkScratch.frames.Component9, pJ5);
      urdfMatrixToStudioVecInto(fkScratch.frames['pneumatic_spindle-Copy'], pSpindle);
      urdfMatrixToStudioVecInto(fkScratch.frames.burr, pBurr);
      urdfMatrixToStudioVecInto(fkScratch.frames.dentobot_drill_tcp, pTcp);
      urdfDirToStudioDirInto(fkScratch.burrAxisUnit, burrAxisStudio);

      // Live Modular Burr Length (7 / 9 / 11 mm) keeping pTcp locked onto the target tooth
      const burrExtraStudio = (st.burrLengthMm - 7.0) * 0.01;
      pBurrEff.copy(pTcp).addScaledVector(burrAxisStudio, -(st.burrLengthMm * 0.01));
      pSpindleEff.copy(pSpindle).addScaledVector(burrAxisStudio, -burrExtraStudio);

      // Position Servo Modules
      j1Servo.position.copy(pMotor);
      j2Carriage.position.copy(pJ2);
      j3Carriage.position.copy(pJ3);
      j4WristServo.position.copy(pJ4);
      j5PitchServo.position.copy(pJ5);

      // Connect Structural Links & Prismatic Rails
      createLinkCylinder(pBase, pMotor, linkBaseToMotor);
      createLinkCylinder(pMotor, pJ2, linkJ1ToJ2Rail);
      pRailMotorB.copy(pMotor);
      pRailMotorB.x += 0.055;
      pRailJ2B.copy(pJ2);
      pRailJ2B.x += 0.055;
      createLinkCylinder(pRailMotorB, pRailJ2B, linkJ1ToJ2RailB);
      createLinkCylinder(pJ2, pJ3, linkJ2ToJ3Rail);
      createLinkCylinder(pJ3, pWrist, linkJ3ToWrist);
      createLinkCylinder(pWrist, pJ4, linkWristToJ4);
      createLinkCylinder(pJ4, pJ5, linkJ4ToJ5);
      createLinkCylinder(pJ5, pSpindleEff, linkJ5ToSpindle);

      // Live 3D Hardware Co-Design Morphing (v3.1 Frozen <-> Housing -3 mm <-> v3.2 Tapered Frustum)
      if (st.hardwareProfile === 'v32_frustum') {
        spindleMesh.visible = false;
        v32FrustumGroup.visible = true;
        v31GhostSpindle.visible = true;
        createLinkCylinder(pSpindle, pBurr, v31GhostSpindle);

        // Contra-angle turbine head (12.5 x 13.65 mm) coaxial with burrAxisStudio + tapered stem (6.2 -> 4.5 mm)
        pHeadBack.copy(pBurrEff).addScaledVector(burrAxisStudio, -0.1365);
        pHeadMid.copy(pBurrEff).addScaledVector(burrAxisStudio, -0.068);
        pNoseBack.copy(pBurrEff).addScaledVector(burrAxisStudio, -0.022);
        createLinkCylinder(pHeadBack, pBurrEff, v32TurbineHead);
        createLinkCylinder(pNoseBack, pBurrEff, v32NoseCollet);
        createLinkCylinder(pSpindleEff, pHeadMid, v32AerotorStem);
        createLinkCylinder(pSpindleEff, pHeadMid, spindleHalo, 0.01, 0.48);
      } else if (st.hardwareProfile === 'v31_minus3mm') {
        spindleMesh.visible = true;
        v32FrustumGroup.visible = false;
        v31GhostSpindle.visible = true;
        createLinkCylinder(pSpindle, pBurr, v31GhostSpindle);
        // -3.0 mm radial slimming (6.8 mm -> 3.8 mm radius = 0.5588 radial factor)
        createLinkCylinder(pSpindleEff, pBurrEff, spindleMesh, 0.01, 0.5588);
        createLinkCylinder(pSpindleEff, pBurrEff, spindleHalo, 0.01, 0.68);
      } else {
        spindleMesh.visible = true;
        v32FrustumGroup.visible = false;
        v31GhostSpindle.visible = false;
        createLinkCylinder(pSpindleEff, pBurrEff, spindleMesh, 0.01, 1.0);
        createLinkCylinder(pSpindleEff, pBurrEff, spindleHalo, 0.01, 1.0);
      }

      createLinkCylinder(pBurrEff, pTcp, burrMesh);
      tcpTipSphere.position.copy(pTcp);

      // Update Drilling Axis Laser Line in-place
      axisEnd.copy(pTcp).addScaledVector(burrAxisStudio, 0.42);
      drillAxisPos.setXYZ(0, pTcp.x, pTcp.y, pTcp.z);
      drillAxisPos.setXYZ(1, axisEnd.x, axisEnd.y, axisEnd.z);
      drillAxisPos.needsUpdate = true;

      // Update Volumetric Laser Alignment Cone
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0065);
      const isMillingActive = st.isPlaying && !st.isCollision && phaseLabel === 'P3 · MILLING';
      const showLaserCone = phaseLabel !== 'P4 · RETRACT';

      laserOuterCone.visible = showLaserCone;
      laserInnerCone.visible = showLaserCone;
      if (showLaserCone) {
        const coneScaleLen = isMillingActive ? 0.65 : 1.0;
        const coneScaleRad = isMillingActive ? 0.62 : 0.92 + pulse * 0.16;
        laserOuterCone.position
          .copy(pTcp)
          .addScaledVector(burrAxisStudio, LASER_CONE_LEN * coneScaleLen * 0.5);
        laserOuterCone.quaternion.setFromUnitVectors(negYUnit, burrAxisStudio);
        laserOuterCone.scale.set(coneScaleRad, coneScaleLen, coneScaleRad);

        laserInnerCone.position
          .copy(pTcp)
          .addScaledVector(burrAxisStudio, LASER_CONE_LEN * 0.92 * coneScaleLen * 0.5);
        laserInnerCone.quaternion.setFromUnitVectors(negYUnit, burrAxisStudio);
        laserInnerCone.scale.set(
          isMillingActive ? 0.85 : 1.0,
          coneScaleLen,
          isMillingActive ? 0.85 : 1.0
        );

        if (st.isCollision) {
          laserOuterMat.color.setHex(0xfb7185);
          laserInnerMat.color.setHex(0xfecdd3);
          laserOuterMat.opacity = 0.16 + pulse * 0.16;
          laserInnerMat.opacity = 0.28 + pulse * 0.18;
          drillAxisMat.color.setHex(0xfb7185);
        } else if (isMillingActive) {
          laserOuterMat.color.setHex(0x34d399);
          laserInnerMat.color.setHex(0xd1fae5);
          laserOuterMat.opacity = 0.24 + pulse * 0.14;
          laserInnerMat.opacity = 0.45;
          drillAxisMat.color.setHex(0x34d399);
        } else {
          laserOuterMat.color.setHex(0x38bdf8);
          laserInnerMat.color.setHex(0xe0f2fe);
          laserOuterMat.opacity = 0.14 + pulse * 0.1;
          laserInnerMat.opacity = 0.26 + pulse * 0.12;
          drillAxisMat.color.setHex(0x38bdf8);
        }
      }

      // Update Micro-Spark & Cooling-Mist Particle Emitter during P3 · MILLING
      if (isMillingActive) {
        millingParticles.visible = true;
        if (Math.abs(burrAxisStudio.y) < 0.9) {
          tangentA.set(0, 1, 0).cross(burrAxisStudio).normalize();
        } else {
          tangentA.set(1, 0, 0).cross(burrAxisStudio).normalize();
        }
        tangentB.copy(burrAxisStudio).cross(tangentA).normalize();

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p = particlePool[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.life = 0;
            p.maxLife = p.isSpark ? 0.22 + Math.random() * 0.22 : 0.36 + Math.random() * 0.34;
            p.pos.copy(pTcp);
            const angle = Math.random() * Math.PI * 2;
            const radialSpeed = p.isSpark
              ? 0.55 + Math.random() * 0.65
              : 0.22 + Math.random() * 0.38;
            const backSpeed = p.isSpark ? 0.28 + Math.random() * 0.4 : 0.18 + Math.random() * 0.32;
            p.vel
              .copy(tangentA)
              .multiplyScalar(Math.cos(angle) * radialSpeed)
              .addScaledVector(tangentB, Math.sin(angle) * radialSpeed)
              .addScaledVector(burrAxisStudio, -backSpeed);
          } else {
            p.pos.addScaledVector(p.vel, dt);
            p.vel.y -= dt * (p.isSpark ? 1.25 : 0.45);
          }

          const fade = Math.max(0, 1 - p.life / p.maxLife);
          particlePosAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
          if (p.isSpark) {
            particleColAttr.setXYZ(i, 1.0 * fade, 0.88 * fade, 0.42 * fade);
          } else {
            particleColAttr.setXYZ(i, 0.22 * fade, 0.82 * fade, 0.98 * fade);
          }
        }
        particlePosAttr.needsUpdate = true;
        particleColAttr.needsUpdate = true;
      } else {
        millingParticles.visible = false;
      }

      // Update Safety Halo
      safetyHaloGroup.visible = st.showSafetyHalo;
      burrHalo.position.copy(pTcp);

      if (st.isCollision) {
        spindleMat.emissive.setHex(0xfb7185);
        spindleMat.emissiveIntensity = 0.45 + pulse * 0.45;
        frustumMat.emissive.setHex(0xfb7185);
        frustumMat.emissiveIntensity = 0.4 + pulse * 0.35;
        haloMat.color.setHex(0xfb7185);
        haloMat.emissive.setHex(0xfb7185);
        haloMat.opacity = 0.24 + pulse * 0.12;
        lipSlabMat.color.setHex(0xfb7185);
        lipSlabMat.emissive.setHex(0xfb7185);
        lipSlabMat.opacity = 0.24 + pulse * 0.18;
        lipSlabBorderMat.color.setHex(0xfb7185);
        collisionBeacon.visible = true;
        collisionBeacon.scale.setScalar(0.85 + pulse * 0.45);
      } else {
        spindleMat.emissive.setHex(0x0ea5e9);
        spindleMat.emissiveIntensity = isMillingActive ? 0.34 + pulse * 0.18 : 0.16;
        frustumMat.emissive.setHex(0x10b981);
        frustumMat.emissiveIntensity = isMillingActive ? 0.36 + pulse * 0.16 : 0.22;
        haloMat.color.setHex(0x34d399);
        haloMat.emissive.setHex(0x34d399);
        haloMat.opacity = 0.15;
        lipSlabMat.color.setHex(0x34d399);
        lipSlabMat.emissive.setHex(0x34d399);
        lipSlabMat.opacity = 0.12;
        lipSlabBorderMat.color.setHex(0x34d399);
        collisionBeacon.visible = false;
      }

      // DB-03 fix: calibrate lower-arch seat offset across TMJ opening angles (25..50 mm)
      // so 45.0 mm (w744_unlock) P3 sparks erupt cleanly at 0.000 mm on the lower tooth crown!
      const seatInfo = st.selectedFdi ? toothSeatInfoByFdi[st.selectedFdi] : undefined;
      if (seatInfo) {
        slotAtAngleVec.copy(seatInfo.localSlotPos);
        if (seatInfo.jaw === 'lower') {
          const calibratedOpeningMm = Math.max(25.0, Math.min(50.0, st.jawOpeningMm));
          const seatAngleRad = computeJawAngleRad(calibratedOpeningMm);
          slotAtAngleVec
            .sub(tmjPivotPos)
            .applyAxisAngle(X_HINGE_AXIS, seatAngleRad)
            .add(tmjPivotPos);
        }
        desiredSeatVec.subVectors(seatInfo.exactFkPos, slotAtAngleVec);
      } else {
        desiredSeatVec.set(0, 0, 0);
      }
      patientJawSeatGroup.position.lerp(desiredSeatVec, blend);

      // Rotate Lower Jaw around bilateral TMJ pivot
      const jawAngleRad = computeJawAngleRad(st.jawOpeningMm);
      lowerArchPivot.rotation.x = jawAngleRad;
      patientJawSeatGroup.updateMatrixWorld(true);

      // Track live lower incisal tip for inter-incisal caliper & OptraGate / lip_slab retraction
      lowerIncisorTipAnchor.getWorldPosition(tmpWorldVec);
      const lowerTipLocalY = tmpWorldVec.y - patientJawSeatGroup.position.y;
      const lowerTipLocalX = tmpWorldVec.x - patientJawSeatGroup.position.x;
      const lowerTipLocalZ = tmpWorldVec.z - patientJawSeatGroup.position.z;
      caliperPos.setXYZ(
        0,
        upperIncisorTipLocal.x,
        upperIncisorTipLocal.y,
        upperIncisorTipLocal.z
      );
      caliperPos.setXYZ(1, lowerTipLocalX, lowerTipLocalY, lowerTipLocalZ);
      caliperPos.needsUpdate = true;
      caliperLine.visible = st.jawOpeningMm > 0.5;
      caliperMat.color.setHex(
        st.jawOpeningMm > 46 ? 0xfb7185 : st.jawOpeningMm > 40 ? 0x34d399 : 0x38bdf8
      );

      const lowerDropFrom40 = lowerTipLocalY - lowerTipAt40Local.y;
      const portalTopY = 0.28;
      const portalBotY = Math.min(portalTopY - 0.14, -0.32 + lowerDropFrom40 * 1.32);
      optraRing.position.y = (portalTopY + portalBotY) * 0.5;
      optraRing.scale.y = Math.max(0.22, (portalTopY - portalBotY) / (2 * 0.36));
      lipSlabMesh.position.y = portalBotY - 0.03;
      lipSlabBorder.position.y = lipSlabMesh.position.y;
      collisionBeacon.position.y = portalBotY + 0.05;

      // DB-04 fix: X-Ray slice plane anchored in canonical base_link X (mm) so slider matches HUD TCP X mm 1:1
      xraySliceGroup.visible = st.xrayEnabled;
      if (st.xrayEnabled) {
        const worldSliceZ = st.xraySliceMm / 100.0 + SCENE_CENTER_OFFSET.z;
        const sliceLocalX = SCENE_CENTER_OFFSET.x - patientJawSeatGroup.position.x;
        const sliceLocalY = -1.14 + SCENE_CENTER_OFFSET.y - patientJawSeatGroup.position.y;
        const sliceLocalZ = worldSliceZ - patientJawSeatGroup.position.z;
        xraySliceGroup.position.set(sliceLocalX, sliceLocalY, sliceLocalZ);
        xrayClipPlane.constant = worldSliceZ;
        xrayGlowRingMat.opacity = 0.22 + pulse * 0.16;
        xrayPlaneDiscMat.opacity = 0.055 + pulse * 0.03;
      } else {
        xrayClipPlane.constant = 100.0;
      }

      // Toggle visibility groups & sync fiducial rays
      triadsGroup.visible = st.showTriads;
      tcpTriad.position.copy(pTcp);
      fiducialRaysGroup.visible = st.showFiducials;
      upperFiducialGroup.visible = st.showFiducials;
      lowerFiducialGroup.visible = st.showFiducials;
      if (st.showFiducials) {
        for (const entry of dynamicFiducialRays) {
          entry.sphere.getWorldPosition(tmpWorldVec);
          entry.posAttr.setXYZ(1, tmpWorldVec.x, tmpWorldVec.y, tmpWorldVec.z);
          entry.posAttr.needsUpdate = true;
        }
      }
      trajGroup.visible = st.showTrajectory;

      // Update Trajectory Ribbon & Swept Bisection Dots only when targetJoints change
      if (st.showTrajectory) {
        const trajKey = st.targetJoints.join(',');
        if (trajKey !== lastTrajKey) {
          lastTrajKey = trajKey;
          let bCursor = 0;
          for (let i = 0; i <= TRAJ_SEGMENTS; i++) {
            const frac = i / TRAJ_SEGMENTS;
            lerpJointsInto(draftZero, st.targetJoints, frac, qInterpBuf);
            computeV31ForwardKinematicsInto(qInterpBuf, trajFkScratch);
            urdfMmToStudioVecInto(trajFkScratch.tcpMm, trajPtScratch);
            trajLinePos.setXYZ(i, trajPtScratch.x, trajPtScratch.y, trajPtScratch.z);
            while (
              bCursor < breadcrumbTargetIndices.length &&
              breadcrumbTargetIndices[bCursor] === i
            ) {
              breadcrumbMeshes[bCursor].position.copy(trajPtScratch);
              bCursor++;
            }
          }
          trajLinePos.needsUpdate = true;
          trajLineGeo.computeBoundingSphere();
        }
        trajCurveMat.color.setHex(st.isCollision ? 0xfb7185 : 0x34d399);
        breadMat.color.setHex(st.isCollision ? 0xfb7185 : 0x38bdf8);
      }

      // Billboard study tooth rings toward camera
      for (const [fdi, ring] of Object.entries(toothRingByFdi)) {
        ring.quaternion.copy(camera.quaternion);
        const isSel = fdi === st.selectedFdi;
        ring.scale.setScalar(isSel ? 1.35 + pulse * 0.25 : 0.92);
      }

      // DB-06 fix: dirty-checked React telemetry HUD sync (0.0 Hz idle React re-renders!)
      uiThrottle += dt;
      if (uiThrottle > 0.07) {
        uiThrottle = 0;
        let jointsChanged = false;
        for (let i = 0; i < 5; i++) {
          if (
            Number.isNaN(lastReportedJoints[i]) ||
            Math.abs(st.currentJoints[i] - lastReportedJoints[i]) > 1e-4
          ) {
            jointsChanged = true;
            break;
          }
        }
        if (jointsChanged) {
          for (let i = 0; i < 5; i++) lastReportedJoints[i] = st.currentJoints[i];
          setLiveJoints([...st.currentJoints] as JointVector5);
        }

        let tcpChanged = false;
        for (let i = 0; i < 3; i++) {
          if (
            Number.isNaN(lastReportedTcpMm[i]) ||
            Math.abs(fkScratch.tcpMm[i] - lastReportedTcpMm[i]) > 0.02
          ) {
            tcpChanged = true;
            break;
          }
        }
        if (tcpChanged) {
          lastReportedTcpMm[0] = fkScratch.tcpMm[0];
          lastReportedTcpMm[1] = fkScratch.tcpMm[1];
          lastReportedTcpMm[2] = fkScratch.tcpMm[2];
          setLiveTcpMm([fkScratch.tcpMm[0], fkScratch.tcpMm[1], fkScratch.tcpMm[2]]);
        }

        if (st.isPlaying && phaseLabel !== lastReportedPhase) {
          lastReportedPhase = phaseLabel;
          setActivePhase(phaseLabel);
        } else if (!st.isPlaying) {
          lastReportedPhase = '';
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraTransition);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      for (const cm of clippedMaterials) {
        cm.clippingPlanes = null;
      }
      clippedMaterials.length = 0;
      renderer.localClippingEnabled = false;
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        const meshLike = obj as THREE.Mesh | THREE.Line | THREE.LineSegments | THREE.Points;
        if (meshLike.geometry && !disposedGeos.has(meshLike.geometry)) {
          disposedGeos.add(meshLike.geometry);
          meshLike.geometry.dispose();
        }
        if (meshLike.material) {
          const mats = Array.isArray(meshLike.material)
            ? meshLike.material
            : [meshLike.material];
          for (const m of mats) {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        }
      });
      particleSpriteTex.dispose();
      scene.environment = null;
      envRenderTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (!isContextLost) {
        renderer.forceContextLoss();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [sceneRebuildNonce]);

  const verdictBadgeClass =
    liveSafetyState.verdict === 'REFUSE'
      ? 'crimson'
      : liveSafetyState.verdict === 'PASS' || liveSafetyState.verdict === 'UNLOCK'
        ? 'emerald'
        : 'cyan';

  const clearanceDeltaVsFloor = liveSafetyState.clearanceMm - 1.0;
  const clearanceGainVsV31 =
    liveSafetyState.clearanceMm - liveSafetyState.baselineV31ClearanceMm;

  return (
    <div className="stage-shell">
      {/* Top Preset & Smooth Camera Viewpoint Bar */}
      <div
        style={{
          padding: '11px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-card-strong)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10
        }}
      >
        <div className="preset-strip">
          {SCENARIO_PRESETS.map((preset) => {
            const isActive = preset.id === activePreset.id && !manualOverride;
            const activeClass =
              preset.verdict === 'REFUSE'
                ? 'active-crimson'
                : preset.verdict === 'PASS' || preset.verdict === 'UNLOCK'
                  ? 'active-emerald'
                  : 'active-cyan';
            return (
              <button
                key={preset.id}
                type="button"
                className={`preset-pill ${isActive ? activeClass : ''}`}
                onClick={() => selectPresetManual(preset.id)}
              >
                <span
                  className="pulse-dot"
                  style={{
                    background:
                      preset.verdict === 'REFUSE'
                        ? 'var(--crimson)'
                        : preset.verdict === 'PASS' || preset.verdict === 'UNLOCK'
                          ? 'var(--emerald)'
                          : 'var(--cyan)',
                    animation: isActive ? undefined : 'none',
                    opacity: isActive ? 1 : 0.45
                  }}
                />
                {preset.shortLabel}
              </button>
            );
          })}
          {!SCENARIO_PRESETS.some((p) => p.id === activePreset.id) && (
            <span
              className={`preset-pill ${
                activePreset.verdict === 'REFUSE'
                  ? 'active-crimson'
                  : activePreset.verdict === 'PASS' || activePreset.verdict === 'UNLOCK'
                    ? 'active-emerald'
                    : 'active-cyan'
              }`}
              style={{ cursor: 'default' }}
            >
              <span
                className="pulse-dot"
                style={{
                  background:
                    activePreset.verdict === 'REFUSE'
                      ? 'var(--crimson)'
                      : activePreset.verdict === 'PASS' || activePreset.verdict === 'UNLOCK'
                        ? 'var(--emerald)'
                        : 'var(--cyan)'
                }}
              />
              {activePreset.shortLabel}
            </span>
          )}
        </div>

        {/* Interactive Smooth Damped Camera Presets + Hands-Free Demo Auto-Tour */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className={`btn-ghost ${autoTour ? 'active-toggle' : ''}`}
            style={{
              padding: '5px 10px',
              fontSize: 11,
              borderColor: autoTour ? 'var(--emerald)' : 'var(--border-glow)',
              color: autoTour ? 'var(--emerald)' : undefined
            }}
            onClick={toggleAutoTour}
            title="Hands-free 6s booth/lab auto-tour across signature clinical beats (pauses automatically on orbit or click)"
          >
            <Radio size={12} />
            {autoTour ? `Auto-Tour (${autoTourIndex + 1}/${AUTO_TOUR_BEATS.length})` : 'Demo Auto-Tour'}
          </button>

          <Eye size={13} style={{ color: 'var(--text-muted)', marginLeft: 3, marginRight: 1 }} />
          {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`btn-ghost ${activeCameraView === key ? 'active-toggle' : ''}`}
              style={{ padding: '5px 9px', fontSize: 11 }}
              onClick={() => {
                stopAutoTour();
                moveCameraView(key);
              }}
            >
              {CAMERA_PRESETS[key].label}
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '5px 8px', fontSize: 11 }}
            onClick={() => {
              stopAutoTour();
              setManualOverride(false);
              setHardwareProfile('v31_frozen');
              setBurrLengthMm(7);
              selectPreset('draft_zero');
              moveCameraView('overview');
            }}
            title="Reset Pose, Hardware Profile & Camera"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {/* v4 Live 3D Parametric Hardware Co-Design Morph Selector Bar */}
      <div
        style={{
          padding: '9px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface-muted)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <span
            className="mono"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 10.5,
              fontWeight: 700,
              color: 'var(--cyan)',
              letterSpacing: '0.06em',
              marginRight: 2
            }}
          >
            <Wrench size={12} />
            3D CO-DESIGN MORPH:
          </span>
          {HARDWARE_PROFILES.map((prof) => {
            const isSel = hardwareProfile === prof.id;
            return (
              <button
                key={prof.id}
                type="button"
                className={`btn-ghost ${isSel ? 'active-toggle' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => {
                  stopAutoTour();
                  setHardwareProfile(prof.id);
                }}
                title={`${prof.fullLabel} — ${prof.housingSummary}`}
              >
                {prof.shortLabel}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--cyan)', fontWeight: 700 }}>
              TOOL PROFILE (5/5):
            </span>
            {BURR_LENGTH_OPTIONS.map((len) => (
              <button
                key={len}
                type="button"
                className={`btn-ghost ${burrLengthMm === len ? 'active-toggle' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => {
                  stopAutoTour();
                  setBurrLengthMm(len);
                }}
                title={`Commercial tool profile ${len}.0 mm · Live-verified < 0.001 mm MoveIt2 /compute_fk parity`}
              >
                <span className="mono">{len} mm</span>
              </button>
            ))}
            <span
              className="status-badge emerald"
              style={{ padding: '3px 8px', fontSize: 10 }}
              title="5/5 commercial tool profiles live-verified <= 7.7e-8 mm MoveIt2 /compute_fk parity (~5.5 s automated switch)"
            >
              FK Parity &lt; 0.001 mm
            </span>
          </div>

          {Math.abs(clearanceGainVsV31) > 0.005 && (
            <span className="status-badge cyan" style={{ padding: '3px 9px', fontSize: 10 }}>
              v3.1 {liveSafetyState.baselineV31ClearanceMm.toFixed(3)} mm →{' '}
              {liveSafetyState.clearanceMm.toFixed(3)} mm (
              {clearanceGainVsV31 >= 0 ? '+' : ''}
              {clearanceGainVsV31.toFixed(3)} mm)
            </span>
          )}
        </div>
      </div>

      {/* Main Three.js Viewport */}
      <div className="stage-canvas-wrap" style={{ height }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        {/* WebGL Context Lost Recovery Overlay (DB-06) */}
        {webglContextLost && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 25,
              background: 'var(--bg-card-strong)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: 24,
              textAlign: 'center'
            }}
          >
            <AlertTriangle size={28} style={{ color: 'var(--amber)' }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
              WebGL Graphics Context Paused by Browser
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 420 }}>
              Click below to immediately re-initialize the 5-DOF URDF studio stage and PBR environment.
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '8px 16px', fontSize: 12.5 }}
              onClick={() => setSceneRebuildNonce((n) => n + 1)}
            >
              <RotateCcw size={14} /> Restore 3D Studio Stage
            </button>
          </div>
        )}

        {/* Top-Left Verdict & Active Story Overlay */}
        <div className="stage-hud-top-left">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <div className={`status-badge ${verdictBadgeClass}`} style={{ width: 'fit-content' }}>
              {liveSafetyState.verdict === 'REFUSE' ? (
                <ShieldAlert size={14} />
              ) : liveSafetyState.verdict === 'PASS' || liveSafetyState.verdict === 'UNLOCK' ? (
                <ShieldCheck size={14} />
              ) : (
                <Sparkles size={14} />
              )}
              <span>{liveSafetyState.badge}</span>
            </div>

            {activePreset.fdi && (
              <div
                className="status-badge amber"
                style={{ width: 'fit-content', fontSize: 10, padding: '3px 8px' }}
                title="Dentist-defined trajectories and clinical validation are pending"
              >
                SYNTHETIC ENGINEERING STUDY · NOT CLINICAL VALIDATION
              </div>
            )}

            {autoTour && (
              <div
                className="status-badge emerald"
                style={{ width: 'fit-content', fontSize: 10.5, padding: '4px 10px' }}
              >
                <span className="pulse-dot" style={{ background: 'var(--emerald)' }} />
                <span>
                  AUTO-TOUR {autoTourIndex + 1}/{AUTO_TOUR_BEATS.length} ·{' '}
                  {AUTO_TOUR_BEATS[autoTourIndex]?.shortTitle} (6s)
                </span>
              </div>
            )}
          </div>

          {!compact && !jointDrawerOpen && (
            <div className="glass-panel-sm" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                {activePreset.title}
              </div>
              <div style={{ fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                {activePreset.narrative}
              </div>
              {hardwareProfile !== 'v31_frozen' && (
                <div
                  className="mono"
                  style={{
                    marginTop: 7,
                    padding: '5px 8px',
                    borderRadius: 8,
                    background: 'var(--cyan-soft)',
                    border: '1px solid var(--border-glow)',
                    fontSize: 10,
                    color: 'var(--cyan)'
                  }}
                >
                  ◆ {activeHwMeta.shortLabel} · {burrLengthMm}.0 mm burr (ghost wireframe = v3.1)
                </div>
              )}
              {liveSafetyState.blockingPair && (
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: '6px 8px',
                    borderRadius: 8,
                    background: 'var(--crimson-soft)',
                    border: '1px solid var(--crimson)',
                    fontSize: 10.5,
                    color: 'var(--crimson)'
                  }}
                >
                  ▲ {liveSafetyState.blockingPair}
                </div>
              )}
            </div>
          )}

          {/* Inline Live Joint Override Drawer (J1..J5 Direct Jog) */}
          {jointDrawerOpen && (
            <div
              className="glass-panel-sm"
              style={{
                padding: '12px 14px',
                borderColor: manualOverride ? 'var(--border-glow)' : 'var(--border-subtle)',
                width: 315
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sliders size={13} style={{ color: 'var(--cyan)' }} />
                  <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--cyan)' }}>
                    LIVE J1–J5 OVERRIDE
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  {manualOverride && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '2px 7px', fontSize: 10 }}
                      onClick={resetManualJoints}
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: 3 }}
                    onClick={() => setJointDrawerOpen(false)}
                    aria-label="Close joint override drawer"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {ACTIVE_JOINTS.map((joint, idx) => {
                  const valSi = manualOverride ? manualJoints[idx] : liveJoints[idx];
                  const isRev = joint.type === 'revolute';
                  const displayVal = isRev ? (valSi * 180) / Math.PI : valSi * 1000;
                  const step = 0.5;
                  return (
                    <div key={joint.label}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 2 }}>
                        <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {joint.label} · {joint.semanticName}
                        </span>
                        <span className="mono" style={{ color: 'var(--cyan)', fontWeight: 700 }}>
                          {formatJointDisplay(joint, valSi)}
                        </span>
                      </div>
                      <input
                        type="range"
                        className="studio-slider"
                        min={joint.lowerDisplay}
                        max={joint.upperDisplay}
                        step={step}
                        value={Math.max(joint.lowerDisplay, Math.min(joint.upperDisplay, displayVal))}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          const si = isRev ? (v * Math.PI) / 180 : v / 1000;
                          handleManualJointChange(idx, si);
                        }}
                        style={{ width: '100%' }}
                      />
                    </div>
                  );
                })}
              </div>

              <div
                className="mono"
                style={{
                  marginTop: 9,
                  paddingTop: 7,
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: 10,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between'
                }}
              >
                <span>TCP (base_link mm)</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  {liveTcpMm[0].toFixed(1)}, {liveTcpMm[1].toFixed(1)}, {liveTcpMm[2].toFixed(1)}
                </span>
              </div>
            </div>
          )}

          {hoveredTooth && (
            <div
              className="mono"
              style={{
                padding: '6px 10px',
                borderRadius: 10,
                background: 'var(--bg-card-strong)',
                border: '1px solid var(--border-glow)',
                color: 'var(--text-primary)',
                fontSize: 11,
                width: 'fit-content'
              }}
            >
              Click to inspect: {hoveredTooth}
            </div>
          )}
        </div>

        {/* Top-Right Live Clearance & Joint Telemetry HUD */}
        <div className="stage-hud-top-right">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)', letterSpacing: '0.07em', fontWeight: 600 }}>
              {hardwareProfile === 'v32_frustum'
                ? 'V3.2 FRUSTUM TELEMETRY'
                : hardwareProfile === 'v31_minus3mm'
                  ? 'V3.1 (−3 mm) TELEMETRY'
                  : 'V3.1 URDF TELEMETRY'}
            </span>
            <span
              className="mono"
              style={{
                fontSize: 10.5,
                color:
                  activePhase === 'FAIL-CLOSED HALT'
                    ? 'var(--crimson)'
                    : activePhase === 'P3 · MILLING'
                      ? 'var(--emerald)'
                      : 'var(--cyan)',
                fontWeight: 700
              }}
            >
              {activePhase}
            </span>
          </div>

          {/* Clearance Gauge — DB-02 reconciled: minClearanceMm + deficitMm === 1.000 mm */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: liveSafetyState.isCollision ? 'var(--crimson-soft)' : 'var(--emerald-soft)',
              border: `1px solid ${liveSafetyState.isCollision ? 'var(--crimson)' : 'var(--emerald)'}`,
              marginBottom: 8
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 600 }}>Min Clearance</span>
              <span
                className="mono"
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: liveSafetyState.isCollision ? 'var(--crimson)' : 'var(--emerald)'
                }}
              >
                {liveSafetyState.clearanceMm.toFixed(3)} mm
              </span>
            </div>
            <div
              className="mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 10,
                color: 'var(--text-secondary)',
                marginTop: 3
              }}
            >
              <span>
                {clearanceDeltaVsFloor < 0
                  ? `Deficit: ${Math.abs(clearanceDeltaVsFloor).toFixed(3)} mm`
                  : `Margin: +${clearanceDeltaVsFloor.toFixed(3)} mm`}
              </span>
              <span>Floor: 1.000 mm</span>
            </div>
            <div
              className="mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 10,
                color: 'var(--text-muted)',
                marginTop: 2
              }}
            >
              <span>{manualOverride ? 'LIVE JOG' : activePreset.fdi ? `FDI ${activePreset.fdi}` : 'HOME'}</span>
              <span>{burrLengthMm}.0 mm burr</span>
            </div>
          </div>

          {/* Live TCP Coordinates Strip */}
          <div
            className="mono"
            style={{
              padding: '5px 8px',
              borderRadius: 8,
              background: 'var(--bg-surface-muted)',
              border: '1px solid var(--border-subtle)',
              fontSize: 10,
              color: 'var(--text-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 8
            }}
          >
            <span>TCP mm</span>
            <span style={{ color: 'var(--cyan)', fontWeight: 600 }}>
              X {liveTcpMm[0].toFixed(1)} · Y {liveTcpMm[1].toFixed(1)} · Z {liveTcpMm[2].toFixed(1)}
            </span>
          </div>

          {/* 5-DOF Joint Readouts */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
            {ACTIVE_JOINTS.map((joint, idx) => (
              <div
                key={joint.label}
                style={{
                  padding: '6px 8px',
                  borderRadius: 9,
                  background: 'var(--bg-surface-muted)',
                  border: `1px solid ${manualOverride ? 'var(--border-glow)' : 'var(--border-subtle)'}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {joint.label}
                  <span style={{ fontSize: 9, marginLeft: 3 }}>({joint.type === 'revolute' ? 'R' : 'P'})</span>
                </span>
                <span className="mono" style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {formatJointDisplay(joint, liveJoints[idx])}
                </span>
              </div>
            ))}
            <div
              style={{
                padding: '6px 8px',
                borderRadius: 9,
                background: 'var(--bg-surface-muted)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>TMJ</span>
              <span
                className="mono"
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color:
                    jawOpeningMm > 45
                      ? 'var(--crimson)'
                      : jawOpeningMm > HARD_CLINICAL_OPENING_CAP_MM
                        ? 'var(--amber)'
                        : 'var(--cyan)'
                }}
              >
                {jawOpeningMm.toFixed(1)} mm
              </span>
            </div>
          </div>

          {/* Interactive TMJ Jaw Opening Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 4 }}>
              <span style={{ color: 'var(--text-secondary)' }}>TMJ Jaw Opening</span>
              <span
                className="mono"
                style={{
                  color:
                    jawOpeningMm > HARD_CLINICAL_OPENING_CAP_MM
                      ? 'var(--amber)'
                      : 'var(--text-primary)',
                  fontWeight: 600
                }}
              >
                {jawOpeningMm.toFixed(1)} mm{' '}
                {jawOpeningMm === 0
                  ? '(Closed)'
                  : jawOpeningMm === 40
                    ? '(Hard Cap)'
                    : jawOpeningMm > HARD_CLINICAL_OPENING_CAP_MM
                      ? '(Non-Clinical)'
                      : '(< 40 Cap)'}
              </span>
            </div>
            <input
              type="range"
              className="studio-slider"
              min={0}
              max={50}
              step={0.5}
              value={jawOpeningMm}
              onChange={(e) => {
                stopAutoTour();
                setJawOpeningMm(parseFloat(e.target.value));
              }}
              style={{ width: '100%' }}
            />
            <div
              className="mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 9.5,
                color: 'var(--text-muted)',
                marginTop: 2
              }}
            >
              <span>0 closed</span>
              <span style={{ color: 'var(--cyan)' }}>40 hard cap</span>
              <span style={{ color: 'var(--amber)' }}>&gt;40 non-clinical</span>
              <span style={{ color: 'var(--crimson)' }}>50</span>
            </div>
          </div>
        </div>

        {/* Bottom Floating Control Bar */}
        <div className="stage-hud-bottom" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          {/* Expandable Surgical X-Ray Longitudinal Slice Slider Strip */}
          {xrayEnabled && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 8,
                borderBottom: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <ScanLine size={13} style={{ color: 'var(--cyan)' }} />
                <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--cyan)' }}>
                  X-RAY SLICE (base_link X)
                </span>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-primary)', fontWeight: 600 }}>
                  {xraySliceMm.toFixed(1)} mm
                </span>
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                  ({describeXrayDepth(xraySliceMm)})
                </span>
              </div>

              <div style={{ flex: '1 1 180px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  Posterior -105
                </span>
                <input
                  type="range"
                  className="studio-slider"
                  aria-label="X-Ray longitudinal slice plane depth in millimeters"
                  min={-105}
                  max={-30}
                  step={0.5}
                  value={xraySliceMm}
                  onChange={(e) => setXraySliceMm(parseFloat(e.target.value))}
                  style={{ width: '100%' }}
                />
                <span className="mono" style={{ fontSize: 9.5, color: 'var(--cyan)', whiteSpace: 'nowrap' }}>
                  Labial -30
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {[
                  { label: 'Portal', mm: -41.0 },
                  { label: 'Pinch -48', mm: -48.0 },
                  { label: 'Incisors', mm: -64.0 },
                  { label: 'Roots', mm: -82.0 }
                ].map((snap) => (
                  <button
                    key={snap.label}
                    type="button"
                    className={`btn-ghost ${Math.abs(xraySliceMm - snap.mm) < 1.0 ? 'active-toggle' : ''}`}
                    style={{ padding: '3px 7px', fontSize: 10 }}
                    onClick={() => setXraySliceMm(snap.mm)}
                  >
                    {snap.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn-ghost ${isPlaying ? 'active-toggle' : ''}`}
                style={{
                  padding: '7px 13px',
                  fontSize: 12,
                  borderColor: liveSafetyState.isCollision ? 'var(--crimson)' : undefined
                }}
                onClick={() => {
                  stopAutoTour();
                  if (manualOverride) setManualOverride(false);
                  setIsPlaying((p) => !p);
                }}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                {isPlaying ? 'Pause 4-Phase' : 'Play P1→P4 Trajectory'}
              </button>

              <button
                type="button"
                className={`btn-ghost ${xrayEnabled ? 'active-toggle' : ''}`}
                style={{
                  padding: '7px 11px',
                  fontSize: 11.5,
                  borderColor: xrayEnabled ? 'var(--cyan)' : undefined
                }}
                onClick={() => setXrayEnabled((v) => !v)}
                title="Toggle 3D Surgical X-Ray Longitudinal Clipping Plane"
              >
                <ScanLine size={13} /> {xrayEnabled ? 'X-Ray Slice (ON)' : 'X-Ray Slice'}
              </button>

              <button
                type="button"
                className={`btn-ghost ${jointDrawerOpen ? 'active-toggle' : ''}`}
                style={{
                  padding: '7px 11px',
                  fontSize: 11.5,
                  borderColor: manualOverride ? 'var(--cyan)' : undefined
                }}
                onClick={() => setJointDrawerOpen((v) => !v)}
              >
                <Sliders size={13} /> {manualOverride ? 'Jog J1–J5 (Active)' : 'Jog J1–J5'}
              </button>

              <button
                type="button"
                className={`btn-ghost ${showTriads ? 'active-toggle' : ''}`}
                style={{ padding: '7px 10px', fontSize: 11.5 }}
                onClick={() => setShowTriads((v) => !v)}
              >
                <Axis3d size={13} /> Triads
              </button>

              <button
                type="button"
                className={`btn-ghost ${showSafetyHalo ? 'active-toggle' : ''}`}
                style={{ padding: '7px 10px', fontSize: 11.5 }}
                onClick={() => setShowSafetyHalo((v) => !v)}
              >
                <Radar size={13} /> 1.0mm Halo
              </button>

              <button
                type="button"
                className={`btn-ghost ${showFiducials ? 'active-toggle' : ''}`}
                style={{ padding: '7px 10px', fontSize: 11.5 }}
                onClick={() => setShowFiducials((v) => !v)}
              >
                <Crosshair size={13} /> Fiducials
              </button>

              <button
                type="button"
                className={`btn-ghost ${showTrajectory ? 'active-toggle' : ''}`}
                style={{ padding: '7px 10px', fontSize: 11.5 }}
                onClick={() => setShowTrajectory((v) => !v)}
              >
                <Route size={13} /> Ribbon
              </button>
            </div>

            <div
              className="mono"
              style={{
                fontSize: 10.5,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <AlertTriangle size={12} style={{ color: 'var(--amber)' }} />
              <span>Drag orbit · Scroll zoom · Click glowing FDI marker</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RobotScene3D;
