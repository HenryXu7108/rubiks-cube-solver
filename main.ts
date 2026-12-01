// Rubik's Cube solver: Herbert Kociemba's two-phase algorithm, implemented from
// the published algorithm. One program, no dependencies: it reads the practice /
// scored set from MAKEFUN_INPUT_DIR and writes one solution.txt per cube into
// MAKEFUN_OUTPUT_DIR. Node 22 runs `node main.ts`.
//
// A move is a face letter (U, R, F, D, L, B) for a clockwise quarter turn of
// that face as seen looking at it, the letter and 2 for a half turn, or the
// letter and ' for a counter-clockwise quarter turn. Each counts one move
// (half-turn metric). A cube is a 54-letter facelet string, faces U, R, F, D,
// L, B, nine facelets each, read row by row as the face is seen from outside
// with U up for R, F, L and B, F at the bottom of U's picture and F at the top
// of D's. The solved cube is U*9 + R*9 + F*9 + D*9 + L*9 + B*9.
//
// The search is deterministic: it counts nodes, never the clock, so two runs
// write the same bytes.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';

// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR,
// DF, DL, DB, FR, FL, BL, BR, numbered in that order.
const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7,
  FR = 8, FL = 9, BL = 10, BR = 11;

const facelet = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [facelet('U', 9), facelet('R', 1), facelet('F', 3)],
  [facelet('U', 7), facelet('F', 1), facelet('L', 3)],
  [facelet('U', 1), facelet('L', 1), facelet('B', 3)],
  [facelet('U', 3), facelet('B', 1), facelet('R', 3)],
  [facelet('D', 3), facelet('F', 9), facelet('R', 7)],
  [facelet('D', 1), facelet('L', 9), facelet('F', 7)],
  [facelet('D', 7), facelet('B', 9), facelet('L', 7)],
  [facelet('D', 9), facelet('R', 9), facelet('B', 7)],
];
const EDGE_FACELET = [
  [facelet('U', 6), facelet('R', 2)],
  [facelet('U', 8), facelet('F', 2)],
  [facelet('U', 4), facelet('L', 2)],
  [facelet('U', 2), facelet('B', 2)],
  [facelet('D', 6), facelet('R', 8)],
  [facelet('D', 2), facelet('F', 8)],
  [facelet('D', 4), facelet('L', 8)],
  [facelet('D', 8), facelet('B', 8)],
  [facelet('F', 6), facelet('R', 4)],
  [facelet('F', 4), facelet('L', 6)],
  [facelet('B', 6), facelet('L', 4)],
  [facelet('B', 4), facelet('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six face quarter-turns as cubie permutations and orientation changes.
// cp[i] is the corner that moves to position i; co[i] the twist it gains.
// Same for the edges (ep, eo). A turn is applied by permuting the cubies.
const QUARTER = [
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// A cube in cubie form: cp, co (8 corners), ep, eo (12 edges).
class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone() { return new Cube(this); }
  // This cube after the quarter-turn `q` (0..5), corners and edges.
  turnFace(q) {
    const m = QUARTER[q];
    const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
    for (let i = 0; i < 8; i++) { cp[i] = this.cp[m.cp[i]]; co[i] = (this.co[m.cp[i]] + m.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { ep[i] = this.ep[m.ep[i]]; eo[i] = (this.eo[m.ep[i]] + m.eo[i]) % 2; }
    this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    return this;
  }
  // Move number m: face * 3 + power (0 quarter, 1 half, 2 counter-quarter).
  turn(m) {
    const q = (m / 3) | 0;
    for (let k = 0; k <= m % 3; k++) this.turnFace(q);
    return this;
  }
  apply(moves) { for (const m of moves) this.turn(m); return this; }
  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j; c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j; c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ------------------------------------------------------------------ coordinates
// Kociemba's coordinates: a cube is read through several small numbers, each
// naming where a few cubies are, and each move is a table on those numbers.
// twist: corner orientation (3^7 = 2187). flip: edge orientation (2^11 = 2048).
// slice: which 4 edges are the middle-slice edges FR, FL, BL, BR (495).
// URFtoDLF: the six corners URF..DLF, where they are and in what order (20160).
// FRtoBR: the four slice edges (11880 = 495 slice x 24 order).
// URtoDF: the six edges UR..DF (20160). URtoUL / UBtoDF: three edges each
// (1320); after phase 1 they live on the eight U/D positions, so 336 each,
// and a merge table joins them back into URtoDF.

const binom = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
};
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

// The positions (scan order) of a combination index: the index is the sum, over
// the subset's elements in scan order, of C(position, 1-based rank). Inverting
// it picks the largest position that still fits, from the last element down.
function combPositions(idx, size, total, fromEnd) {
  const pos = new Array(size);
  let rest = idx;
  for (let i = size; i >= 1; i--) {
    let p = i - 1;
    while (binom(p + 1, i) <= rest) p++;
    pos[i - 1] = fromEnd ? total - 1 - p : p;
    rest -= binom(p, i);
  }
  // Positions are returned in ascending actual order, so set() can place the
  // subset's values (also in ascending position order) onto them.
  return fromEnd ? pos.reverse() : pos;
}
function combIndex(positions, total, fromEnd) {
  let idx = 0;
  const scan = fromEnd ? positions.map((p) => total - 1 - p).sort((a, b) => a - b) : [...positions].sort((a, b) => a - b);
  for (let i = 0; i < scan.length; i++) idx += binom(scan[i], i + 1);
  return idx;
}
// Lehmer rank of an ordering of a known set of values, and its inverse.
function permRank(order, values) {
  const rest = [...values].sort((a, b) => a - b);
  let rank = 0;
  for (let i = 0; i < order.length; i++) {
    const k = rest.indexOf(order[i]);
    rank = rank * (rest.length) + k;
    rest.splice(k, 1);
  }
  return rank;
}
function permUnrank(rank, values) {
  const rest = [...values].sort((a, b) => a - b);
  const out = new Array(values.length);
  let r = rank;
  for (let i = values.length - 1; i >= 0; i--) {
    const f = FACT[i];
    const k = Math.floor(r / f);
    r -= k * f;
    out[values.length - 1 - i] = rest.splice(k, 1)[0];
  }
  return out;
}

// A permutation coordinate: the subset of cubies lo..hi, read in scan order
// (positions ascending, or descending when fromEnd). Its value is
// combination * (subset size)! + permutation rank.
function permCoord(isCorner, lo, hi, fromEnd = false) {
  const total = isCorner ? 8 : 12;
  const size = hi - lo + 1;
  const values = Array.from({ length: size }, (_, i) => lo + i);
  const count = binom(total, size) * FACT[size];
  return {
    size: count,
    get(cube) {
      const arr = isCorner ? cube.cp : cube.ep;
      // The subset's values in ascending position order: coordinate 0 is the
      // solved state (the subset in place, in order).
      const positions = [], order = [];
      for (let j = 0; j < total; j++) if (arr[j] >= lo && arr[j] <= hi) { positions.push(j); order.push(arr[j]); }
      return combIndex(positions, total, fromEnd) * FACT[size] + permRank(order, values);
    },
    set(cube, idx) {
      const arr = isCorner ? cube.cp : cube.ep;
      for (let i = 0; i < total; i++) arr[i] = -1;
      const comb = Math.floor(idx / FACT[size]);
      const rank = idx % FACT[size];
      const positions = combPositions(comb, size, total, fromEnd);
      const order = permUnrank(rank, values);
      for (let i = 0; i < size; i++) arr[positions[i]] = order[i];
      return cube;
    },
  };
}

const COORD = {
  twist: {
    size: 2187,
    get(cube) { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i]; return v; },
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) { cube.co[i] = v % 3; parity += cube.co[i]; v = (v / 3) | 0; }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
  },
  flip: {
    size: 2048,
    get(cube) { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i]; return v; },
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) { cube.eo[i] = v % 2; parity += cube.eo[i]; v = (v / 2) | 0; }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
  },
  URFtoDLF: permCoord(true, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
  URtoDF: permCoord(false, 0, 5),
  FRtoBR: permCoord(false, 8, 11, true),
};

// Corner parity: the parity of the corner permutation (0 even, 1 odd).
function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
}

// ------------------------------------------------------------------ tables
const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_SLICE2 = 24;
const N_URFtoDLF = 20160, N_FRtoBR = 11880, N_URtoDF = 20160;
const N_URtoUL = 1320, N_UBtoDF = 1320;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// The parity change of each of the 18 moves (0 even, 1 odd).
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// The moves allowed after a move of face f: no face twice running, and
// opposite faces only in the order U D, R L, F B (face 6 means "no last move").
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

const T = {};

// A move table: table[coord * 18 + move] is the coordinate after that move.
// Built by putting a cube at each coordinate, turning it, and reading back.
function moveTable(coordName, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    COORD[coordName].set(cube, i);
    for (let f = 0; f < 6; f++) {
      // Four quarter turns of one face is the identity, so after each face
      // the cube is back to the state set() gave it.
      for (let k = 0; k < 3; k++) {
        cube.turnFace(f);
        table[i * 18 + f * 3 + k] = COORD[coordName].get(cube);
      }
      cube.turnFace(f);
    }
  }
  return table;
}

// A pruning table: table[i] is the fewest moves from coordinate i to 0, by
// breadth-first search over the given moves.
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) { table[j] = depth + 1; done++; }
      }
    }
  }
  return table;
}

function initTables() {
  if (T.ready) return;
  T.twist = moveTable('twist', N_TWIST);
  T.flip = moveTable('flip', N_FLIP);
  T.FRtoBR = moveTable('FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable('URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable('URtoDF', N_URtoDF);
  T.URtoUL = moveTable('URtoUL', N_URtoUL);
  T.UBtoDF = moveTable('UBtoDF', N_UBtoDF);
  // Merge: the two three-edge groups back into the six-edge group, valid only
  // after phase 1, when both live on the eight U/D positions (336 each).
  T.merge = new Int32Array(336 * 336);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) for (let y = 0; y < 336; y++) {
    COORD.URtoUL.set(a, x);
    COORD.UBtoDF.set(b, y);
    let bad = false;
    for (let i = 0; i < 8; i++) {
      if (a.ep[i] !== -1) {
        if (b.ep[i] !== -1) { bad = true; break; }
        b.ep[i] = a.ep[i];
      }
    }
    T.merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  // Phase 1's distance to the subgroup: the most of the slice+twist and
  // slice+flip tables (slice is FRtoBR / 24, the combination part).
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE, twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE, flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase 2's distance to solved inside the subgroup: the most of the two
  // tables (here FRtoBR is the slice order, 0..23, since phase 1 put the
  // slice edges in the slice).
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * 2, MOVES2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = ((i / 2 / N_SLICE2) | 0);
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * 2, MOVES2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = ((i / 2 / N_SLICE2) | 0);
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// ------------------------------------------------------------------ the search
// Phase 1: by iterative deepening, reach the subgroup H = <U, D, R2, F2, L2,
// B2> (every edge oriented, the slice edges in the slice, every corner
// oriented). Phase 2: inside H, solve with H's moves only. The pruning
// tables bound each phase from below, so the search only walks moves that can
// still reach the goal in the moves left. It keeps the shortest solution it
// finds within the node budget, and stops early at 14 moves: par is the
// scramble's length less two, the scramble is 16 to 18 moves, so 14 is at or
// under par for every cube, worth the full 1000 points.

// Nodes one cube may spend (deterministic: the count, never the clock).
const NODES_PER_CUBE = 25_000_000;
// The longest solution worth looking for (the baseline's first is at most 22).
const MAX_LEN = 22;

function solveCube(cube, nodeBudget) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = MAX_LEN + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const dist2 = (urtodf, urftodlf, slicePerm, parity) =>
    Math.max(
      T.sliceURtoDFParity[(N_SLICE2 * urtodf + slicePerm) * 2 + parity],
      T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + slicePerm) * 2 + parity],
    );

  function phase2(depth, togo, urtodf, urftodlf, slicePerm, parity, last) {
    if (++spent > nodeBudget) { stop = true; return false; }
    if (togo === 0) return dist2(urtodf, urftodlf, slicePerm, parity) === 0;
    if (dist2(urtodf, urftodlf, slicePerm, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m],
        T.FRtoBR[slicePerm * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0, slicePerm = frtobr0, parity = parity0;
    let urtoul = urtoul0, ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      slicePerm = T.FRtoBR[slicePerm * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    if (urtodf < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, slicePerm, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, slicePerm, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (bestLen <= 14) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodeBudget) { stop = true; return; }
    if (togo === 0) {
      // Phase 1 must not end on a phase-2 move: that move belongs to phase 2,
      // or the same solution would be found twice.
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flip[flip * 18 + m], T.twist[twist * 18 + m],
        (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodeBudget) };
}

// ------------------------------------------------------------------ main
const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(INPUT).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveCube(cube, NODES_PER_CUBE);
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
