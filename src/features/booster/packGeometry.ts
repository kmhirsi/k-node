import { BufferAttribute, BufferGeometry } from 'three';

export interface PackDimensions {
  readonly width: number;
  readonly bodyHeight: number;
  readonly tearHeight: number;
  readonly maxHalfDepth: number;
  readonly crimpHeight: number;
  readonly segX: number;
  readonly segBodyY: number;
  readonly segTearY: number;
}

export const CRIMP_RIDGE_CYCLES = 24;

export const PACK_DIMS: PackDimensions = {
  width: 2.52,
  bodyHeight: 3.56,
  tearHeight: 0.64,
  maxHalfDepth: 0.165,
  crimpHeight: 0.34,
  segX: 48,
  segBodyY: 28,
  segTearY: 10,
};

export const TEAR_V_FROM_TOP = PACK_DIMS.tearHeight / (PACK_DIMS.bodyHeight + PACK_DIMS.tearHeight);

export interface Vec3Offset {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the physical pillow-pouch half-thickness z >= 0 at normalized coordinates:
 * u in [0, 1] left-to-right across the pack,
 * vFull in [0, 1] bottom-to-top across the full sealed pack (body + top tear strip).
 */
export function computePackPillowZ(u: number, vFull: number): number {
  const uc = clamp01(u);
  const vc = clamp01(vFull);

  // Bottom and top flat heat-seal crimp zones
  const bottomZone = 0.085;
  const topZone = 0.915;

  // Vertical envelope: flat in crimps, full pillow across the middle card chamber
  const bottomRamp = smoothstep(bottomZone, bottomZone + 0.055, vc);
  const topRamp = 1 - smoothstep(topZone - 0.06, topZone, vc);
  const verticalEnv = bottomRamp * topRamp;

  // Horizontal envelope: pinched heat-seals along left/right edges, softly domed center
  const horizProfile = Math.pow(Math.sin(Math.PI * uc), 0.58);

  // Subtle corner tension creases characteristic of foil booster packs
  const edgeDist = Math.min(uc, 1 - uc);
  const cornerTension =
    0.008 * Math.sin(uc * Math.PI * 10) * Math.exp(-edgeDist * 14) * verticalEnv;

  const pillow = PACK_DIMS.maxHalfDepth * horizProfile * verticalEnv + cornerTension;

  // Physical 3D vertical sinusoidal heat-seal ridges in top & bottom crimp fins
  // Frequency is synced with packTextures.ts and sampled at 4 verts/cycle (segX=96) to prevent aliasing
  const inBottomCrimp = 1 - smoothstep(bottomZone - 0.015, bottomZone + 0.01, vc);
  const inTopCrimp = smoothstep(topZone - 0.01, topZone + 0.015, vc);
  const crimpMask = Math.max(inBottomCrimp, inTopCrimp);
  const crimpWave =
    crimpMask * 0.0055 * (0.5 + 0.5 * Math.sin(uc * Math.PI * 2 * CRIMP_RIDGE_CYCLES));

  // Minimal fin base thickness so front and back shells never z-fight in flat crimp zones
  return 0.006 + Math.max(0, pillow) + crimpWave;
}

/**
 * Computes progressive curl-and-peel displacement for a vertex on the detached top tear strip.
 * u in [0, 1] left-to-right, vLocal in [0, 1] from tear seam (0) to top crimp edge (1).
 * tearProgress in [0, 1.35] sweeps the tear front across the pack and launches free.
 * tearDir: 1 tears left-to-right (from u=0), -1 tears right-to-left (from u=1).
 */
export function computeTearCurlTransform(
  u: number,
  vLocal: number,
  tearProgress: number,
  sideSign: 1 | -1,
  tearDir: 1 | -1 = 1,
): Vec3Offset {
  const progress = Math.max(0, tearProgress);
  const uDir = tearDir === 1 ? u : 1 - u;
  if (progress <= 0.0001 || uDir >= progress) {
    return { x: 0, y: 0, z: 0 };
  }

  // How far behind the active tear front this column is
  const behind = progress - uDir;
  const peel = smoothstep(0, 0.22, behind);
  const curlAngle = Math.min(Math.PI * 1.08, behind * 3.15);

  // Strip peels upward, rolls gracefully forward/outward, and sweeps lightly toward the pull direction
  const rollRadius = 0.28 + vLocal * 0.14;
  const dx = tearDir * (behind * 0.52 + Math.sin(curlAngle) * 0.08 * vLocal);
  const dy =
    peel * (0.14 + behind * 0.62) + (1 - Math.cos(curlAngle)) * rollRadius * (0.38 + 0.62 * vLocal);
  const dz =
    Math.sin(curlAngle) * rollRadius * 0.72 +
    peel * 0.12 * vLocal +
    sideSign * peel * 0.014 * (1 - vLocal);

  return { x: dx, y: dy, z: dz };
}

/**
 * Computes subtle outward parting of the main pouch's top lip as the tear front passes above it.
 */
function computePouchOpenLip(
  u: number,
  vBody: number,
  tearProgress: number,
  sideSign: 1 | -1,
  tearDir: 1 | -1 = 1,
): Vec3Offset {
  if (tearProgress <= 0.01 || vBody < 0.72) {
    return { x: 0, y: 0, z: 0 };
  }
  const uDir = tearDir === 1 ? u : 1 - u;
  const passed = smoothstep(uDir - 0.06, uDir + 0.16, tearProgress);
  const lipWeight = smoothstep(0.72, 1.0, vBody);
  const centerWeight = Math.sin(Math.PI * clamp01(u));
  const openAmt = passed * lipWeight * centerWeight;

  return {
    x: 0,
    y: -openAmt * 0.03,
    z: sideSign * openAmt * 0.13,
  };
}

export interface DeformableShell {
  readonly geometry: BufferGeometry;
  readonly basePositions: Float32Array;
  readonly uCoords: Float32Array;
  readonly vCoords: Float32Array;
  readonly sideSign: 1 | -1;
}

/**
 * Builds one high-resolution front (+1) or back (-1) shell for either the main pouch body
 * or the detachable top tear strip, preserving continuous full-pack UVs across the tear seam.
 */
export function createPackShell(
  part: 'body' | 'tear',
  sideSign: 1 | -1,
  dims: PackDimensions = PACK_DIMS,
): DeformableShell {
  const totalHeight = dims.bodyHeight + dims.tearHeight;
  const splitVFull = dims.bodyHeight / totalHeight;

  const segX = dims.segX;
  const segY = part === 'body' ? dims.segBodyY : dims.segTearY;
  const vStart = part === 'body' ? 0 : splitVFull;
  const vEnd = part === 'body' ? splitVFull : 1;

  const vertCount = (segX + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const basePositions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const uCoords = new Float32Array(vertCount);
  const vCoords = new Float32Array(vertCount);

  let ptr3 = 0;
  let ptr2 = 0;
  let ptr1 = 0;

  for (let iy = 0; iy <= segY; iy += 1) {
    const vLocal = iy / segY;
    const vFull = vStart + (vEnd - vStart) * vLocal;
    const y = (vFull - 0.5) * totalHeight;

    // Tiny serrated V-notch indent right at the tear seam on left & right margins
    const distFromSeam = Math.abs(vFull - splitVFull);
    const notchDepth = distFromSeam < 0.016 ? (1 - distFromSeam / 0.016) * 0.045 : 0;

    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX;
      let x = (u - 0.5) * dims.width;

      if (notchDepth > 0) {
        if (u < 0.04) {
          x += notchDepth * (1 - u / 0.04);
        } else if (u > 0.96) {
          x -= notchDepth * (1 - (1 - u) / 0.04);
        }
      }

      const pillowZ = computePackPillowZ(u, vFull);
      // Slight subtle rear center-seam ridge on the back face
      const backSeamRidge =
        sideSign === -1 && Math.abs(u - 0.5) < 0.055 ? 0.012 * (1 - Math.abs(u - 0.5) / 0.055) : 0;
      const z = sideSign * (pillowZ + backSeamRidge);

      positions[ptr3] = x;
      positions[ptr3 + 1] = y;
      positions[ptr3 + 2] = z;

      basePositions[ptr3] = x;
      basePositions[ptr3 + 1] = y;
      basePositions[ptr3 + 2] = z;

      // Mirror U horizontally on the back face so rear graphics read left-to-right
      uvs[ptr2] = sideSign === 1 ? u : 1 - u;
      uvs[ptr2 + 1] = vFull;

      uCoords[ptr1] = u;
      vCoords[ptr1] = vLocal;

      ptr3 += 3;
      ptr2 += 2;
      ptr1 += 1;
    }
  }

  const indices: number[] = [];
  const rowStride = segX + 1;
  for (let iy = 0; iy < segY; iy += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      if (sideSign === 1) {
        indices.push(a, b, d, a, d, c);
      } else {
        indices.push(a, d, b, a, c, d);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    geometry,
    basePositions,
    uCoords,
    vCoords,
    sideSign,
  };
}

/**
 * Updates vertex positions in-place for the detachable tear strip or pouch lip parting.
 */
export function applyTearDeformation(
  shell: DeformableShell,
  part: 'body' | 'tear',
  tearProgress: number,
  tearDir: 1 | -1 = 1,
): void {
  const posAttr = shell.geometry.getAttribute('position');
  if (!(posAttr instanceof BufferAttribute)) {
    return;
  }
  const arr = posAttr.array as Float32Array;
  const base = shell.basePositions;
  const us = shell.uCoords;
  const vs = shell.vCoords;
  const count = us.length;

  for (let i = 0; i < count; i += 1) {
    const u = us[i] ?? 0;
    const v = vs[i] ?? 0;
    const offset =
      part === 'tear'
        ? computeTearCurlTransform(u, v, tearProgress, shell.sideSign, tearDir)
        : computePouchOpenLip(u, v, tearProgress, shell.sideSign, tearDir);
    const idx = i * 3;
    arr[idx] = (base[idx] ?? 0) + offset.x;
    arr[idx + 1] = (base[idx + 1] ?? 0) + offset.y;
    arr[idx + 2] = (base[idx + 2] ?? 0) + offset.z;
  }

  posAttr.needsUpdate = true;
  if (part === 'tear' || tearProgress > 0.01) {
    shell.geometry.computeVertexNormals();
  }
}
