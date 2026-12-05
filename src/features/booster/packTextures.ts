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
import { CRIMP_RIDGE_CYCLES, TEAR_V_FROM_TOP } from './packGeometry';

export interface PackTextureBundle {
  readonly frontMap: CanvasTexture;
  readonly backMap: CanvasTexture;
  readonly roughnessMap: CanvasTexture;
  readonly metalnessMap: CanvasTexture;
  readonly normalMap: CanvasTexture;
  dispose(): void;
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

function drawKNodeMarkVector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  // Exact K2.4 Single Live LED geometry (64x64 coordinate space) for crisp zero-latency rendering
  const scale = size / 64;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#f1f4f5';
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
    ctx.fillStyle = '#0c1012';
    ctx.beginPath();
    ctx.arc(nx, ny, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f1f4f5';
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

function drawCarbonWeave(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = '#0c1012';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid + diagonal carbon micro-weave
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let x = 0; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Fine diagonal weave sheen lines
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.032)';
  ctx.lineWidth = 1;
  for (let d = -h; d < w + h; d += 14) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrimpBands(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const topBandH = Math.round(h * 0.088);
  const botBandY = Math.round(h * 0.914);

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

  paintBand(0, topBandH);
  paintBand(botBandY, h - botBandY);
}

function drawFrontArtwork(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cardCount: number,
  logoImg: HTMLImageElement | null,
): void {
  drawCarbonWeave(ctx, w, h);

  // Subtle metallic teal radial depth behind center crest
  const radial = ctx.createRadialGradient(w * 0.5, h * 0.48, 30, w * 0.5, h * 0.48, w * 0.58);
  radial.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
  radial.addColorStop(0.45, 'rgba(20, 184, 166, 0.05)');
  radial.addColorStop(1, 'rgba(10, 12, 13, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  drawCrimpBands(ctx, w, h);

  // Tear seam dashed metallic line (synced with PACK_DIMS via TEAR_V_FROM_TOP)
  const tearY = Math.round(h * TEAR_V_FROM_TOP);
  ctx.fillStyle = '#11181b';
  ctx.fillRect(0, Math.round(h * 0.088), w, tearY - Math.round(h * 0.088));

  ctx.save();
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.82)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(28, tearY);
  ctx.lineTo(w - 28, tearY);
  ctx.stroke();
  ctx.restore();

  // Top tear strip label (symmetric inward arrows signal tearing from either notch)
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#2dd4bf';
  ctx.textAlign = 'left';
  ctx.fillText('>>>', 54, tearY - 24);
  ctx.textAlign = 'right';
  ctx.fillText('<<<', w - 54, tearY - 24);
  ctx.fillStyle = '#c5cfd4';
  ctx.textAlign = 'center';
  ctx.fillText(`TEAR SEAL  ·  ${String(cardCount).padStart(2, '0')} CARDS`, w / 2, tearY - 24);

  // Precision double-hairline foil frame inside main chamber
  const padX = 58;
  const chamberTop = tearY + 42;
  const chamberBot = Math.round(h * 0.875);
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(padX, chamberTop, w - padX * 2, chamberBot - chamberTop);

  ctx.strokeStyle = 'rgba(241, 244, 245, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX + 14, chamberTop + 14, w - (padX + 14) * 2, chamberBot - chamberTop - 28);

  // Corner L-brackets in bright teal
  const tick = 24;
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 4;
  const corners: ReadonlyArray<readonly [number, number, number, number]> = [
    [padX, chamberTop, 1, 1],
    [w - padX, chamberTop, -1, 1],
    [padX, chamberBot, 1, -1],
    [w - padX, chamberBot, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * tick);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * tick, cy);
    ctx.stroke();
  }

  // Series eyebrow inside frame
  ctx.fillStyle = '#85939a';
  ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('K-NODE  ·  SERIES 01', w / 2, chamberTop + 68);

  // Concentric geometric technical rings behind K2.4 emblem
  const emblemY = chamberTop + 330;
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, emblemY, 186, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(241, 244, 245, 0.12)';
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(w / 2, emblemY, 214, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Octagonal precision badge well behind emblem
  ctx.fillStyle = '#0a0e10';
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, emblemY, 142, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    ctx.drawImage(logoImg, w / 2 - 96, emblemY - 96, 192, 192);
  } else {
    drawKNodeMarkVector(ctx, w / 2, emblemY, 196);
  }

  // Main foil title
  ctx.fillStyle = '#f1f4f5';
  ctx.font = '700 68px "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MY PROJECTS', w / 2, emblemY + 266);

  // Accent rule
  ctx.fillStyle = '#2dd4bf';
  ctx.fillRect(w / 2 - 120, emblemY + 292, 240, 4);

  // Discipline strip
  ctx.fillStyle = '#c5cfd4';
  ctx.font = '500 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('ML  ·  VISION  ·  ROBOTICS  ·  OSS', w / 2, emblemY + 344);

  // Bottom collector plate + subtle barcode
  const plateY = chamberBot - 150;
  ctx.fillStyle = 'rgba(20, 184, 166, 0.12)';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  ctx.lineWidth = 2;
  ctx.fillRect(padX + 42, plateY, w - (padX + 42) * 2, 72);
  ctx.strokeRect(padX + 42, plateY, w - (padX + 42) * 2, 72);

  ctx.fillStyle = '#2dd4bf';
  ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('INTERACTIVE BUILDER DECK', w / 2, plateY + 45);

  ctx.fillStyle = '#85939a';
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('k-node.ch', padX + 42, chamberBot - 36);
  ctx.textAlign = 'right';
  ctx.fillText('LAUSANNE · CH', w - padX - 42, chamberBot - 36);
}

function drawBackArtwork(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cardCount: number,
): void {
  drawCarbonWeave(ctx, w, h);
  drawCrimpBands(ctx, w, h);

  // Rear center seam graphic
  ctx.fillStyle = '#141b1e';
  ctx.fillRect(w / 2 - 22, Math.round(h * 0.1), 44, Math.round(h * 0.805));
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 22, Math.round(h * 0.1));
  ctx.lineTo(w / 2 - 22, Math.round(h * 0.905));
  ctx.moveTo(w / 2 + 22, Math.round(h * 0.1));
  ctx.lineTo(w / 2 + 22, Math.round(h * 0.905));
  ctx.stroke();

  drawKNodeMarkVector(ctx, w / 2, h * 0.36, 130);

  ctx.fillStyle = '#c5cfd4';
  ctx.font = '600 28px "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText("KHALIL M'HIRSI", w / 2, h * 0.52);

  ctx.fillStyle = '#85939a';
  ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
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

  // 1. Roughness Map (bright = matte carbon, dark = glossy foil/crimps)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (rCtx) {
    rCtx.setTransform(mapScale, 0, 0, mapScale, 0, 0);
    rCtx.fillStyle = 'rgb(162, 162, 162)'; // ~0.63 matte carbon body
    rCtx.fillRect(0, 0, logicalW, logicalH);

    // Satin brushed aluminum crimp strips top & bottom (wider specular lobe avoids strobing)
    rCtx.fillStyle = 'rgb(108, 108, 108)'; // ~0.42 satin foil
    rCtx.fillRect(0, 0, logicalW, Math.round(logicalH * 0.088));
    rCtx.fillRect(
      0,
      Math.round(logicalH * 0.914),
      logicalW,
      logicalH - Math.round(logicalH * 0.914),
    );

    // Semi-glossy metallic framing & center medallion ring
    const tearY = Math.round(logicalH * TEAR_V_FROM_TOP);
    rCtx.strokeStyle = 'rgb(52, 52, 52)';
    rCtx.lineWidth = 6;
    rCtx.strokeRect(29, tearY + 21, logicalW - 58, Math.round(logicalH * 0.875) - (tearY + 21));

    rCtx.strokeStyle = 'rgb(48, 48, 48)';
    rCtx.lineWidth = 10;
    rCtx.beginPath();
    rCtx.arc(logicalW / 2, tearY + 21 + 165, 72, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // 2. Metalness Map (bright = metallic foil/crimps, low = carbon polymer)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const mCtx = metalCanvas.getContext('2d');
  if (mCtx) {
    mCtx.setTransform(mapScale, 0, 0, mapScale, 0, 0);
    mCtx.fillStyle = 'rgb(76, 76, 76)'; // ~0.30 brushed dark metallic carbon
    mCtx.fillRect(0, 0, logicalW, logicalH);

    // Brushed metallic heat-seal crimps
    mCtx.fillStyle = 'rgb(196, 196, 196)'; // ~0.77 satin aluminum foil
    mCtx.fillRect(0, 0, logicalW, Math.round(logicalH * 0.088));
    mCtx.fillRect(
      0,
      Math.round(logicalH * 0.914),
      logicalW,
      logicalH - Math.round(logicalH * 0.914),
    );

    // Metallic foil frame & center crest ring
    const tearY = Math.round(logicalH * TEAR_V_FROM_TOP);
    mCtx.strokeStyle = 'rgb(220, 220, 220)';
    mCtx.lineWidth = 6;
    mCtx.strokeRect(29, tearY + 21, logicalW - 58, Math.round(logicalH * 0.875) - (tearY + 21));

    mCtx.strokeStyle = 'rgb(225, 225, 225)';
    mCtx.lineWidth = 10;
    mCtx.beginPath();
    mCtx.arc(logicalW / 2, tearY + 21 + 165, 72, 0, Math.PI * 2);
    mCtx.stroke();
  }

  // 3. Procedural Normal Map (foil crinkle micro-wrinkles + crimp ridges + tear groove + carbon weave)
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
          const crinkle = (n1 * 0.65 + n2 * 0.35 - 0.5) * 0.62 * Math.min(1.4, 0.35 + edgeFactor);

          // Micro carbon twill weave
          const weave = Math.sin((x + y) * 0.9) * Math.sin((x - y) * 0.9) * 0.08;
          heightVal += crinkle + weave;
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

export function createPackTextures(cardCount: number, compact = false): PackTextureBundle {
  const logicalW = 1024;
  const logicalH = 1536;
  const scale = compact ? 0.625 : 1;
  const w = Math.round(logicalW * scale);
  const h = Math.round(logicalH * scale);

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const frontCtx = frontCanvas.getContext('2d');
  if (frontCtx) {
    frontCtx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrontArtwork(frontCtx, logicalW, logicalH, cardCount, null);
  }

  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const backCtx = backCanvas.getContext('2d');
  if (backCtx) {
    backCtx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackArtwork(backCtx, logicalW, logicalH, cardCount);
  }

  const frontMap = new CanvasTexture(frontCanvas);
  frontMap.colorSpace = SRGBColorSpace;
  frontMap.minFilter = LinearMipmapLinearFilter;
  frontMap.magFilter = LinearFilter;
  frontMap.anisotropy = compact ? 4 : 8;

  const backMap = new CanvasTexture(backCanvas);
  backMap.colorSpace = SRGBColorSpace;
  backMap.minFilter = LinearMipmapLinearFilter;
  backMap.magFilter = LinearFilter;
  backMap.anisotropy = compact ? 4 : 8;

  // Upgrade center emblem with exact /logos/k-node.svg once loaded
  if (typeof Image !== 'undefined' && frontCtx) {
    const logoImg = new Image();
    logoImg.addEventListener('load', () => {
      frontCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawFrontArtwork(frontCtx, logicalW, logicalH, cardCount, logoImg);
      frontMap.needsUpdate = true;
    });
    logoImg.src = '/logos/k-node.svg';
  }

  const { roughnessMap, metalnessMap, normalMap } = createMaterialMaps(compact);

  return {
    frontMap,
    backMap,
    roughnessMap,
    metalnessMap,
    normalMap,
    dispose(): void {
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
