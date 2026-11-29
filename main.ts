// Deterministic Multi-Orientation Shifted Two-Phase Rubik's Cube Solver
// - 2-bit mod-3 FlipSlice x Twist pruning table (140.9M states in 35.2 MB, exact 0..9 + >=10)
// - L1 bitmask move generation (togo 1..3), L2 exact fsPrun (64 KB), cascaded Phase 2 pruning
// - 6 base orientations + 48 1-move non-G1 shifts + 648 2-move shifts + 1152 3-move non-G1 shifts
// - Exact Optimality Theorem across 3 axes + subtree checkpointing + 100% node-budget determinism

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// -----------------------------------------------------------------------------
// 1. Cube Model
// -----------------------------------------------------------------------------

const FACES = 'URFDLB';
const CORNER_FACELET: readonly (readonly number[])[] = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET: readonly (readonly number[])[] = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface CubieCube { cp: Uint8Array; co: Uint8Array; ep: Uint8Array; eo: Uint8Array; }

const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7], [4, 1, 2, 0, 7, 5, 6, 3], [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4], [0, 2, 6, 3, 4, 1, 5, 7], [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 1, 1, 0, 0, 2], [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 0, 0, 2, 1, 0], [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

const makeSolved = (): CubieCube => ({
  cp: Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]),
  co: new Uint8Array(8),
  ep: Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
  eo: new Uint8Array(12),
});

function mulCube(a: CubieCube, b: CubieCube): CubieCube {
  const cp = new Uint8Array(8), co = new Uint8Array(8);
  const ep = new Uint8Array(12), eo = new Uint8Array(12);
  for (let i = 0; i < 8; i++) { const f = b.cp[i]; cp[i] = a.cp[f]; co[i] = (a.co[f] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const f = b.ep[i]; ep[i] = a.ep[f]; eo[i] = (a.eo[f] + b.eo[i]) & 1; }
  return { cp, co, ep, eo };
}

function invCube(c: CubieCube): CubieCube {
  const cp = new Uint8Array(8), co = new Uint8Array(8);
  const ep = new Uint8Array(12), eo = new Uint8Array(12);
  for (let i = 0; i < 8; i++) { cp[c.cp[i]] = i; co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[c.ep[i]] = i; eo[c.ep[i]] = c.eo[i]; }
  return { cp, co, ep, eo };
}

function isSolved(c: CubieCube): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

const BASIC_MOVES: CubieCube[] = [];
for (let f = 0; f < 6; f++) {
  const base: CubieCube = {
    cp: Uint8Array.from(BASIC_CP[f]), co: Uint8Array.from(BASIC_CO[f]),
    ep: Uint8Array.from(BASIC_EP[f]), eo: Uint8Array.from(BASIC_EO[f]),
  };
  let cur = makeSolved();
  for (let p = 0; p < 3; p++) { cur = mulCube(cur, base); BASIC_MOVES.push(cur); }
}

function applyMoves(c: CubieCube, moves: readonly number[]): CubieCube {
  let cur = c;
  for (let i = 0; i < moves.length; i++) cur = mulCube(cur, BASIC_MOVES[moves[i]]);
  return cur;
}

function fromFacelets(s: string): CubieCube {
  const c = makeSolved();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    const c0 = s[CORNER_FACELET[i][ori]], c1 = s[CORNER_FACELET[i][(ori + 1) % 3]], c2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    for (let j = 0; j < 8; j++) {
      if (CORNER_COLOR[j][0] === c0 && CORNER_COLOR[j][1] === c1 && CORNER_COLOR[j][2] === c2) {
        c.cp[i] = j; c.co[i] = ori; break;
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLOR[j][0] === a && EDGE_COLOR[j][1] === b) { c.ep[i] = j; c.eo[i] = 0; break; }
      if (EDGE_COLOR[j][0] === b && EDGE_COLOR[j][1] === a) { c.ep[i] = j; c.eo[i] = 1; break; }
    }
  }
  return c;
}

function toFaceletPerm(c: CubieCube): Uint8Array {
  const perm = new Uint8Array(54);
  for (let f = 0; f < 6; f++) perm[9 * f + 4] = 9 * f + 4;
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) perm[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_FACELET[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) perm[EDGE_FACELET[i][(n + c.eo[i]) & 1]] = EDGE_FACELET[c.ep[i]][n];
  return perm;
}

function fromFaceletPerm(perm: Uint8Array): CubieCube {
  let s = '';
  for (let i = 0; i < 54; i++) s += FACES[(perm[i] / 9) | 0];
  return fromFacelets(s);
}

const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
const invMove = (m: number): number => ((m / 3) | 0) * 3 + (2 - (m % 3));

function simplifyMoves(moves: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (out.length > 0 && ((out[out.length - 1] / 3) | 0) === ((m / 3) | 0)) {
      const prev = out.pop()!;
      const p = ((prev % 3) + 1 + (m % 3) + 1) & 3;
      if (p !== 0) out.push(((m / 3) | 0) * 3 + (p - 1));
    } else {
      out.push(m);
    }
  }
  return out;
}

// -----------------------------------------------------------------------------
// 2. 3D Symmetry Group O_h (48 symmetries; 0..15 = D_4h preserving U-D axis)
// -----------------------------------------------------------------------------

const symFacePerm: Uint8Array[] = new Array(48);
const symFaceInv: Uint8Array[] = new Array(48);
const symMult = new Uint8Array(48 * 48);
const symInv = new Uint8Array(48);
const moveConj = new Uint8Array(18 * 48);
const symCornerP: Uint8Array[] = new Array(16);
const symCornerPInv: Uint8Array[] = new Array(16);
const symEdgeP: Uint8Array[] = new Array(16);
const symEdgePInv: Uint8Array[] = new Array(16);
const symMidFlip = new Uint8Array(16);

function initSymmetries(): void {
  type V3 = [number, number, number];
  const pos: V3[] = new Array(54), nrm: V3[] = new Array(54);
  const keyMap = new Map<string, number>();
  const keyOf = (p: V3, n: V3): string => `${p[0]},${p[1]},${p[2]}|${n[0]},${n[1]},${n[2]}`;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const entries: [number, V3, V3][] = [
        [idx, [c - 1, 1, r - 1], [0, 1, 0]], [9 + idx, [1, 1 - r, 1 - c], [1, 0, 0]],
        [18 + idx, [c - 1, 1 - r, 1], [0, 0, 1]], [27 + idx, [c - 1, -1, 1 - r], [0, -1, 0]],
        [36 + idx, [-1, 1 - r, c - 1], [-1, 0, 0]], [45 + idx, [1 - c, 1 - r, -1], [0, 0, -1]],
      ];
      for (const [fi, p, n] of entries) { pos[fi] = p; nrm[fi] = n; keyMap.set(keyOf(p, n), fi); }
    }
  }

  const makePerm = (T: (v: V3) => V3): Uint8Array => {
    const p = new Uint8Array(54);
    for (let from = 0; from < 54; from++) p[keyMap.get(keyOf(T(pos[from]), T(nrm[from])))!] = from;
    return p;
  };
  const compPerm = (a: Uint8Array, b: Uint8Array): Uint8Array => {
    const r = new Uint8Array(54);
    for (let i = 0; i < 54; i++) r[i] = a[b[i]];
    return r;
  };
  const invPerm = (a: Uint8Array): Uint8Array => {
    const r = new Uint8Array(54);
    for (let i = 0; i < 54; i++) r[a[i]] = i;
    return r;
  };
  const samePerm = (a: Uint8Array, b: Uint8Array): boolean => {
    for (let i = 0; i < 54; i++) if (a[i] !== b[i]) return false;
    return true;
  };

  const S_URF3 = makePerm(([x, y, z]) => [y, z, x]);
  const S_F2 = makePerm(([x, y, z]) => [-x, -y, z]);
  const S_U4 = makePerm(([x, y, z]) => [-z, y, x]);
  const S_LR2 = makePerm(([x, y, z]) => [-x, y, z]);
  let pU = Uint8Array.from({ length: 54 }, (_, i) => i);

  for (let u = 0; u < 3; u++) {
    let pA = pU;
    for (let a = 0; a < 2; a++) {
      let pB = pA;
      for (let b = 0; b < 4; b++) {
        let pC = pB;
        for (let c = 0; c < 2; c++) {
          const idx = 16 * u + 8 * a + 2 * b + c;
          symFacePerm[idx] = pC;
          symFaceInv[idx] = invPerm(pC);
          pC = compPerm(pC, S_LR2);
        }
        pB = compPerm(pB, S_U4);
      }
      pA = compPerm(pA, S_F2);
    }
    pU = compPerm(pU, S_URF3);
  }

  for (let i = 0; i < 48; i++) {
    for (let j = 0; j < 48; j++) {
      const prod = compPerm(symFacePerm[i], symFacePerm[j]);
      for (let k = 0; k < 48; k++) {
        if (samePerm(prod, symFacePerm[k])) {
          symMult[i * 48 + j] = k;
          if (k === 0) symInv[i] = j;
          break;
        }
      }
    }
  }

  const movePerms = BASIC_MOVES.map(toFaceletPerm);
  for (let m = 0; m < 18; m++) {
    for (let s = 0; s < 48; s++) {
      const conj = compPerm(symFaceInv[s], compPerm(movePerms[m], symFacePerm[s]));
      for (let m2 = 0; m2 < 18; m2++) if (samePerm(conj, movePerms[m2])) { moveConj[m * 48 + s] = m2; break; }
    }
  }

  const f2c = new Int8Array(54).fill(-1), f2e = new Int8Array(54).fill(-1), f2ep = new Int8Array(54).fill(-1);
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) f2c[CORNER_FACELET[i][n]] = i;
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) { f2e[EDGE_FACELET[i][n]] = i; f2ep[EDGE_FACELET[i][n]] = n; }

  for (let s = 0; s < 16; s++) {
    const sp = symFacePerm[s];
    const cp = new Uint8Array(8), cpi = new Uint8Array(8);
    const ep = new Uint8Array(12), epi = new Uint8Array(12);
    for (let i = 0; i < 8; i++) { const f = f2c[sp[CORNER_FACELET[i][0]]]; cp[i] = f; cpi[f] = i; }
    for (let i = 0; i < 12; i++) { const f = f2e[sp[EDGE_FACELET[i][0]]]; ep[i] = f; epi[f] = i; }
    symCornerP[s] = cp; symCornerPInv[s] = cpi;
    symEdgeP[s] = ep; symEdgePInv[s] = epi;
    symMidFlip[s] = f2ep[sp[EDGE_FACELET[8][0]]];
  }
}

function conjCube(c: CubieCube, s: number): CubieCube {
  const fp = toFaceletPerm(c), sp = symFacePerm[s], spi = symFaceInv[s], out = new Uint8Array(54);
  for (let i = 0; i < 54; i++) out[i] = spi[fp[sp[i]]];
  return fromFaceletPerm(out);
}

// -----------------------------------------------------------------------------
// 3. Coordinate Encoders / Decoders
// -----------------------------------------------------------------------------

const CNK = new Int32Array(13 * 6);
for (let n = 0; n <= 12; n++) {
  CNK[n * 6] = 1;
  for (let k = 1; k <= 5 && k <= n; k++) CNK[n * 6 + k] = CNK[(n - 1) * 6 + k - 1] + CNK[(n - 1) * 6 + k];
}

function getPerm4Idx(a: Uint8Array | number[]): number {
  let r = 0;
  for (let i = 0; i < 3; i++) {
    let c = 0;
    for (let j = i + 1; j < 4; j++) if (a[j] < a[i]) c++;
    r = r * (4 - i) + c;
  }
  return r;
}

function setPerm4Idx(idx: number, out: Uint8Array, base: number): void {
  const avail = [0, 1, 2, 3];
  const d0 = (idx / 6) | 0; idx -= d0 * 6;
  const d1 = (idx / 2) | 0; idx -= d1 * 2;
  out[0] = base + avail.splice(d0, 1)[0];
  out[1] = base + avail.splice(d1, 1)[0];
  out[2] = base + avail.splice(idx, 1)[0];
  out[3] = base + avail[0];
}

function getTwist(co: Uint8Array): number { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; }
function setTwist(co: Uint8Array, v: number): void {
  let p = 0;
  for (let i = 6; i >= 0; i--) { const o = v % 3; v = (v / 3) | 0; co[i] = o; p += o; }
  co[7] = (3 - (p % 3)) % 3;
}

function getFlip(eo: Uint8Array): number { let v = 0; for (let i = 0; i < 11; i++) v = (v << 1) | eo[i]; return v; }
function setFlip(eo: Uint8Array, v: number): void {
  let p = 0;
  for (let i = 10; i >= 0; i--) { const o = v & 1; v >>>= 1; eo[i] = o; p ^= o; }
  eo[11] = p;
}

function get4of12(ep: Uint8Array, start: number, fromEnd: boolean): number {
  const end = start + 3, our = [0, 0, 0, 0];
  let a = 0, x = 0;
  if (fromEnd) {
    for (let j = 11; j >= 0; j--) {
      const p = ep[j];
      if (p >= start && p <= end) { a += CNK[(11 - j) * 6 + x + 1]; our[3 - x++] = p - start; }
    }
  } else {
    for (let j = 0; j < 12; j++) {
      const p = ep[j];
      if (p >= start && p <= end) { a += CNK[j * 6 + x + 1]; our[x++] = p - start; }
    }
  }
  return a * 24 + getPerm4Idx(our);
}

function set4of12(ep: Uint8Array, idx: number, start: number, fromEnd: boolean): void {
  const our = new Uint8Array(4);
  setPerm4Idx(idx % 24, our, start);
  let a = (idx / 24) | 0, x = 3;
  ep.fill(255);
  if (fromEnd) {
    for (let j = 0; j < 12; j++) {
      const c = CNK[(11 - j) * 6 + x + 1];
      if (a >= c) { ep[j] = our[3 - x]; a -= c; if (--x < 0) break; }
    }
  } else {
    for (let j = 11; j >= 0; j--) {
      const c = CNK[j * 6 + x + 1];
      if (a >= c) { ep[j] = our[x]; a -= c; if (--x < 0) break; }
    }
  }
  let fill = 0;
  for (let j = 0; j < 12; j++) if (ep[j] === 255) { while (fill >= start && fill <= start + 3) fill++; ep[j] = fill++; }
}

function getPerm8(arr: Uint8Array): number {
  const u = [0, 0, 0, 0], d = [0, 0, 0, 0];
  let comb = 0, xu = 0, xd = 0;
  for (let j = 0; j < 8; j++) {
    const v = arr[j];
    if (v < 4) { comb += CNK[j * 6 + xu + 1]; u[xu++] = v; } else d[xd++] = v - 4;
  }
  return (comb * 24 + getPerm4Idx(u)) * 24 + getPerm4Idx(d);
}

function setPerm8(arr: Uint8Array, idx: number): void {
  const dPerm = idx % 24; idx = (idx / 24) | 0;
  const uPerm = idx % 24; let comb = (idx / 24) | 0;
  const u = new Uint8Array(4), d = new Uint8Array(4);
  setPerm4Idx(uPerm, u, 0); setPerm4Idx(dPerm, d, 4);
  let xu = 3, xd = 3;
  for (let j = 7; j >= 0; j--) {
    const c = CNK[j * 6 + xu + 1];
    if (xu >= 0 && comb >= c) { arr[j] = u[xu--]; comb -= c; } else arr[j] = d[xd--];
  }
}

// -----------------------------------------------------------------------------
// 4. Move Tables, Symmetry Tables & Pruning Tables
// -----------------------------------------------------------------------------

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_SLICE_SORTED = 11880;
const N_PERM8 = 40320, N_MPERM = 24, N_COMB = 70, P2_STRIDE = N_MPERM * N_COMB;

const MOVES2 = Int8Array.from([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
const IN_MOVES2 = new Uint8Array(18);
for (let i = 0; i < 10; i++) IN_MOVES2[MOVES2[i]] = 1;

const NON_G1 = [3, 5, 6, 8, 12, 14, 15, 17];
const SHIFT2_ALL: [number, number][] = [];
const SHIFT2_NG1: [number, number][] = [];
for (const s1 of NON_G1) {
  const f1 = (s1 / 3) | 0;
  for (let s2 = 0; s2 < 18; s2++) {
    const f2 = (s2 / 3) | 0;
    if (f2 === f1 || f2 === f1 - 3) continue;
    SHIFT2_ALL.push([s1, s2]);
    if (!IN_MOVES2[s2]) SHIFT2_NG1.push([s1, s2]);
  }
}
const SHIFT3_NG1: [number, number, number][] = [];
for (const [s1, s2] of SHIFT2_NG1) {
  const f2 = (s2 / 3) | 0;
  for (const s3 of NON_G1) {
    const f3 = (s3 / 3) | 0;
    if (f3 !== f2 && f3 !== f2 - 3) SHIFT3_NG1.push([s1, s2, s3]);
  }
}

const NEXT1: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  }
  return Int8Array.from(out);
});
const NEXT2: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let m2 = 0; m2 < 10; m2++) {
    const face = (MOVES2[m2] / 3) | 0;
    if (last === 6 || (face !== last && face !== last - 3)) out.push(m2);
  }
  return Int8Array.from(out);
});

const NEXT_H = new Uint8Array(44);
for (let h = 0; h <= 10; h++) {
  const r = h % 3;
  NEXT_H[h * 4 + r] = h;
  NEXT_H[h * 4 + ((r + 1) % 3)] = h + 1;
  NEXT_H[h * 4 + ((r + 2) % 3)] = h - 1;
}

let twistMove!: Uint16Array, twistConj!: Uint16Array, twistPrun!: Uint8Array;
let twistZeroMask!: Int32Array, twistTo1Mask!: Int32Array, twistTo2Mask!: Int32Array;
let sliceSortedMove!: Uint16Array, u4eMove!: Uint16Array, d4eMove!: Uint16Array;
let cpMove!: Uint16Array, cpMove2!: Uint16Array, epMove2!: Uint16Array;
let mpermMove2!: Uint8Array, mpermConj!: Uint8Array, ccombConj!: Uint8Array, ecombConj!: Uint8Array;
let nFsClass = 0, raw2symFS!: Int32Array, fsClassMove!: Int32Array, fsSymState!: Uint16Array;
let fsPrun!: Uint8Array, fsTwistPrun!: Uint8Array;
let cpRaw2Sym!: Int32Array, epRaw2Sym!: Int32Array;
let cpMpermPrun!: Uint8Array, epMpermPrun!: Uint8Array;
let cpMpermEcombPrun!: Uint8Array, epMpermCcombPrun!: Uint8Array;
let symMult16!: Uint8Array, moveConjT!: Uint8Array, moveConjInvT!: Uint8Array, next1SymMask!: Int32Array;

function initTables(): void {
  initSymmetries();

  symMult16 = new Uint8Array(256);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) symMult16[i * 16 + j] = symMult[i * 48 + j];

  moveConjT = new Uint8Array(16 * 18);
  moveConjInvT = new Uint8Array(16 * 18);
  for (let s = 0; s < 16; s++) {
    const si = symInv[s];
    for (let m = 0; m < 18; m++) { moveConjT[s * 18 + m] = moveConj[m * 48 + s]; moveConjInvT[s * 18 + m] = moveConj[m * 48 + si]; }
  }
  next1SymMask = new Int32Array(16 * 7);
  for (let s = 0; s < 16; s++) {
    for (let last = 0; last < 7; last++) {
      let mask = 0;
      for (const m of NEXT1[last]) mask |= 1 << moveConjT[s * 18 + m];
      next1SymMask[s * 7 + last] = mask;
    }
  }

  // 1. twistMove, twistConj, twistPrun & L1 bitmasks
  twistMove = new Uint16Array(N_TWIST * 18);
  twistConj = new Uint16Array(N_TWIST * 16);
  const twistMoveT = new Uint16Array(18 * N_TWIST);
  const twistConjT = new Uint16Array(16 * N_TWIST);
  {
    const co = new Uint8Array(8), co2 = new Uint8Array(8);
    for (let i = 0; i < N_TWIST; i++) {
      setTwist(co, i);
      for (let m = 0; m < 18; m++) {
        const bm = BASIC_MOVES[m];
        for (let k = 0; k < 8; k++) co2[k] = (co[bm.cp[k]] + bm.co[k]) % 3;
        const v = getTwist(co2);
        twistMove[i * 18 + m] = v; twistMoveT[m * N_TWIST + i] = v;
      }
      for (let s = 0; s < 16; s++) {
        const scp = symCornerP[s];
        for (let k = 0; k < 8; k++) co2[k] = (s & 1) ? (3 - co[scp[k]]) % 3 : co[scp[k]];
        const v = getTwist(co2);
        twistConj[i * 16 + s] = v; twistConjT[s * N_TWIST + i] = v;
      }
    }
  }
  twistPrun = new Uint8Array(N_TWIST).fill(255);
  {
    const q = new Int32Array(N_TWIST);
    let h = 0, t = 0;
    twistPrun[0] = 0; q[t++] = 0;
    while (h < t) {
      const u = q[h++], nd = twistPrun[u] + 1, base = u * 18;
      for (let m = 0; m < 18; m++) { const v = twistMove[base + m]; if (twistPrun[v] === 255) { twistPrun[v] = nd; q[t++] = v; } }
    }
  }
  twistZeroMask = new Int32Array(N_TWIST);
  twistTo1Mask = new Int32Array(N_TWIST);
  twistTo2Mask = new Int32Array(N_TWIST);
  for (let tw = 0; tw < N_TWIST; tw++) {
    let m0 = 0, m1 = 0, m2 = 0;
    const base = tw * 18;
    for (let m = 0; m < 18; m++) {
      const d = twistPrun[twistMove[base + m]];
      if (d === 0 && !IN_MOVES2[m]) m0 |= 1 << m;
      if (d <= 1) m1 |= 1 << m;
      if (d <= 2) m2 |= 1 << m;
    }
    twistZeroMask[tw] = m0; twistTo1Mask[tw] = m1; twistTo2Mask[tw] = m2;
  }

  // 2. flipMove & 4-of-12 edge move tables
  const flipMove = new Uint16Array(N_FLIP * 18);
  {
    const eo = new Uint8Array(12), eo2 = new Uint8Array(12);
    for (let i = 0; i < N_FLIP; i++) {
      setFlip(eo, i);
      for (let m = 0; m < 18; m++) {
        const bm = BASIC_MOVES[m];
        for (let k = 0; k < 12; k++) eo2[k] = eo[bm.ep[k]] ^ bm.eo[k];
        flipMove[i * 18 + m] = getFlip(eo2);
      }
    }
  }
  const build4of12Move = (start: number, fromEnd: boolean): Uint16Array => {
    const tbl = new Uint16Array(N_SLICE_SORTED * 18);
    const ep = new Uint8Array(12), ep2 = new Uint8Array(12);
    for (let i = 0; i < N_SLICE_SORTED; i++) {
      set4of12(ep, i, start, fromEnd);
      for (let m = 0; m < 18; m++) {
        const bm = BASIC_MOVES[m].ep;
        for (let k = 0; k < 12; k++) ep2[k] = ep[bm[k]];
        tbl[i * 18 + m] = get4of12(ep2, start, fromEnd);
      }
    }
    return tbl;
  };
  sliceSortedMove = build4of12Move(8, true);
  u4eMove = build4of12Move(0, false);
  d4eMove = build4of12Move(4, false);

  // 3. FlipSlice symmetry reduction + exact fsPrun (64 KB L2)
  const sliceMove = new Uint16Array(N_SLICE * 18);
  for (let sl = 0; sl < N_SLICE; sl++) for (let m = 0; m < 18; m++) sliceMove[sl * 18 + m] = (sliceSortedMove[sl * 24 * 18 + m] / 24) | 0;

  const sliceConj = new Uint16Array(N_SLICE * 16), sliceFlipXor = new Uint16Array(N_SLICE * 16);
  const flipBaseConj = new Uint16Array(N_FLIP * 16);
  {
    const ep = new Uint8Array(12), ep2 = new Uint8Array(12);
    for (let sl = 0; sl < N_SLICE; sl++) {
      set4of12(ep, sl * 24, 8, true);
      for (let s = 0; s < 16; s++) {
        const sep = symEdgeP[s], sepi = symEdgePInv[s], mf = symMidFlip[s];
        let xorVal = 0;
        for (let k = 0; k < 12; k++) {
          const p = ep[sep[k]];
          ep2[k] = sepi[p];
          if (k < 11 && mf && ((p >= 8 ? 1 : 0) ^ (k >= 8 ? 1 : 0))) xorVal |= 1 << (10 - k);
        }
        sliceConj[sl * 16 + s] = (get4of12(ep2, 8, true) / 24) | 0;
        sliceFlipXor[sl * 16 + s] = xorVal;
      }
    }
    const eo = new Uint8Array(12), eo2 = new Uint8Array(12);
    for (let fl = 0; fl < N_FLIP; fl++) {
      setFlip(eo, fl);
      for (let s = 0; s < 16; s++) {
        const sep = symEdgeP[s];
        for (let k = 0; k < 12; k++) eo2[k] = eo[sep[k]];
        flipBaseConj[fl * 16 + s] = getFlip(eo2);
      }
    }
  }

  raw2symFS = new Int32Array(N_SLICE * N_FLIP).fill(-1);
  const fsRepTmp = new Int32Array(65000), fsSymStateTmp = new Uint16Array(65000);
  nFsClass = 0;
  for (let sl = 0; sl < N_SLICE; sl++) {
    for (let fl = 0; fl < N_FLIP; fl++) {
      const raw = (sl << 11) | fl;
      if (raw2symFS[raw] !== -1) continue;
      const cls = nFsClass++;
      fsRepTmp[cls] = raw;
      let stab = 0;
      for (let s = 0; s < 16; s++) {
        const cRaw = (sliceConj[sl * 16 + s] << 11) | (flipBaseConj[fl * 16 + s] ^ sliceFlipXor[sl * 16 + s]);
        if (cRaw === raw) stab |= 1 << s;
        if (raw2symFS[cRaw] === -1) raw2symFS[cRaw] = (cls << 4) | symInv[s];
      }
      fsSymStateTmp[cls] = stab;
    }
  }
  fsSymState = fsSymStateTmp.slice(0, nFsClass);

  fsClassMove = new Int32Array(nFsClass * 18);
  for (let cls = 0; cls < nFsClass; cls++) {
    const raw = fsRepTmp[cls], slBase = (raw >>> 11) * 18, flBase = (raw & 2047) * 18, base = cls * 18;
    for (let m = 0; m < 18; m++) fsClassMove[base + m] = raw2symFS[(sliceMove[slBase + m] << 11) | flipMove[flBase + m]];
  }

  fsPrun = new Uint8Array(nFsClass).fill(255);
  {
    const q = new Int32Array(nFsClass);
    let h = 0, t = 0;
    fsPrun[0] = 0; q[t++] = 0;
    while (h < t) {
      const u = q[h++], nd = fsPrun[u] + 1, base = u * 18;
      for (let m = 0; m < 18; m++) { const v = fsClassMove[base + m] >>> 4; if (fsPrun[v] === 255) { fsPrun[v] = nd; q[t++] = v; } }
    }
  }

  // 4. FlipSlice x Twist 2-bit mod-3 table (35.2 MB, exact 0..9 + >=10)
  fsTwistPrun = new Uint8Array((nFsClass * N_TWIST + 3) >>> 2).fill(0xff);
  {
    const q = new Int32Array(100000);
    let qHead = 0, qTail = 0;
    fsTwistPrun[0] = 0xfc;
    q[qTail++] = 0;
    for (let depth = 0; depth <= 6; depth++) {
      const ndMod = (depth + 1) % 3, levelEnd = qTail, pushNext = depth < 6;
      while (qHead < levelEnd) {
        const idx = q[qHead++], fs = (idx / N_TWIST) | 0, tw = idx - fs * N_TWIST;
        const fsBase = fs * 18, twBase = tw * 18;
        for (let m = 0; m < 18; m++) {
          const nx = fsClassMove[fsBase + m], nfs = nx >>> 4;
          const ntw = twistConj[twistMove[twBase + m] * 16 + (nx & 15)];
          const nidx = nfs * N_TWIST + ntw, b = nidx >>> 2, sh = (nidx & 3) << 1;
          if (((fsTwistPrun[b] >>> sh) & 3) === 3) {
            fsTwistPrun[b] = (fsTwistPrun[b] & ~(3 << sh)) | (ndMod << sh);
            if (pushNext) q[qTail++] = nidx;
            const stab = fsSymState[nfs];
            if (stab !== 1) {
              for (let s = 1; s < 16; s++) {
                if ((stab & (1 << s)) !== 0) {
                  const nidx2 = nfs * N_TWIST + twistConj[ntw * 16 + s], b2 = nidx2 >>> 2, sh2 = (nidx2 & 3) << 1;
                  if (((fsTwistPrun[b2] >>> sh2) & 3) === 3) {
                    fsTwistPrun[b2] = (fsTwistPrun[b2] & ~(3 << sh2)) | (ndMod << sh2);
                    if (pushNext) q[qTail++] = nidx2;
                  }
                }
              }
            }
          }
        }
      }
    }

    const twBuf = new Uint16Array(N_TWIST);
    for (let depth = 7; depth <= 8; depth++) {
      const dMod = depth % 3, ndMod = (depth + 1) % 3;
      for (let fs = 0; fs < nFsClass; fs++) {
        if (fsPrun[fs] > depth) continue;
        let cnt = 0;
        const baseIdx = fs * N_TWIST;
        for (let tw = 0; tw < N_TWIST; tw++) {
          const idx = baseIdx + tw;
          if (((fsTwistPrun[idx >>> 2] >>> ((idx & 3) << 1)) & 3) === dMod) twBuf[cnt++] = tw;
        }
        if (cnt === 0) continue;
        const fsBase = fs * 18;
        for (let m = 0; m < 18; m++) {
          const nx = fsClassMove[fsBase + m], nfs = nx >>> 4, nsym = nx & 15;
          const destBase = nfs * N_TWIST, tmBase = m * N_TWIST, tcBase = nsym * N_TWIST, stab = fsSymState[nfs];
          for (let i = 0; i < cnt; i++) {
            const ntw = twistConjT[tcBase + twistMoveT[tmBase + twBuf[i]]];
            const nidx = destBase + ntw, b = nidx >>> 2, sh = (nidx & 3) << 1;
            if (((fsTwistPrun[b] >>> sh) & 3) === 3) {
              fsTwistPrun[b] = (fsTwistPrun[b] & ~(3 << sh)) | (ndMod << sh);
              if (stab !== 1) {
                for (let s = 1; s < 16; s++) {
                  if ((stab & (1 << s)) !== 0) {
                    const nidx2 = destBase + twistConjT[s * N_TWIST + ntw], b2 = nidx2 >>> 2, sh2 = (nidx2 & 3) << 1;
                    if (((fsTwistPrun[b2] >>> sh2) & 3) === 3) fsTwistPrun[b2] = (fsTwistPrun[b2] & ~(3 << sh2)) | (ndMod << sh2);
                  }
                }
              }
            }
          }
        }
      }
    }

    const map3to1 = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      let out = 0;
      for (let k = 0; k < 4; k++) { const c = (v >>> (k * 2)) & 3; out |= (c === 3 ? 1 : c) << (k * 2); }
      map3to1[v] = out;
    }
    for (let i = 0; i < fsTwistPrun.length; i++) fsTwistPrun[i] = map3to1[fsTwistPrun[i]];
  }

  // 5. Phase 2 Move, Symmetry & Pruning Tables
  cpMove = new Uint16Array(N_PERM8 * 18);
  cpMove2 = new Uint16Array(N_PERM8 * 10);
  epMove2 = new Uint16Array(N_PERM8 * 10);
  {
    const p = new Uint8Array(8), p2 = new Uint8Array(8);
    for (let i = 0; i < N_PERM8; i++) {
      setPerm8(p, i);
      for (let m = 0; m < 18; m++) {
        const bm = BASIC_MOVES[m].cp;
        for (let k = 0; k < 8; k++) p2[k] = p[bm[k]];
        cpMove[i * 18 + m] = getPerm8(p2);
      }
      for (let m2 = 0; m2 < 10; m2++) {
        const m = MOVES2[m2], bme = BASIC_MOVES[m].ep;
        cpMove2[i * 10 + m2] = cpMove[i * 18 + m];
        for (let k = 0; k < 8; k++) p2[k] = p[bme[k]];
        epMove2[i * 10 + m2] = getPerm8(p2);
      }
    }
  }

  mpermMove2 = new Uint8Array(N_MPERM * 10);
  for (let i = 0; i < N_MPERM; i++) for (let m2 = 0; m2 < 10; m2++) mpermMove2[i * 10 + m2] = sliceSortedMove[i * 18 + MOVES2[m2]];
  const ccombMove2 = new Uint8Array(N_COMB * 10), ecombMove2 = new Uint8Array(N_COMB * 10);
  for (let c = 0; c < N_COMB; c++) {
    for (let m2 = 0; m2 < 10; m2++) {
      ccombMove2[c * 10 + m2] = (cpMove2[c * 576 * 10 + m2] / 576) | 0;
      ecombMove2[c * 10 + m2] = (epMove2[c * 576 * 10 + m2] / 576) | 0;
    }
  }

  mpermConj = new Uint8Array(N_MPERM * 16);
  {
    const a = new Uint8Array(4), b = new Uint8Array(4);
    for (let i = 0; i < N_MPERM; i++) {
      setPerm4Idx(i, a, 8);
      for (let s = 0; s < 16; s++) {
        const sep = symEdgeP[s], sepi = symEdgePInv[s];
        for (let k = 0; k < 4; k++) b[k] = sepi[a[sep[8 + k] - 8]] - 8;
        mpermConj[i * 16 + s] = getPerm4Idx(b);
      }
    }
  }

  const buildPerm8Sym = (symP: Uint8Array[], symPInv: Uint8Array[], move2: Uint16Array) => {
    const rep = new Int32Array(3000), stab = new Uint16Array(3000);
    const raw2Sym = new Int32Array(N_PERM8).fill(-1);
    const combConj = new Uint8Array(N_COMB * 16);
    const p = new Uint8Array(8), p2 = new Uint8Array(8);
    for (let c = 0; c < N_COMB; c++) {
      setPerm8(p, c * 576);
      for (let s = 0; s < 16; s++) {
        const sp = symP[s], spi = symPInv[s];
        for (let k = 0; k < 8; k++) p2[k] = spi[p[sp[k]]];
        combConj[c * 16 + s] = (getPerm8(p2) / 576) | 0;
      }
    }
    let nCls = 0;
    for (let i = 0; i < N_PERM8; i++) {
      if (raw2Sym[i] !== -1) continue;
      setPerm8(p, i);
      const cls = nCls++;
      rep[cls] = i;
      let st = 0;
      for (let s = 0; s < 16; s++) {
        const sp = symP[s], spi = symPInv[s];
        for (let k = 0; k < 8; k++) p2[k] = spi[p[sp[k]]];
        const ci = getPerm8(p2);
        if (ci === i) st |= 1 << s;
        if (raw2Sym[ci] === -1) raw2Sym[ci] = (cls << 4) | symInv[s];
      }
      stab[cls] = st;
    }
    const clsMove2 = new Int32Array(nCls * 10);
    for (let cls = 0; cls < nCls; cls++) for (let m2 = 0; m2 < 10; m2++) clsMove2[cls * 10 + m2] = raw2Sym[move2[rep[cls] * 10 + m2]];
    return { nCls, raw2Sym, combConj, stab, clsMove2 };
  };

  const cpSym = buildPerm8Sym(symCornerP, symCornerPInv, cpMove2);
  const epSym = buildPerm8Sym(symEdgeP, symEdgePInv, epMove2);
  cpRaw2Sym = cpSym.raw2Sym; ccombConj = cpSym.combConj;
  epRaw2Sym = epSym.raw2Sym; ecombConj = epSym.combConj;

  const P2_CAP = 11;
  const p2Q = new Int32Array(1200000);
  const buildP2Prun = (nCls: number, clsMove: Int32Array, stabArr: Uint16Array, combMove: Uint8Array, combConj: Uint8Array): Uint8Array => {
    const prun = new Uint8Array(nCls * P2_STRIDE).fill(P2_CAP);
    let qHead = 0, qTail = 0;
    prun[0] = 0; p2Q[qTail++] = 0;
    for (let depth = 0; depth < P2_CAP - 1; depth++) {
      const nd = depth + 1, levelEnd = qTail, pushNext = nd < P2_CAP - 1;
      while (qHead < levelEnd) {
        const idx = p2Q[qHead++], cls = (idx / P2_STRIDE) | 0, rem = idx - cls * P2_STRIDE;
        const mp = (rem / N_COMB) | 0, cb = rem - mp * N_COMB;
        const cBase = cls * 10, mBase = mp * 10, cbBase = cb * 10;
        for (let m2 = 0; m2 < 10; m2++) {
          const nx = clsMove[cBase + m2], ncls = nx >>> 4, nsym = nx & 15;
          const nmp = mpermConj[mpermMove2[mBase + m2] * 16 + nsym];
          const ncb = combConj[combMove[cbBase + m2] * 16 + nsym];
          const nidx = ncls * P2_STRIDE + nmp * N_COMB + ncb;
          if (prun[nidx] === P2_CAP) {
            prun[nidx] = nd;
            if (pushNext) p2Q[qTail++] = nidx;
            const st = stabArr[ncls];
            if (st !== 1) {
              for (let s = 1; s < 16; s++) {
                if ((st & (1 << s)) !== 0) {
                  const nidx2 = ncls * P2_STRIDE + mpermConj[nmp * 16 + s] * N_COMB + combConj[ncb * 16 + s];
                  if (prun[nidx2] === P2_CAP) { prun[nidx2] = nd; if (pushNext) p2Q[qTail++] = nidx2; }
                }
              }
            }
          }
        }
      }
    }
    return prun;
  };

  cpMpermEcombPrun = buildP2Prun(cpSym.nCls, cpSym.clsMove2, cpSym.stab, ecombMove2, ecombConj);
  epMpermCcombPrun = buildP2Prun(epSym.nCls, epSym.clsMove2, epSym.stab, ccombMove2, ccombConj);

  const deriveMinPrun = (full: Uint8Array, nCls: number): Uint8Array => {
    const out = new Uint8Array(nCls * N_MPERM);
    for (let i = 0; i < nCls * N_MPERM; i++) {
      let mn = P2_CAP;
      const base = i * N_COMB;
      for (let cb = 0; cb < N_COMB; cb++) if (full[base + cb] < mn) mn = full[base + cb];
      out[i] = mn;
    }
    return out;
  };
  cpMpermPrun = deriveMinPrun(cpMpermEcombPrun, cpSym.nCls);
  epMpermPrun = deriveMinPrun(epMpermCcombPrun, epSym.nCls);
}

function getRootH(fs: number, twRel: number): number {
  let d = 0, f = fs, tw = twRel;
  while (f !== 0 || tw !== 0) {
    const idx = f * N_TWIST + tw;
    const cur = (fsTwistPrun[idx >>> 2] >>> ((idx & 3) << 1)) & 3;
    const target = cur === 0 ? 2 : cur - 1;
    let moved = false;
    const fsBase = f * 18, twBase = tw * 18;
    for (let m = 0; m < 18; m++) {
      const nx = fsClassMove[fsBase + m], nfs = nx >>> 4;
      const ntw = twistConj[twistMove[twBase + m] * 16 + (nx & 15)];
      const nidx = nfs * N_TWIST + ntw;
      if (((fsTwistPrun[nidx >>> 2] >>> ((nidx & 3) << 1)) & 3) === target) {
        f = nfs; tw = ntw; d++; moved = true; break;
      }
    }
    if (!moved || d >= 10) return 10;
  }
  return d;
}

// -----------------------------------------------------------------------------
// 5. Multi-Shift Two-Phase Search Engine
// -----------------------------------------------------------------------------

interface BaseCubeView { cc: CubieCube; axis: number; inv: number; }
interface OrientState {
  axis: number; inv: number; suffix: readonly number[];
  fs: number; sym: number; twRel: number; hRoot: number;
  cp: number; sliceSorted: number; u4e: number; d4e: number;
}
type StageKind = 'base' | 's1' | 's2all' | 's2ng1' | 's3ng1';
interface StageSpec { kind: StageKind; dMin: number; dMax: number; prio: number; }
interface CubeJob {
  id: string; orig: CubieCube; bestMoves: number[] | null; bestLen: number; optLower: number; done: boolean;
  baseCubes: BaseCubeView[]; baseOrients: OrientState[];
  s1: OrientState[] | null; s2all: OrientState[] | null; s2ng1: OrientState[] | null; s3ng1: OrientState[] | null;
  stage: number; idx: number; fm: number;
}

function extractOrient(cc: CubieCube, axis: number, inv: number, suffix: readonly number[]): OrientState {
  const ss = get4of12(cc.ep, 8, true);
  const fss = raw2symFS[(((ss / 24) | 0) << 11) | getFlip(cc.eo)];
  const fs = fss >>> 4, sym = fss & 15;
  const twRel = twistConj[getTwist(cc.co) * 16 + sym];
  return {
    axis, inv, suffix, fs, sym, twRel, hRoot: getRootH(fs, twRel),
    cp: getPerm8(cc.cp), sliceSorted: ss, u4e: get4of12(cc.ep, 0, false), d4e: get4of12(cc.ep, 4, false),
  };
}

function createJob(id: string, orig: CubieCube): CubeJob {
  const baseCubes: BaseCubeView[] = [], baseOrients: OrientState[] = [];
  let optLower = 0;
  for (let inv = 0; inv < 2; inv++) {
    for (let a = 0; a < 3; a++) {
      const cAx = a === 0 ? orig : conjCube(orig, a * 16);
      const cc = inv === 0 ? cAx : invCube(cAx);
      baseCubes.push({ cc, axis: a, inv });
      const ori = extractOrient(cc, a, inv, []);
      const hMax = fsPrun[ori.fs] > ori.hRoot ? fsPrun[ori.fs] : ori.hRoot;
      if (hMax > optLower) optLower = hMax;
      baseOrients.push(ori);
    }
  }
  const solved = isSolved(orig);
  return {
    id, orig, bestMoves: solved ? [] : null, bestLen: solved ? 0 : 23, optLower, done: solved,
    baseCubes, baseOrients, s1: null, s2all: null, s2ng1: null, s3ng1: null, stage: 0, idx: 0, fm: 0,
  };
}

function getStageOrients(job: CubeJob, kind: StageKind): OrientState[] {
  if (kind === 'base') return job.baseOrients;
  if (kind === 's1') {
    if (!job.s1) {
      job.s1 = [];
      for (const b of job.baseCubes) for (const s1 of NON_G1) job.s1.push(extractOrient(mulCube(BASIC_MOVES[s1], b.cc), b.axis, b.inv, [s1]));
    }
    return job.s1;
  }
  if (kind === 's2all' || kind === 's2ng1') {
    const cached = kind === 's2all' ? job.s2all : job.s2ng1;
    if (cached) return cached;
    const pairs = kind === 's2all' ? SHIFT2_ALL : SHIFT2_NG1;
    const arr: OrientState[] = [];
    for (const b of job.baseCubes) for (const [s1, s2] of pairs) arr.push(extractOrient(mulCube(BASIC_MOVES[s1], mulCube(BASIC_MOVES[s2], b.cc)), b.axis, b.inv, [s1, s2]));
    if (kind === 's2all') job.s2all = arr; else job.s2ng1 = arr;
    return arr;
  }
  if (!job.s3ng1) {
    job.s3ng1 = [];
    for (const b of job.baseCubes) {
      for (const [s1, s2, s3] of SHIFT3_NG1) {
        job.s3ng1.push(extractOrient(mulCube(BASIC_MOVES[s1], mulCube(BASIC_MOVES[s2], mulCube(BASIC_MOVES[s3], b.cc))), b.axis, b.inv, [s1, s2, s3]));
      }
    }
  }
  return job.s3ng1;
}

function mapToOrig(seq: readonly number[], axis: number, inv: number): number[] {
  const sBack = symInv[axis * 16], len = seq.length, out = new Array<number>(len);
  if (inv === 0) for (let i = 0; i < len; i++) out[i] = moveConj[seq[i] * 48 + sBack];
  else for (let i = 0; i < len; i++) out[i] = moveConj[invMove(seq[len - 1 - i]) * 48 + sBack];
  return out;
}

let globalWork = 0, stepWorkLimit = 0;
const tpPath = new Int8Array(40);
const tpCp = new Uint16Array(32), tpSs = new Uint16Array(32), tpU4 = new Uint16Array(32), tpD4 = new Uint16Array(32);

// Module-level active search context (eliminates thousands of closure allocations per cube)
let curJob!: CubeJob, curOri!: OrientState;
let curD1 = 0, curSufLen = 0, curAborted = false;
let validCp = 0, validU4 = 0, validD4 = 0;

function phase2(depth: number, togo: number, last: number, cp: number, ep: number, mp: number): boolean {
  if (++globalWork >= stepWorkLimit) { curAborted = true; return false; }
  if (togo === 0) return cp === 0 && ep === 0 && mp === 0;
  const next = NEXT2[last], nTogo = togo - 1, len = next.length;
  const cpBase = cp * 10, epBase = ep * 10, mpBase = mp * 10;

  if (nTogo === 0) {
    for (let k = 0; k < len; k++) {
      const m2 = next[k];
      if (mpermMove2[mpBase + m2] === 0 && cpMove2[cpBase + m2] === 0 && epMove2[epBase + m2] === 0) {
        tpPath[depth] = MOVES2[m2]; return true;
      }
    }
    return false;
  }

  for (let k = 0; k < len; k++) {
    const m2 = next[k], ncp = cpMove2[cpBase + m2], nmp = mpermMove2[mpBase + m2];
    const cs = cpRaw2Sym[ncp], cCls = cs >>> 4, cSym = cs & 15, mpC = mpermConj[nmp * 16 + cSym];
    if (cpMpermPrun[cCls * N_MPERM + mpC] > nTogo) continue;

    const nep = epMove2[epBase + m2], es = epRaw2Sym[nep], eCls = es >>> 4, eSym = es & 15, mpE = mpermConj[nmp * 16 + eSym];
    if (epMpermPrun[eCls * N_MPERM + mpE] > nTogo) continue;

    if (cpMpermEcombPrun[cCls * P2_STRIDE + mpC * N_COMB + ecombConj[((nep / 576) | 0) * 16 + cSym]] > nTogo) continue;
    if (epMpermCcombPrun[eCls * P2_STRIDE + mpE * N_COMB + ccombConj[((ncp / 576) | 0) * 16 + eSym]] > nTogo) continue;

    tpPath[depth] = MOVES2[m2];
    if (phase2(depth + 1, nTogo, (MOVES2[m2] / 3) | 0, ncp, nep, nmp)) return true;
    if (curAborted) return false;
  }
  return false;
}

function tryPhase2(): void {
  const d1 = curD1, sufLen = curSufLen;
  const maxD2 = curJob.bestLen - sufLen - 1 - d1;
  if (maxD2 < 0) return;

  let cp = tpCp[validCp], ss = tpSs[validCp];
  for (let i = validCp; i < d1; i++) {
    const m = tpPath[i];
    cp = cpMove[cp * 18 + m]; ss = sliceSortedMove[ss * 18 + m];
    tpCp[i + 1] = cp; tpSs[i + 1] = ss;
  }
  validCp = d1;

  const cs = cpRaw2Sym[cp], cCls = cs >>> 4, cSym = cs & 15, mpC = mpermConj[ss * 16 + cSym];
  if (cpMpermPrun[cCls * N_MPERM + mpC] > maxD2) return;

  let u4 = tpU4[validU4];
  for (let i = validU4; i < d1; i++) { u4 = u4eMove[u4 * 18 + tpPath[i]]; tpU4[i + 1] = u4; }
  validU4 = d1;
  const h1 = cpMpermEcombPrun[cCls * P2_STRIDE + mpC * N_COMB + ecombConj[((u4 / 24) | 0) * 16 + cSym]];
  if (h1 > maxD2) return;

  let d4 = tpD4[validD4];
  for (let i = validD4; i < d1; i++) { d4 = d4eMove[d4 * 18 + tpPath[i]]; tpD4[i + 1] = d4; }
  validD4 = d1;
  const ep = u4 * 24 + (d4 % 24);
  const es = epRaw2Sym[ep], eCls = es >>> 4, eSym = es & 15;
  const h2 = epMpermCcombPrun[eCls * P2_STRIDE + mpermConj[ss * 16 + eSym] * N_COMB + ccombConj[((cp / 576) | 0) * 16 + eSym]];
  const d2min = h1 > h2 ? h1 : h2;
  if (d2min > maxD2) return;

  const last = d1 === 0 ? 6 : (tpPath[d1 - 1] / 3) | 0;
  for (let d2 = d2min; d1 + d2 < curJob.bestLen - sufLen; d2++) {
    if (phase2(d1, d2, last, cp, ep, ss)) {
      const raw: number[] = new Array(d1 + d2 + sufLen);
      for (let i = 0; i < d1 + d2; i++) raw[i] = tpPath[i];
      for (let i = 0; i < sufLen; i++) raw[d1 + d2 + i] = curOri.suffix[i];
      const cand = simplifyMoves(mapToOrig(raw, curOri.axis, curOri.inv));
      if (cand.length < curJob.bestLen) {
        curJob.bestMoves = cand;
        curJob.bestLen = cand.length;
        if (curJob.bestLen <= 14 || curJob.bestLen <= curJob.optLower) curJob.done = true;
      }
      return;
    }
    if (curAborted) return;
  }
}

function phase1(depth: number, togo: number, last: number, fs: number, sym: number, twRel: number, h: number): void {
  if (++globalWork >= stepWorkLimit) { curAborted = true; return; }
  const nTogo = togo - 1, fsBase = fs * 18, mcInvBase = sym * 18;

  if (nTogo === 0) {
    let mask = twistZeroMask[twRel] & next1SymMask[sym * 7 + last];
    while (mask !== 0) {
      const bit = mask & -mask, mSym = 31 - Math.clz32(bit);
      mask ^= bit;
      if ((fsClassMove[fsBase + mSym] >>> 4) !== 0) continue;
      tpPath[depth] = moveConjInvT[mcInvBase + mSym];
      if (depth < validCp) validCp = depth;
      if (depth < validU4) validU4 = depth;
      if (depth < validD4) validD4 = depth;
      tryPhase2();
      if (curAborted || curJob.done || curD1 >= curJob.bestLen - curSufLen) return;
    }
    return;
  }

  const twBase = twRel * 18, symBase = sym * 16, hBase = h * 4;
  if (nTogo <= 2) {
    let mask = (nTogo === 1 ? twistTo1Mask[twRel] : twistTo2Mask[twRel]) & next1SymMask[sym * 7 + last];
    while (mask !== 0) {
      const bit = mask & -mask, mSym = 31 - Math.clz32(bit);
      mask ^= bit;
      const nx = fsClassMove[fsBase + mSym], nfs = nx >>> 4;
      if (fsPrun[nfs] > nTogo) continue;
      const s2 = nx & 15, ntwRel = twistConj[twistMove[twBase + mSym] * 16 + s2];
      const idx = nfs * N_TWIST + ntwRel;
      const nh = NEXT_H[hBase + ((fsTwistPrun[idx >>> 2] >>> ((idx & 3) << 1)) & 3)];
      if (nh > nTogo) continue;
      const m = moveConjInvT[mcInvBase + mSym];
      tpPath[depth] = m;
      if (depth < validCp) validCp = depth;
      if (depth < validU4) validU4 = depth;
      if (depth < validD4) validD4 = depth;
      phase1(depth + 1, nTogo, (m / 3) | 0, nfs, symMult16[symBase + s2], ntwRel, nh);
      if (curAborted || curJob.done || curD1 >= curJob.bestLen - curSufLen) return;
    }
    return;
  }

  const next = NEXT1[last], len = next.length, mcBase = sym * 18, checkTw = nTogo <= 5;
  for (let k = 0; k < len; k++) {
    const m = next[k], mSym = moveConjT[mcBase + m], ntw0 = twistMove[twBase + mSym];
    if (checkTw && twistPrun[ntw0] > nTogo) continue;
    const nx = fsClassMove[fsBase + mSym], nfs = nx >>> 4;
    if (fsPrun[nfs] > nTogo) continue;
    const s2 = nx & 15, ntwRel = twistConj[ntw0 * 16 + s2];
    const idx = nfs * N_TWIST + ntwRel;
    const nh = NEXT_H[hBase + ((fsTwistPrun[idx >>> 2] >>> ((idx & 3) << 1)) & 3)];
    if (nh > nTogo) continue;
    tpPath[depth] = m;
    if (depth < validCp) validCp = depth;
    if (depth < validU4) validU4 = depth;
    if (depth < validD4) validD4 = depth;
    phase1(depth + 1, nTogo, (m / 3) | 0, nfs, symMult16[symBase + s2], ntwRel, nh);
    if (curAborted || curJob.done || curD1 >= curJob.bestLen - curSufLen) return;
  }
}

function runOrientD1(job: CubeJob, ori: OrientState, d1: number, startFm: number): { completed: boolean; nextFm: number } {
  const sufLen = ori.suffix.length;
  if (d1 >= job.bestLen - sufLen || ori.hRoot > d1 || fsPrun[ori.fs] > d1) return { completed: true, nextFm: 0 };

  curJob = job; curOri = ori; curD1 = d1; curSufLen = sufLen; curAborted = false;
  tpCp[0] = ori.cp; tpSs[0] = ori.sliceSorted; tpU4[0] = ori.u4e; tpD4[0] = ori.d4e;
  validCp = 0; validU4 = 0; validD4 = 0;

  if (d1 === 0) { if (ori.fs === 0 && ori.twRel === 0) tryPhase2(); return { completed: !curAborted, nextFm: 0 }; }
  if (d1 === 1) { phase1(0, 1, 6, ori.fs, ori.sym, ori.twRel, ori.hRoot); return { completed: !curAborted, nextFm: 0 }; }

  const nTogo = d1 - 1, fsBase = ori.fs * 18, twBase = ori.twRel * 18, symBase = ori.sym * 16, mcBase = ori.sym * 18, hBase = ori.hRoot * 4;
  let fm = startFm;
  while (fm < 18 && !curAborted && !job.done && d1 < job.bestLen - sufLen) {
    const m = fm, mSym = moveConjT[mcBase + m], ntw0 = twistMove[twBase + mSym];
    if (twistPrun[ntw0] <= nTogo) {
      const nx = fsClassMove[fsBase + mSym], nfs = nx >>> 4;
      if (fsPrun[nfs] <= nTogo) {
        const s2 = nx & 15, ntwRel = twistConj[ntw0 * 16 + s2];
        const idx = nfs * N_TWIST + ntwRel;
        const nh = NEXT_H[hBase + ((fsTwistPrun[idx >>> 2] >>> ((idx & 3) << 1)) & 3)];
        if (nh <= nTogo) {
          tpPath[0] = m; validCp = 0; validU4 = 0; validD4 = 0;
          phase1(1, nTogo, (m / 3) | 0, nfs, symMult16[symBase + s2], ntwRel, nh);
        }
      }
    }
    if (!curAborted) fm++;
  }
  return { completed: !curAborted, nextFm: fm >= 18 ? 0 : fm };
}

// -----------------------------------------------------------------------------
// 6. Global Multi-Stage Deterministic Scheduler
// -----------------------------------------------------------------------------

const STAGES: readonly StageSpec[] = [
  { kind: 'base',  dMin: 0,  dMax: 12, prio: 0.0 },
  { kind: 's1',    dMin: 0,  dMax: 11, prio: 0.2 },
  { kind: 's3ng1', dMin: 0,  dMax: 10, prio: 0.4 },
  { kind: 'base',  dMin: 13, dMax: 13, prio: 1.0 },
  { kind: 's1',    dMin: 12, dMax: 12, prio: 1.3 },
  { kind: 's2all', dMin: 0,  dMax: 11, prio: 1.6 },
  { kind: 'base',  dMin: 14, dMax: 14, prio: 2.3 },
  { kind: 's2ng1', dMin: 12, dMax: 12, prio: 2.6 },
  { kind: 's1',    dMin: 13, dMax: 13, prio: 3.0 },
  { kind: 'base',  dMin: 15, dMax: 15, prio: 3.6 },
];

function runChunk(job: CubeJob, chunkBudget: number): void {
  stepWorkLimit = globalWork + chunkBudget;
  while (!job.done && job.stage < STAGES.length && globalWork < stepWorkLimit) {
    const st = STAGES[job.stage], orients = getStageOrients(job, st.kind), singleD = st.dMin === st.dMax;
    let completedStage = true;
    while (job.idx < orients.length && !job.done && globalWork < stepWorkLimit) {
      const ori = orients[job.idx];
      let finishedOri = true;
      for (let d1 = st.dMin; d1 <= st.dMax && !job.done && globalWork < stepWorkLimit; d1++) {
        const res = runOrientD1(job, ori, d1, singleD ? job.fm : 0);
        if (!res.completed) { if (singleD) job.fm = res.nextFm; finishedOri = false; break; }
        if (singleD) job.fm = 0;
      }
      if (finishedOri) {
        job.idx++; job.fm = 0;
        if (st.kind === 'base' && singleD && job.idx === 3) {
          if (st.dMax + 2 > job.optLower) job.optLower = st.dMax + 2;
          if (job.bestLen <= job.optLower) job.done = true;
        }
      } else { completedStage = false; break; }
    }
    if (completedStage && job.idx >= orients.length) {
      if (st.kind === 'base' && st.dMax + 2 > job.optLower) {
        job.optLower = st.dMax + 2;
        if (job.bestLen <= job.optLower) job.done = true;
      }
      job.stage++; job.idx = 0; job.fm = 0;
    }
  }
  if (job.stage >= STAGES.length) job.done = true;
}

function solveAll(jobs: CubeJob[]): void {
  const GLOBAL_WORK_BUDGET = 75_000_000;
  for (const job of jobs) {
    if (job.done) continue;
    runChunk(job, 1_500_000);
    while (job.bestMoves === null && !job.done) { job.bestLen = 25; runChunk(job, 2_000_000); }
  }
  const bonusOf = (len: number): number => len >= 19 ? 5.0 : len === 18 ? 2.0 : len === 17 ? 0.8 : len === 16 ? 0.0 : -2.0;
  while (globalWork < GLOBAL_WORK_BUDGET) {
    let bestJob: CubeJob | null = null, bestPrio = 1e9;
    for (const j of jobs) {
      if (j.done) continue;
      if (j.stage >= STAGES.length) { j.done = true; continue; }
      const p = STAGES[j.stage].prio + j.idx * 1e-5 - bonusOf(j.bestLen);
      if (p < bestPrio || (p === bestPrio && bestJob !== null && j.id < bestJob.id)) { bestPrio = p; bestJob = j; }
    }
    if (bestJob === null) break;
    const before = globalWork;
    runChunk(bestJob, Math.min(2_000_000, GLOBAL_WORK_BUDGET - globalWork));
    if (globalWork === before) bestJob.done = true;
  }
}

// -----------------------------------------------------------------------------
// 7. Entrypoint
// -----------------------------------------------------------------------------

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const jobs = readdirSync(INPUT_DIR).sort().map((id) =>
  createJob(id, fromFacelets(readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim())),
);
solveAll(jobs);

for (const job of jobs) {
  const moves = job.bestMoves ?? [];
  if (!isSolved(applyMoves(job.orig, moves))) throw new Error(`Verification failed on ${job.id}`);
  mkdirSync(join(OUTPUT_DIR, job.id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, job.id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
