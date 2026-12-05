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
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { ProjectCardData } from '../../data/site';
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
import { CARD_H, CARD_W, computeDeckScale, computePackScale, computePose } from './deckLayout';
import {
  type DeformableShell,
  PACK_DIMS,
  applyTearDeformation,
  computePackPillowZ,
  createPackShell,
} from './packGeometry';
import { createPackTextures, createStudioEnvironment } from './packTextures';

interface DeckSyncState {
  readonly active: number;
  readonly layout: DeckViewMode;
  readonly flipped: ReadonlySet<number>;
  readonly direction?: 'next' | 'prev' | null;
}

export interface PackScene3dHandle {
  triggerRip(): void;
  reset(): void;
  syncDeck(state: DeckSyncState): void;
  dispose(): void;
}

interface PackScene3dOptions {
  readonly cards: readonly ProjectCardData[];
  /** One canvas-backed demo per card; rendered as a texture on that card's art window. */
  readonly surfaces: readonly (DemoSurface | null)[];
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
  readonly group: Group;
  readonly chassisMesh: Mesh;
  readonly frontFaceMesh: Mesh;
  readonly backFaceMesh: Mesh;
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
  throwUntil: number;
  throwDir: 1 | -1;
  hoveredMove: number;
  activeMove: number;
  activeMoveUntil: number;
}

const CARD_CORE_DEPTH = 0.016;
const CARD_BEVEL = 0.008;
const CARD_HALF_Z = CARD_CORE_DEPTH / 2 + CARD_BEVEL;
const CARD_RADIUS = 0.104;
const CAMERA_Z = 8.15;
const CAMERA_FOV = 32;
const VISIBLE_HEIGHT = 2 * CAMERA_Z * Math.tan((CAMERA_FOV * Math.PI) / 360);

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

const CARD_NORMAL_SCALE = new Vector2(0.45, 0.45);

function makeFaceMaterial(map: CanvasTexture, pbr: CardPbrMaps, mobile: boolean): CardSurfaceMat {
  if (mobile) {
    return new MeshStandardMaterial({
      map,
      roughnessMap: pbr.roughnessMap,
      metalnessMap: pbr.metalnessMap,
      normalMap: pbr.normalMap,
      normalScale: CARD_NORMAL_SCALE,
      roughness: 1.0,
      metalness: 0.72,
      envMapIntensity: 0.65,
    });
  }
  return new MeshPhysicalMaterial({
    map,
    roughnessMap: pbr.roughnessMap,
    metalnessMap: pbr.metalnessMap,
    normalMap: pbr.normalMap,
    normalScale: CARD_NORMAL_SCALE,
    roughness: 1.0,
    metalness: 0.72,
    clearcoat: 0.32,
    clearcoatRoughness: 0.34,
    iridescence: 0.12,
    iridescenceIOR: 1.36,
    iridescenceThicknessRange: [150, 320],
    envMapIntensity: 0.58,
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

export function mountPackScene3d(
  canvas: HTMLCanvasElement,
  options: PackScene3dOptions,
): PackScene3dHandle | null {
  const isMobile =
    typeof window !== 'undefined' &&
    ((window.matchMedia?.('(pointer: coarse)').matches ?? false) || window.innerWidth < 768);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isMobile || dpr < 1.5,
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
  } catch {
    return null;
  }

  const cards = options.cards;
  const cardCount = cards.length;

  renderer.setPixelRatio(Math.min(dpr, isMobile ? 1.25 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;

  const scene = new Scene();
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 40);
  camera.position.set(0, 0.08, CAMERA_Z);

  const studioEnv = createStudioEnvironment(renderer);
  scene.environment = studioEnv.texture;
  const textures = createPackTextures(cardCount, isMobile);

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
  const cardPbr = createCardPbrMaps(isMobile, true);
  const cardBackPbr = createCardPbrMaps(isMobile, false);
  const sharedCardBack = createSharedCardBack(isMobile);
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
  const cardEdgeMat: CardSurfaceMat = isMobile
    ? new MeshStandardMaterial({
        color: new Color('#bcc7d1'),
        metalness: 0.86,
        roughness: 0.3,
        envMapIntensity: 0.92,
      })
    : new MeshPhysicalMaterial({
        color: new Color('#bcc7d1'),
        metalness: 0.86,
        roughness: 0.3,
        clearcoat: 0.26,
        clearcoatRoughness: 0.32,
        envMapIntensity: 0.92,
      });

  const rigs: CardRig[] = cards.map((card, i) => {
    const cardTextures = createCardTextures(card, i, cardCount, {
      sharedBack: sharedCardBack.texture,
      compact: isMobile,
    });
    const front = makeFaceMaterial(cardTextures.front, cardPbr, isMobile);
    const back = makeFaceMaterial(cardTextures.back, cardBackPbr, isMobile);

    const group = new Group();
    const chassisMesh = new Mesh(cardChassisGeo, cardEdgeMat);
    const frontFaceMesh = new Mesh(cardFaceGeo, front);
    frontFaceMesh.position.z = CARD_HALF_Z + 0.0006;
    const backFaceMesh = new Mesh(cardFaceGeo, back);
    backFaceMesh.position.z = -(CARD_HALF_Z + 0.0006);
    backFaceMesh.rotation.y = Math.PI;
    group.add(chassisMesh, frontFaceMesh, backFaceMesh);
    cardsGroup.add(group);

    // Live demo rendered as a PBR surface under the same soft clearcoat finish as the card face
    const surface = options.surfaces[i] ?? null;
    let artTexture: CanvasTexture | null = null;
    let artMat: CardSurfaceMat | null = null;
    let artMesh: Mesh | null = null;
    if (surface) {
      artTexture = new CanvasTexture(surface.canvas);
      artTexture.colorSpace = SRGBColorSpace;
      artTexture.anisotropy = isMobile ? 4 : 8;
      artTexture.minFilter = LinearFilter;
      artMat = isMobile
        ? new MeshStandardMaterial({
            map: artTexture,
            emissive: new Color('#ffffff'),
            emissiveMap: artTexture,
            emissiveIntensity: 0.44,
            roughness: 0.42,
            metalness: 0.06,
            envMapIntensity: 0.55,
          })
        : new MeshPhysicalMaterial({
            map: artTexture,
            emissive: new Color('#ffffff'),
            emissiveMap: artTexture,
            emissiveIntensity: 0.42,
            roughness: 0.42,
            metalness: 0.06,
            clearcoat: 0.32,
            clearcoatRoughness: 0.34,
            iridescence: 0.1,
            iridescenceIOR: 1.36,
            iridescenceThicknessRange: [150, 320],
            envMapIntensity: 0.55,
          });
      const faceW = CARD_W - CARD_BEVEL * 1.4;
      const faceH = CARD_H - CARD_BEVEL * 1.4;
      const artW = (ART_RECT.w / CARD_TEX_W) * faceW;
      const artH = (ART_RECT.h / CARD_TEX_H) * faceH;
      artMesh = new Mesh(new PlaneGeometry(artW, artH), artMat);
      artMesh.position.set(
        ((ART_RECT.x + ART_RECT.w / 2) / CARD_TEX_W - 0.5) * faceW,
        (0.5 - (ART_RECT.y + ART_RECT.h / 2) / CARD_TEX_H) * faceH,
        CARD_HALF_Z + 0.0022,
      );
      group.add(artMesh);
    }
    return {
      group,
      chassisMesh,
      frontFaceMesh,
      backFaceMesh,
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
      throwUntil: 0,
      throwDir: -1,
      hoveredMove: -1,
      activeMove: -1,
      activeMoveUntil: 0,
    };
  });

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
    const shade = rig.bright;
    rig.frontMat.color.setScalar(shade);
    rig.backMat.color.setScalar(shade);
    if (rig.artMat) {
      rig.artMat.color.setScalar(shade);
      rig.artMat.emissiveIntensity = 0.42 * shade;
    }
  }

  const demoInterval = isMobile ? 1 / 16 : 1 / 30;
  let lastDemoUpdate = -1;
  let demoDirty = true;

  function updateDemos(): void {
    const shouldRedraw = demoDirty || clockTime - lastDemoUpdate >= demoInterval;
    if (shouldRedraw) {
      lastDemoUpdate = clockTime;
      demoDirty = false;
    }
    rigs.forEach((rig, i) => {
      if (rig.activeMove >= 0 && clockTime >= rig.activeMoveUntil) {
        rig.activeMove = -1;
        rig.textures.setMoveState(rig.hoveredMove, -1);
      }
      if (!shouldRedraw) {
        return;
      }
      const live =
        rig.group.visible && !deckFlipped.has(i) && (deckLayout === 'spread' || i === deckActive);
      if (live && rig.surface && rig.artTexture) {
        rig.surface.update(clockTime * 1000);
        rig.artTexture.needsUpdate = true;
      }
    });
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

  function emitTearSparks(progress: number, count: number, dir: 1 | -1): void {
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
    cardDragIndex = -1;
    cardDragActive = false;
    hoverIndex = -1;
    sparks.length = 0;
    deckActive = 0;
    deckLayout = 'stack';
    deckFlipped = new Set();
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
    renderer.setSize(canvasW, canvasH, false);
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

  const hitPack = (): { hit: boolean; nearTear: boolean; hitU: number } => {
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
    const localY = first.point.y - packRoot.position.y;
    const hitU = Math.max(0, Math.min(1, first.point.x / PACK_DIMS.width + 0.5));
    return { hit: true, nearTear: isTearMesh || localY > tearSeamY - 0.36, hitU };
  };

  function isCardInteractive(index: number): boolean {
    if (deckLayout === 'spread') {
      return true;
    }
    return (index - deckActive + cardCount) % cardCount === 0;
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
      if (!r.group.visible) {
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
          demoDirty = true;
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
      canvas.style.cursor = info.nearTear ? 'ew-resize' : info.hit ? 'pointer' : 'default';
    } else {
      canvas.style.cursor = 'default';
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    const isTouch = e.pointerType === 'touch';
    updatePointerNdc(e.clientX, e.clientY);
    if (phase === 'sealed') {
      const packHit = hitPack();
      if (!packHit.hit) {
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
        demoDirty = true;
      } else if (pressedMove) {
        const rig = rigs[pressedMove.index];
        if (rig) {
          rig.activeMove = pressedMove.moveIndex;
          rig.activeMoveUntil = clockTime + 1.15;
          rig.textures.setMoveState(rig.hoveredMove, rig.activeMove);
          rig.surface?.triggerMove?.(pressedMove.moveIndex);
          demoDirty = true;
        }
      } else if (deckLayout === 'stack' && index !== deckActive) {
        options.onSelect(index);
      } else {
        options.onCardClick(index);
      }
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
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

  // Pre-compile all pack + card shaders and upload textures upfront so opening the booster never freezes
  cardsGroup.visible = true;
  for (const rig of rigs) {
    rig.surface?.update(0);
    if (rig.artTexture) {
      rig.artTexture.needsUpdate = true;
    }
  }
  renderer.compile(scene, camera);
  renderer.initTexture(textures.frontMap);
  renderer.initTexture(textures.backMap);
  renderer.initTexture(textures.roughnessMap);
  renderer.initTexture(textures.metalnessMap);
  renderer.initTexture(textures.normalMap);
  renderer.initTexture(cardPbr.roughnessMap);
  renderer.initTexture(cardPbr.metalnessMap);
  renderer.initTexture(cardPbr.normalMap);
  renderer.initTexture(cardBackPbr.roughnessMap);
  renderer.initTexture(cardBackPbr.metalnessMap);
  renderer.initTexture(cardBackPbr.normalMap);
  renderer.initTexture(sharedCardBack.texture);
  for (const rig of rigs) {
    renderer.initTexture(rig.textures.front);
    if (rig.artTexture) {
      renderer.initTexture(rig.artTexture);
    }
  }
  cardsGroup.visible = false;

  function syncDeck(state: DeckSyncState): void {
    const previousActive = deckActive;
    deckActive = state.active;
    deckLayout = state.layout;
    deckFlipped = state.flipped;
    if (previousActive !== state.active && state.layout === 'stack') {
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

  function updateDeck(dt: number): void {
    const k = 1 - Math.exp(-dt * 11);
    deckScale += (targetDeckScale() - deckScale) * k;
    cardsGroup.scale.setScalar(deckScale);

    const dragWorld = cardDragActive ? cardDragDx / (pxPerWorld() * deckScale) : 0;

    rigs.forEach((rig, i) => {
      const pose = computePose(deckLayout, i, deckActive, cardCount, stageAspect);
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
      rig.group.visible = pose.visible;
      applyRig(rig);
    });

    // Subtle pointer-following glint
    if (hoverPoint && hoverIndex >= 0) {
      glareLight.position.set(hoverPoint.x, hoverPoint.y, hoverPoint.z + 1.5);
      glareLight.intensity += (1.35 - glareLight.intensity) * k;
    } else {
      glareLight.intensity += (0 - glareLight.intensity) * k;
    }

    updateDemos();
  }

  let rafId = 0;
  let lastNow = performance.now();

  function animate(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
    lastNow = now;
    clockTime += dt;

    if (phase === 'sealed') {
      const idleFloatY = Math.sin(clockTime * 1.45) * 0.085;
      const idleRotY = pointerHover ? 0 : Math.sin(clockTime * 0.72) * 0.14;
      const idleRotX = pointerHover ? 0 : Math.cos(clockTime * 0.95) * 0.05;
      packRoot.position.y = idleFloatY;
      curRotX += (targetRotX + idleRotX - curRotX) * Math.min(1, dt * 8);
      curRotY += (targetRotY + idleRotY - curRotY) * Math.min(1, dt * 8);
      packRoot.rotation.set(curRotX, curRotY, 0);

      if (!draggingTear && tearProgress > 0) {
        tearProgress = Math.max(0, tearProgress - dt * 2.4);
        updateTearMeshes(tearProgress);
      }
      guideMat.opacity = 0.28 + 0.26 * (0.5 + 0.5 * Math.sin(clockTime * 3.1));
      shadowMesh.scale.setScalar(packScale * (1 - idleFloatY * 0.35));
    } else if (phase === 'ripping') {
      curRotX += (-0.06 - curRotX) * Math.min(1, dt * 9);
      curRotY += (tearOriginDir * 0.14 - curRotY) * Math.min(1, dt * 9);
      packRoot.rotation.set(curRotX, curRotY, 0);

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
      packRoot.rotation.set(curRotX, curRotY, 0);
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
      updateDemos();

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

    renderer.render(scene, camera);
    if (running) {
      rafId = window.requestAnimationFrame(animate);
    } else {
      rafId = 0;
    }
  }

  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let running = false;

  function syncLoop(): void {
    const shouldRun = inView && tabVisible;
    if (shouldRun && !running) {
      running = true;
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
    syncDeck,
    dispose(): void {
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
      cardPbr.dispose();
      cardBackPbr.dispose();
      sharedCardBack.dispose();
      sparkGeo.dispose();
      shadowGeo.dispose();

      frontMat.dispose();
      backMat.dispose();
      innerFoilMat.dispose();
      guideMat.dispose();
      cardEdgeMat.dispose();
      sparkMat.dispose();
      shadowMat.dispose();
      for (const rig of rigs) {
        rig.frontMat.dispose();
        rig.backMat.dispose();
        rig.textures.dispose();
        rig.artMesh?.geometry.dispose();
        rig.artMat?.dispose();
        rig.artTexture?.dispose();
      }

      shadowTex.dispose();
      textures.dispose();
      studioEnv.dispose();
      renderer.dispose();
    },
  };
}
