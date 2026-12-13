import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { CardRarity, ProjectCardData } from '../../data/site';
import type { DeckViewMode } from './boosterState';
import { DEMO_H, DEMO_W, type DemoSurface } from '../demos/surface';
import {
  ART_RECT,
  CARD_TEX_H,
  CARD_TEX_W,
  type CardPbrMaps,
  type CardTextures,
  MOVE_HIT_RECTS,
  createCardPbrMaps,
  createCardTextures,
  createSharedCardBack,
} from './cardTextures';
import {
  CARD_H,
  CARD_W,
  computeDeckScale,
  computePackScale,
  computePose,
  stackPose,
} from './deckLayout';
import {
  type DeformableShell,
  PACK_DIMS,
  applyTearDeformation,
  computePackPillowZ,
  createPackShell,
} from './packGeometry';
import type { SceneMaker } from './packArt';
import { createPackTextures, createStudioEnvironment } from './packTextures';
import { type ArtCadence, createArtCadence } from './artCadence';
import { createRenderScaleGovernor } from './renderScale';

interface DeckSyncState {
  readonly active: number;
  readonly layout: DeckViewMode;
  readonly flipped: ReadonlySet<number>;
  readonly dismissed?: ReadonlySet<number>;
  readonly direction?: 'next' | 'prev' | null;
  readonly dismissDir?: 1 | -1;
}

export interface PackScene3dHandle {
  triggerRip(): void;
  reset(): void;
  setCards(
    cards: readonly ProjectCardData[],
    surfaces: readonly (DemoSurface | null)[],
    options?: {
      readonly startOpened?: boolean;
      readonly activeIndex?: number;
      /** The sealed pack's number in the series (from 1); it picks the pack art on the wrapper. */
      readonly packNumber?: number;
    },
  ): void;
  syncDeck(state: DeckSyncState): void;
  dispose(): void;
}

interface PackScene3dOptions {
  readonly cards: readonly ProjectCardData[];
  /**
   * One canvas-backed demo per card; rendered as a texture on that card's art window. Called once,
   * when the scene builds its cards.
   */
  readonly surfaces: () => readonly (DemoSurface | null)[];
  /** Makes a card scene at a given resolution: the pack art on the wrapper is a picture of one. */
  readonly makeScene: SceneMaker;
  /** The first pack's number in the series (from 1); it picks the pack art on the wrapper. */
  readonly packNumber: number;
  /** Total cards in the full collector set (for authentic #01/16 card numbering). */
  readonly collectionTotal?: number;
  readonly onTearProgress?: (progress: number) => void;
  /** Fired once the cards have been presented and the deck is interactive. */
  readonly onOpened: () => void;
  readonly onFlick: (direction: 'next' | 'prev') => void;
  readonly onCardClick: (index: number) => void;
  readonly onSelect: (index: number) => void;
}

type ScenePhase = 'sealed' | 'ripping' | 'emerging' | 'presenting' | 'deck';

interface TearSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

type CardSurfaceMat = MeshPhysicalMaterial | MeshStandardMaterial;

interface CardRig {
  readonly rarity: CardRarity;
  readonly group: Group;
  readonly chassisMesh: Mesh;
  readonly frontFaceMesh: Mesh;
  readonly backFaceMesh: Mesh;
  readonly holoMesh: Mesh | null;
  readonly holoMat: ShaderMaterial | null;
  readonly surface: DemoSurface | null;
  readonly artTexture: CanvasTexture | null;
  readonly artMat: CardSurfaceMat | null;
  readonly artMesh: Mesh | null;
  readonly frontMat: CardSurfaceMat;
  readonly backMat: CardSurfaceMat;
  readonly textures: CardTextures;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  bright: number;
  scale: number;
  dismissed: boolean;
  dismissAge: number;
  throwUntil: number;
  throwDir: 1 | -1;
  hoveredMove: number;
  activeMove: number;
  activeMoveUntil: number;
  /** When the art was last redrawn, on the scene clock; before any redraw, minus infinity. */
  artDrawnAt: number;
  /** The art has taken an input that the very next frame should show. */
  artDirty: boolean;
}

const CARD_CORE_DEPTH = 0.016;
const CARD_BEVEL = 0.008;
const CARD_HALF_Z = CARD_CORE_DEPTH / 2 + CARD_BEVEL;
const CARD_RADIUS = 0.104;
const CAMERA_Z = 8.15;
const CAMERA_FOV = 32;
const VISIBLE_HEIGHT = 2 * CAMERA_Z * Math.tan((CAMERA_FOV * Math.PI) / 360);
const TAU = Math.PI * 2;
/** How far below the tear seam (pack-local units) a press still grabs the seal. */
const SEAL_REACH = 0.3;
const SEAL_REACH_TOUCH = 0.44;
/** Spin drag: the wrapper turns a little faster than a cylinder rolling under the hand. */
const SPIN_GAIN = 1.3;
const SPIN_MAX_PITCH = 0.6;
const SPIN_MAX_FLING = 16;
const SPIN_STIFFNESS = 30;
const SPIN_DAMPING = 8;
const SEAL_CUE_SECONDS = 0.9;
/** Per-frame budget for waking compiled shader programs during GPU warm-up. */
const GPU_BUDGET_MS = 4;
/** The longest the first sight of the pack is held back for its wrapper picture. */
const PICTURE_WAIT_MS = 1200;
/** Setup slices are run back to back for this long before the page gets to paint again. */
const SLICE_BUDGET_MS = 6;
/** Above this the image is sharp enough to show full-resolution card faces. */
const SHARP_SCALE = 1.5;

/** A linked three.js shader program. Its first `getUniforms()` is the blocking "first use". */
interface LinkedProgram {
  getUniforms(): unknown;
}

function isLinkedProgram(value: unknown): value is LinkedProgram {
  return (
    typeof value === 'object' &&
    value !== null &&
    'getUniforms' in value &&
    typeof value.getUniforms === 'function'
  );
}

function createRoundedRectShape(w: number, h: number, r: number): Shape {
  const hw = w / 2;
  const hh = h / 2;
  const shape = new Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createCardFaceGeometry(w: number, h: number, r: number): ShapeGeometry {
  const geo = new ShapeGeometry(createRoundedRectShape(w, h, r), 12);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (pos instanceof BufferAttribute && uv instanceof BufferAttribute) {
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function createShadowTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const NORMAL_SCALE_BY_RARITY: Record<CardRarity, Vector2> = {
  common: new Vector2(0.18, 0.18),
  rare: new Vector2(0.24, 0.24),
  'ultra-rare': new Vector2(0.28, 0.28),
};

const HOLO_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HOLO_FRAG = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform vec2 uTilt;
  uniform float uTime;
  uniform float uShade;
  uniform float uIsUltra;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 prismPalette(float t) {
    return 0.56 + 0.44 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    // Cut out the live demo window cleanly (ART_RECT in UV space: x 0.06..0.94, y 0.565..0.878)
    float inArtX = step(0.061, vUv.x) * step(vUv.x, 0.939);
    float inArtY = step(0.565, vUv.y) * step(vUv.y, 0.878);
    if (inArtX * inArtY > 0.5) {
      discard;
    }

    // Outer metallic border mask vs lower moves text readability mask
    float onBorder = 1.0 - (step(0.042, vUv.x) * step(vUv.x, 0.958) * step(0.032, vUv.y) * step(vUv.y, 0.968));
    float inMovesZone = step(0.06, vUv.x) * step(vUv.x, 0.94) * step(0.11, vUv.y) * step(vUv.y, 0.50);
    // Attenuate sheen gently over the moves text so typography stays razor-crisp
    float readabilityMask = mix(1.0, uIsUltra > 0.5 ? 0.38 : 0.34, inMovesZone);

    float tiltMag = clamp(length(uTilt) * 4.5, 0.0, 1.0);
    float shift = uTilt.x * 1.55 + uTilt.y * 1.25 + sin(uTime * 0.55) * 0.055;

    // Silky diagonal primary light ribbon (zero harsh edges)
    float diag = vUv.x * 0.72 + vUv.y * 0.52;
    float d1 = fract(diag - shift + 0.5) - 0.5;
    float beam1 = exp(-d1 * d1 * 26.0);

    // Fine vertical silk-foil micro-diffraction lines
    float microLine = 0.88 + 0.12 * sin(vUv.x * 240.0 + shift * 8.0);

    vec3 col;
    float alpha;

    if (uIsUltra < 0.5) {
      // RARE: Mild, crisp silver-teal/pastel-prism holo shimmer on tilt
      vec3 spec = mix(vec3(0.76, 0.95, 0.96), prismPalette(diag * 1.35 + shift * 0.75), 0.42);
      float intensity = beam1 * microLine * (0.09 + 0.14 * tiltMag);
      float borderSheen = onBorder * beam1 * 0.12;
      col = spec;
      alpha = (intensity * readabilityMask + borderSheen) * uShade;
    } else {
      // ULTRA RARE: Refined champagne-gold + silk rainbow prism + pinpoint sparkle glints inside beam
      float diag2 = vUv.x * 0.45 - vUv.y * 0.62;
      float d2 = fract(diag2 + shift * 0.8 + 0.5) - 0.5;
      float beam2 = exp(-d2 * d2 * 38.0);

      vec3 rainbow = prismPalette(diag * 1.65 + shift * 1.1);
      vec3 goldTint = vec3(1.0, 0.89, 0.56);
      vec3 spec = mix(goldTint, rainbow, 0.48);

      // Tiny crisp pinpoint micro-glitter that ONLY glints inside the moving light ribbon
      vec2 cell = floor(vUv * vec2(128.0, 178.0));
      float h = hash21(cell);
      float glintPhase = 0.5 + 0.5 * sin(h * 62.8 + uTilt.x * 22.0 + uTilt.y * 18.0 + uTime * 1.6);
      float sparkle = step(0.972, h) * pow(glintPhase, 5.0) * (beam1 * 0.9 + onBorder * 0.55);

      float sweep = (beam1 * 0.15 + beam2 * 0.08) * microLine * (0.68 + 0.52 * tiltMag);
      float borderGleam = onBorder * (0.08 + beam1 * 0.22);

      col = spec + vec3(1.0, 0.96, 0.84) * sparkle * 0.85;
      alpha = (sweep * readabilityMask + borderGleam + sparkle * 0.34 * readabilityMask) * uShade;
    }

    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 0.45));
  }
`;

function createHoloShaderMaterial(rarity: 'rare' | 'ultra-rare'): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: HOLO_VERT,
    fragmentShader: HOLO_FRAG,
    uniforms: {
      uTilt: { value: new Vector2(0, 0) },
      uTime: { value: 0 },
      uShade: { value: 1 },
      uIsUltra: { value: rarity === 'ultra-rare' ? 1 : 0 },
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}

function makeFaceMaterial(
  map: CanvasTexture,
  pbr: CardPbrMaps,
  rarity: CardRarity,
  mobile: boolean,
): CardSurfaceMat {
  const normalScale = NORMAL_SCALE_BY_RARITY[rarity];
  const metalness = rarity === 'ultra-rare' ? 0.84 : rarity === 'rare' ? 0.78 : 0.36;
  const envMapIntensity = rarity === 'ultra-rare' ? 0.72 : rarity === 'rare' ? 0.62 : 0.44;

  if (mobile) {
    return new MeshStandardMaterial({
      map,
      roughnessMap: pbr.roughnessMap,
      metalnessMap: pbr.metalnessMap,
      normalMap: pbr.normalMap,
      normalScale,
      roughness: 1.0,
      metalness,
      envMapIntensity,
    });
  }
  return new MeshPhysicalMaterial({
    map,
    roughnessMap: pbr.roughnessMap,
    metalnessMap: pbr.metalnessMap,
    normalMap: pbr.normalMap,
    normalScale,
    roughness: 1.0,
    metalness,
    clearcoat: rarity === 'ultra-rare' ? 0.48 : rarity === 'rare' ? 0.3 : 0.08,
    clearcoatRoughness: rarity === 'ultra-rare' ? 0.24 : rarity === 'rare' ? 0.32 : 0.56,
    iridescence: rarity === 'ultra-rare' ? 0.36 : rarity === 'rare' ? 0.2 : 0,
    iridescenceIOR: rarity === 'ultra-rare' ? 1.44 : 1.38,
    iridescenceThicknessRange: rarity === 'ultra-rare' ? [180, 440] : [170, 340],
    envMapIntensity,
  });
}

function makeArtMaterial(map: Texture, rarity: CardRarity, mobile: boolean): CardSurfaceMat {
  if (mobile) {
    return new MeshStandardMaterial({
      map,
      emissive: new Color('#ffffff'),
      emissiveMap: map,
      emissiveIntensity: 0.44,
      roughness: 0.42,
      metalness: 0.06,
      envMapIntensity: 0.55,
    });
  }
  return new MeshPhysicalMaterial({
    map,
    emissive: new Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: rarity === 'ultra-rare' ? 0.48 : 0.42,
    roughness: rarity === 'ultra-rare' ? 0.32 : 0.42,
    metalness: 0.06,
    clearcoat: rarity === 'ultra-rare' ? 0.56 : rarity === 'rare' ? 0.34 : 0.14,
    clearcoatRoughness: rarity === 'ultra-rare' ? 0.22 : 0.34,
    iridescence: rarity === 'ultra-rare' ? 0.24 : rarity === 'rare' ? 0.1 : 0,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [150, 360],
    envMapIntensity: 0.55,
  });
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Mounts the 3D pack scene, or returns null when the browser has no WebGL. Only the WebGL context
 * is created before this returns. The rest of the setup is a second or more of work on a mid-range
 * phone, so it runs in slices over the following frames and the page paints in between. Anything
 * that needs the scene before then runs the slices that are left first.
 */
export function mountPackScene3d(
  canvas: HTMLCanvasElement,
  options: PackScene3dOptions,
): PackScene3dHandle | null {
  const isMobile =
    typeof window !== 'undefined' &&
    ((window.matchMedia?.('(pointer: coarse)').matches ?? false) || window.innerWidth < 768);

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
  } catch {
    return null;
  }

  const slices = buildPackScene3d(canvas, renderer, isMobile, options);
  let scene: PackScene3dHandle | null = null;
  let ended = false;
  let pumpFrame = 0;
  let pumpTimer = 0;

  /** Runs one slice of setup. True once there are none left. */
  function runSlice(): boolean {
    if (!ended) {
      // A slice that throws closes the generator, so it must never be asked for another
      ended = true;
      const slice = slices.next();
      if (slice.done) {
        scene = slice.value;
      } else {
        ended = false;
      }
    }
    return ended;
  }

  function finish(): PackScene3dHandle | null {
    window.cancelAnimationFrame(pumpFrame);
    window.clearTimeout(pumpTimer);
    let left = !runSlice();
    while (left) {
      left = !runSlice();
    }
    return scene;
  }

  // A frame, then a task: the page has painted before each batch of slices
  function pump(): void {
    pumpFrame = window.requestAnimationFrame(() => {
      pumpTimer = window.setTimeout(() => {
        const deadline = performance.now() + SLICE_BUDGET_MS;
        let left = !runSlice();
        while (left && performance.now() < deadline) {
          left = !runSlice();
        }
        if (left) {
          pump();
        }
      }, 0);
    });
  }
  pump();

  return {
    triggerRip: () => finish()?.triggerRip(),
    reset: () => finish()?.reset(),
    setCards: (cards, surfaces, cardOptions) => finish()?.setCards(cards, surfaces, cardOptions),
    // Before the scene exists there is no deck to bring in line
    syncDeck: (state) => scene?.syncDeck(state),
    dispose: () => finish()?.dispose(),
  };
}

function* buildPackScene3d(
  canvas: HTMLCanvasElement,
  renderer: WebGLRenderer,
  isMobile: boolean,
  options: PackScene3dOptions,
): Generator<undefined, PackScene3dHandle> {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // Sharp to start with; resolution is given up only where it buys frame rate (see renderScale)
  const renderScale = createRenderScaleGovernor(Math.min(dpr, 2), Math.min(dpr, 1));
  // Phones get lighter textures, but card faces carry the small print: those only shrink when the
  // image itself is too coarse to show the difference
  const compactFaces = isMobile && renderScale.scale < SHARP_SCALE;

  let cards = options.cards;
  let cardCount = cards.length;
  const collectionTotal = options.collectionTotal ?? Math.max(1, cardCount);

  // Reading the shader logs back is three blocking round trips to the GPU per program
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  // The drawing buffer takes its real size first, while the GPU has nothing else queued: resizing
  // it blocks until the GPU has caught up, and the canvas painting below gives it plenty to do
  if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
    renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, renderScale.scale);
    yield;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 40);
  camera.position.set(0, 0.08, CAMERA_Z);

  const studioEnv = createStudioEnvironment(renderer);
  scene.environment = studioEnv.texture;
  yield;
  const textures = createPackTextures(cardCount, isMobile, options.makeScene);
  let packNumber = options.packNumber;
  textures.wrap(packNumber);
  yield;

  const ambient = new AmbientLight('#94a3b8', 0.35);
  const keyLight = new DirectionalLight('#f8fafc', 1.85);
  keyLight.position.set(-4.2, 5.4, 6.2);
  const fillLight = new DirectionalLight('#cbd5e1', 0.65);
  fillLight.position.set(4.5, -1.5, 4.8);
  const tealRim = new DirectionalLight('#2dd4bf', 1.55);
  tealRim.position.set(5.2, 2.2, -3.4);
  const interiorGlow = new PointLight('#2dd4bf', 0, 3.2, 2);
  interiorGlow.position.set(0, 1.35, 0.25);
  // Pointer-following specular glint across the card clearcoat
  const glareLight = new PointLight('#ffffff', 0, 7, 1.6);
  scene.add(ambient, keyLight, fillLight, tealRim, glareLight);

  const packRoot = new Group();
  const bodyGroup = new Group();
  const tearGroup = new Group();
  const cardsGroup = new Group();
  packRoot.add(bodyGroup, tearGroup, cardsGroup, interiorGlow);
  scene.add(packRoot);

  // --- Pack materials & shells ---
  const normalScale = new Vector2(0.58, 0.58);
  const frontMat: CardSurfaceMat = isMobile
    ? new MeshStandardMaterial({
        map: textures.frontMap,
        roughnessMap: textures.roughnessMap,
        metalnessMap: textures.metalnessMap,
        normalMap: textures.normalMap,
        normalScale,
        roughness: 1.0,
        metalness: 0.9,
        envMapIntensity: 1.2,
        transparent: true,
        opacity: 1,
      })
    : new MeshPhysicalMaterial({
        map: textures.frontMap,
        roughnessMap: textures.roughnessMap,
        metalnessMap: textures.metalnessMap,
        normalMap: textures.normalMap,
        normalScale,
        roughness: 1.0,
        metalness: 0.92,
        clearcoat: 0.28,
        clearcoatRoughness: 0.34,
        iridescence: 0.22,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: [170, 360],
        envMapIntensity: 1.15,
        transparent: true,
        opacity: 1,
      });
  const backMat: CardSurfaceMat = isMobile
    ? new MeshStandardMaterial({
        map: textures.backMap,
        roughnessMap: textures.roughnessMap,
        metalnessMap: textures.metalnessMap,
        normalMap: textures.normalMap,
        normalScale,
        roughness: 1.0,
        metalness: 0.9,
        envMapIntensity: 1.15,
        transparent: true,
        opacity: 1,
      })
    : new MeshPhysicalMaterial({
        map: textures.backMap,
        roughnessMap: textures.roughnessMap,
        metalnessMap: textures.metalnessMap,
        normalMap: textures.normalMap,
        normalScale,
        roughness: 1.0,
        metalness: 0.92,
        clearcoat: 0.24,
        clearcoatRoughness: 0.36,
        iridescence: 0.18,
        iridescenceIOR: 1.36,
        iridescenceThicknessRange: [170, 340],
        envMapIntensity: 1.1,
        transparent: true,
        opacity: 1,
      });
  const innerFoilMat = new MeshStandardMaterial({
    color: new Color('#1f2c31'),
    metalness: 0.92,
    roughness: 0.26,
    side: BackSide,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 1,
  });

  const bodyFront: DeformableShell = createPackShell('body', 1);
  const bodyBack: DeformableShell = createPackShell('body', -1);
  const tearFront: DeformableShell = createPackShell('tear', 1);
  const tearBack: DeformableShell = createPackShell('tear', -1);

  const bodyFrontMesh = new Mesh(bodyFront.geometry, frontMat);
  const bodyBackMesh = new Mesh(bodyBack.geometry, backMat);
  bodyGroup.add(
    bodyFrontMesh,
    bodyBackMesh,
    new Mesh(bodyFront.geometry, innerFoilMat),
    new Mesh(bodyBack.geometry, innerFoilMat),
  );

  const tearFrontMesh = new Mesh(tearFront.geometry, frontMat);
  const tearBackMesh = new Mesh(tearBack.geometry, backMat);
  tearGroup.add(
    tearFrontMesh,
    tearBackMesh,
    new Mesh(tearFront.geometry, innerFoilMat),
    new Mesh(tearBack.geometry, innerFoilMat),
  );

  const totalHeight = PACK_DIMS.bodyHeight + PACK_DIMS.tearHeight;
  const splitVFull = PACK_DIMS.bodyHeight / totalHeight;
  const tearSeamY = (splitVFull - 0.5) * totalHeight;
  const guideGeo = new PlaneGeometry(PACK_DIMS.width * 0.94, 0.022, 32, 1);
  const guidePos = guideGeo.getAttribute('position');
  if (guidePos instanceof BufferAttribute) {
    for (let i = 0; i < guidePos.count; i += 1) {
      const u = guidePos.getX(i) / PACK_DIMS.width + 0.5;
      guidePos.setZ(i, computePackPillowZ(u, splitVFull) + 0.008);
    }
    guidePos.needsUpdate = true;
  }
  const guideMat = new MeshBasicMaterial({
    color: '#2dd4bf',
    transparent: true,
    opacity: 0.44,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const tearGuideMesh = new Mesh(guideGeo, guideMat);
  tearGuideMesh.position.set(0, tearSeamY, 0);
  bodyGroup.add(tearGuideMesh);

  // --- Real 3D beveled rounded-corner card meshes: same objects sit in pouch, rise out, and become the deck ---
  yield;
  const commonPbr = createCardPbrMaps(isMobile, true, 'common');
  const rarePbr = createCardPbrMaps(isMobile, true, 'rare');
  yield;
  const cardPbrByRarity: Record<CardRarity, CardPbrMaps> = {
    common: commonPbr,
    rare: rarePbr,
    'ultra-rare': createCardPbrMaps(isMobile, true, 'ultra-rare'),
  };
  const cardBackPbr = createCardPbrMaps(isMobile, false, 'rare');
  yield;
  const sharedCardBack = createSharedCardBack(compactFaces);
  yield;
  const cardChassisGeo = new ExtrudeGeometry(
    createRoundedRectShape(CARD_W - CARD_BEVEL * 2, CARD_H - CARD_BEVEL * 2, CARD_RADIUS),
    {
      depth: CARD_CORE_DEPTH,
      bevelEnabled: true,
      bevelThickness: CARD_BEVEL,
      bevelSize: CARD_BEVEL,
      bevelSegments: isMobile ? 2 : 3,
      curveSegments: isMobile ? 8 : 12,
    },
  );
  cardChassisGeo.center();
  const cardFaceGeo = createCardFaceGeometry(
    CARD_W - CARD_BEVEL * 1.4,
    CARD_H - CARD_BEVEL * 1.4,
    CARD_RADIUS * 0.94,
  );
  const makeEdgeMat = (
    colorHex: string,
    metalness: number,
    roughness: number,
    coat: number,
  ): CardSurfaceMat =>
    isMobile
      ? new MeshStandardMaterial({
          color: new Color(colorHex),
          metalness,
          roughness,
          envMapIntensity: 0.9,
        })
      : new MeshPhysicalMaterial({
          color: new Color(colorHex),
          metalness,
          roughness,
          clearcoat: coat,
          clearcoatRoughness: 0.28,
          envMapIntensity: 0.96,
        });
  const cardEdgeMatByRarity: Record<CardRarity, CardSurfaceMat> = {
    common: makeEdgeMat('#8895a0', 0.42, 0.5, 0.1),
    rare: makeEdgeMat('#cfd8e0', 0.9, 0.25, 0.35),
    'ultra-rare': makeEdgeMat('#eac565', 0.96, 0.18, 0.68),
  };

  // One hidden mesh per card shader variant. They are never drawn: they keep every variant compiled
  // and referenced for the life of the scene, so dealing a new pack never rebuilds a shader program
  // (three.js deletes a program the moment its last material is disposed).
  const shaderAnchors = new Group();
  shaderAnchors.visible = false;
  const anchorArtGeo = new PlaneGeometry(1, 1);
  const anchorMats: (CardSurfaceMat | ShaderMaterial)[] = [];
  for (const rarity of ['common', 'rare', 'ultra-rare'] as const) {
    const face = makeFaceMaterial(
      sharedCardBack.texture,
      cardPbrByRarity[rarity],
      rarity,
      isMobile,
    );
    const art = makeArtMaterial(sharedCardBack.texture, rarity, isMobile);
    anchorMats.push(face, art);
    shaderAnchors.add(new Mesh(cardFaceGeo, face), new Mesh(anchorArtGeo, art));
  }
  const holoAnchor = createHoloShaderMaterial('rare');
  anchorMats.push(holoAnchor);
  shaderAnchors.add(new Mesh(cardFaceGeo, holoAnchor));
  scene.add(shaderAnchors);

  // GPU warm-up: nothing is drawn until every shader has compiled off the main thread, and each new
  // set of cards is drawn once behind the sealed wrapper so the tear never pays for first use.
  let gpuReady = false;
  let pictureWaitEnds: number | null = null;
  let disposed = false;
  let cardsWarm = false;
  /** Programs still to be woken, one frame-budget at a time. Null while they are compiling. */
  let programsToWake: LinkedProgram[] | null = null;
  const uploadedVersion = new WeakMap<Texture, number>();

  let rigs: CardRig[] = [];

  function disposeRigs(): void {
    for (const rig of rigs) {
      cardsGroup.remove(rig.group);
      rig.frontMat.dispose();
      rig.backMat.dispose();
      rig.textures.dispose();
      rig.holoMat?.dispose();
      rig.artMesh?.geometry.dispose();
      rig.artMat?.dispose();
      rig.artTexture?.dispose();
    }
    rigs = [];
  }

  const faceW = CARD_W - CARD_BEVEL * 1.4;
  const faceH = CARD_H - CARD_BEVEL * 1.4;
  const artW = (ART_RECT.w / CARD_TEX_W) * faceW;
  const artH = (ART_RECT.h / CARD_TEX_H) * faceH;

  function buildRig(card: ProjectCardData, i: number, surface: DemoSurface | null): CardRig {
    const rarity = card.rarity;
    const cardTextures = createCardTextures(card, i, collectionTotal, {
      sharedBack: sharedCardBack.texture,
      compact: compactFaces,
    });
    const front = makeFaceMaterial(cardTextures.front, cardPbrByRarity[rarity], rarity, isMobile);
    const back = makeFaceMaterial(cardTextures.back, cardBackPbr, 'rare', isMobile);

    const group = new Group();
    const chassisMesh = new Mesh(cardChassisGeo, cardEdgeMatByRarity[rarity]);
    const frontFaceMesh = new Mesh(cardFaceGeo, front);
    frontFaceMesh.position.z = CARD_HALF_Z + 0.0006;
    const backFaceMesh = new Mesh(cardFaceGeo, back);
    backFaceMesh.position.z = -(CARD_HALF_Z + 0.0006);
    backFaceMesh.rotation.y = Math.PI;
    group.add(chassisMesh, frontFaceMesh, backFaceMesh);

    // Smooth GLSL view/tilt-reactive holographic foil shader on Rare & Ultra Rare cards
    let holoMat: ShaderMaterial | null = null;
    let holoMesh: Mesh | null = null;
    if (rarity !== 'common') {
      holoMat = createHoloShaderMaterial(rarity);
      holoMesh = new Mesh(cardFaceGeo, holoMat);
      holoMesh.position.z = CARD_HALF_Z + 0.0014;
      group.add(holoMesh);
    }

    cardsGroup.add(group);

    let artTexture: CanvasTexture | null = null;
    let artMat: CardSurfaceMat | null = null;
    let artMesh: Mesh | null = null;
    if (surface) {
      artTexture = new CanvasTexture(surface.canvas);
      artTexture.colorSpace = SRGBColorSpace;
      artTexture.anisotropy = compactFaces ? 4 : 8;
      artTexture.minFilter = LinearFilter;
      artMat = makeArtMaterial(artTexture, rarity, isMobile);
      artMesh = new Mesh(new PlaneGeometry(artW, artH), artMat);
      artMesh.position.set(
        ((ART_RECT.x + ART_RECT.w / 2) / CARD_TEX_W - 0.5) * faceW,
        (0.5 - (ART_RECT.y + ART_RECT.h / 2) / CARD_TEX_H) * faceH,
        CARD_HALF_Z + 0.0022,
      );
      group.add(artMesh);
    }

    // Paint the first demo frame now; the upload follows while the pack is sealed (see animate)
    surface?.update(0);

    return {
      rarity,
      group,
      chassisMesh,
      frontFaceMesh,
      backFaceMesh,
      holoMesh,
      holoMat,
      surface,
      artTexture,
      artMat,
      artMesh,
      frontMat: front,
      backMat: back,
      textures: cardTextures,
      x: 0,
      y: 0,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      bright: 1,
      scale: 1,
      dismissed: false,
      dismissAge: 0,
      throwUntil: 0,
      throwDir: -1,
      hoveredMove: -1,
      activeMove: -1,
      activeMoveUntil: 0,
      artDrawnAt: Number.NEGATIVE_INFINITY,
      artDirty: false,
    };
  }

  function buildRigs(
    nextCards: readonly ProjectCardData[],
    nextSurfaces: readonly (DemoSurface | null)[],
  ): void {
    disposeRigs();
    cards = nextCards;
    cardCount = cards.length;
    rigs = cards.map((card, i) => buildRig(card, i, nextSurfaces[i] ?? null));
    cardsWarm = false;
  }

  yield;
  const firstSurfaces = options.surfaces();
  for (const [i, card] of cards.entries()) {
    yield;
    rigs.push(buildRig(card, i, firstSurfaces[i] ?? null));
  }
  // The last slice. Nothing below may yield: the listeners it attaches reach into state that is
  // only set up further down.
  yield;

  /** Pose of card i while still inside the pouch (index 0 is on top / nearest the camera). */
  function pouchPose(i: number): { x: number; y: number; z: number; rotZ: number } {
    return { x: 0, y: -0.14, z: ((cardCount - 1) / 2 - i) * 0.036, rotZ: 0 };
  }
  /** Pose of card i once lifted clear of the pouch. */
  function risenPose(i: number): { x: number; y: number; z: number; rotZ: number } {
    return {
      x: i * 0.07,
      y: 0.08 - i * 0.04,
      z: (cardCount / 2 - i) * 0.055 + 0.35,
      rotZ: -i * 0.026,
    };
  }

  function placeCardsInPouch(): void {
    rigs.forEach((rig, i) => {
      const p = pouchPose(i);
      rig.x = p.x;
      rig.y = p.y;
      rig.z = p.z;
      rig.rotX = 0;
      rig.rotY = 0;
      rig.rotZ = p.rotZ;
      rig.bright = 1;
      rig.scale = 1;
      rig.dismissed = false;
      rig.dismissAge = 0;
      rig.throwUntil = 0;
      rig.group.visible = true;
      applyRig(rig);
    });
    cardsGroup.position.set(0, 0, 0);
    cardsGroup.scale.setScalar(1);
    cardsGroup.visible = false;
  }

  function applyRig(rig: CardRig): void {
    // Lift card forward by its exact rotated half-extents so flipping or tilting never clips into cards behind it
    const rotClearance =
      Math.abs(Math.sin(rig.rotY)) * (CARD_W * 0.56) +
      Math.abs(Math.sin(rig.rotX)) * (CARD_H * 0.54);
    rig.group.position.set(rig.x, rig.y, rig.z + rotClearance);
    rig.group.rotation.set(rig.rotX, rig.rotY, rig.rotZ);
    rig.group.scale.setScalar(rig.scale);
    const shade = rig.bright;
    rig.frontMat.color.setScalar(shade);
    rig.backMat.color.setScalar(shade);
    if (rig.artMat) {
      rig.artMat.color.setScalar(shade);
      rig.artMat.emissiveIntensity = (rig.rarity === 'ultra-rare' ? 0.46 : 0.42) * shade;
    }
    if (rig.holoMat) {
      const tiltUniform = rig.holoMat.uniforms['uTilt'];
      if (tiltUniform && tiltUniform.value instanceof Vector2) {
        tiltUniform.value.set(rig.rotY, -rig.rotX);
      }
      const timeUniform = rig.holoMat.uniforms['uTime'];
      if (timeUniform) {
        timeUniform.value = clockTime;
      }
      const shadeUniform = rig.holoMat.uniforms['uShade'];
      if (shadeUniform) {
        shadeUniform.value = shade;
      }
    }
  }

  // How often the art is redrawn (see artCadence). The stack has one live card and the spread has
  // all of them, so each layout learns its own pace.
  const artFullInterval = isMobile ? 1 / 16 : 1 / 30;
  const stackCadence = createArtCadence(artFullInterval);
  const spreadCadence = createArtCadence(artFullInterval);
  const artDue: CardRig[] = [];

  function artCadence(): ArtCadence {
    return deckLayout === 'spread' ? spreadCadence : stackCadence;
  }

  /** The visitor did something to this card's art: show it at once, or as soon as the pace allows. */
  function touchArt(index: number): void {
    const cadence = artCadence();
    cadence.wake();
    const rig = rigs[index];
    if (rig && cadence.level === 'live') {
      rig.artDirty = true;
    }
  }

  function redrawArt(rig: CardRig): void {
    if (rig.surface && rig.artTexture) {
      rig.surface.update(clockTime * 1000);
      rig.artTexture.needsUpdate = true;
    }
    rig.artDrawnAt = clockTime;
    rig.artDirty = false;
  }

  function updateDemos(dt: number): void {
    const interval = artCadence().interval;
    artDue.length = 0;
    let liveCards = 0;
    rigs.forEach((rig, i) => {
      if (rig.activeMove >= 0 && clockTime >= rig.activeMoveUntil) {
        rig.activeMove = -1;
        rig.textures.setMoveState(rig.hoveredMove, -1);
      }
      const live =
        rig.group.visible && !deckFlipped.has(i) && (deckLayout === 'spread' || i === deckActive);
      if (!live || !rig.surface || !rig.artTexture) {
        return;
      }
      liveCards += 1;
      if (rig.artDirty || rig.artDrawnAt === Number.NEGATIVE_INFINITY) {
        redrawArt(rig);
      } else if (clockTime - rig.artDrawnAt >= interval) {
        artDue.push(rig);
      }
    });
    // Cards that fall due together are spread over the next frames, the stalest first, so their
    // redraws arrive as a steady trickle and not as one long frame
    let turns = Math.max(1, Math.ceil((liveCards * dt) / interval));
    while (turns > 0 && artDue.length > 0) {
      let stalest = 0;
      for (const [at, rig] of artDue.entries()) {
        if (rig.artDrawnAt < (artDue[stalest]?.artDrawnAt ?? 0)) {
          stalest = at;
        }
      }
      const [rig] = artDue.splice(stalest, 1);
      if (rig) {
        redrawArt(rig);
      }
      turns -= 1;
    }
  }

  // Tear sparks
  const maxSparks = 72;
  const sparkPositions = new Float32Array(maxSparks * 3);
  const sparkGeo = new BufferGeometry();
  sparkGeo.setAttribute('position', new BufferAttribute(sparkPositions, 3));
  const sparkMat = new PointsMaterial({
    color: '#5eead4',
    size: 0.065,
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  packRoot.add(new Points(sparkGeo, sparkMat));
  const sparks: TearSpark[] = [];

  const shadowTex = createShadowTexture();
  const shadowGeo = new PlaneGeometry(3.5, 1.35);
  const shadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const shadowMesh = new Mesh(shadowGeo, shadowMat);
  shadowMesh.position.set(0, -2.46, -0.2);
  shadowMesh.rotation.x = -Math.PI / 2 + 0.14;
  scene.add(shadowMesh);

  // --- State ---
  let phase: ScenePhase = 'sealed';
  let tearProgress = 0;
  let lastAppliedTear = -1;
  let lastAppliedDir: 1 | -1 = 1;
  let emergeElapsed = 0;
  let presentElapsed = 0;
  let ripAutoSpeed = 0;
  let tearDetachedElapsed = 0;
  let clockTime = 0;
  let openedNotified = false;
  let deckScale = 1;
  let stageAspect = 1;
  let packScale = 1;
  let presentStartPackScale = 1;

  let deckActive = 0;
  let deckLayout: DeckViewMode = 'stack';
  let deckFlipped: ReadonlySet<number> = new Set();
  let deckDismissed: ReadonlySet<number> = new Set();

  interface PresentStart {
    x: number;
    y: number;
    z: number;
    rotZ: number;
  }
  const presentStart: PresentStart[] = [];

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  let pointerHover = false;
  let targetRotX = 0;
  let targetRotY = 0;
  let curRotX = 0;
  let curRotY = 0;

  // Pack spin drag: a press anywhere off the seal turns the pack in the hand
  let spinDragging = false;
  let spinPointerId = -1;
  let spinDragLocked = false;
  let spinDragStartX = 0;
  let spinDragStartY = 0;
  let spinDragMoved = 0;
  let spinStartYaw = 0;
  let spinStartPitch = 0;
  let spinYaw = 0;
  let spinPitch = 0;
  let spinVelYaw = 0;
  let spinLastX = 0;
  let spinLastTime = 0;
  let sealCueUntil = 0;

  // Pack tear drag (tearOriginDir: 1 = left-to-right, -1 = right-to-left)
  let draggingTear = false;
  let tearPointerId = -1;
  let tearDragStartX = 0;
  let tearDragStartY = 0;
  let tearDragMoved = 0;
  let tearDragLocked = false;
  let tearStartProgress = 0;
  let tearOriginDir: 1 | -1 = 1;

  // Deck interaction
  let hoverIndex = -1;
  let hoverTiltX = 0;
  let hoverTiltY = 0;
  let hoverPoint: Vector3 | null = null;
  let cardDragIndex = -1;
  let cardDragStartX = 0;
  let cardDragStartY = 0;
  let cardDragStartTime = 0;
  let cardDragDx = 0;
  let cardDragActive = false;
  let cardPointerId = -1;
  let artHoverIndex = -1;
  let pressArt: { index: number; x: number; y: number } | null = null;
  let moveHoverCard = -1;
  let pressMove: { index: number; moveIndex: number } | null = null;

  function emitUltraSparks(): void {
    sparkMat.color.set('#fde047');
    for (let i = 0; i < 24; i += 1) {
      if (sparks.length >= maxSparks) {
        sparks.shift();
      }
      const a = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 1.4 + Math.random() * 1.8;
      sparks.push({
        x: Math.cos(a) * 0.85,
        y: Math.sin(a) * 1.15,
        z: 0.65 + Math.random() * 0.25,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed + 1.2,
        vz: 0.4 + Math.random() * 0.8,
        life: 0.55 + Math.random() * 0.45,
      });
    }
  }

  function emitTearSparks(progress: number, count: number, dir: 1 | -1): void {
    sparkMat.color.set('#5eead4');
    const tearX =
      dir === 1 ? (progress - 0.5) * PACK_DIMS.width : (0.5 - progress) * PACK_DIMS.width;
    for (let i = 0; i < count; i += 1) {
      if (sparks.length >= maxSparks) {
        sparks.shift();
      }
      sparks.push({
        x: tearX + (Math.random() - 0.5) * 0.1,
        y: tearSeamY + (Math.random() - 0.5) * 0.08,
        z: 0.14 + Math.random() * 0.08,
        vx: dir * (Math.random() - 0.25) * 1.6,
        vy: 0.8 + Math.random() * 1.9,
        vz: 0.4 + Math.random() * 1.2,
        life: 0.45 + Math.random() * 0.45,
      });
    }
  }

  function updateTearMeshes(progress: number, dir: 1 | -1 = tearOriginDir): void {
    if (Math.abs(progress - lastAppliedTear) < 0.0005 && dir === lastAppliedDir) {
      return;
    }
    lastAppliedTear = progress;
    lastAppliedDir = dir;
    applyTearDeformation(tearFront, 'tear', progress, dir);
    applyTearDeformation(tearBack, 'tear', progress, dir);
    applyTearDeformation(bodyFront, 'body', progress, dir);
    applyTearDeformation(bodyBack, 'body', progress, dir);

    const clamped = Math.max(0, Math.min(1, progress));
    options.onTearProgress?.(clamped);

    if (clamped > 0.05) {
      cardsGroup.visible = true;
      interiorGlow.intensity = clamped * 2.8;
    } else {
      cardsGroup.visible = false;
      interiorGlow.intensity = 0;
    }
  }

  function stageSize(): { width: number; height: number } {
    const parent = canvas.parentElement;
    return {
      width: parent && parent.clientWidth > 0 ? parent.clientWidth : 640,
      height: parent && parent.clientHeight > 0 ? parent.clientHeight : 640,
    };
  }

  function targetDeckScale(): number {
    return computeDeckScale(deckLayout, cardCount, stageAspect, VISIBLE_HEIGHT);
  }

  function currentPackScale(): number {
    return computePackScale(
      stageAspect,
      VISIBLE_HEIGHT,
      PACK_DIMS.width,
      PACK_DIMS.bodyHeight + PACK_DIMS.tearHeight,
    );
  }

  function triggerRip(): void {
    if (phase !== 'sealed') {
      return;
    }
    phase = 'ripping';
    ripAutoSpeed = 1.65;
    endSpinDrag();
    spinVelYaw = 0;
    sealCueUntil = 0;
    tearGuideMesh.scale.y = 1;
    canvas.style.cursor = 'default';
  }

  function reset(): void {
    phase = 'sealed';
    tearProgress = 0;
    lastAppliedTear = -1;
    lastAppliedDir = 1;
    tearOriginDir = 1;
    emergeElapsed = 0;
    presentElapsed = 0;
    ripAutoSpeed = 0;
    tearDetachedElapsed = 0;
    openedNotified = false;
    draggingTear = false;
    endSpinDrag();
    spinYaw = 0;
    spinPitch = 0;
    spinVelYaw = 0;
    sealCueUntil = 0;
    tearGuideMesh.scale.y = 1;
    cardDragIndex = -1;
    cardDragActive = false;
    hoverIndex = -1;
    sparks.length = 0;
    deckActive = 0;
    deckLayout = 'stack';
    deckFlipped = new Set();
    deckDismissed = new Set();
    deckScale = 1;

    packRoot.position.set(0, 0, 0);
    packScale = currentPackScale();
    packRoot.scale.setScalar(packScale);
    bodyGroup.position.set(0, 0, 0);
    bodyGroup.rotation.set(0, 0, 0);
    bodyGroup.visible = true;
    tearGroup.position.set(0, 0, 0);
    tearGroup.rotation.set(0, 0, 0);
    tearGroup.visible = true;

    frontMat.opacity = 1;
    frontMat.depthWrite = true;
    backMat.opacity = 1;
    backMat.depthWrite = true;
    innerFoilMat.opacity = 1;
    innerFoilMat.depthWrite = true;
    guideMat.opacity = 0.42;
    shadowMat.opacity = 0.82;
    interiorGlow.intensity = 0;
    glareLight.intensity = 0;

    placeCardsInPouch();
    for (const rig of rigs) {
      rig.hoveredMove = -1;
      rig.activeMove = -1;
      rig.activeMoveUntil = 0;
      rig.textures.setMoveState(-1, -1);
    }
    moveHoverCard = -1;
    pressMove = null;
    updateTearMeshes(0);
  }

  function setCards(
    nextCards: readonly ProjectCardData[],
    nextSurfaces: readonly (DemoSurface | null)[],
    opts?: {
      readonly startOpened?: boolean;
      readonly activeIndex?: number;
      readonly packNumber?: number;
    },
  ): void {
    buildRigs(nextCards, nextSurfaces);
    if (!opts?.startOpened && opts?.packNumber !== undefined) {
      packNumber = opts.packNumber;
      textures.wrap(packNumber);
    }
    hoverIndex = -1;
    artHoverIndex = -1;
    moveHoverCard = -1;
    pressArt = null;
    pressMove = null;

    if (opts?.startOpened) {
      phase = 'deck';
      openedNotified = true;
      deckActive = Math.max(0, Math.min(cardCount - 1, opts.activeIndex ?? 0));
      deckLayout = 'stack';
      deckFlipped = new Set();
      deckDismissed = new Set();
      bodyGroup.visible = false;
      tearGroup.visible = false;
      guideMat.opacity = 0;
      shadowMat.opacity = 0;
      interiorGlow.intensity = 0;
      packRoot.position.set(0, 0, 0);
      packRoot.rotation.set(0, 0, 0);
      packRoot.scale.setScalar(1);
      deckScale = targetDeckScale();
      cardsGroup.scale.setScalar(deckScale);
      cardsGroup.position.set(0, 0.1, 0);
      cardsGroup.visible = true;
      rigs.forEach((rig, i) => {
        const pose = computePose('stack', i, deckActive, cardCount, stageAspect);
        rig.x = pose.x;
        rig.y = pose.y;
        rig.z = pose.z;
        rig.rotX = 0;
        rig.rotY = 0;
        rig.rotZ = pose.rotZ;
        rig.bright = pose.brightness;
        rig.group.visible = pose.visible;
        applyRig(rig);
      });
      if (rigs[deckActive]?.rarity === 'ultra-rare') {
        emitUltraSparks();
      }
    } else {
      reset();
    }
  }

  function resize(): void {
    const stage = stageSize();
    stageAspect = stage.width / stage.height;
    packScale = currentPackScale();
    if (phase !== 'deck' && phase !== 'presenting') {
      packRoot.scale.setScalar(packScale);
      shadowMesh.scale.setScalar(packScale);
    }
    const canvasW = canvas.clientWidth > 0 ? canvas.clientWidth : stage.width;
    const canvasH = canvas.clientHeight > 0 ? canvas.clientHeight : stage.height;
    // Size and pixel ratio in one call: every change of the drawing buffer blocks on the GPU
    renderer.setDrawingBufferSize(canvasW, canvasH, renderScale.scale);
    // Keep the nominal stage height mapped to VISIBLE_HEIGHT so bleed margins expand the frustum without scaling the pack/cards
    const canvasVisibleH = VISIBLE_HEIGHT * (canvasH / stage.height);
    camera.fov = (2 * Math.atan(canvasVisibleH / (2 * CAMERA_Z)) * 180) / Math.PI;
    camera.aspect = canvasW / canvasH;
    camera.updateProjectionMatrix();
  }

  const updatePointerNdc = (clientX: number, clientY: number): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  };

  const packLocalHit = new Vector3();

  /**
   * Where the pointer meets the wrapper, in pack-local space so the answer holds while the pack is
   * scaled, floating or turned. `nearTear` is the seal: the tear strip plus a short reach below it.
   */
  const hitPack = (touch = false): { hit: boolean; nearTear: boolean; hitU: number } => {
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(
      [bodyFrontMesh, bodyBackMesh, tearFrontMesh, tearBackMesh],
      false,
    );
    const first = hits[0];
    if (!first) {
      return { hit: false, nearTear: false, hitU: 0.5 };
    }
    const isTearMesh = first.object === tearFrontMesh || first.object === tearBackMesh;
    packRoot.worldToLocal(packLocalHit.copy(first.point));
    const hitU = Math.max(0, Math.min(1, packLocalHit.x / PACK_DIMS.width + 0.5));
    const reach = touch ? SEAL_REACH_TOUCH : SEAL_REACH;
    return { hit: true, nearTear: isTearMesh || packLocalHit.y > tearSeamY - reach, hitU };
  };

  /** The seal can only be torn while the front of the pack faces the viewer. */
  const packFacesFront = (): boolean => Math.cos(curRotY + spinYaw) > 0.35;

  /** Screen pixels per radian of spin: the wrapper rolls under the pointer like a held cylinder. */
  const spinPxPerRad = (): number =>
    Math.max(48, (PACK_DIMS.width * packScale * pxPerWorld()) / 2 / SPIN_GAIN);

  function endSpinDrag(): void {
    spinDragging = false;
    spinPointerId = -1;
    spinDragLocked = false;
  }

  function isCardInteractive(index: number): boolean {
    if (deckDismissed.has(index)) {
      return false;
    }
    if (deckLayout === 'spread') {
      return true;
    }
    return index === deckActive;
  }

  function hitCard(): {
    index: number;
    uvX: number;
    uvY: number;
    point: Vector3;
    art: { x: number; y: number } | null;
    moveIndex: number;
  } | null {
    raycaster.setFromCamera(pointerNdc, camera);
    const targets: Mesh[] = [];
    for (const r of rigs) {
      if (!r.group.visible || r.dismissed) {
        continue;
      }
      targets.push(r.frontFaceMesh, r.backFaceMesh, r.chassisMesh);
      if (r.artMesh) {
        targets.push(r.artMesh);
      }
    }
    const first = raycaster.intersectObjects(targets, false)[0];
    if (!first) {
      return null;
    }
    const index = rigs.findIndex(
      (r) =>
        r.frontFaceMesh === first.object ||
        r.backFaceMesh === first.object ||
        r.chassisMesh === first.object ||
        r.artMesh === first.object,
    );
    if (index < 0) {
      return null;
    }
    const rig = rigs[index];
    const isArt = rig?.artMesh === first.object;
    const isFront = rig?.frontFaceMesh === first.object;
    const uv = first.uv;
    let moveIndex = -1;
    if (isFront && uv && !deckFlipped.has(index) && rig?.surface?.triggerMove) {
      const texX = uv.x * CARD_TEX_W;
      const texY = (1 - uv.y) * CARD_TEX_H;
      for (let m = 0; m < MOVE_HIT_RECTS.length; m += 1) {
        const rect = MOVE_HIT_RECTS[m];
        if (
          rect &&
          texX >= rect.x &&
          texX <= rect.x + rect.w &&
          texY >= rect.y &&
          texY <= rect.y + rect.h
        ) {
          moveIndex = m;
          break;
        }
      }
    }
    return {
      index,
      uvX: uv?.x ?? 0.5,
      uvY: uv?.y ?? 0.5,
      point: first.point.clone(),
      art: isArt && uv ? { x: uv.x * DEMO_W, y: (1 - uv.y) * DEMO_H } : null,
      moveIndex,
    };
  }

  function leaveArt(): void {
    if (artHoverIndex >= 0) {
      rigs[artHoverIndex]?.surface?.pointer(0, 0, 'leave');
      artHoverIndex = -1;
    }
  }

  function clearMoveHover(): void {
    if (moveHoverCard >= 0) {
      const prev = rigs[moveHoverCard];
      if (prev) {
        prev.hoveredMove = -1;
        prev.textures.setMoveState(-1, prev.activeMove);
      }
      moveHoverCard = -1;
    }
  }

  const pxPerWorld = (): number => stageSize().height / VISIBLE_HEIGHT;

  const onPointerMove = (e: PointerEvent): void => {
    const isTouch = e.pointerType === 'touch';
    updatePointerNdc(e.clientX, e.clientY);
    if (!isTouch) {
      pointerHover = true;
    }

    if (phase === 'deck') {
      if (cardDragIndex >= 0 && e.pointerId === cardPointerId) {
        const dx = e.clientX - cardDragStartX;
        const dy = e.clientY - cardDragStartY;
        if (!cardDragActive) {
          if (isTouch && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
            // Vertical scroll gesture on mobile: release so the browser scrolls cleanly
            cardDragIndex = -1;
            cardPointerId = -1;
            pressArt = null;
            pressMove = null;
            return;
          }
          const threshold = isTouch ? 10 : 8;
          const ratio = isTouch ? 1.15 : 0.8;
          if (Math.hypot(dx, dy) > threshold && Math.abs(dx) >= Math.abs(dy) * ratio) {
            cardDragActive = deckLayout === 'stack' && cardDragIndex === deckActive;
            if (cardDragActive && isTouch) {
              canvas.setPointerCapture?.(e.pointerId);
            }
          }
        }
        if (cardDragActive) {
          cardDragDx = dx;
        }
        return;
      }
      if (isTouch) {
        return;
      }
      const hit = hitCard();
      if (hit && isCardInteractive(hit.index)) {
        hoverIndex = hit.index;
        hoverTiltY = (hit.uvX - 0.5) * 2 * 0.14;
        hoverTiltX = -(hit.uvY - 0.5) * 2 * 0.1;
        hoverPoint = hit.point;
        if (hit.art) {
          clearMoveHover();
          if (artHoverIndex !== hit.index) {
            leaveArt();
            artHoverIndex = hit.index;
          }
          rigs[hit.index]?.surface?.pointer(hit.art.x, hit.art.y, 'move');
          touchArt(hit.index);
          canvas.style.cursor = 'pointer';
        } else if (hit.moveIndex >= 0) {
          leaveArt();
          if (moveHoverCard !== hit.index) {
            clearMoveHover();
            moveHoverCard = hit.index;
          }
          const rig = rigs[hit.index];
          if (rig) {
            rig.hoveredMove = hit.moveIndex;
            rig.textures.setMoveState(rig.hoveredMove, rig.activeMove);
          }
          canvas.style.cursor = 'pointer';
        } else {
          leaveArt();
          clearMoveHover();
          canvas.style.cursor = 'grab';
        }
      } else {
        leaveArt();
        clearMoveHover();
        hoverIndex = hit ? hit.index : -1;
        hoverTiltX = 0;
        hoverTiltY = 0;
        hoverPoint = null;
        canvas.style.cursor = hit ? 'pointer' : 'default';
      }
      return;
    }

    if (spinDragging && phase === 'sealed' && e.pointerId === spinPointerId) {
      spinDragMoved = Math.max(
        spinDragMoved,
        Math.hypot(e.clientX - spinDragStartX, e.clientY - spinDragStartY),
      );
      if (!spinDragLocked) {
        const dx0 = e.clientX - spinDragStartX;
        const dy0 = e.clientY - spinDragStartY;
        if (Math.abs(dy0) > 10 && Math.abs(dy0) > Math.abs(dx0)) {
          // Vertical scroll gesture on mobile: let go so the page scrolls freely
          endSpinDrag();
          return;
        }
        if (Math.abs(dx0) > 10 && Math.abs(dx0) >= Math.abs(dy0) * 1.15) {
          spinDragLocked = true;
          canvas.setPointerCapture?.(e.pointerId);
          // Re-base on the lock point so the pack does not jump by the threshold
          spinDragStartX = e.clientX;
          spinDragStartY = e.clientY;
          spinLastX = e.clientX;
          spinLastTime = performance.now();
        } else {
          return;
        }
      }
      const pxPerRad = spinPxPerRad();
      spinYaw = spinStartYaw + (e.clientX - spinDragStartX) / pxPerRad;
      spinPitch = Math.max(
        -SPIN_MAX_PITCH,
        Math.min(SPIN_MAX_PITCH, spinStartPitch + ((e.clientY - spinDragStartY) / pxPerRad) * 0.6),
      );
      // Low-passed hand speed, kept for the fling on release
      const now = performance.now();
      const stepMs = Math.max(1, now - spinLastTime);
      const instant = ((e.clientX - spinLastX) / pxPerRad / stepMs) * 1000;
      spinVelYaw += (instant - spinVelYaw) * Math.min(1, stepMs / 50);
      spinLastX = e.clientX;
      spinLastTime = now;
      targetRotX = 0;
      targetRotY = 0;
      return;
    }

    if (draggingTear && phase === 'sealed' && e.pointerId === tearPointerId) {
      const dx = e.clientX - tearDragStartX;
      const dy = e.clientY - tearDragStartY;
      tearDragMoved = Math.max(tearDragMoved, Math.hypot(dx, dy));
      if (!tearDragLocked) {
        if (isTouch && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          // Vertical scroll gesture on mobile: abort tear so page scrolls freely
          draggingTear = false;
          tearPointerId = -1;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy) * 1.15) {
          tearDragLocked = true;
          canvas.setPointerCapture?.(e.pointerId);
        } else {
          return;
        }
      }
      if (tearStartProgress <= 0.02 && Math.abs(dx) > 6 && tearDragMoved < 28) {
        tearOriginDir = dx >= 0 ? 1 : -1;
      }
      const rect = canvas.getBoundingClientRect();
      const dragSpan = Math.max(120, Math.min(260, rect.width * 0.36));
      const next = Math.max(0, Math.min(1.05, tearStartProgress + (dx * tearOriginDir) / dragSpan));
      if (next > tearProgress + 0.025) {
        emitTearSparks(Math.min(1, next), 3, tearOriginDir);
      }
      tearProgress = next;
      updateTearMeshes(tearProgress, tearOriginDir);
      targetRotY = tearOriginDir * Math.max(-0.22, Math.min(0.28, (tearProgress - 0.35) * 0.36));
      targetRotX = -0.08;
      if (tearProgress >= 0.88) {
        draggingTear = false;
        tearPointerId = -1;
        triggerRip();
      }
      return;
    }

    if (isTouch) {
      return;
    }

    if (phase === 'sealed') {
      targetRotY = pointerNdc.x * 0.42;
      targetRotX = -pointerNdc.y * 0.22;
      const info = hitPack();
      canvas.style.cursor =
        info.nearTear && packFacesFront() ? 'ew-resize' : info.hit ? 'grab' : 'default';
    } else {
      canvas.style.cursor = 'default';
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    const isTouch = e.pointerType === 'touch';
    updatePointerNdc(e.clientX, e.clientY);
    if (phase === 'sealed') {
      if (!gpuReady) {
        return;
      }
      const packHit = hitPack(isTouch);
      if (!packHit.hit) {
        return;
      }
      if (!packHit.nearTear || !packFacesFront()) {
        // Off the seal the pack is only held: the drag turns it, it never tears
        spinDragging = true;
        spinPointerId = e.pointerId;
        spinDragStartX = e.clientX;
        spinDragStartY = e.clientY;
        spinDragMoved = 0;
        spinDragLocked = !isTouch;
        spinStartYaw = spinYaw;
        spinStartPitch = spinPitch;
        spinVelYaw = 0;
        spinLastX = e.clientX;
        spinLastTime = performance.now();
        if (!isTouch) {
          canvas.setPointerCapture?.(e.pointerId);
          canvas.style.cursor = 'grabbing';
        }
        return;
      }
      draggingTear = true;
      tearPointerId = e.pointerId;
      tearDragStartX = e.clientX;
      tearDragStartY = e.clientY;
      tearDragMoved = 0;
      tearDragLocked = !isTouch;
      tearStartProgress = tearProgress;
      if (tearProgress <= 0.02) {
        tearOriginDir = packHit.hitU > 0.5 ? -1 : 1;
      }
      if (!isTouch) {
        canvas.setPointerCapture?.(e.pointerId);
      }
      return;
    }
    if (phase === 'deck') {
      const hit = hitCard();
      if (!hit) {
        return;
      }
      cardDragIndex = hit.index;
      pressArt =
        hit.art && isCardInteractive(hit.index)
          ? { index: hit.index, x: hit.art.x, y: hit.art.y }
          : null;
      pressMove =
        hit.moveIndex >= 0 && isCardInteractive(hit.index)
          ? { index: hit.index, moveIndex: hit.moveIndex }
          : null;
      cardPointerId = e.pointerId;
      cardDragStartX = e.clientX;
      cardDragStartY = e.clientY;
      cardDragStartTime = performance.now();
      cardDragDx = 0;
      cardDragActive = false;
      if (!isTouch) {
        canvas.setPointerCapture?.(e.pointerId);
      }
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    const isTouch = e.pointerType === 'touch';
    if (spinDragging && e.pointerId === spinPointerId) {
      endSpinDrag();
      if (canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture?.(e.pointerId);
      }
      // A hand that stopped before letting go sets the pack down; a moving one flings it
      if (performance.now() - spinLastTime > 90) {
        spinVelYaw = 0;
      }
      spinVelYaw = Math.max(-SPIN_MAX_FLING, Math.min(SPIN_MAX_FLING, spinVelYaw));
      if (phase === 'sealed' && spinDragMoved < (isTouch ? 18 : 10)) {
        // A plain press on the wrapper opens nothing: point at the seal instead
        sealCueUntil = clockTime + SEAL_CUE_SECONDS;
      }
      if (!isTouch) {
        canvas.style.cursor = 'grab';
      }
      return;
    }
    if (draggingTear && e.pointerId === tearPointerId) {
      draggingTear = false;
      tearPointerId = -1;
      if (canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture?.(e.pointerId);
      }
      const tapSlop = isTouch ? 18 : 10;
      if (phase === 'sealed' && (tearDragMoved < tapSlop || tearProgress >= 0.36)) {
        triggerRip();
      }
      return;
    }
    if (cardDragIndex < 0 || e.pointerId !== cardPointerId) {
      return;
    }
    const index = cardDragIndex;
    const dx = cardDragDx;
    const wasDragging = cardDragActive;
    const elapsed = Math.max(16, performance.now() - cardDragStartTime);
    const moved = Math.hypot(e.clientX - cardDragStartX, e.clientY - cardDragStartY);
    cardDragIndex = -1;
    cardPointerId = -1;
    cardDragActive = false;
    cardDragDx = 0;
    if (canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture?.(e.pointerId);
    }
    const pressed = pressArt;
    pressArt = null;
    const pressedMove = pressMove;
    pressMove = null;

    if (wasDragging) {
      const velocity = Math.abs(dx) / elapsed;
      const distThreshold = isTouch ? 48 : 70;
      if (Math.abs(dx) >= distThreshold || (Math.abs(dx) >= 28 && velocity >= 0.4)) {
        options.onFlick(dx < 0 ? 'next' : 'prev');
      }
      return;
    }
    const tapSlop = isTouch ? 18 : 8;
    if (moved < tapSlop) {
      if (pressed) {
        rigs[pressed.index]?.surface?.pointer(pressed.x, pressed.y, 'click');
        touchArt(pressed.index);
      } else if (pressedMove) {
        const rig = rigs[pressedMove.index];
        if (rig) {
          rig.activeMove = pressedMove.moveIndex;
          rig.activeMoveUntil = clockTime + 1.15;
          rig.textures.setMoveState(rig.hoveredMove, rig.activeMove);
          rig.surface?.triggerMove?.(pressedMove.moveIndex);
          touchArt(pressedMove.index);
        }
      } else if (deckLayout === 'stack' && index !== deckActive) {
        options.onSelect(index);
      } else {
        options.onCardClick(index);
      }
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
    if (spinDragging && e.pointerId === spinPointerId) {
      endSpinDrag();
      spinVelYaw = 0;
    }
    if (draggingTear && e.pointerId === tearPointerId) {
      draggingTear = false;
      tearPointerId = -1;
    }
    if (cardDragIndex >= 0 && e.pointerId === cardPointerId) {
      cardDragIndex = -1;
      cardPointerId = -1;
      cardDragActive = false;
      cardDragDx = 0;
      pressArt = null;
      pressMove = null;
    }
    if (canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture?.(e.pointerId);
    }
  };

  const onPointerLeave = (): void => {
    pointerHover = false;
    leaveArt();
    clearMoveHover();
    hoverIndex = -1;
    hoverTiltX = 0;
    hoverTiltY = 0;
    hoverPoint = null;
    if (!draggingTear) {
      targetRotX = 0;
      targetRotY = 0;
    }
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }
  }
  window.addEventListener('resize', resize);
  resize();
  placeCardsInPouch();

  // Textures every card shares. The sealed pack hides them, so they are uploaded ahead of the
  // tear, one per frame. The wrapper's own maps go up with the first frame that draws it.
  const sharedTextures: Texture[] = [
    sharedCardBack.texture,
    cardBackPbr.roughnessMap,
    cardBackPbr.metalnessMap,
    cardBackPbr.normalMap,
  ];
  for (const pbr of Object.values(cardPbrByRarity)) {
    sharedTextures.push(pbr.roughnessMap, pbr.metalnessMap, pbr.normalMap);
  }

  function uploadIfStale(texture: Texture): boolean {
    if (uploadedVersion.get(texture) === texture.version) {
      return false;
    }
    renderer.initTexture(texture);
    uploadedVersion.set(texture, texture.version);
    return true;
  }

  /**
   * Uploads one texture that is not being drawn yet, so a freshly dealt pack reaches the GPU while
   * it is still sealed. One per frame: the copy and its mipmaps are paid in the GPU process, where
   * a main-thread time budget cannot see them, and a batch of them still drops a frame.
   * Returns true if it uploaded one, so more may be waiting.
   */
  function uploadNextTexture(): boolean {
    for (const texture of sharedTextures) {
      if (uploadIfStale(texture)) {
        return true;
      }
    }
    const cardsDrawn = cardsGroup.visible;
    for (const rig of rigs) {
      // The renderer uploads whatever it draws; only hidden cards need the head start
      if (cardsDrawn && rig.group.visible) {
        continue;
      }
      if (uploadIfStale(rig.textures.front)) {
        return true;
      }
      if (rig.artTexture && uploadIfStale(rig.artTexture)) {
        return true;
      }
    }
    return false;
  }

  // GPU warm-up, staged so it never holds the main thread for long:
  //  1. compile every shader in the GPU process, and make no call that waits on it meanwhile;
  //  2. wake the linked programs a few ms per frame, then show the sealed pack;
  //  3. upload the hidden card textures one per frame, then draw the cards once behind the wrapper.
  // A blocking first use of the PBR programs used to freeze the page for about a second at load,
  // and the card programs and textures did it again on the first frame of every tear.
  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 0.35s ease';

  function onShadersCompiled(): void {
    if (disposed || programsToWake !== null) {
      return;
    }
    const programs = new Set<LinkedProgram>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Points)) {
        return;
      }
      const material: unknown = object.material;
      // three.js keeps each material's program in its property map; if a release moves it, the
      // programs simply wake on first draw as they did before.
      const props = renderer.properties.get(material);
      if (typeof props === 'object' && props !== null && 'currentProgram' in props) {
        const program: unknown = props.currentProgram;
        if (isLinkedProgram(program)) {
          programs.add(program);
        }
      }
    });
    programsToWake = [...programs];
  }
  void renderer.compileAsync(scene, camera).then(onShadersCompiled);
  // If the driver never reports completion, carry on and let first use do the waiting
  const compileFallback = window.setTimeout(onShadersCompiled, 6000);

  /** Runs one frame's share of the warm-up. Returns true while textures are still uploading. */
  function advanceGpuWarmup(): boolean {
    if (programsToWake === null) {
      return true;
    }
    if (programsToWake.length > 0) {
      const deadline = performance.now() + GPU_BUDGET_MS;
      while (programsToWake.length > 0 && performance.now() < deadline) {
        programsToWake.pop()?.getUniforms();
      }
      return true;
    }
    if (!gpuReady) {
      // The wrapper's picture is usually printed by now. On a slow phone it may not be: wait for
      // it a moment, so the pack never shows up bare and then changes.
      const now = performance.now();
      pictureWaitEnds ??= now + PICTURE_WAIT_MS;
      if (!textures.pictured() && now < pictureWaitEnds) {
        return true;
      }
      // This frame draws the sealed pack for the first time and uploads its maps; start the
      // card uploads on the next one.
      gpuReady = true;
      canvas.style.opacity = '1';
      return true;
    }
    return uploadNextTexture();
  }

  function syncDeck(state: DeckSyncState): void {
    const previousActive = deckActive;
    const previousDismissed = deckDismissed;
    const nextDismissed = state.dismissed ?? new Set<number>();
    deckActive = state.active;
    deckLayout = state.layout;
    deckFlipped = state.flipped;
    deckDismissed = nextDismissed;
    // A sync follows something the visitor did to the deck, so art that is held still plays for a
    // moment on the card they turned to
    artCadence().wake();

    let newlyDismissed = false;
    rigs.forEach((rig, i) => {
      const shouldBeDismissed = nextDismissed.has(i);
      if (shouldBeDismissed && !previousDismissed.has(i)) {
        rig.dismissed = true;
        rig.dismissAge = 0;
        rig.throwDir = state.dismissDir ?? -1;
        newlyDismissed = true;
        if (hoverIndex === i) {
          hoverIndex = -1;
          hoverPoint = null;
        }
        if (artHoverIndex === i) {
          leaveArt();
        }
        if (moveHoverCard === i) {
          clearMoveHover();
        }
      } else if (!shouldBeDismissed && rig.dismissed) {
        rig.dismissed = false;
        rig.dismissAge = 0;
        rig.scale = 1;
        rig.group.visible = true;
      }
    });

    const allDismissed = nextDismissed.size >= cardCount;
    if (newlyDismissed) {
      if (!allDismissed && rigs[state.active]?.rarity === 'ultra-rare') {
        emitUltraSparks();
      } else if (allDismissed) {
        emitUltraSparks();
      }
      return;
    }

    if (previousActive !== state.active && state.layout === 'stack' && !allDismissed) {
      if (rigs[state.active]?.rarity === 'ultra-rare') {
        emitUltraSparks();
      }
      if (state.direction === 'next') {
        const old = rigs[previousActive];
        if (old) {
          old.throwDir = -1;
          old.throwUntil = clockTime + 0.28;
        }
      } else if (state.direction === 'prev') {
        const incoming = rigs[state.active];
        if (incoming) {
          incoming.x = -3.2;
          incoming.rotZ = -0.3;
        }
      }
    }
  }

  /**
   * Off the hand, the pack glides on its release speed and a damped spring brings it back to face
   * the viewer by the nearest full turn, so the seal is always where the tear expects it.
   */
  function settleSpin(dt: number): void {
    if (spinDragging || (spinYaw === 0 && spinPitch === 0 && spinVelYaw === 0)) {
      return;
    }
    const home = Math.round(spinYaw / TAU) * TAU;
    if (phase === 'sealed') {
      spinVelYaw += (-SPIN_STIFFNESS * (spinYaw - home) - SPIN_DAMPING * spinVelYaw) * dt;
      spinYaw += spinVelYaw * dt;
    } else {
      // Once the rip has started there is no time to swing: ease straight home
      spinVelYaw = 0;
      spinYaw += (home - spinYaw) * Math.min(1, dt * 10);
    }
    spinPitch += (0 - spinPitch) * Math.min(1, dt * 7);
    if (
      Math.abs(spinYaw - home) < 0.002 &&
      Math.abs(spinVelYaw) < 0.02 &&
      Math.abs(spinPitch) < 0.002
    ) {
      spinYaw = 0;
      spinPitch = 0;
      spinVelYaw = 0;
    }
  }

  function updateDeck(dt: number): void {
    const k = 1 - Math.exp(-dt * 11);
    deckScale += (targetDeckScale() - deckScale) * k;
    cardsGroup.scale.setScalar(deckScale);

    const dragWorld = cardDragActive ? cardDragDx / (pxPerWorld() * deckScale) : 0;

    // Build remaining stack order for non-dismissed cards so dismissed cards never reappear behind
    const remainingDepth = new Map<number, number>();
    if (deckLayout === 'stack') {
      let depth = 0;
      for (let step = 0; step < cardCount; step += 1) {
        const idx = (deckActive + step) % cardCount;
        if (!deckDismissed.has(idx)) {
          remainingDepth.set(idx, depth);
          depth += 1;
        }
      }
    }

    rigs.forEach((rig, i) => {
      if (rig.dismissed) {
        rig.dismissAge += dt;
        const duration = 0.36;
        if (rig.dismissAge >= duration) {
          rig.group.visible = false;
          return;
        }
        const p = rig.dismissAge / duration;
        const ease = easeOutCubic(p);
        rig.x += (rig.throwDir * 5.2 - rig.x) * Math.min(1, dt * 14);
        rig.y += (0.45 - rig.y) * Math.min(1, dt * 10);
        rig.z += (0.65 - rig.z) * Math.min(1, dt * 10);
        rig.rotZ += (-rig.throwDir * 0.42 - rig.rotZ) * Math.min(1, dt * 12);
        rig.rotY += (rig.throwDir * 0.35 - rig.rotY) * Math.min(1, dt * 10);
        rig.bright = Math.max(0, 1 - p * 1.15);
        rig.scale = Math.max(0.28, 1 - ease * 0.68);
        rig.group.visible = true;
        applyRig(rig);
        return;
      }

      const pose =
        deckLayout === 'stack'
          ? stackPose(remainingDepth.get(i) ?? 0)
          : computePose(deckLayout, i, deckActive, cardCount, stageAspect);
      const isTop = deckLayout === 'stack' && i === deckActive;
      let tx = pose.x;
      let ty = pose.y;
      let tz = pose.z;
      let trz = pose.rotZ;
      let trx = 0;
      let tryy = deckFlipped.has(i) ? Math.PI : 0;

      if (rig.throwUntil > clockTime) {
        tx = rig.throwDir * 3.4;
        ty = 0.25;
        trz = rig.throwDir * 0.35;
        tz = 0.5;
      } else if (deckLayout === 'stack' && !isTop && rig.x < -0.45) {
        // Tuck returning thrown card cleanly behind the stack so it never slices across the front card
        tz = pose.z - 0.28;
      }
      if (cardDragActive && i === cardDragIndex) {
        tx += dragWorld;
        trz -= dragWorld * 0.12;
        tz += 0.1;
      }
      if (i === hoverIndex && !cardDragActive && (isTop || deckLayout === 'spread')) {
        trx += hoverTiltX;
        tryy += hoverTiltY;
        tz += 0.12;
      }

      rig.x += (tx - rig.x) * k;
      rig.y += (ty - rig.y) * k;
      rig.z += (tz - rig.z) * k;
      rig.rotX += (trx - rig.rotX) * k;
      rig.rotY += (tryy - rig.rotY) * k;
      rig.rotZ += (trz - rig.rotZ) * k;
      rig.bright += (pose.brightness - rig.bright) * k;
      rig.scale += (1 - rig.scale) * k;
      rig.group.visible = pose.visible;
      applyRig(rig);
    });

    // Refined pointer-following glint scaled gently by card rarity
    if (hoverPoint && hoverIndex >= 0) {
      const hoveredRarity = rigs[hoverIndex]?.rarity ?? 'common';
      const targetGlare =
        hoveredRarity === 'ultra-rare' ? 1.25 : hoveredRarity === 'rare' ? 1.0 : 0.55;
      glareLight.color.set(hoveredRarity === 'ultra-rare' ? '#fff7d6' : '#ffffff');
      glareLight.position.set(hoverPoint.x, hoverPoint.y, hoverPoint.z + 1.6);
      glareLight.intensity += (targetGlare - glareLight.intensity) * k;
    } else {
      glareLight.intensity += (0 - glareLight.intensity) * k;
    }

    updateDemos(dt);
  }

  let rafId = 0;
  let lastNow = performance.now();

  function animate(now: number): void {
    const frameMs = now - lastNow;
    const dt = Math.min(0.05, Math.max(0.001, frameMs * 0.001));
    lastNow = now;
    clockTime += dt;

    if (phase === 'sealed') {
      const idleFloatY = Math.sin(clockTime * 1.45) * 0.085;
      const held = pointerHover || spinDragging;
      const idleRotY = held ? 0 : Math.sin(clockTime * 0.72) * 0.14;
      const idleRotX = held ? 0 : Math.cos(clockTime * 0.95) * 0.05;
      packRoot.position.y = idleFloatY;
      curRotX += (targetRotX + idleRotX - curRotX) * Math.min(1, dt * 8);
      curRotY += (targetRotY + idleRotY - curRotY) * Math.min(1, dt * 8);
      settleSpin(dt);
      packRoot.rotation.set(curRotX + spinPitch, curRotY + spinYaw, 0);

      if (!draggingTear && tearProgress > 0) {
        tearProgress = Math.max(0, tearProgress - dt * 2.4);
        updateTearMeshes(tearProgress);
      }
      // A press that missed the seal flares the tear line for a moment
      const cue = Math.max(0, (sealCueUntil - clockTime) / SEAL_CUE_SECONDS);
      guideMat.opacity = Math.min(
        1,
        0.28 + 0.26 * (0.5 + 0.5 * Math.sin(clockTime * 3.1)) + cue * 0.6,
      );
      tearGuideMesh.scale.y = 1 + cue * 2.4;
      shadowMesh.scale.setScalar(packScale * (1 - idleFloatY * 0.35));
    } else if (phase === 'ripping') {
      curRotX += (-0.06 - curRotX) * Math.min(1, dt * 9);
      curRotY += (tearOriginDir * 0.14 - curRotY) * Math.min(1, dt * 9);
      settleSpin(dt);
      packRoot.rotation.set(curRotX + spinPitch, curRotY + spinYaw, 0);

      const accel = tearProgress < 0.14 ? 0.72 : 1.45;
      tearProgress += dt * ripAutoSpeed * accel;
      updateTearMeshes(tearProgress, tearOriginDir);
      guideMat.opacity = Math.max(0, 0.45 * (1 - tearProgress));
      if (tearProgress <= 1.04) {
        emitTearSparks(Math.min(1, tearProgress), 3, tearOriginDir);
      }
      if (tearProgress >= 1.18) {
        phase = 'emerging';
        emergeElapsed = 0;
        tearDetachedElapsed = 0;
      }
    } else if (phase === 'emerging') {
      emergeElapsed += dt;
      tearDetachedElapsed += dt;

      curRotX += (0 - curRotX) * Math.min(1, dt * 7);
      curRotY += (0 - curRotY) * Math.min(1, dt * 7);
      settleSpin(dt);
      packRoot.rotation.set(curRotX + spinPitch, curRotY + spinYaw, 0);
      packRoot.position.y += (0 - packRoot.position.y) * Math.min(1, dt * 7);

      tearGroup.position.x = tearOriginDir * tearDetachedElapsed * 2.4;
      tearGroup.position.y =
        tearDetachedElapsed * 1.45 - 2.6 * tearDetachedElapsed * tearDetachedElapsed;
      tearGroup.position.z = tearDetachedElapsed * 0.9;
      tearGroup.rotation.z = -tearOriginDir * tearDetachedElapsed * 2.6;
      tearGroup.rotation.x = tearDetachedElapsed * 1.8;

      const t = Math.min(1, emergeElapsed / 0.7);
      const riseEase = easeOutBack(Math.min(1, t * 1.08));
      const dropEase = easeOutCubic(Math.max(0, (t - 0.14) / 0.86));

      bodyGroup.position.y = -dropEase * 1.95;
      bodyGroup.rotation.x = dropEase * 0.16;
      const wrapperAlpha = Math.max(0, 1 - dropEase * 1.25);
      const keepWrapperDepth = wrapperAlpha > 0.96;
      frontMat.opacity = wrapperAlpha;
      frontMat.depthWrite = keepWrapperDepth;
      backMat.opacity = wrapperAlpha;
      backMat.depthWrite = keepWrapperDepth;
      innerFoilMat.opacity = wrapperAlpha;
      innerFoilMat.depthWrite = keepWrapperDepth;
      bodyGroup.visible = wrapperAlpha > 0.01;
      guideMat.opacity = 0;
      shadowMat.opacity = wrapperAlpha * 0.82;
      interiorGlow.intensity = wrapperAlpha * 2.2;

      rigs.forEach((rig, i) => {
        const from = pouchPose(i);
        const to = risenPose(i);
        rig.x = from.x + (to.x - from.x) * riseEase;
        rig.y = from.y + (to.y - from.y) * riseEase;
        rig.z = from.z + (to.z - from.z) * riseEase;
        rig.rotZ = from.rotZ + (to.rotZ - from.rotZ) * riseEase;
        applyRig(rig);
      });

      if (t >= 1) {
        phase = 'presenting';
        spinYaw = 0;
        spinPitch = 0;
        spinVelYaw = 0;
        presentElapsed = 0;
        presentStartPackScale = packRoot.scale.x;
        tearGroup.visible = false;
        bodyGroup.visible = false;
        presentStart.length = 0;
        rigs.forEach((rig) => {
          presentStart.push({ x: rig.x, y: rig.y, z: rig.z, rotZ: rig.rotZ });
        });
      }
    } else if (phase === 'presenting') {
      presentElapsed += dt;
      const t = Math.min(1, presentElapsed / 0.65);
      const e = easeOutCubic(t);
      packRoot.scale.setScalar(presentStartPackScale + (1 - presentStartPackScale) * e);
      deckScale = 1 + (targetDeckScale() - 1) * e;
      cardsGroup.scale.setScalar(deckScale);
      cardsGroup.position.y = 0.1 * e;

      rigs.forEach((rig, i) => {
        const start = presentStart[i];
        const pose = computePose('stack', i, 0, cardCount, stageAspect);
        if (!start) {
          return;
        }
        rig.x = start.x + (pose.x - start.x) * e;
        rig.y = start.y + (pose.y - start.y) * e;
        rig.z = start.z + (pose.z - start.z) * e;
        rig.rotZ = start.rotZ + (pose.rotZ - start.rotZ) * e;
        rig.bright = 1 + (pose.brightness - 1) * e;
        applyRig(rig);
      });
      updateDemos(dt);

      if (t >= 1) {
        phase = 'deck';
        if (!openedNotified) {
          openedNotified = true;
          options.onOpened();
        }
      }
    } else {
      updateDeck(dt);
    }

    const posAttr = sparkGeo.getAttribute('position');
    if (posAttr instanceof BufferAttribute) {
      const arr = posAttr.array as Float32Array;
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        if (!sp) {
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        sp.vy -= 4.2 * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
        }
      }
      for (let i = 0; i < maxSparks; i += 1) {
        const sp = sparks[i];
        const ptr = i * 3;
        arr[ptr] = sp ? sp.x : 0;
        arr[ptr + 1] = sp ? sp.y : -999;
        arr[ptr + 2] = sp ? sp.z : 0;
      }
      posAttr.needsUpdate = true;
    }

    const uploadsLeft = advanceGpuWarmup();
    if (gpuReady) {
      // Only frames of a settled scene say what rendering costs: not uploads, not the opening
      const settled = !uploadsLeft && (phase === 'sealed' || phase === 'deck');
      if (settled) {
        renderScale.frame(frameMs);
      } else {
        renderScale.skip();
      }
      // The art is judged after the resolution, and only on frames that show cards
      const deckSteady = settled && phase === 'deck' && renderScale.resting;
      const cadence = artCadence();
      cadence.frame(frameMs, deckSteady);
      (cadence === stackCadence ? spreadCadence : stackCadence).frame(frameMs, false);
      if (renderScale.scale !== renderer.getPixelRatio()) {
        renderer.setPixelRatio(renderScale.scale);
      }
      // New cards get one frame inside the sealed pouch, hidden by the wrapper: it binds their
      // materials and programs now, so the frame that first shows them during a tear is ordinary.
      const warmCards = !cardsWarm && !uploadsLeft && phase === 'sealed' && !cardsGroup.visible;
      if (warmCards) {
        cardsGroup.visible = true;
      }
      renderer.render(scene, camera);
      if (warmCards) {
        cardsGroup.visible = false;
      }
      if (warmCards || cardsGroup.visible) {
        cardsWarm = true;
      }
    }
    if (warmingUp && gpuReady && !uploadsLeft && cardsWarm) {
      warmingUp = false;
      syncLoop();
    }
    if (running) {
      rafId = window.requestAnimationFrame(animate);
    } else {
      rafId = 0;
    }
  }

  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let running = false;
  /**
   * The first GPU warm-up runs even while the pack is off screen (on a phone it starts well below
   * the fold), so the pack is ready by the time it is scrolled to. After that the scene only runs
   * while it can be seen.
   */
  let warmingUp = true;

  function syncLoop(): void {
    const shouldRun = tabVisible && (inView || warmingUp);
    if (shouldRun && !running) {
      running = true;
      renderScale.skip();
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(animate);
    } else if (!shouldRun && running) {
      running = false;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }
  }

  let visibilityObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) {
          inView = entry.isIntersecting;
          syncLoop();
        }
      },
      { rootMargin: '160px 0px' },
    );
    visibilityObserver.observe(canvas.parentElement ?? canvas);
  }

  const onVisibilityChange = (): void => {
    tabVisible = !document.hidden;
    syncLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  syncLoop();

  return {
    triggerRip,
    reset,
    setCards,
    syncDeck,
    dispose(): void {
      disposed = true;
      window.clearTimeout(compileFallback);
      running = false;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      visibilityObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();

      bodyFront.geometry.dispose();
      bodyBack.geometry.dispose();
      tearFront.geometry.dispose();
      tearBack.geometry.dispose();
      guideGeo.dispose();
      cardChassisGeo.dispose();
      cardFaceGeo.dispose();
      anchorArtGeo.dispose();
      for (const anchorMat of anchorMats) {
        anchorMat.dispose();
      }
      for (const pbr of Object.values(cardPbrByRarity)) {
        pbr.dispose();
      }
      cardBackPbr.dispose();
      sharedCardBack.dispose();
      sparkGeo.dispose();
      shadowGeo.dispose();

      frontMat.dispose();
      backMat.dispose();
      innerFoilMat.dispose();
      guideMat.dispose();
      for (const edgeMat of Object.values(cardEdgeMatByRarity)) {
        edgeMat.dispose();
      }
      sparkMat.dispose();
      shadowMat.dispose();
      disposeRigs();

      shadowTex.dispose();
      textures.dispose();
      studioEnv.dispose();
      renderer.dispose();
    },
  };
}
