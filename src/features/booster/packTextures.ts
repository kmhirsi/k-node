import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { type Rgb, css, mix, rgb } from '../demos/artKit';
import { PACK_ARTS, type PackArt, type SceneMaker, developPackArt, packArtFor } from './packArt';
import { CRIMP_RIDGE_CYCLES, TEAR_V_FROM_TOP } from './packGeometry';

export interface PackTextureBundle {
  readonly frontMap: CanvasTexture;
  readonly backMap: CanvasTexture;
  readonly roughnessMap: CanvasTexture;
  readonly metalnessMap: CanvasTexture;
  readonly normalMap: CanvasTexture;
  /**
   * Prints the wrapper of a pack, by the pack's number in the series (from 1). Its picture is taken
   * in the background the first time and printed when it is ready; the next pack's picture is taken
   * right after, so that wrapper is whole the moment it is dealt.
   */
  wrap(packNumber: number): void;
  /** Whether the wrapper on the pack has its picture, or never will (no canvas to draw one on). */
  pictured(): boolean;
  dispose(): void;
}

/** The wrapper's drawing space. The textures are this, scaled down on a phone. */
const FRONT_W = 1024;
const FRONT_H = 1536;
const CRIMP_TOP = Math.round(FRONT_H * 0.088);
const CRIMP_BOTTOM = Math.round(FRONT_H * 0.914);
const TEAR_Y = Math.round(FRONT_H * TEAR_V_FROM_TOP);
/** Room kept under the picture for the two caption lines. */
const CAPTION_H = 76;
/** How tall the picture is taken to be until it has been taken. */
const PICTURE_H = 920;

const SANS = '"Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';
const INK = '#f6f8f9';
const MUTED = 'rgba(226, 232, 236, 0.62)';
const BLACK: Rgb = [0, 0, 0];

/** Everything that is printed on one wrapper. */
interface Wrapper {
  readonly art: PackArt;
  /** Its picture, or null while that is still being taken. */
  readonly picture: HTMLCanvasElement | null;
  readonly cardCount: number;
}

function hash2d(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function drawKNodeMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  well: string,
): void {
  // Exact K2.4 Single Live LED geometry (64x64 coordinate space) for crisp zero-latency rendering
  const scale = size / 64;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // Left vertical bar
  ctx.beginPath();
  ctx.moveTo(18, 17);
  ctx.lineTo(18, 47);
  ctx.stroke();

  // Right 45-degree split chevron
  ctx.beginPath();
  ctx.moveTo(46, 17);
  ctx.lineTo(31, 32);
  ctx.lineTo(46, 47);
  ctx.stroke();

  // 3 hollow white perimeter nodes
  const hollowNodes: ReadonlyArray<readonly [number, number]> = [
    [18, 12],
    [18, 52],
    [49, 50],
  ];
  for (const [nx, ny] of hollowNodes) {
    ctx.fillStyle = well;
    ctx.beginPath();
    ctx.arc(nx, ny, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // 1 solid Electric Teal live LED node (top-right)
  ctx.fillStyle = '#2dd4bf';
  ctx.beginPath();
  ctx.arc(49, 14, 5.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCrimpBands(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const paintBand = (y: number, height: number): void => {
    const grad = ctx.createLinearGradient(0, y, w, y);
    grad.addColorStop(0, '#182125');
    grad.addColorStop(0.28, '#28363c');
    grad.addColorStop(0.52, '#1d272b');
    grad.addColorStop(0.78, '#2c3c42');
    grad.addColorStop(1, '#161e22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, w, height);

    // Smooth sinusoidal flute shading locked to CRIMP_RIDGE_CYCLES (zero moire beat with normal/mesh)
    const ridgeW = w / CRIMP_RIDGE_CYCLES;
    for (let i = 0; i < CRIMP_RIDGE_CYCLES; i += 1) {
      const rx = i * ridgeW;
      const fluteGrad = ctx.createLinearGradient(rx, y, rx + ridgeW, y);
      fluteGrad.addColorStop(0, 'rgba(0, 0, 0, 0.16)');
      fluteGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.07)');
      fluteGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.04)');
      fluteGrad.addColorStop(0.82, 'rgba(0, 0, 0, 0.22)');
      fluteGrad.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = fluteGrad;
      ctx.fillRect(rx, y, ridgeW + 0.5, height);
    }
  };

  paintBand(0, CRIMP_TOP);
  paintBand(CRIMP_BOTTOM, h - CRIMP_BOTTOM);
}

/**
 * The pack art: one card's scene, full width, with no edge of its own. It sinks into the film above,
 * where the title stands, and below, where the captions are.
 */
function drawPicture(
  ctx: CanvasRenderingContext2D,
  wrapper: Wrapper,
  deep: Rgb,
  accent: Rgb,
): void {
  const { picture } = wrapper;
  const bottom = CRIMP_BOTTOM - CAPTION_H;
  const height = picture ? Math.round((FRONT_W * picture.height) / picture.width) : PICTURE_H;
  const top = bottom - height;
  if (picture) {
    ctx.drawImage(picture, 0, top, FRONT_W, height);
  } else {
    // Until the picture is taken: the film in the art's own colour, lighter where the hero will be
    const wash = ctx.createLinearGradient(0, top, 0, bottom);
    wash.addColorStop(0, css(deep));
    wash.addColorStop(0.55, css(mix(deep, accent, 0.2)));
    wash.addColorStop(1, css(deep));
    ctx.fillStyle = wash;
    ctx.fillRect(0, top, FRONT_W, height);
  }

  const above = ctx.createLinearGradient(0, top, 0, top + 140);
  above.addColorStop(0, css(deep, 1));
  above.addColorStop(0.4, css(deep, 0.55));
  above.addColorStop(1, css(deep, 0));
  ctx.fillStyle = above;
  ctx.fillRect(0, top - 1, FRONT_W, 141);

  const below = ctx.createLinearGradient(0, bottom - 130, 0, bottom);
  below.addColorStop(0, css(deep, 0));
  below.addColorStop(0.6, css(deep, 0.62));
  below.addColorStop(1, css(deep, 1));
  ctx.fillStyle = below;
  ctx.fillRect(0, bottom - 130, FRONT_W, 131);
}

/** The strip that is torn off: darker film, the dashed tear line and which way to pull. */
function drawTearStrip(ctx: CanvasRenderingContext2D, wrapper: Wrapper, deep: Rgb): void {
  ctx.fillStyle = css(mix(deep, BLACK, 0.42));
  ctx.fillRect(0, CRIMP_TOP, FRONT_W, TEAR_Y - CRIMP_TOP);

  ctx.save();
  ctx.strokeStyle = wrapper.art.accent;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(28, TEAR_Y);
  ctx.lineTo(FRONT_W - 28, TEAR_Y);
  ctx.stroke();
  ctx.restore();

  // Arrows pointing in from both notches: it tears from either side
  ctx.font = `600 22px ${MONO}`;
  ctx.fillStyle = wrapper.art.accent;
  ctx.textAlign = 'left';
  ctx.fillText('>>>', 54, TEAR_Y - 34);
  ctx.textAlign = 'right';
  ctx.fillText('<<<', FRONT_W - 54, TEAR_Y - 34);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'center';
  ctx.fillText(
    `TEAR SEAL  ·  ${String(wrapper.cardCount).padStart(2, '0')} CARDS`,
    FRONT_W / 2,
    TEAR_Y - 34,
  );
}

/** The series mark and the deck's name, standing in the dark the picture rises out of. */
function drawLockup(ctx: CanvasRenderingContext2D, deep: Rgb): void {
  const eyebrow = 'K-NODE  ·  SERIES 01';
  const markSize = 46;
  const gap = 16;
  ctx.font = `600 24px ${MONO}`;
  const eyebrowW = ctx.measureText(eyebrow).width;
  const left = (FRONT_W - (markSize + gap + eyebrowW)) / 2;
  const eyebrowY = TEAR_Y + 72;
  drawKNodeMark(ctx, left + markSize / 2, eyebrowY - 9, markSize, css(deep));
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(eyebrow, left + markSize + gap, eyebrowY);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = css(deep, 0.9);
  ctx.shadowBlur = 28;
  ctx.fillStyle = INK;
  ctx.font = `700 116px ${SANS}`;
  ctx.fillText('MY PROJECTS', FRONT_W / 2, TEAR_Y + 186);
  ctx.restore();
}

/** Under the picture: which pack art this is, and what is inside. */
function drawCaptions(ctx: CanvasRenderingContext2D, wrapper: Wrapper): void {
  const { art, cardCount } = wrapper;
  const lower = CRIMP_BOTTOM - 26;
  const upper = lower - 32;
  const number = PACK_ARTS.indexOf(art) + 1;

  ctx.textAlign = 'left';
  ctx.font = `500 19px ${MONO}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(`PACK ART ${number}/${PACK_ARTS.length}`, 56, upper);
  ctx.font = `600 24px ${MONO}`;
  ctx.fillStyle = art.accent;
  ctx.fillText(art.feature.toUpperCase(), 56, lower);

  ctx.textAlign = 'right';
  ctx.font = `500 19px ${MONO}`;
  ctx.fillStyle = MUTED;
  ctx.fillText('k-node.ch', FRONT_W - 56, upper);
  ctx.font = `600 24px ${MONO}`;
  ctx.fillStyle = INK;
  ctx.fillText(`${cardCount} PROJECT CARDS`, FRONT_W - 56, lower);
}

function drawFront(ctx: CanvasRenderingContext2D, wrapper: Wrapper): void {
  const deep = rgb(wrapper.art.deep);
  const accent = rgb(wrapper.art.accent);
  ctx.fillStyle = wrapper.art.deep;
  ctx.fillRect(0, 0, FRONT_W, FRONT_H);
  drawPicture(ctx, wrapper, deep, accent);
  drawCrimpBands(ctx, FRONT_W, FRONT_H);
  drawTearStrip(ctx, wrapper, deep);
  drawLockup(ctx, deep);
  drawCaptions(ctx, wrapper);
}

function drawBack(ctx: CanvasRenderingContext2D, wrapper: Wrapper): void {
  const w = FRONT_W;
  const h = FRONT_H;
  const { art, cardCount } = wrapper;
  const deep = rgb(art.deep);
  const accent = rgb(art.accent);

  // The same film as the front, without a picture: the art's dark, a little lifted in the middle
  const film = ctx.createLinearGradient(0, 0, 0, h);
  film.addColorStop(0, css(mix(deep, BLACK, 0.3)));
  film.addColorStop(0.5, css(mix(deep, accent, 0.12)));
  film.addColorStop(1, css(mix(deep, BLACK, 0.3)));
  ctx.fillStyle = film;
  ctx.fillRect(0, 0, w, h);
  drawCrimpBands(ctx, w, h);

  // Rear center seam graphic
  ctx.fillStyle = css(mix(deep, BLACK, 0.35));
  ctx.fillRect(w / 2 - 22, Math.round(h * 0.1), 44, Math.round(h * 0.805));
  ctx.strokeStyle = css(accent, 0.3);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 22, Math.round(h * 0.1));
  ctx.lineTo(w / 2 - 22, Math.round(h * 0.905));
  ctx.moveTo(w / 2 + 22, Math.round(h * 0.1));
  ctx.lineTo(w / 2 + 22, Math.round(h * 0.905));
  ctx.stroke();

  drawKNodeMark(ctx, w / 2, h * 0.36, 130, css(mix(deep, BLACK, 0.35)));

  ctx.fillStyle = INK;
  ctx.font = `600 28px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText("KHALIL M'HIRSI", w / 2, h * 0.52);

  ctx.fillStyle = MUTED;
  ctx.font = `500 20px ${MONO}`;
  ctx.fillText(`CONTAINS ${cardCount} INTERACTIVE PROJECT CARDS`, w / 2, h * 0.565);
  ctx.fillText('BUILT WITH PYTORCH · CV · TYPESCRIPT · THREE.JS', w / 2, h * 0.605);

  // Crisp barcode block
  const bxStart = w * 0.3;
  const by = h * 0.72;
  ctx.fillStyle = '#f1f4f5';
  ctx.fillRect(bxStart - 16, by - 14, w * 0.4 + 32, 96);
  ctx.fillStyle = '#0a0c0d';
  let cursor = bxStart;
  for (let i = 0; i < 42; i += 1) {
    const barW = i % 5 === 0 ? 7 : i % 2 === 0 ? 4 : 2;
    if (cursor + barW < bxStart + w * 0.4) {
      ctx.fillRect(cursor, by, barW, 68);
    }
    cursor += barW + (i % 3 === 0 ? 6 : 4);
  }
}

function createMaterialMaps(compact: boolean): {
  roughnessMap: CanvasTexture;
  metalnessMap: CanvasTexture;
  normalMap: CanvasTexture;
} {
  const logicalW = 512;
  const logicalH = 768;
  const mapScale = compact ? 0.5 : 1;
  const w = Math.round(logicalW * mapScale);
  const h = Math.round(logicalH * mapScale);
  const crimpTop = Math.round(logicalH * 0.088);
  const crimpBottom = Math.round(logicalH * 0.914);

  // 1. Roughness Map (bright = matte, dark = glossy): a printed film, glossy all over
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (rCtx) {
    rCtx.setTransform(mapScale, 0, 0, mapScale, 0, 0);
    rCtx.fillStyle = 'rgb(104, 104, 104)'; // ~0.41 glossy printed film
    rCtx.fillRect(0, 0, logicalW, logicalH);

    // Satin brushed aluminum crimp strips top & bottom (wider specular lobe avoids strobing)
    rCtx.fillStyle = 'rgb(108, 108, 108)'; // ~0.42 satin foil
    rCtx.fillRect(0, 0, logicalW, crimpTop);
    rCtx.fillRect(0, crimpBottom, logicalW, logicalH - crimpBottom);
  }

  // 2. Metalness Map (bright = bare foil, dark = ink over it)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const mCtx = metalCanvas.getContext('2d');
  if (mCtx) {
    mCtx.setTransform(mapScale, 0, 0, mapScale, 0, 0);
    mCtx.fillStyle = 'rgb(34, 34, 34)'; // ~0.13: the print keeps its colours, with a foil sheen
    mCtx.fillRect(0, 0, logicalW, logicalH);

    // Brushed metallic heat-seal crimps
    mCtx.fillStyle = 'rgb(196, 196, 196)'; // ~0.77 satin aluminum foil
    mCtx.fillRect(0, 0, logicalW, crimpTop);
    mCtx.fillRect(0, crimpBottom, logicalW, logicalH - crimpBottom);
  }

  // 3. Procedural Normal Map (foil crinkle micro-wrinkles + crimp ridges + tear groove)
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d');
  if (nCtx) {
    const imgData = nCtx.createImageData(w, h);
    const data = imgData.data;
    const heights = new Float32Array(w * h);

    const tearV = TEAR_V_FROM_TOP;
    for (let y = 0; y < h; y += 1) {
      const v = y / h;
      const inTopCrimp = v < 0.088;
      const inBotCrimp = v > 0.914;
      const nearCornerY = Math.min(Math.abs(v - 0.15), Math.abs(v - 0.88));
      const tearGroove = Math.exp(-Math.pow((v - tearV) * 190, 2)) * -0.55;

      for (let x = 0; x < w; x += 1) {
        const u = x / w;
        let heightVal = tearGroove;

        if (inTopCrimp || inBotCrimp) {
          // Gentle rounded crimp flutes synced with geometry to prevent specular aliasing
          heightVal += Math.sin(u * Math.PI * 2 * CRIMP_RIDGE_CYCLES) * 0.34;
        } else {
          // Organic foil crinkle near corners and edges (smooth pillow tension)
          const edgeFactor = Math.exp(-Math.min(u, 1 - u) * 7.5) + Math.exp(-nearCornerY * 9) * 0.7;
          const n1 = valueNoise(u * 9.5, v * 14.0);
          const n2 = valueNoise(u * 21.0 + 4.3, v * 31.0 + 1.7);
          heightVal += (n1 * 0.65 + n2 * 0.35 - 0.5) * 0.62 * Math.min(1.4, 0.35 + edgeFactor);
        }

        heights[y * w + x] = heightVal;
      }
    }

    const strength = 2.4;
    for (let y = 0; y < h; y += 1) {
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x += 1) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(w - 1, x + 1);
        const dx = ((heights[y * w + xp] ?? 0) - (heights[y * w + xm] ?? 0)) * strength;
        const dy = ((heights[yp * w + x] ?? 0) - (heights[ym * w + x] ?? 0)) * strength;
        const dz = 1.0;
        const invLen = 1 / Math.hypot(dx, dy, dz);

        const idx = (y * w + x) * 4;
        data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(imgData, 0, 0);
  }

  const roughnessMap = new CanvasTexture(roughCanvas);
  const metalnessMap = new CanvasTexture(metalCanvas);
  const normalMap = new CanvasTexture(normCanvas);

  for (const tex of [roughnessMap, metalnessMap, normalMap]) {
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = compact ? 4 : 8;
    tex.needsUpdate = true;
  }

  return { roughnessMap, metalnessMap, normalMap };
}

/**
 * The wrapper's textures. `makeScene` makes the card scene a pack art is a picture of; without it
 * (or without a canvas to draw on) the wrapper is printed in the art's colours, with no picture.
 */
export function createPackTextures(
  cardCount: number,
  compact: boolean,
  makeScene: SceneMaker | null,
): PackTextureBundle {
  const scale = compact ? 0.625 : 1;
  const w = Math.round(FRONT_W * scale);
  const h = Math.round(FRONT_H * scale);

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const frontCtx = frontCanvas.getContext('2d');

  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const backCtx = backCanvas.getContext('2d');

  const frontMap = new CanvasTexture(frontCanvas);
  const backMap = new CanvasTexture(backCanvas);
  for (const map of [frontMap, backMap]) {
    map.colorSpace = SRGBColorSpace;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.anisotropy = compact ? 4 : 8;
  }

  /** The pictures taken so far, by pack art. Four at most, each as large as the wrapper is wide. */
  const pictures = new Map<string, HTMLCanvasElement>();
  /** Pack arts whose picture could not be taken; they are not tried again. */
  const spoiled = new Set<string>();
  let current = packArtFor(1);
  let ahead: PackArt | null = null;
  let stopDeveloping: (() => void) | null = null;
  let disposed = false;

  function print(): void {
    const wrapper: Wrapper = { art: current, picture: pictures.get(current.id) ?? null, cardCount };
    if (frontCtx) {
      frontCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawFront(frontCtx, wrapper);
      frontMap.needsUpdate = true;
    }
    if (backCtx) {
      backCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawBack(backCtx, wrapper);
      backMap.needsUpdate = true;
    }
  }

  /** Takes the next picture that is wanted: the one on the pack first, then the one after it. */
  function develop(): void {
    if (disposed || stopDeveloping || !makeScene || !frontCtx) {
      return;
    }
    const art = [current, ahead].find(
      (wanted) => wanted && !pictures.has(wanted.id) && !spoiled.has(wanted.id),
    );
    if (!art) {
      return;
    }
    stopDeveloping = developPackArt(art, makeScene, w, (picture) => {
      stopDeveloping = null;
      if (picture) {
        pictures.set(art.id, picture);
        if (art === current) {
          print();
        }
      } else {
        spoiled.add(art.id);
      }
      develop();
    });
  }

  // The title and captions are set in web fonts: print again once those have arrived
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  const onFonts = (): void => {
    print();
  };
  if (fonts && typeof fonts.addEventListener === 'function') {
    fonts.addEventListener('loadingdone', onFonts);
  }

  const { roughnessMap, metalnessMap, normalMap } = createMaterialMaps(compact);
  print();

  return {
    frontMap,
    backMap,
    roughnessMap,
    metalnessMap,
    normalMap,
    wrap(packNumber: number): void {
      const art = packArtFor(packNumber);
      ahead = packArtFor(packNumber + 1);
      if (art !== current) {
        current = art;
        print();
      }
      develop();
    },
    pictured(): boolean {
      return pictures.has(current.id) || spoiled.has(current.id) || !makeScene || !frontCtx;
    },
    dispose(): void {
      disposed = true;
      stopDeveloping?.();
      stopDeveloping = null;
      pictures.clear();
      if (fonts && typeof fonts.removeEventListener === 'function') {
        fonts.removeEventListener('loadingdone', onFonts);
      }
      frontMap.dispose();
      backMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
      normalMap.dispose();
    },
  };
}

/**
 * Generates a lightweight procedural studio softbox environment map (cool key + subtle teal rim)
 * so physically-based metallic foil surfaces catch crisp studio highlights without external HDRIs.
 */
export function createStudioEnvironment(renderer: WebGLRenderer): {
  texture: Texture;
  dispose(): void;
} {
  const envScene = new Scene();
  envScene.background = new Color('#080b0d');

  const panelGeo = new PlaneGeometry(1, 1);
  const panels: Array<{
    pos: readonly [number, number, number];
    rot: readonly [number, number, number];
    scale: readonly [number, number];
    color: string;
  }> = [
    // Cool white overhead softbox
    { pos: [0, 7, 2], rot: [Math.PI / 2, 0, 0], scale: [10, 5], color: '#eef7f8' },
    // Crisp left key light strip
    { pos: [-7, 2, 4], rot: [0, Math.PI / 2.6, 0], scale: [6, 9], color: '#d9ecef' },
    // Electric Teal accent rim strip (right-back)
    { pos: [7, 1.5, 2], rot: [0, -Math.PI / 2.3, 0], scale: [5, 10], color: '#2dd4bf' },
    // Subtle lower teal fill bounce
    { pos: [0, -6, 3], rot: [-Math.PI / 2, 0, 0], scale: [9, 6], color: '#134e4a' },
    // Subtle front specular bar for crisp crimp glints
    { pos: [1.5, 2.5, 8], rot: [0, Math.PI, 0], scale: [8, 2.2], color: '#a5f3fc' },
  ];

  const materials: MeshBasicMaterial[] = [];
  for (const spec of panels) {
    const mat = new MeshBasicMaterial({ color: spec.color });
    materials.push(mat);
    const mesh = new Mesh(panelGeo, mat);
    mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    mesh.scale.set(spec.scale[0], spec.scale[1], 1);
    envScene.add(mesh);
  }

  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const renderTarget: WebGLRenderTarget = pmrem.fromScene(envScene, 0.04);

  panelGeo.dispose();
  for (const mat of materials) {
    mat.dispose();
  }
  pmrem.dispose();

  return {
    texture: renderTarget.texture,
    dispose(): void {
      renderTarget.dispose();
    },
  };
}
