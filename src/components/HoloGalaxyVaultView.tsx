import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  ImageDown,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AppState, ClubMeta, StarWarsTheme } from '../types';
import { computeCoefficientRankings, formatMoneyGained, getWantedStars } from '../utils/analytics';
import { getClubMeta, getDistrictLabel } from '../utils/clubIdentity';
import { downloadCanvasPng } from '../utils/imageExport';
import { playHoloClick, playHoloProjector } from '../utils/starWarsAudio';
import { ClubCrest } from './ClubCrest';
import { WantedStars } from './StarWarsHud';

interface HoloGalaxyVaultViewProps {
  state: AppState;
  theme: StarWarsTheme;
  soundEnabled: boolean;
  onInspectClub: (clubName: string) => void;
}

type ViewportMode = 'galaxy' | 'vault';
type RenderFinish = 'hologram' | 'beskar';

interface StarNodeData {
  name: string;
  meta: ClubMeta;
  coef: number;
  prem: number;
  ucl: number;
  cup: number;
  shield: number;
  totalTrophies: number;
  position: [number, number, number];
  isDemo?: boolean;
}

const SECTOR_RING_RADIUS: Record<string, [number, number]> = {
  'Core Worlds': [1.6, 3.0],
  'Mid Rim': [3.3, 4.8],
  'Outer Rim': [5.2, 7.0],
  'Hutt Space': [4.6, 6.2],
  'Unknown Regions': [6.6, 8.2],
};

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getThemeHex(theme: StarWarsTheme) {
  if (theme === 'empire') {
    return {
      bg: 0x170e18,
      holo: 0xff7b7b,
      primary: 0xffc857,
      accent: 0x3ee6a8,
    };
  }
  if (theme === 'holonet') {
    return {
      bg: 0x0b0717,
      holo: 0x26e5ff,
      primary: 0xff3ea5,
      accent: 0x8b5cf6,
    };
  }
  return {
    bg: 0x160d24,
    holo: 0xff4fa3,
    primary: 0xff926b,
    accent: 0x7b6cf6,
  };
}

/**
 * Custom GLSL Hologram Shader with Fresnel rim glow, animated horizontal scanlines,
 * and subtle chromatic RGB edge separation.
 */
function createHologramShaderMaterial(
  hexColor: number,
  opacity = 0.85,
  wireframe = false
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    wireframe,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewDir;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewDir;

      void main() {
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.2);
        float scan = 0.72 + 0.28 * sin(vWorldPos.y * 42.0 - uTime * 4.5);
        float shimmer = 0.92 + 0.08 * sin(uTime * 12.0 + vWorldPos.x * 6.0);

        // Subtle chromatic edge fringing along Fresnel rim
        vec3 chroma = vec3(
          uColor.r + fresnel * 0.22,
          uColor.g + fresnel * 0.35,
          min(1.0, uColor.b + fresnel * 0.45)
        );

        vec3 col = mix(uColor * 0.55, chroma * 1.45, fresnel) * scan * shimmer;
        float alpha = clamp((0.24 + fresnel * 0.76) * uOpacity * scan, 0.06, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Volumetric holographic emitter light cone projecting upward from the bridge holotable.
 */
function createVolumetricConeMaterial(hexColor: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(hexColor) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float verticalFade = smoothstep(1.0, 0.0, vUv.y) * smoothstep(0.0, 0.14, vUv.y);
        float beamLines = 0.78 + 0.22 * sin(vUv.x * 62.8318 + uTime * 1.4);
        float scan = 0.85 + 0.15 * sin(vUv.y * 28.0 - uTime * 3.0);
        float alpha = verticalFade * beamLines * scan * 0.16;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function createContactGlowTexture(hexColor: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(hexColor);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.65)`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},0.18)`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the 4 multi-part composite procedural Star Wars trophies as distinct THREE.Group hierarchies
 * with bottom-center pivots grounded at y = 0.
 */
function buildProceduralTrophies(
  finish: RenderFinish,
  themeHex: ReturnType<typeof getThemeHex>,
  counts: { prem: number; ucl: number; cup: number; shield: number },
  holoShaders: THREE.ShaderMaterial[]
): THREE.Group {
  const root = new THREE.Group();

  const makeMat = (color: number, metalness: number, roughness: number, active: boolean) => {
    if (finish === 'hologram') {
      const m = createHologramShaderMaterial(active ? color : themeHex.holo, active ? 0.92 : 0.34);
      holoShaders.push(m);
      return m;
    }
    return new THREE.MeshPhysicalMaterial({
      color: active ? color : 0x334155,
      metalness: active ? metalness : 0.45,
      roughness: active ? roughness : 0.65,
      clearcoat: active ? 0.6 : 0.1,
      emissive: new THREE.Color(active ? color : 0x000000),
      emissiveIntensity: active ? 0.12 : 0,
    });
  };

  const plinthMat =
    finish === 'hologram'
      ? (() => {
          const m = createHologramShaderMaterial(themeHex.holo, 0.52);
          holoShaders.push(m);
          return m;
        })()
      : new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.72,
          roughness: 0.42,
        });

  const addBasePlinth = (grp: THREE.Group, accentColor: number, active: boolean) => {
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.24, 8), plinthMat);
    step1.position.y = 0.12;
    step1.castShadow = true;
    step1.receiveShadow = true;
    grp.add(step1);

    const step2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.64, 0.18, 8),
      makeMat(accentColor, 0.92, 0.2, active)
    );
    step2.position.y = 0.33;
    step2.castShadow = true;
    grp.add(step2);
  };

  // 1. Vice City Elite Division Crown Cup
  const premGrp = new THREE.Group();
  const premActive = counts.prem > 0;
  addBasePlinth(premGrp, 0xff926b, premActive);
  const premGold = makeMat(0xffc857, 0.96, 0.16, premActive);
  const premAccent = makeMat(0xff4fa3, 0.85, 0.25, premActive);
  const premProfile = [
    new THREE.Vector2(0.01, 0.42),
    new THREE.Vector2(0.32, 0.44),
    new THREE.Vector2(0.14, 0.72),
    new THREE.Vector2(0.18, 1.15),
    new THREE.Vector2(0.56, 1.55),
    new THREE.Vector2(0.66, 2.25),
    new THREE.Vector2(0.58, 2.34),
    new THREE.Vector2(0.48, 1.68),
    new THREE.Vector2(0.01, 1.58),
  ];
  const premCup = new THREE.Mesh(new THREE.LatheGeometry(premProfile, 24), premGold);
  premCup.castShadow = true;
  premGrp.add(premCup);

  [-1, 1].forEach((side) => {
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.045, 10, 24, Math.PI * 1.15),
      premGold
    );
    handle.position.set(side * 0.56, 1.88, 0);
    handle.rotation.z = side > 0 ? -Math.PI * 0.55 : Math.PI * 0.42;
    premGrp.add(handle);
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.032, 10, 32), premAccent);
  halo.position.y = 2.58;
  halo.rotation.x = Math.PI / 2;
  premGrp.add(halo);
  premGrp.position.set(-3.3, 0, 0.2);
  premGrp.userData = { trophyId: 'premier', spinSpeed: 0.45 };
  root.add(premGrp);

  // 2. Leonida State Heist Diamond Vault Trophy
  const uclGrp = new THREE.Group();
  const uclActive = counts.ucl > 0;
  addBasePlinth(uclGrp, 0xff4fa3, uclActive);
  const uclChrome = makeMat(0xf8fafc, 0.98, 0.14, uclActive);
  const uclCoreMat = makeMat(0xff4fa3, 0.7, 0.15, uclActive);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 1.25, 12), uclChrome);
  spire.position.y = 1.04;
  uclGrp.add(spire);

  const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.042, 12, 36), uclChrome);
  orbit1.position.y = 2.02;
  orbit1.rotation.set(0.45, 0.3, 0.35);
  uclGrp.add(orbit1);

  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.036, 12, 36), uclCoreMat);
  orbit2.position.y = 2.02;
  orbit2.rotation.set(-0.55, -0.4, -0.4);
  uclGrp.add(orbit2);

  const diamondCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), uclCoreMat);
  diamondCore.position.y = 2.02;
  diamondCore.scale.set(0.85, 1.35, 0.85);
  uclGrp.add(diamondCore);

  uclGrp.position.set(-1.1, 0, -0.35);
  uclGrp.userData = { trophyId: 'ucl', spinSpeed: 0.55 };
  root.add(uclGrp);

  // 3. Sprunk Cup Emerald Chalice
  const cupGrp = new THREE.Group();
  const cupActive = counts.cup > 0;
  addBasePlinth(cupGrp, 0x3ee6a8, cupActive);
  const sprunkGold = makeMat(0x3ee6a8, 0.9, 0.22, cupActive);
  const sprunkAccent = makeMat(0xff926b, 0.65, 0.2, cupActive);

  const gobletProfile = [
    new THREE.Vector2(0.01, 0.42),
    new THREE.Vector2(0.36, 0.44),
    new THREE.Vector2(0.16, 0.85),
    new THREE.Vector2(0.26, 1.2),
    new THREE.Vector2(0.15, 1.4),
    new THREE.Vector2(0.52, 1.85),
    new THREE.Vector2(0.58, 2.38),
    new THREE.Vector2(0.46, 2.38),
    new THREE.Vector2(0.36, 1.75),
    new THREE.Vector2(0.01, 1.65),
  ];
  const goblet = new THREE.Mesh(new THREE.LatheGeometry(gobletProfile, 16), sprunkGold);
  cupGrp.add(goblet);

  const jewelRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.048, 10, 24), sprunkAccent);
  jewelRing.position.y = 2.02;
  jewelRing.rotation.x = Math.PI / 2;
  cupGrp.add(jewelRing);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 6), sprunkAccent);
  collar.position.y = 1.18;
  cupGrp.add(collar);

  cupGrp.position.set(1.1, 0, -0.35);
  cupGrp.userData = { trophyId: 'cup', spinSpeed: 0.48 };
  root.add(cupGrp);

  // 4. Vice Super Shield
  const shieldGrp = new THREE.Group();
  const shieldActive = counts.shield > 0;
  addBasePlinth(shieldGrp, 0x26e5ff, shieldActive);
  const shieldSteel = makeMat(0xcbd5e1, 0.95, 0.18, shieldActive);
  const shieldPlasma = makeMat(0x26e5ff, 0.72, 0.22, shieldActive);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), shieldSteel);
  post.position.y = 0.7;
  shieldGrp.add(post);

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.95);
  shieldShape.lineTo(0.68, 0.56);
  shieldShape.lineTo(0.56, -0.28);
  shieldShape.lineTo(0, -0.82);
  shieldShape.lineTo(-0.56, -0.28);
  shieldShape.lineTo(-0.68, 0.56);
  shieldShape.closePath();

  const shieldPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    }),
    shieldSteel
  );
  shieldPlate.position.set(0, 1.66, -0.07);
  shieldGrp.add(shieldPlate);

  const coreDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.24, 16), shieldPlasma);
  coreDisc.rotation.x = Math.PI / 2;
  coreDisc.position.set(0, 1.68, 0.03);
  shieldGrp.add(coreDisc);

  // Twin Podracer turbine accent fins
  [-1, 1].forEach((side) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.62, 10), shieldPlasma);
    pod.position.set(side * 0.72, 1.48, 0.02);
    pod.rotation.z = side * 0.18;
    shieldGrp.add(pod);
  });

  shieldGrp.position.set(3.3, 0, 0.2);
  shieldGrp.userData = { trophyId: 'shield', spinSpeed: 0.42 };
  root.add(shieldGrp);

  return root;
}

export const HoloGalaxyVaultView: React.FC<HoloGalaxyVaultViewProps> = ({
  state,
  theme,
  soundEnabled,
  onInspectClub,
}) => {
  const [mode, setMode] = useState<ViewportMode>('galaxy');
  const [finish, setFinish] = useState<RenderFinish>('hologram');
  const [selectedClub, setSelectedClub] = useState<string>('ALL');
  const [hoveredNode, setHoveredNode] = useState<StarNodeData | null>(null);
  const [focusedNode, setFocusedNode] = useState<StarNodeData | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const themeRef = useRef(theme);
  const soundRef = useRef(soundEnabled);
  themeRef.current = theme;
  soundRef.current = soundEnabled;

  // Build real club nodes from archive standings + registry
  const coefRows = useMemo(() => computeCoefficientRankings(state), [state]);

  const starNodes: StarNodeData[] = useMemo(() => {
    const coefMap = new Map(coefRows.map((c) => [c.name, c]));
    const names = Array.from(
      new Set([...state.clubsData, ...coefRows.map((c) => c.name)])
    ).filter(Boolean);

    const effectiveNames =
      names.length > 0
        ? names
        : [
            'OCEAN BEACH FC',
            'STARFISH ISLAND',
            'DOWNTOWN VICE',
            'PORT GELLHORN SC',
            'LITTLE CUBA CF',
            'VICE KEYS UNITED',
            'GRASSRIVERS ATHLETIC',
            'WASHINGTON BEACH',
          ];
    const isDemo = names.length === 0;

    return effectiveNames.map((name, idx) => {
      const meta = getClubMeta(name, state.clubMeta);
      const stats = coefMap.get(name);
      const [rMin, rMax] = SECTOR_RING_RADIUS[meta.sector] || [2.4, 6.2];
      // Deterministic golden-angle orbital placement within the club's galactic sector
      const angle = idx * 2.39996 + (name.charCodeAt(0) % 7) * 0.22;
      const frac = ((idx * 37) % 100) / 100;
      const radius = rMin + frac * (rMax - rMin);
      const prem = stats?.premier ?? 0;
      const ucl = stats?.ucl ?? 0;
      const cup = stats?.cup ?? 0;
      const shield = stats?.shield ?? 0;
      const totalTrophies = prem + ucl + cup + shield;
      const coef = stats?.coefficient ?? 0;
      const elevation = 0.75 + Math.min(2.4, totalTrophies * 0.24 + (idx % 3) * 0.26);

      return {
        name,
        meta,
        coef,
        prem,
        ucl,
        cup,
        shield,
        totalTrophies,
        position: [Math.cos(angle) * radius, elevation, Math.sin(angle) * radius],
        isDemo,
      };
    });
  }, [state.clubsData, state.clubMeta, coefRows]);

  const vaultTrophyCounts = useMemo(() => {
    if (selectedClub === 'ALL') {
      const totals = coefRows.reduce(
        (acc, r) => ({
          prem: acc.prem + r.premier,
          ucl: acc.ucl + r.ucl,
          cup: acc.cup + r.cup,
          shield: acc.shield + r.shield,
        }),
        { prem: 0, ucl: 0, cup: 0, shield: 0 }
      );
      // If archive is completely empty, illuminate showcase trophies so the 3D vault shines
      const sum = totals.prem + totals.ucl + totals.cup + totals.shield;
      return sum > 0 ? totals : { prem: 1, ucl: 1, cup: 1, shield: 1 };
    }
    const found = coefRows.find((r) => r.name === selectedClub);
    return {
      prem: found?.premier ?? 0,
      ucl: found?.ucl ?? 0,
      cup: found?.cup ?? 0,
      shield: found?.shield ?? 0,
    };
  }, [coefRows, selectedClub]);

  // Keyboard shortcut H to collapse/expand bottom dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Main WebGL Three.js scene lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const themeHex = getThemeHex(theme);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(themeHex.bg);
    scene.fog = new THREE.FogExp2(themeHex.bg, 0.032);
    sceneRef.current = scene;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(420, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 160);
    camera.position.set(0, mode === 'galaxy' ? 6.8 : 3.4, mode === 'galaxy' ? 11.4 : 8.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    // Mandatory Studio RoomEnvironment for crisp metallic PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Rig
    const hemiLight = new THREE.HemisphereLight(themeHex.holo, 0x050914, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4d6, 2.2);
    keyLight.position.set(6, 11, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(themeHex.holo, 1.5);
    rimLight.position.set(-7, 5, -8);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, mode === 'galaxy' ? 0.6 : 1.25, 0);
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    const holoShaders: THREE.ShaderMaterial[] = [];
    const disposableTextures: THREE.Texture[] = [envRT.texture];

    // Grounded Holographic Bridge Emitter Dais (shared across both modes)
    const daisGroup = new THREE.Group();
    const baseRingMat = new THREE.MeshStandardMaterial({
      color: 0x1e1330,
      metalness: 0.78,
      roughness: 0.36,
    });
    const emitterRimMat = createHologramShaderMaterial(themeHex.holo, 0.78);
    holoShaders.push(emitterRimMat);

    const daisRadius = mode === 'galaxy' ? 8.8 : 5.4;
    const daisBody = new THREE.Mesh(
      new THREE.CylinderGeometry(daisRadius, daisRadius + 0.35, 0.32, 32),
      baseRingMat
    );
    daisBody.position.y = -0.18;
    daisBody.receiveShadow = true;
    daisGroup.add(daisBody);

    // Concentric holographic sector rings (offset on Y to prevent Z-fighting)
    const ringRadii = mode === 'galaxy' ? [2.2, 4.1, 6.2, 8.4] : [1.8, 3.6, 5.1];
    ringRadii.forEach((r, idx) => {
      const ringGeo = new THREE.RingGeometry(r - 0.035, r + 0.035, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx === ringRadii.length - 1 ? themeHex.primary : themeHex.holo,
        transparent: true,
        opacity: idx === ringRadii.length - 1 ? 0.6 : 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.02 + idx * 0.002;
      daisGroup.add(ringMesh);
    });

    // Soft radial contact projection glow plane
    const glowTex = createContactGlowTexture(themeHex.holo);
    disposableTextures.push(glowTex);
    const glowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(daisRadius * 2.1, daisRadius * 2.1),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.6,
      })
    );
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = 0.015;
    daisGroup.add(glowPlane);

    // Volumetric Upward Holographic Projection Cone
    const coneMat = createVolumetricConeMaterial(themeHex.holo);
    holoShaders.push(coneMat);
    const coneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(daisRadius * 0.96, daisRadius * 0.32, 4.8, 36, 1, true),
      coneMat
    );
    coneMesh.position.y = 2.4;
    daisGroup.add(coneMesh);

    scene.add(daisGroup);

    // Ambient 3D Spiral Galaxy Star Particles
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1100;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const c1 = new THREE.Color(themeHex.holo);
    const c2 = new THREE.Color(themeHex.primary);
    const c3 = new THREE.Color(0xffffff);

    for (let i = 0; i < starCount; i++) {
      const arm = i % 3;
      const dist = 1.1 + Math.pow(Math.random(), 0.72) * 10.5;
      const theta = arm * ((Math.PI * 2) / 3) + dist * 0.55 + (Math.random() - 0.5) * 0.75;
      starPos[i * 3] = Math.cos(theta) * dist;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * (mode === 'galaxy' ? 1.8 : 4.2) + 1.2;
      starPos[i * 3 + 2] = Math.sin(theta) * dist;

      const pick = i % 5 === 0 ? c2 : i % 3 === 0 ? c3 : c1;
      starColors[i * 3] = pick.r;
      starColors[i * 3 + 1] = pick.g;
      starColors[i * 3 + 2] = pick.b;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.09,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const galaxyPoints = new THREE.Points(starGeo, starMat);
    scene.add(galaxyPoints);

    // Clickable meshes for Raycasting in Galaxy Mode
    const clickableNodes: THREE.Object3D[] = [];
    const nodeGroups: THREE.Group[] = [];
    let trophyRoot: THREE.Group | null = null;

    if (mode === 'galaxy') {
      // Build composite multi-part Star System Node for each club
      starNodes.forEach((node) => {
        const grp = new THREE.Group();
        const [nx, ny, nz] = node.position;
        grp.position.set(nx, 0, nz);

        const primaryHex = new THREE.Color(node.meta.primaryColor).getHex();
        const secHex = new THREE.Color(node.meta.secondaryColor).getHex();
        const sphereRadius = 0.24 + Math.min(0.28, node.totalTrophies * 0.03);

        // 1. Vertical anchor hologram stem from dais plane up to planet
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, ny, 8),
          new THREE.MeshBasicMaterial({
            color: primaryHex,
            transparent: true,
            opacity: 0.55,
          })
        );
        stem.position.y = ny / 2;
        grp.add(stem);

        // 2. Ground anchor ring on the holotable
        const anchorRing = new THREE.Mesh(
          new THREE.RingGeometry(0.14, 0.22, 20),
          new THREE.MeshBasicMaterial({
            color: primaryHex,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
          })
        );
        anchorRing.rotation.x = -Math.PI / 2;
        anchorRing.position.y = 0.03;
        grp.add(anchorRing);

        // 3. Planet Core (Hologram GLSL Fresnel Shader or Metallic PBR Sphere)
        const planetMat =
          finish === 'hologram'
            ? (() => {
                const m = createHologramShaderMaterial(primaryHex, 0.95);
                holoShaders.push(m);
                return m;
              })()
            : new THREE.MeshStandardMaterial({
                color: primaryHex,
                metalness: 0.55,
                roughness: 0.35,
                emissive: new THREE.Color(primaryHex),
                emissiveIntensity: 0.22,
              });
        const planet = new THREE.Mesh(new THREE.SphereGeometry(sphereRadius, 24, 24), planetMat);
        planet.position.y = ny;
        planet.userData = { nodeData: node };
        planet.layers.enable(1);
        grp.add(planet);

        // 4. Tilted Planetary Orbital Ring
        const orbitRing = new THREE.Mesh(
          new THREE.TorusGeometry(sphereRadius * 1.55, 0.022, 8, 32),
          new THREE.MeshBasicMaterial({
            color: secHex,
            transparent: true,
            opacity: 0.78,
          })
        );
        orbitRing.position.y = ny;
        orbitRing.rotation.set(Math.PI * 0.38, 0.4, 0.25);
        grp.add(orbitRing);

        // Invisible slightly larger raycast proxy sphere for effortless picking
        const hitProxy = new THREE.Mesh(
          new THREE.SphereGeometry(sphereRadius * 1.65, 12, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitProxy.position.y = ny;
        hitProxy.userData = { nodeData: node };
        hitProxy.layers.set(1);
        grp.add(hitProxy);

        clickableNodes.push(hitProxy);
        nodeGroups.push(grp);
        scene.add(grp);
      });
    } else {
      // 3D Holographic Trophy Vault Mode
      trophyRoot = buildProceduralTrophies(finish, themeHex, vaultTrophyCounts, holoShaders);
      scene.add(trophyRoot);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Throttled Raycasting on dedicated layer 1
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastHoverCheck = 0;

    const getHitNode = (ev: PointerEvent): StarNodeData | null => {
      if (mode !== 'galaxy' || clickableNodes.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableNodes, false);
      if (hits.length > 0) {
        return (hits[0].object.userData?.nodeData as StarNodeData) ?? null;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const hit = getHitNode(ev);
      setHoveredNode(hit);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };

    const onPointerClick = (ev: PointerEvent) => {
      const hit = getHitNode(ev);
      if (!hit) return;
      setFocusedNode(hit);
      playHoloProjector(soundRef.current);
      const [nx, ny, nz] = hit.position;
      const dir = new THREE.Vector3(nx, 0, nz).normalize();
      if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
      cameraGoalRef.current = {
        target: new THREE.Vector3(nx, ny, nz),
        pos: new THREE.Vector3(nx + dir.x * 3.4, ny + 1.9, nz + dir.z * 3.4),
      };
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onPointerClick);

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(420, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop with software-WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const stateVal = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && stateVal === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      for (let i = 0; i < holoShaders.length; i++) {
        holoShaders[i].uniforms.uTime.value = elapsed;
      }

      galaxyPoints.rotation.y += dt * 0.045;

      if (trophyRoot) {
        trophyRoot.children.forEach((child) => {
          const spd = (child.userData?.spinSpeed as number) || 0.45;
          child.rotation.y += dt * spd;
        });
      } else {
        nodeGroups.forEach((g, idx) => {
          const orbit = g.children[3];
          if (orbit) orbit.rotation.z = elapsed * (0.4 + (idx % 4) * 0.12);
        });
      }

      // Smooth damped camera focus transition
      if (cameraGoalRef.current) {
        const goal = cameraGoalRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 5.0, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 5.0, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 5.0, dt);

        if (
          camera.position.distanceTo(goal.pos) < 0.05 &&
          controls.target.distanceTo(goal.target) < 0.05
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onPointerClick);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [mode, finish, theme, starNodes, vaultTrophyCounts]);

  const handleResetCamera = () => {
    playHoloClick(theme, soundEnabled);
    setFocusedNode(null);
    cameraGoalRef.current = {
      pos: new THREE.Vector3(0, mode === 'galaxy' ? 6.8 : 3.4, mode === 'galaxy' ? 11.4 : 8.8),
      target: new THREE.Vector3(0, mode === 'galaxy' ? 0.6 : 1.25, 0),
    };
  };

  const handleSnapshotPng = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    playHoloClick(theme, soundEnabled);
    renderer.render(scene, camera);
    downloadCanvasPng(
      renderer.domElement,
      mode === 'galaxy' ? 'vice_city_3d_map.png' : 'vice_city_3d_trophy_vault.png'
    );
  };

  const activeCard = focusedNode || hoveredNode;

  return (
    <div className="space-y-4">
      {/* Main 3D WebGL Viewport Container (zero side panels occluding the scene) */}
      <div
        className="sw-panel-elevated relative w-full overflow-hidden rounded"
        style={{ height: 'min(74vh, 660px)', minHeight: 500 }}
      >
        {/* Dedicated Isolated Three.js Mount Container */}
        <div ref={mountRef} className="w-full h-full" />

        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#160d24] text-center p-6">
            <div>
              <div className="font-display text-base uppercase" style={{ color: 'var(--sw-primary)' }}>
                3D Viewport Paused
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--sw-muted)' }}>
                WebGL context was interrupted. Switch tabs or reload to restore the 3D Vice Map.
              </p>
            </div>
          </div>
        )}

        {/* Minimal Top-Left Contextual Overlay (solid rgba surface, no backdrop-blur over WebGL) */}
        <div
          className="absolute top-3 left-3 z-10 pointer-events-auto max-w-xs rounded-lg border border-[var(--sw-border-strong)] px-3.5 py-2.5"
          style={{ backgroundColor: 'rgba(22, 13, 36, 0.92)' }}
        >
          <div className="flex items-center gap-2">
            {mode === 'galaxy' ? (
              <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--sw-holo)' }} />
            ) : (
              <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--sw-primary)' }} />
            )}
            <span
              className="font-display text-sm tracking-wider uppercase"
              style={{ color: 'var(--sw-bright)' }}
            >
              {mode === 'galaxy' ? '3D Vice City District Map' : '3D Penthouse Trophy Vault'}
            </span>
          </div>

          {mode === 'galaxy' ? (
            activeCard ? (
              <div className="mt-2 pt-2 border-t border-[var(--sw-dim)] space-y-1.5">
                <div className="flex items-center gap-2">
                  <ClubCrest name={activeCard.name} overrideMeta={activeCard.meta} size={26} />
                  <div className="min-w-0">
                    <div
                      className="font-mono-tech text-xs font-bold truncate uppercase"
                      style={{ color: 'var(--sw-num)' }}
                    >
                      {activeCard.name}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--sw-holo)' }}>
                      {activeCard.meta.planet} · {getDistrictLabel(activeCard.meta.sector)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tech">
                  <span style={{ color: 'var(--sw-muted)' }}>
                    Cash: <strong className="sw-cash text-xs">{formatMoneyGained(activeCard.coef)}</strong>
                  </span>
                  <WantedStars stars={getWantedStars(activeCard.coef)} size="xs" />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono-tech">
                  <span style={{ color: 'var(--sw-muted)' }}>
                    Trophies: <strong style={{ color: 'var(--sw-num)' }}>{activeCard.totalTrophies}</strong>
                  </span>
                </div>
                {!activeCard.isDemo && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onInspectClub(activeCard.name)}
                      className="sw-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[10px] whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Club Dossier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClub(activeCard.name);
                        setMode('vault');
                        playHoloProjector(soundEnabled);
                      }}
                      className="sw-btn inline-flex items-center gap-1 px-2.5 py-1 text-[10px] whitespace-nowrap"
                    >
                      <Trophy className="w-3 h-3" />
                      Trophies
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--sw-muted)' }}>
                Drag to orbit · Scroll to zoom · Click any Leonida club node to focus and inspect cash &amp; silverware.
              </p>
            )
          ) : (
            <div className="mt-2 pt-2 border-t border-[var(--sw-dim)] grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono-tech">
              <span style={{ color: '#ffc857' }}>VC Elite: {vaultTrophyCounts.prem}</span>
              <span style={{ color: '#ff4fa3' }}>Heist: {vaultTrophyCounts.ucl}</span>
              <span style={{ color: '#3ee6a8' }}>Sprunk: {vaultTrophyCounts.cup}</span>
              <span style={{ color: '#26e5ff' }}>Shield: {vaultTrophyCounts.shield}</span>
            </div>
          )}
        </div>

        {/* Collapsible Unified Bottom Control Dock (Zero Center Occlusion) */}
        <div
          className="absolute left-1/2 bottom-3 z-10 flex flex-col items-center transition-transform duration-200"
          style={{
            transform: dockOpen
              ? 'translateX(-50%) translateY(0)'
              : 'translateX(-50%) translateY(calc(100% - 28px))',
            maxWidth: 'min(920px, 94%)',
          }}
        >
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-mono-tech uppercase tracking-wider rounded-t-md border border-b-0 border-[var(--sw-border-strong)] whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(22, 13, 36, 0.94)',
              color: 'var(--sw-primary)',
            }}
          >
            {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            {dockOpen ? 'Hide Controls (H)' : 'Show Controls (H)'}
          </button>

          <div
            className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-[var(--sw-border-strong)]"
            style={{
              backgroundColor: 'rgba(22, 13, 36, 0.94)',
              boxShadow: '0 8px 28px rgba(10, 4, 20, 0.72)',
            }}
          >
            {/* Mode Switch */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode('galaxy');
                  playHoloProjector(soundEnabled);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap ${
                  mode === 'galaxy' ? 'sw-btn-primary' : 'sw-btn'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Vice Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('vault');
                  playHoloProjector(soundEnabled);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap ${
                  mode === 'vault' ? 'sw-btn-primary' : 'sw-btn'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                Trophy Vault
              </button>
            </div>

            {/* Shader / Material Finish Toggle */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setFinish('hologram');
                  playHoloClick(theme, soundEnabled);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap ${
                  finish === 'hologram' ? 'sw-btn-confirm' : 'sw-btn'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Neon Glass
              </button>
              <button
                type="button"
                onClick={() => {
                  setFinish('beskar');
                  playHoloClick(theme, soundEnabled);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap ${
                  finish === 'beskar' ? 'sw-btn-confirm' : 'sw-btn'
                }`}
              >
                Chrome &amp; Gold
              </button>
            </div>

            {/* Vault Club Filter */}
            {mode === 'vault' && (
              <select
                aria-label="Filter Trophy Vault by club"
                value={selectedClub}
                onChange={(e) => {
                  setSelectedClub(e.target.value);
                  playHoloClick(theme, soundEnabled);
                }}
                className="sw-input px-2.5 py-1.5 text-xs font-mono-tech uppercase max-w-[180px]"
              >
                <option value="ALL">All-Time Leonida Vault</option>
                {coefRows.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.majorTotal + c.shield})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleResetCamera}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset View
            </button>

            <button
              type="button"
              onClick={handleSnapshotPng}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5" />
              Snapshot PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
