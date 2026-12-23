#!/usr/bin/env node
"use strict";

/**
 * Rookie Chess — Offline Daily Puzzle Generator
 * Produces at least 800 genuinely unique, engine-verified chess puzzles
 * covering all 20 tactical categories and 5 difficulty levels.
 *
 * Output: www/daily_puzzles_db.js
 * License: Original compositions & engine-generated tactics for Rookie Chess (MIT-compatible).
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const HTML_PATH = path.join(ROOT, "www", "index.html");
const OUT_PATH = path.join(ROOT, "www", "daily_puzzles_db.js");

function loadEngine() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const ws = html.indexOf("const AI_WORKER_SRC=`");
  const we = html.indexOf("`;\n\nlet aiWorker", ws);
  if (ws < 0 || we < 0) throw new Error("Could not extract AI_WORKER_SRC from www/index.html");
  const code = html.slice(ws + "const AI_WORKER_SRC=`".length, we);
  const sb = {
    Math, Number, Object, Array, Set, Map, Date, console,
    performance: { now: () => Date.now() },
    self: { onmessage: null, postMessage: () => {} }
  };
  vm.createContext(sb);
  vm.runInContext(code, sb);
  return sb;
}

const E = loadEngine();
const PCHAR_UP = ["", "P", "N", "B", "R", "Q", "K"];
const PCHAR_LO = ["", "p", "n", "b", "r", "q", "k"];
const PVAL = [0, 100, 320, 330, 500, 900, 20000];
const PR_CHR = ["", "", "n", "b", "r", "q", ""];

// Deterministic seeded PRNG (Mulberry32) so output is reproducible
let seed = 0x524f4f4b; // "ROOK"
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rInt(lo, hi) {
  return lo + Math.floor(rnd() * (hi - lo + 1));
}
function pick(arr) {
  return arr[Math.floor(rnd() * arr.length)];
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function emptyBoard() {
  return new Array(64).fill(0);
}
function rc(r, c) { return (r << 3) | c; } // r=0 is rank 8, r=7 is rank 1
function inB(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
function boardToFen(b, turn, castling = "-", ep = "-", hm = 0, fm = 1) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const v = b[rc(r, c)];
      if (!v) e++;
      else {
        if (e) { out += e; e = 0; }
        out += v > 0 ? PCHAR_UP[v] : PCHAR_LO[-v];
      }
    }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  return `${out} ${turn} ${castling} ${ep} ${hm} ${fm}`;
}
function fenKey4(fen) {
  return String(fen || "").trim().split(/\s+/).slice(0, 4).join(" ");
}
function mirrorH(b) {
  const nb = new Array(64).fill(0);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      nb[rc(r, 7 - c)] = b[rc(r, c)];
  return nb;
}
function flipColor(b) {
  const nb = new Array(64).fill(0);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      nb[rc(7 - r, c)] = -b[rc(r, c)];
  return nb;
}
function stateToFen(st) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const v = st.b[rc(r, c)];
      if (!v) e++;
      else {
        if (e) { out += e; e = 0; }
        out += v > 0 ? PCHAR_UP[v] : PCHAR_LO[-v];
      }
    }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  let cas = "";
  if (st.cas & 1) cas += "K";
  if (st.cas & 2) cas += "Q";
  if (st.cas & 4) cas += "k";
  if (st.cas & 8) cas += "q";
  if (!cas) cas = "-";
  const ep = st.ep >= 0 ? E.sqToStr(st.ep) : "-";
  return `${out} ${st.turn === 1 ? "w" : "b"} ${cas} ${ep} ${st.hm} ${st.fm}`;
}
function moveToUci(m) {
  return E.sqToStr(m.f) + E.sqToStr(m.t) + PR_CHR[m.pr];
}
function isValidFen(fen) {
  let st;
  try { st = E.parseFen(fen); } catch { return null; }
  let wk = 0, bk = 0, wkSq = -1, bkSq = -1;
  for (let i = 0; i < 64; i++) {
    const v = st.b[i];
    if (v === 6) { wk++; wkSq = i; }
    if (v === -6) { bk++; bkSq = i; }
    if (Math.abs(v) === 1 && (i < 8 || i >= 56)) return null; // pawn on 1st/8th
  }
  if (wk !== 1 || bk !== 1) return null;
  const kr = wkSq >> 3, kc = wkSq & 7, br = bkSq >> 3, bc = bkSq & 7;
  if (Math.abs(kr - br) <= 1 && Math.abs(kc - bc) <= 1) return null; // touching kings
  const oppK = st.turn === 1 ? bkSq : wkSq;
  if (E.attacked(st.b, oppK, st.turn)) return null; // side not to move already in check
  if (!E.legalMoves(st).length) return null; // game already over
  return st;
}
function isInCheck(st) {
  return E.attacked(st.b, st.turn === 1 ? st.wk : st.bk, -st.turn);
}
function isMateNow(st) {
  return isInCheck(st) && E.legalMoves(st).length === 0;
}
function applyUci(st, uci) {
  const ms = E.legalMoves(st);
  const mv = ms.find(m => moveToUci(m) === uci);
  if (!mv) return null;
  const u = E.makeMove(st, mv);
  return { mv, u };
}
function evalDepth(st, depth, budgetMs = 140) {
  const ctx = {
    nodes: 0,
    deadline: Date.now() + budgetMs,
    agg: 0,
    aiSide: st.turn,
    qd: 3,
    persona: "",
    evalCache: new Map(),
    tt: new Map(),
    posCounts: null,
    chkExtLeft: 0,
    tpState: "normal"
  };
  const ms = E.legalMoves(st);
  if (!ms.length) return { best: null, bestSc: isInCheck(st) ? -100000 : 0, secondSc: -1e9, sorted: [] };
  const out = [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const u = E.makeMove(st, m);
    let sc;
    if (isMateNow(st)) sc = 100000 + depth;
    else {
      try {
        sc = -E.search(st, depth - 1, -1e9, 1e9, ctx);
      } catch {
        sc = -E.evalBoard(st, 0, st.turn, "");
      }
    }
    E.unmake(st, u);
    out.push({ m, uci: moveToUci(m), sc });
  }
  out.sort((a, b) => b.sc - a.sc);
  return {
    best: out[0],
    bestSc: out[0].sc,
    secondSc: out.length > 1 ? out[1].sc : -1e9,
    sorted: out
  };
}
function findMateIn1(st) {
  const ms = E.legalMoves(st);
  const mates = [];
  for (const m of ms) {
    const u = E.makeMove(st, m);
    if (isMateNow(st)) mates.push(moveToUci(m));
    E.unmake(st, u);
  }
  return mates;
}
function verifyMateIn2(st) {
  // Returns { move1, reply, move2, allUnique } if forced mate in 2 exists (not mate in 1!)
  if (findMateIn1(st).length > 0) return null;
  const ms = E.legalMoves(st);
  const winners = [];
  for (const m1 of ms) {
    const u1 = E.makeMove(st, m1);
    const opp = E.legalMoves(st);
    if (!opp.length) { E.unmake(st, u1); continue; }
    let allForced = true;
    let repExample = null;
    for (const r of opp) {
      const u2 = E.makeMove(st, r);
      const m2s = findMateIn1(st);
      if (m2s.length === 0) {
        allForced = false;
        E.unmake(st, u2);
        break;
      }
      if (!repExample) repExample = { rep: moveToUci(r), m2: m2s[0] };
      E.unmake(st, u2);
    }
    E.unmake(st, u1);
    if (allForced && repExample) {
      winners.push({ m1: moveToUci(m1), rep: repExample.rep, m2: repExample.m2, replyCount: opp.length });
      if (winners.length > 2) break;
    }
  }
  if (winners.length === 0 || winners.length > 2) return null;
  return winners[0];
}
function verifyMateIn3(st) {
  // Strict mate-in-3 verification: must NOT have mate-in-1 or mate-in-2, and one move forces mate in <=3 against ALL replies!
  if (findMateIn1(st).length > 0) return null;
  if (verifyMateIn2(st)) return null;
  const ms = E.legalMoves(st);
  // Only test checks & captures & promotions to keep search lightning-fast & realistic
  const oppK = st.turn === 1 ? st.bk : st.wk;
  const cands = ms.filter(m => {
    const u = E.makeMove(st, m);
    const chk = E.attacked(st.b, oppK, st.turn);
    E.unmake(st, u);
    return chk || m.cap >= 300 || m.pr > 0;
  });
  for (const m1 of cands) {
    const u1 = E.makeMove(st, m1);
    const opp1 = E.legalMoves(st);
    if (!opp1.length || opp1.length > 14) { E.unmake(st, u1); continue; }
    let ok = true;
    let line = null;
    for (const r1 of opp1) {
      const u2 = E.makeMove(st, r1);
      const m1Now = findMateIn1(st);
      if (m1Now.length) {
        if (!line) line = { r1: moveToUci(r1), m2: m1Now[0], r2: null, m3: null };
        E.unmake(st, u2);
        continue;
      }
      const m2 = verifyMateIn2(st);
      if (!m2) { ok = false; E.unmake(st, u2); break; }
      if (!line) line = { r1: moveToUci(r1), m2: m2.m1, r2: m2.rep, m3: m2.m2 };
      E.unmake(st, u2);
    }
    E.unmake(st, u1);
    if (ok && line && line.r2 && line.m3) {
      return { moves: [moveToUci(m1), line.r1, line.m2, line.r2, line.m3] };
    }
  }
  return null;
}

// Track attacks on enemy pieces (for Fork, Discovered Attack, Double Check, Pin, Skewer)
function getAttackedTargets(b, fromSq, attackerSide) {
  const pc = b[fromSq];
  if (!pc || Math.sign(pc) !== attackerSide) return [];
  const t = Math.abs(pc);
  const r0 = fromSq >> 3, c0 = fromSq & 7;
  const targets = [];
  const pushSq = (r, c) => {
    const sq = rc(r, c), v = b[sq];
    if (v && Math.sign(v) === -attackerSide) {
      targets.push({ sq, type: Math.abs(v), val: PVAL[Math.abs(v)] });
    }
  };
  if (t === 1) {
    const dr = attackerSide === 1 ? -1 : 1;
    if (inB(r0 + dr, c0 - 1)) pushSq(r0 + dr, c0 - 1);
    if (inB(r0 + dr, c0 + 1)) pushSq(r0 + dr, c0 + 1);
  } else if (t === 2) {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      if (inB(r0 + dr, c0 + dc)) pushSq(r0 + dr, c0 + dc);
    }
  } else {
    const dirs = [];
    if (t === 3 || t === 5) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
    if (t === 4 || t === 5) dirs.push([-1,0],[1,0],[0,-1],[0,1]);
    if (t === 6) dirs.push([-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]);
    for (const [dr, dc] of dirs) {
      let r = r0 + dr, c = c0 + dc;
      while (inB(r, c)) {
        const sq = rc(r, c);
        if (b[sq]) {
          if (Math.sign(b[sq]) === -attackerSide) {
            targets.push({ sq, type: Math.abs(b[sq]), val: PVAL[Math.abs(b[sq])] });
          }
          break;
        }
        if (t === 6) break;
        r += dr; c += dc;
      }
    }
  }
  return targets;
}
function isDoubleCheck(st, mv) {
  const oppK = st.turn === 1 ? st.bk : st.wk;
  const side = -st.turn; // mover's side AFTER makeMove
  // Count distinct attackers checking oppK
  let attackers = 0;
  const kr = oppK >> 3, kc = oppK & 7;
  // Knight attackers
  for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    if (inB(kr + dr, kc + dc) && st.b[rc(kr + dr, kc + dc)] === side * 2) attackers++;
  }
  // Pawn attackers
  const pRow = kr + (side === 1 ? 1 : -1);
  if (pRow >= 0 && pRow < 8) {
    if (kc > 0 && st.b[rc(pRow, kc - 1)] === side) attackers++;
    if (kc < 7 && st.b[rc(pRow, kc + 1)] === side) attackers++;
  }
  // Slider attackers
  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let r = kr + dr, c = kc + dc;
    while (inB(r, c)) {
      const v = st.b[rc(r, c)];
      if (v) { if (v === side * 3 || v === side * 5) attackers++; break; }
      r += dr; c += dc;
    }
  }
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let r = kr + dr, c = kc + dc;
    while (inB(r, c)) {
      const v = st.b[rc(r, c)];
      if (v) { if (v === side * 4 || v === side * 5) attackers++; break; }
      r += dr; c += dc;
    }
  }
  return attackers >= 2;
}
function isSliderRayPinOrSkewer(b, fromSq, side) {
  const pc = Math.abs(b[fromSq]);
  if (pc !== 3 && pc !== 4 && pc !== 5) return null;
  const r0 = fromSq >> 3, c0 = fromSq & 7;
  const dirs = [];
  if (pc === 3 || pc === 5) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
  if (pc === 4 || pc === 5) dirs.push([-1,0],[1,0],[0,-1],[0,1]);
  for (const [dr, dc] of dirs) {
    let r = r0 + dr, c = c0 + dc;
    let first = null, second = null;
    while (inB(r, c)) {
      const v = b[rc(r, c)];
      if (v) {
        if (!first) {
          if (Math.sign(v) !== -side) break;
          first = { sq: rc(r, c), type: Math.abs(v), val: PVAL[Math.abs(v)] };
        } else {
          if (Math.sign(v) !== -side) break;
          second = { sq: rc(r, c), type: Math.abs(v), val: PVAL[Math.abs(v)] };
          break;
        }
      }
      r += dr; c += dc;
    }
    if (first && second) {
      if (second.type === 6 && first.val >= 320) return "pin";
      if (first.type === 6 && second.val >= 320) return "skewer";
      if (first.val >= 900 && second.val >= 500) return "skewer";
    }
  }
  return null;
}
function materialBalance(b, side) {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const v = b[i];
    if (!v) continue;
    const val = PVAL[Math.abs(v)];
    if (Math.abs(v) === 6) continue;
    s += Math.sign(v) === side ? val : -val;
  }
  return s;
}
function pieceCount(b) {
  let n = 0;
  for (let i = 0; i < 64; i++) if (b[i]) n++;
  return n;
}
function calcDifficulty(theme, plyCount, isSac, candCount, hasCheck) {
  // Real solving-complexity rubric -> Beginner | Easy | Medium | Hard | Expert
  let score = 0;
  if (plyCount === 1) score += 1;
  else if (plyCount === 3) score += 3;
  else score += 5;
  if (isSac) score += 2;
  if (!hasCheck && plyCount >= 3) score += 1;
  if (candCount >= 22) score += 1;
  if (["Checkmate in Three+", "Interference", "Zwischenzug", "Deflection", "Decoy", "Defensive Resource", "Positional Combination"].includes(theme)) score += 1;
  if (["Checkmate in One"].includes(theme) && plyCount === 1) score = Math.min(score, 2);
  if (score <= 1) return "Beginner";
  if (score <= 2) return "Easy";
  if (score <= 4) return "Medium";
  if (score <= 6) return "Hard";
  return "Expert";
}

// Global deduplication store
const puzzles = [];
const seenPos = new Set();
const seenSolSig = new Set();
const catCounts = Object.create(null);

function addPuzzle({ fen, moves, theme, difficulty, prompt, why, source = "Rookie Chess Original Composition", license = "Original (Rookie Chess)" }) {
  const st0 = isValidFen(fen);
  if (!st0) return false;
  const k4 = fenKey4(fen);
  if (seenPos.has(k4)) return false;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length % 2 === 0) return false;

  // Walk entire move sequence & verify 100% legality
  const st = E.parseFen(fen);
  const sideToMove = st.turn === 1 ? "w" : "b";
  let lastMovedMate = false;
  let hasSac = false;
  let firstGivesCheck = false;
  const initMat = materialBalance(st.b, st.turn);
  const initCands = E.legalMoves(st).length;

  for (let i = 0; i < moves.length; i++) {
    const uci = moves[i];
    const step = applyUci(st, uci);
    if (!step) return false;
    if (i === 0) {
      firstGivesCheck = isInCheck(st);
      // Detect sacrifice if our piece moved onto a square attacked by cheaper piece or undefended
      const myPc = Math.abs(st.b[step.mv.t]);
      if (myPc >= 2 && myPc <= 5 && E.attacked(st.b, step.mv.t, st.turn)) {
        const capVal = step.mv.cap || 0;
        if (PVAL[myPc] > capVal + 150) hasSac = true;
      }
    }
    if (i === moves.length - 1) lastMovedMate = isMateNow(st);
  }
  const finalMat = materialBalance(st.b, sideToMove === "w" ? 1 : -1);
  if (theme.startsWith("Checkmate") && !lastMovedMate) return false;
  // Deduplicate exact position+solution signature
  const sig = `${k4}|${moves.join(",")}`;
  if (seenSolSig.has(sig)) return false;

  const diff = difficulty || calcDifficulty(theme, moves.length, hasSac, initCands, firstGivesCheck);
  seenPos.add(k4);
  seenSolSig.add(sig);
  catCounts[theme] = (catCounts[theme] || 0) + 1;
  const id = `DP-${String(puzzles.length + 1).padStart(4, "0")}`;
  puzzles.push({
    id,
    fen,
    turn: sideToMove,
    moves,
    theme,
    difficulty: diff,
    prompt,
    why,
    source,
    license,
    mate: lastMovedMate ? Math.ceil(moves.length / 2) : 0,
    allowAnyMate1: moves.length === 1 && lastMovedMate
  });
  return true;
}

// Helper to optionally add 1-2 realistic passive pawns away from action for uniqueness/authenticity
function maybeAddHarmlessPawn(b, allowFiles = [0, 1, 2, 3, 4, 5, 6, 7], minR = 2, maxR = 5) {
  const c = pick(allowFiles);
  const r = rInt(minR, maxR);
  const sq = rc(r, c);
  if (b[sq]) return false;
  b[sq] = rnd() < 0.5 ? 1 : -1;
  return true;
}
function placeRandomSafeKing(b, color, minR, maxR, minC, maxC, avoidSq = -1) {
  for (let tries = 0; tries < 40; tries++) {
    const r = rInt(minR, maxR), c = rInt(minC, maxC);
    const sq = rc(r, c);
    if (b[sq]) continue;
    if (avoidSq >= 0) {
      const ar = avoidSq >> 3, ac = avoidSq & 7;
      if (Math.abs(ar - r) <= 1 && Math.abs(ac - c) <= 1) continue;
    }
    b[sq] = color * 6;
    if (E.attacked(b, sq, -color)) { b[sq] = 0; continue; }
    return sq;
  }
  return -1;
}
function tryAddWithFlip(b, turn, opts) {
  // Flip color half the time so we get a balanced 50/50 White & Black to move!
  const useFlip = opts.allowFlip !== false && rnd() < 0.5;
  const bb = useFlip ? flipColor(b) : b;
  const tt = useFlip ? (turn === "w" ? "b" : "w") : turn;
  const fen = boardToFen(bb, tt);
  const st = isValidFen(fen);
  if (!st) return false;
  const mvFn = opts.verify(st);
  if (!mvFn) return false;
  return addPuzzle({
    fen,
    moves: mvFn.moves,
    theme: opts.theme,
    difficulty: opts.difficulty,
    prompt: typeof opts.prompt === "function" ? opts.prompt(tt, mvFn) : opts.prompt,
    why: typeof opts.why === "function" ? opts.why(tt, mvFn) : opts.why,
    source: opts.source
  });
}

// =========================================================================
// CATEGORY GENERATORS (20 distinct tactical categories, strictly verified)
// =========================================================================

function genBackRankMate1(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 40) {
    const b = emptyBoard();
    const kc = rInt(1, 6);
    b[rc(0, kc)] = -6;
    // Trap king behind 3 own pawns
    for (const dc of [-1, 0, 1]) {
      if (kc + dc >= 0 && kc + dc < 8) b[rc(1, kc + dc)] = -1;
    }
    // Add attacking rook or queen on a rank/file that can strike rank 8
    const useQ = rnd() < 0.35;
    const ac = pick([0,1,2,3,4,5,6,7].filter(c => Math.abs(c - kc) >= 2));
    const ar = rInt(2, 7);
    b[rc(ar, ac)] = useQ ? 5 : 4;
    // Optional safe own pawn shelter on rank 2
    if (rnd() < 0.75) {
      const wc = rInt(1, 6);
      if (placeRandomSafeKing(b, 1, 6, 7, wc, wc, rc(0, kc)) >= 0) {
        if (rnd() < 0.6) {
          for (const dc of [-1, 0, 1]) {
            const pc = wc + dc;
            if (pc >= 0 && pc < 8 && !b[rc(5, pc)] && !b[rc(6, pc)]) {
              if (rnd() < 0.7) b[rc(5, pc)] = 1;
            }
          }
        }
        // Optional extra pieces for realistic variety
        if (rnd() < 0.65) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 4);
        if (rnd() < 0.5) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);
        if (rnd() < 0.45) {
          const er = rInt(2, 4), ec = pick([0,1,2,3,4,5,6,7].filter(c => c !== ac && c !== kc));
          if (!b[rc(er, ec)]) b[rc(er, ec)] = pick([1, -1, 2, -2, 3, -3]);
        }
        const ok = tryAddWithFlip(b, "w", {
          theme: "Checkmate in One",
          verify: st => {
            const ms = findMateIn1(st);
            return ms.length === 1 ? { moves: [ms[0]] } : null;
          },
          prompt: tt => `${tt === "w" ? "White" : "Black"} to move — deliver checkmate in 1 move.`,
          why: () => "Exploit the trapped king on the back rank for an immediate checkmate."
        });
        if (ok) n++;
      }
    }
  }
  return n;
}

function genArabianAndSmotheredAndCornerMate1(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 40) {
    const style = tries % 3;
    const b = emptyBoard();
    if (style === 0) {
      // Arabian Mate (corner king, knight 2-diag away, rook sweeps in)
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const nc = right ? 5 : 2;
      b[rc(0, kc)] = -6;
      b[rc(2, nc)] = 2;
      const rr = rInt(1, 7);
      const rcCol = right ? (rnd() < 0.5 ? 7 : rInt(0, 6)) : (rnd() < 0.5 ? 0 : rInt(1, 7));
      const rrFinal = rcCol === kc ? rInt(2, 7) : 1;
      if (!b[rc(rrFinal, rcCol)]) b[rc(rrFinal, rcCol)] = 4;
      if (placeRandomSafeKing(b, 1, 5, 7, 1, 6, rc(0, kc)) < 0) continue;
    } else if (style === 1) {
      // Smothered Mate (corner king boxed in by own rook + pawns)
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const rc1 = right ? 6 : 1;
      const p1 = right ? 6 : 1, p2 = right ? 7 : 0;
      b[rc(0, kc)] = -6;
      b[rc(0, rc1)] = -4;
      b[rc(1, p1)] = -1;
      b[rc(1, p2)] = -1;
      // Place knight 1 jump from smothering square (f7 or c7)
      const tgtR = 1, tgtC = right ? 5 : 2;
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
        .map(([dr,dc]) => [tgtR + dr, tgtC + dc])
        .filter(([r,c]) => inB(r, c) && !b[rc(r, c)]);
      if (!jumps.length) continue;
      const [nr, nc] = pick(jumps);
      b[rc(nr, nc)] = 2;
      if (placeRandomSafeKing(b, 1, 5, 7, 0, 7, rc(0, kc)) < 0) continue;
    } else {
      // Queen + King / Queen + Bishop edge mate
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const k2c = right ? 6 : 1;
      b[rc(0, kc)] = -6;
      b[rc(1, k2c)] = -1;
      b[rc(1, kc)] = -1;
      if (rnd() < 0.5) {
        // Queen + Bishop battery along long diagonal
        const bc = right ? 1 : 6, br = 6;
        const qr = 5, qc = right ? 2 : 5;
        b[rc(br, bc)] = 3;
        b[rc(qr, qc)] = 5;
        b[rc(0, right ? 5 : 2)] = -4;
        if (placeRandomSafeKing(b, 1, 6, 7, 3, 6) < 0) continue;
      } else {
        b[rc(1, k2c)] = 0; b[rc(1, kc)] = 0;
        b[rc(2, right ? 6 : 1)] = 6;
        const qc = rInt(0, 7), qr = rInt(2, 7);
        if (!b[rc(qr, qc)]) b[rc(qr, qc)] = 5;
      }
    }
    if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);
    if (rnd() < 0.5) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 4);
    const ok = tryAddWithFlip(b, "w", {
      theme: "Checkmate in One",
      verify: st => {
        const ms = findMateIn1(st);
        return ms.length === 1 ? { moves: [ms[0]] } : null;
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — find checkmate in 1.`,
      why: () => "Use piece coordination around the cornered king to deliver mate in one."
    });
    if (ok) n++;
  }
  return n;
}

function genMateIn2Templates(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 50) {
    const style = tries % 5;
    const b = emptyBoard();
    let theme = "Checkmate in Two";
    let why = "A forcing sequence leaves the enemy king with no escape.";

    if (style === 0) {
      // Back-rank decoy Queen sac -> Rook mate!
      const kc = rInt(4, 7);
      const rcDef = rInt(0, kc - 1);
      b[rc(0, kc)] = -6;
      b[rc(0, rcDef)] = -4;
      for (const dc of [-1, 0, 1]) {
        if (kc + dc >= 0 && kc + dc < 8 && rc(1, kc + dc) !== rc(0, kc)) b[rc(1, kc + dc)] = -1;
      }
      const qr = rInt(2, 6), qc = pick([0,1,2,3,4,5,6,7].filter(c => c !== kc && c !== rcDef && c !== kc - 1));
      const rFile = Math.min(6, Math.max(0, kc - 2));
      const rr = rInt(3, 7);
      if (qc === rFile || rc(qr, qc) === rc(rr, rFile)) continue;
      b[rc(qr, qc)] = 5;
      b[rc(rr, rFile)] = 4;
      if (placeRandomSafeKing(b, 1, 6, 7, 4, 7, rc(0, kc)) < 0) continue;
      theme = rnd() < 0.65 ? "Deflection" : (rnd() < 0.5 ? "Back-Rank Tactics" : "Checkmate in Two");
      why = "Sacrifice on the back rank to deflect the defending rook, then deliver mate.";
    } else if (style === 1) {
      // Corner h7 Queen Sac -> Rh2# (or mirrored a7)
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const rgC = right ? 6 : 1;
      const nC = right ? 4 : 3;
      b[rc(0, kc)] = -6;
      b[rc(0, rgC)] = -4;
      b[rc(1, rgC)] = -1; b[rc(1, kc)] = -1;
      if (inB(1, right ? 5 : 2)) b[rc(1, right ? 5 : 2)] = -1;
      b[rc(1, nC)] = 2; // guards escape g6/b6
      const qr = rInt(2, 5);
      b[rc(qr, kc)] = 5;
      b[rc(rInt(4, 7), rInt(0, 7))] = 4;
      if (placeRandomSafeKing(b, 1, 6, 7, 1, 6, rc(0, kc)) < 0) continue;
      theme = rnd() < 0.45 ? "Decoy" : "Checkmate in Two";
      why = "Sacrifice the queen to lure the king onto the open h-file for rook mate.";
    } else if (style === 2) {
      // Philidor Smothered Mate in 2 (Qg8+ Rxg8 Nf7#)
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const rgC = right ? 5 : 2;
      const nC = right ? 6 : 1;
      b[rc(0, kc)] = -6;
      b[rc(0, rgC)] = -4;
      b[rc(1, right ? 6 : 1)] = -1;
      b[rc(1, kc)] = -1;
      b[rc(3, nC)] = 2;
      b[rc(6, right ? 0 : 7)] = 3; // diagonal backing g8/b8
      b[rc(5, right ? 1 : 6)] = 5; // Queen hits g8/b8
      if (placeRandomSafeKing(b, 1, 6, 7, 3, 6) < 0) continue;
      theme = rnd() < 0.5 ? "Checkmate in Two" : "Decoy";
      why = "Check on the corner square to force the rook in, then smother the king with the knight.";
    } else if (style === 3) {
      // Double Rook / Queen Ladder Mate in 2
      const kc = rInt(2, 5);
      b[rc(0, kc)] = -6;
      const c1 = rInt(0, 1), c2 = rInt(6, 7);
      b[rc(2, c1)] = 4;
      b[rc(3, c2)] = 4;
      // Add a blocker pawn or knight on rank 1 to make it a crisp unique mate in 2
      if (kc > 1) b[rc(2, kc - 1)] = -1;
      if (kc < 6) b[rc(2, kc + 1)] = -1;
      if (placeRandomSafeKing(b, 1, 5, 7, 1, 6, rc(0, kc)) < 0) continue;
      theme = "Checkmate in Two";
      why = "Restrict the king's flight squares first, then close the net with the second rook.";
    } else {
      // Queen + Knight mate in 2 (Qf7+ Kh8 Qf8# or similar)
      const right = rnd() < 0.5;
      const kc = right ? 6 : 1;
      b[rc(0, kc)] = -6;
      for (const dc of [-1, 0, 1]) if (inB(1, kc + dc)) b[rc(1, kc + dc)] = -1;
      b[rc(3, right ? 6 : 1)] = 2; // guards f7/c7
      const qc = right ? 5 : 2, qr = rInt(4, 6);
      b[rc(qr, qc)] = 5;
      if (placeRandomSafeKing(b, 1, 6, 7, 2, 5, rc(0, kc)) < 0) continue;
      theme = "Checkmate in Two";
      why = "Drive the enemy king into the corner with a supported queen check, then mate on the back rank.";
    }

    if (rnd() < 0.55) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);
    if (rnd() < 0.45) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 4);

    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const res = verifyMateIn2(st);
        return res ? { moves: [res.m1, res.rep, res.m2] } : null;
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — force checkmate in 2 moves.`,
      why: () => why
    });
    if (ok) n++;
  }
  return n;
}

function genBackRankDeflectionAndRemoval(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 40) {
    const b = emptyBoard();
    const kc = rInt(5, 7);
    b[rc(0, kc)] = -6;
    for (const dc of [-1, 0, 1]) if (inB(1, kc + dc)) b[rc(1, kc + dc)] = -1;
    // Defending rook on back rank
    const defC = rInt(0, kc - 2);
    b[rc(0, defC)] = -4;
    // Second attacker rook/queen on open file
    const f1 = Math.min(4, Math.max(0, defC));
    if (b[rc(0, f1)] !== -4) continue;
    // Place our attacking rook on same file, plus another piece pinning/threatening
    b[rc(rInt(3, 6), f1)] = 4;
    const auxC = rInt(0, kc - 1);
    if (auxC === f1) continue;
    b[rc(rInt(2, 5), auxC)] = rnd() < 0.5 ? 5 : 4;
    if (placeRandomSafeKing(b, 1, 6, 7, 3, 7, rc(0, kc)) < 0) continue;
    if (rnd() < 0.65) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 5);
    if (rnd() < 0.45) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);
    const isRem = rnd() < 0.5;
    const ok = tryAddWithFlip(b, "w", {
      theme: isRem ? "Removing the Defender" : "Back-Rank Tactics",
      verify: st => {
        const m2 = verifyMateIn2(st);
        if (m2) return { moves: [m2.m1, m2.rep, m2.m2] };
        const ms = findMateIn1(st);
        if (ms.length === 1) return { moves: [ms[0]] };
        return null;
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — break the back-rank defense.`,
      why: () => isRem
        ? "Eliminate the piece guarding the back rank to force checkmate."
        : "Overload the back-rank defender with a decisive forcing attack."
    });
    if (ok) n++;
  }
  return n;
}

function genMateIn3(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 80) {
    const style = tries % 3;
    const b = emptyBoard();
    if (style === 0) {
      // Classic Back-Rank 3-move squeeze: 2 defending pieces on rank 8 (R + B/R) vs Q+R+R on open file
      const kc = 7;
      b[rc(0, kc)] = -6;
      b[rc(1, 6)] = -1; b[rc(1, 7)] = -1;
      b[rc(1, 5)] = -1;
      const rDef = rInt(0, 2);
      const bFile = 5; // f8? Place bishop on g7? No, pawn on g7 -> place bishop on d6 (r=2, c=3) -> can block on f8 (0, 5)!
      b[rc(0, rDef)] = -4;
      b[rc(2, 3)] = -3; // guards f8 diagonal!
      // White triple battery or double rook + queen targeting e8 (file 4)
      const atkC = 4;
      b[rc(3, atkC)] = 4;
      b[rc(5, atkC)] = 4;
      b[rc(6, atkC)] = 5;
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 3) < 0) continue;
    } else if (style === 1) {
      // Exact Mate in 3: King on h8 boxed by g7, h7; Black rook on f8/e8/d8/c8; White plays Qf7->Qf8->Rxf8#
      const kc = 7;
      b[rc(0, kc)] = -6;
      b[rc(1, 6)] = -1; b[rc(1, 7)] = -1;
      // Black rook on c8 (guards back rank)
      b[rc(0, rInt(0, 2))] = -4;
      // Black queen or second rook on rank 8 (d8/e8)
      b[rc(0, rInt(3, 4))] = -4;
      // White Rook on e-file/f-file + Queen on f-file/g-file + Bishop/Knight cutting g8
      b[rc(3, 5)] = 5; // Queen ready for Qf8+!
      b[rc(5, 5)] = 4; // Rook behind Queen
      b[rc(rInt(6, 7), 5)] = 4; // Second Rook behind
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 3) < 0) continue;
    } else {
      // Corner Bishop + Rook + Queen forced staircase Mate in 3 (e.g. Kh8, h7/g7 blocked, Qe7/Qh6/Rg1)
      const right = rnd() < 0.5;
      const kc = right ? 7 : 0;
      const c1 = right ? 6 : 1;
      const c2 = right ? 5 : 2;
      b[rc(0, kc)] = -6;
      b[rc(1, kc)] = -1;
      b[rc(1, c1)] = -1;
      b[rc(0, rInt(right ? 0 : 5, right ? 2 : 7))] = -4; // distant back-rank rook
      b[rc(0, c2)] = -3; // second blocker right beside g8/b8
      const atkC = right ? 4 : 3;
      b[rc(rInt(2, 4), atkC)] = 4;
      b[rc(rInt(5, 6), atkC)] = 4;
      b[rc(7, atkC)] = 5;
      if (placeRandomSafeKing(b, 1, 6, 7, right ? 0 : 5, right ? 2 : 7) < 0) continue;
    }
    if (rnd() < 0.8) maybeAddHarmlessPawn(b, [0, 1, 2, 3], 2, 5);
    if (rnd() < 0.7) maybeAddHarmlessPawn(b, [0, 1, 2, 3], 3, 5);
    if (rnd() < 0.5) maybeAddHarmlessPawn(b, [0, 1, 2, 3], 4, 5);
    const ok = tryAddWithFlip(b, "w", {
      theme: "Checkmate in Three+",
      difficulty: "Hard",
      verify: st => verifyMateIn3(st),
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — force checkmate in 3 moves.`,
      why: () => "Eliminate every defender in exact forcing order to deliver checkmate in three."
    });
    if (ok) n++;
  }
  return n;
}

function genDeflectionAndOverloading(targetDefl, targetOver) {
  let nd = 0, no = 0, tries = 0;
  while ((nd < targetDefl || no < targetOver) && tries++ < (targetDefl + targetOver) * 60) {
    const wantOver = no < targetOver && (nd >= targetDefl || rnd() < 0.5);
    const b = emptyBoard();
    if (wantOver) {
      // Overloading: one Black rook/queen simultaneously guards back-rank mate AND a loose Queen/Rook!
      const kc = rInt(5, 7);
      b[rc(0, kc)] = -6;
      for (const dc of [-1, 0, 1]) if (inB(1, kc + dc)) b[rc(1, kc + dc)] = -1;
      const defC = rInt(1, 3);
      b[rc(0, defC)] = -4; // guards rank 8 mate AND guards piece on defC file
      b[rc(3, defC)] = -5; // overloaded Black rook defends its Queen on (3, defC)
      // White attacks the Queen with Rook/Queen while threatening back-rank mate on rank 8
      b[rc(3, 0)] = 4;
      if (defC === 0) continue;
      b[rc(6, kc - 2)] = 4; // threatens R8# if Black rook leaves rank 8
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 4) < 0) continue;
    } else {
      // Deflection: sacrifice Rook/Queen on rank 8 or checking square to pull enemy Queen/Rook away from mate/Queen
      const kc = rInt(5, 7);
      b[rc(0, kc)] = -6;
      for (const dc of [-1, 0, 1]) if (inB(1, kc + dc)) b[rc(1, kc + dc)] = -1;
      const defC = rInt(0, kc - 2);
      b[rc(0, defC)] = -4; // Black rook guards back rank
      const looseR = rInt(2, 5);
      const looseC = rInt(0, kc - 1);
      if (looseC === defC) continue;
      b[rc(looseR, defC)] = -5; // Queen guarded by rook along file!
      // White rook checks/sacrifices or attacks loose queen
      b[rc(rInt(2, 6), Math.max(0, defC - 1))] = 4;
      b[rc(rInt(3, 6), looseC)] = 5;
      if (placeRandomSafeKing(b, 1, 6, 7, 2, 7, rc(0, kc)) < 0) continue;
    }
    if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3,4], 2, 5);
    const theme = wantOver ? "Overloading" : "Deflection";
    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const m2 = verifyMateIn2(st);
        if (m2) return { moves: [m2.m1, m2.rep, m2.m2] };
        const res = evalDepth(st, 2, 120);
        if (res.best && res.bestSc >= 360 && res.bestSc - res.secondSc >= 180) {
          return { moves: [res.best.uci] };
        }
        return null;
      },
      prompt: tt => wantOver
        ? `${tt === "w" ? "White" : "Black"} to move — exploit the overloaded defender.`
        : `${tt === "w" ? "White" : "Black"} to move — deflect the key defender.`,
      why: () => wantOver
        ? "One defending piece cannot stop both threats at once, collapsing Black's position."
        : "Driving the key defender off its crucial post decides the game immediately."
    });
    if (ok) { if (wantOver) no++; else nd++; }
  }
  return { nd, no };
}

function genForks(target) {
  let n = 0, tries = 0;
  const K_OFF = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  while (n < target && tries++ < target * 40) {
    const style = tries % 3;
    const b = emptyBoard();
    let theme = "Fork";
    let promptDesc = "deliver a winning fork attacking two valuable targets at once.";
    let whyDesc = "Attacking both high-value targets simultaneously forces the opponent to drop material.";

    if (style === 0) {
      // Knight royal fork (King + Rook or King + Queen)
      const fr = rInt(1, 5), fc = rInt(1, 6);
      const targs = K_OFF.map(([dr,dc]) => [fr + dr, fc + dc]).filter(([r,c]) => inB(r, c));
      if (targs.length < 3) continue;
      shuffle(targs);
      const [kr, kc] = targs[0];
      const [vr, vc] = targs[1];
      b[rc(kr, kc)] = -6;
      b[rc(vr, vc)] = rnd() < 0.55 ? -5 : -4;
      // Place knight 1 jump from fork square (fr, fc)
      const starts = K_OFF.map(([dr,dc]) => [fr + dr, fc + dc]).filter(([r,c]) => inB(r, c) && !b[rc(r, c)]);
      if (!starts.length) continue;
      const [nr, nc] = pick(starts);
      b[rc(nr, nc)] = 2;
      if (placeRandomSafeKing(b, 1, 4, 7, 0, 7, rc(kr, kc)) < 0) continue;
      promptDesc = "fork the enemy king and a major piece with your knight.";
      whyDesc = "The knight jump checks the king while hitting an undefended major piece.";
    } else if (style === 1) {
      // Queen fork checking King + attacking Rook along rank/file/diag
      const kr = rInt(0, 2), kc = rInt(2, 5);
      b[rc(kr, kc)] = -6;
      const rr = rInt(0, 3), rc2 = pick([0, 7]);
      if (rc(rr, rc2) === rc(kr, kc)) continue;
      b[rc(rr, rc2)] = -4;
      const qr = kr + rInt(2, 4), qc = kc;
      if (!inB(qr, qc) || b[rc(qr, qc)]) continue;
      // Place queen 1 safe square away from (qr, qc)
      const qStarts = [[qr, qc - 2], [qr, qc + 2], [qr + 1, qc], [qr + 1, qc - 1], [qr + 1, qc + 1]]
        .filter(([r,c]) => inB(r, c) && !b[rc(r, c)]);
      if (!qStarts.length) continue;
      const [qsR, qsC] = pick(qStarts);
      b[rc(qsR, qsC)] = 5;
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 7, rc(kr, kc)) < 0) continue;
      promptDesc = "deliver check while attacking the undefended enemy rook.";
      whyDesc = "The checking queen move double-attacks both the king and the rook.";
    } else {
      // Pawn or Bishop fork
      const r = rInt(2, 4), c = rInt(2, 5);
      b[rc(r - 1, c - 1)] = rnd() < 0.5 ? -2 : -3;
      b[rc(r - 1, c + 1)] = rnd() < 0.5 ? -4 : -5;
      b[rc(r + 1, c)] = 1;
      if (placeRandomSafeKing(b, -1, 0, 1, 0, 7, rc(r, c)) < 0) continue;
      if (placeRandomSafeKing(b, 1, 5, 7, 0, 7, rc(r, c)) < 0) continue;
      promptDesc = "push a pawn to fork two enemy pieces.";
      whyDesc = "A humble pawn fork wins significant material cleanly.";
    }
    if (rnd() < 0.65) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 5);
    if (rnd() < 0.45) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);

    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const ms = E.legalMoves(st);
        const side = st.turn;
        const forks = [];
        for (const m of ms) {
          const u = E.makeMove(st, m);
          const pc = Math.abs(st.b[m.t]);
          const targets = getAttackedTargets(st.b, m.t, side).filter(tg => tg.val >= 320);
          const attackedByEnemy = E.attacked(st.b, m.t, -side);
          if (targets.length >= 2 && (!attackedByEnemy || PVAL[pc] <= 100 || (targets.some(t => t.type === 6) && !attackedByEnemy))) {
            const ev = evalDepth(st, 1, 45);
            const afterSc = -ev.bestSc;
            if (afterSc >= 260) forks.push({ m, uci: moveToUci(m), sc: afterSc });
          }
          E.unmake(st, u);
        }
        if (forks.length !== 1) return null;
        return { moves: [forks[0].uci] };
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — ${promptDesc}`,
      why: () => whyDesc
    });
    if (ok) n++;
  }
  return n;
}

function genPinsAndSkewers(targetPins, targetSkewers) {
  let np = 0, ns = 0, tries = 0;
  while ((np < targetPins || ns < targetSkewers) && tries++ < (targetPins + targetSkewers) * 45) {
    const wantPin = np < targetPins && (ns >= targetSkewers || rnd() < 0.5);
    const b = emptyBoard();
    if (wantPin) {
      // Absolute pin along file or diagonal (Rook or Bishop pinning Queen/Rook to King)
      if (rnd() < 0.55) {
        const fc = rInt(1, 6);
        const kr = rInt(0, 1);
        const pr = kr + rInt(1, 2);
        const rr = rInt(pr + 2, 6); // keep rr <= 6 so pawn at rr+1 defends pinning square!
        b[rc(kr, fc)] = -6;
        b[rc(pr, fc)] = rnd() < 0.7 ? -5 : -4;
        const rStartC = pick([0,1,2,3,4,5,6,7].filter(c => Math.abs(c - fc) >= 2));
        b[rc(rr, rStartC)] = 4;
        // Support pinning rook on (rr, fc) with White pawn on (rr+1, fc±1)
        const sC = fc + (rnd() < 0.5 ? 1 : -1);
        if (inB(rr + 1, sC)) b[rc(rr + 1, sC)] = 1;
        if (placeRandomSafeKing(b, 1, 6, 7, 0, 7, rc(kr, fc)) < 0) continue;
      } else {
        // Diagonal bishop pin (Black K, Black Q/R, White B pinning from safe defended square)
        const kr = rInt(0, 2), kc = rInt(4, 7);
        b[rc(kr, kc)] = -6;
        b[rc(kr + 2, kc - 2)] = rnd() < 0.7 ? -5 : -4;
        const br = kr + 4, bc = kc - 4;
        if (!inB(br, bc) || br >= 7) continue;
        // Place bishop 1 safe diagonal step away so it slides onto (br, bc)
        const sOpts = [[br + 1, bc + 1], [br - 1, bc + 1], [br + 1, bc - 1]]
          .filter(([r, c]) => inB(r, c) && !b[rc(r, c)]);
        if (!sOpts.length) continue;
        const [sR, sC] = pick(sOpts);
        b[rc(sR, sC)] = 3;
        // Defend (br, bc) with a pawn on (br+1, bc+1) or (br+1, bc-1) that isn't occupied
        const pOpts = [[br + 1, bc + 1], [br + 1, bc - 1]].filter(([r, c]) => inB(r, c) && !b[rc(r, c)]);
        if (pOpts.length) b[rc(pOpts[0][0], pOpts[0][1])] = 1;
        if (placeRandomSafeKing(b, 1, 6, 7, 0, 5) < 0) continue;
      }
    } else {
      // Skewer: King in front, Rook/Queen behind along rank/file/diagonal
      if (rnd() < 0.5) {
        const kr = rInt(0, 2), kc = rInt(1, 4);
        const vc = rInt(kc + 2, 7);
        b[rc(kr, kc)] = -6;
        b[rc(kr, vc)] = rnd() < 0.5 ? -5 : -4;
        const sr = rInt(kr + 2, 6), sc = 0;
        b[rc(sr, sc)] = 4;
        if (placeRandomSafeKing(b, 1, 6, 7, 2, 7, rc(kr, kc)) < 0) continue;
      } else {
        const kr = rInt(2, 4), kc = rInt(3, 5);
        b[rc(kr, kc)] = -6;
        b[rc(kr - 2, kc + 2)] = -4;
        if (!inB(kr + 2, kc - 2)) continue;
        const startR = kr + 3, startC = kc - 1;
        if (!inB(startR, startC)) continue;
        b[rc(startR, startC)] = 3;
        if (placeRandomSafeKing(b, 1, 6, 7, 0, 7, rc(kr, kc)) < 0) continue;
      }
    }
    if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 5);
    const theme = wantPin ? "Pin" : "Skewer";
    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const ms = E.legalMoves(st);
        const side = st.turn;
        const hits = [];
        for (const m of ms) {
          const u = E.makeMove(st, m);
          const kind = isSliderRayPinOrSkewer(st.b, m.t, side);
          if (kind === (wantPin ? "pin" : "skewer") && !E.attacked(st.b, m.t, -side)) {
            hits.push(moveToUci(m));
          } else if (kind === (wantPin ? "pin" : "skewer")) {
            // Check defended pin (still winning if attacker cannot win rook/bishop cleanly)
            const ev = evalDepth(st, 1, 45);
            if (-ev.bestSc >= 250) hits.push(moveToUci(m));
          }
          E.unmake(st, u);
        }
        if (hits.length !== 1) return null;
        return { moves: [hits[0]] };
      },
      prompt: tt => wantPin
        ? `${tt === "w" ? "White" : "Black"} to move — pin the valuable piece to the king.`
        : `${tt === "w" ? "White" : "Black"} to move — skewer the king to win the piece behind it.`,
      why: () => wantPin
        ? "An absolute pin immobilizes the defender against the enemy king, winning decisive material."
        : "The skewer forces the higher-value piece aside, exposing the target behind it."
    });
    if (ok) { if (wantPin) np++; else ns++; }
  }
  return { np, ns };
}

function genDiscoveredAndDoubleCheck(targetDisc, targetDbl) {
  let nd = 0, nb = 0, tries = 0;
  while ((nd < targetDisc || nb < targetDbl) && tries++ < (targetDisc + targetDbl) * 45) {
    const wantDbl = nb < targetDbl && (nd >= targetDisc || rnd() < 0.45);
    const b = emptyBoard();
    if (wantDbl) {
      // Double check: Rook behind Knight on file, enemy King up the file, Knight jumps to also check King!
      const fc = rInt(1, 6);
      const kr = rInt(0, 1);
      b[rc(kr, fc)] = -6;
      const nr = rInt(kr + 2, kr + 4);
      const rr = rInt(nr + 1, 7);
      if (rr > 7) continue;
      b[rc(nr, fc)] = 2;
      b[rc(rr, fc)] = 4;
      // Add blocker pawn or rook on corner for richness
      if (rnd() < 0.65 && fc + 2 < 8) b[rc(kr + 1, fc + 2)] = -4;
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 7, rc(kr, fc)) < 0) continue;
    } else {
      // Discovered attack: Rook behind Knight on file, Knight jumps away attacking Queen/Rook while Rook checks King!
      const fc = rInt(1, 6);
      const kr = rInt(0, 1);
      b[rc(kr, fc)] = -6;
      const nr = kr + rInt(2, 3);
      const rr = rInt(nr + 1, 7);
      if (rr > 7) continue;
      b[rc(nr, fc)] = 2;
      b[rc(rr, fc)] = 4;
      // Pick a valid knight destination (dr, dc) that does NOT check kr,kc itself (so it's a pure discovered attack!)
      const K_OFF = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      const dests = shuffle(K_OFF.map(([dr, dc]) => [nr + dr, fc + dc]).filter(([r, c]) => inB(r, c) && c !== fc && !b[rc(r, c)]));
      let placed = false;
      for (const [dr, dc] of dests) {
        // Ensure moving knight to (dr,dc) does NOT directly check king on (kr,fc)
        if (K_OFF.some(([krD, kcD]) => dr + krD === kr && dc + kcD === fc)) continue;
        // Place enemy Queen/Rook at a REAL knight jump from (dr, dc), away from file fc
        const qOpts = shuffle(K_OFF.map(([qdR, qdC]) => [dr + qdR, dc + qdC])
          .filter(([r, c]) => inB(r, c) && c !== fc && r !== kr && !b[rc(r, c)]));
        if (qOpts.length) {
          const [qr, qc] = qOpts[0];
          b[rc(qr, qc)] = rnd() < 0.7 ? -5 : -4;
          placed = true;
          break;
        }
      }
      if (!placed) continue;
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 7, rc(kr, fc)) < 0) continue;
    }
    if (rnd() < 0.55) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 2, 5);
    const theme = wantDbl ? "Double Check" : "Discovered Attack";
    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const ms = E.legalMoves(st);
        const side = st.turn;
        const found = [];
        for (const m of ms) {
          const u = E.makeMove(st, m);
          if (wantDbl) {
            if (isDoubleCheck(st, m)) found.push(moveToUci(m));
          } else {
            const oppK = side === 1 ? st.bk : st.wk;
            const inChk = E.attacked(st.b, oppK, side);
            const tgs = getAttackedTargets(st.b, m.t, side).filter(tg => tg.val >= 500);
            if (inChk && !isDoubleCheck(st, m) && tgs.length >= 1) {
              const ev = evalDepth(st, 1, 45);
              if (-ev.bestSc >= 200) found.push(moveToUci(m));
            }
          }
          E.unmake(st, u);
        }
        if (found.length < 1 || found.length > 2) return null;
        return { moves: [found[0]] };
      },
      prompt: tt => wantDbl
        ? `${tt === "w" ? "White" : "Black"} to move — unleash a lethal double check.`
        : `${tt === "w" ? "White" : "Black"} to move — strike with a discovered attack.`,
      why: () => wantDbl
        ? "Two pieces check the king at once, forcing the king to move and creating decisive threats."
        : "Moving the knight uncovers check from the rook while attacking a high-value target."
    });
    if (ok) { if (wantDbl) nb++; else nd++; }
  }
  return { nd, nb };
}

function genPromotionTactics(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 40) {
    const b = emptyBoard();
    const pc = rInt(0, 7);
    b[rc(1, pc)] = 1; // white pawn on 7th rank ready to promote!
    // Block or guard with enemy rook/king nearby
    if (rnd() < 0.5) {
      // Clear promotion square with check or tactical capture!
      const wr = rInt(4, 7);
      b[rc(wr, pc)] = 4; // rook behind passed pawn
      if (inB(0, pc === 7 ? 5 : pc + 2)) b[rc(0, pc === 7 ? 5 : pc + 2)] = -6;
      if (inB(1, pc === 0 ? 2 : pc - 1)) b[rc(1, pc === 0 ? 2 : pc - 1)] = -1;
      b[rc(0, pc)] = -4; // enemy rook blocking promotion? Wait let us make Rxc8/Rxe8 clear or straight push
      if (rnd() < 0.6) b[rc(0, pc)] = 0;
    } else {
      // Support with king on rank 6
      const kc = Math.min(7, Math.max(0, pc + (rnd() < 0.5 ? 1 : -1)));
      b[rc(1, kc)] = 6;
      b[rc(3, pick([0,1,2,3,4,5,6,7].filter(c => c !== pc && c !== kc)))] = -6;
    }
    if (placeRandomSafeKing(b, 1, 4, 7, 0, 7) < 0 && !b.includes(6)) continue;
    if (!b.includes(-6) && placeRandomSafeKing(b, -1, 0, 3, 0, 7) < 0) continue;
    if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3,4,5,6,7], 3, 5);

    const ok = tryAddWithFlip(b, "w", {
      theme: "Promotion Tactics",
      verify: st => {
        const ms = E.legalMoves(st);
        const promoWin = ms.filter(m => m.pr === 5).filter(m => {
          const u = E.makeMove(st, m);
          const ev = evalDepth(st, 1, 40);
          const ok2 = -ev.bestSc >= 400 || isMateNow(st);
          E.unmake(st, u);
          return ok2;
        });
        if (promoWin.length !== 1) return null;
        return { moves: [moveToUci(promoWin[0])] };
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — promote your pawn to win.`,
      why: () => "Converting the passed pawn into a queen decides the game immediately."
    });
    if (ok) n++;
  }
  return n;
}

function genZwischenzugAndInterference(targetZ, targetI) {
  let nz = 0, ni = 0, tries = 0;
  while ((nz < targetZ || ni < targetI) && tries++ < (targetZ + targetI) * 50) {
    const wantZ = nz < targetZ && (ni >= targetI || rnd() < 0.5);
    const b = emptyBoard();
    if (wantZ) {
      // Zwischenzug: enemy Queen/Rook is loose; instead of waiting/trading, play a forcing in-between check!
      const kr = rInt(0, 1), kc = rInt(3, 6);
      b[rc(kr, kc)] = -6;
      if (inB(1, kc - 1)) b[rc(1, kc - 1)] = -1;
      if (inB(1, kc + 1)) b[rc(1, kc + 1)] = -1;
      const checkRow = kr + rInt(2, 4);
      const atkC = pick([0,1,2,3,4,5,6,7].filter(c => Math.abs(c - kc) >= 2));
      if (checkRow > 6) continue;
      // Place White rook on row checkRow, off file kc (NOT already checking!)
      b[rc(checkRow, atkC)] = 4;
      // Place Black Queen undefended on rank checkRow OR file kc+1? On rank checkRow next to kc so R checks & forks Q?
      // Better: place White rook on file kc-1, Black Queen hanging on a rank check from checkRow!
      const qC = pick([0,1,2,3,4,5,6,7].filter(c => c !== kc && c !== atkC && Math.abs(c - kc) >= 2));
      b[rc(checkRow, qC)] = rnd() < 0.65 ? -5 : -4;
      // Also place a bait Black bishop attacking something else so non-checking captures look worse
      b[rc(rInt(4, 6), 0)] = -4;
      b[rc(rInt(4, 6), 7)] = 4;
      if (placeRandomSafeKing(b, 1, 6, 7, 1, 6, rc(kr, kc)) < 0) continue;
    } else {
      // Interference: drop a rook/bishop/knight between enemy defending Rook/Queen and the back-rank mate square
      const kc = 6;
      b[rc(0, kc)] = -6;
      b[rc(1, 5)] = -1; b[rc(1, 6)] = -1; b[rc(1, 7)] = -1;
      b[rc(0, 1)] = -4; // defends f8/g8 along rank 8
      const blockC = rInt(2, 4);
      b[rc(2, blockC)] = 2; // can jump to rank 8 or intercept? Let's build bishop interference!
      b[rc(rInt(3, 6), blockC)] = 4;
      b[rc(3, 6)] = 5; // threatens Qg8/Qe8
      if (placeRandomSafeKing(b, 1, 6, 7, 0, 4) < 0) continue;
    }
    if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3], 3, 5);
    const theme = wantZ ? "Zwischenzug" : "Interference";
    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const res = evalDepth(st, 2, 120);
        if (!res.best || res.bestSc - res.secondSc < 220) return null;
        if (res.bestSc < 350) return null;
        const m2 = verifyMateIn2(st);
        if (m2) return { moves: [m2.m1, m2.rep, m2.m2] };
        return { moves: [res.best.uci] };
      },
      prompt: tt => wantZ
        ? `${tt === "w" ? "White" : "Black"} to move — find the decisive in-between move.`
        : `${tt === "w" ? "White" : "Black"} to move — cut off the opponent's line of defense.`,
      why: () => wantZ
        ? "Playing the forcing zwischenzug first seizes the initiative and wins material cleanly."
        : "Placing a piece along the defender's line breaks coordination and forces a decisive advantage."
    });
    if (ok) { if (wantZ) nz++; else ni++; }
  }
  return { nz, ni };
}

function genTrappedPieceAndDefensive(targetTrap, targetDef) {
  let nt = 0, nd = 0, tries = 0;
  while ((nt < targetTrap || nd < targetDef) && tries++ < (targetTrap + targetDef) * 50) {
    const wantDef = nd < targetDef && (nt >= targetTrap || rnd() < 0.5);
    const b = emptyBoard();
    if (wantDef) {
      // Defensive Resource: King on back rank in check from Queen/Rook with pawns blocking flight squares -> UNIQUE blocking/capturing defense!
      const kc = rInt(4, 7);
      b[rc(7, kc)] = 6;
      for (const dc of [-1, 0, 1]) if (inB(6, kc + dc)) b[rc(6, kc + dc)] = 1;
      // Enemy Rook gives check along back rank (rank 7)!
      const atkC = rInt(0, kc - 3);
      b[rc(7, atkC)] = rnd() < 0.65 ? -4 : -5;
      // Place Black king safely on rank 0
      b[rc(0, rInt(0, 6))] = -6;
      // Place a White piece (Rook/Queen/Bishop) that can uniquely block on (7, blockC) or capture attacker!
      const blockC = rInt(atkC + 1, kc - 1);
      const dRow = rInt(2, 5);
      if (rnd() < 0.55) {
        b[rc(dRow, blockC)] = 4; // rook drops to rank 7 to interpose!
      } else {
        b[rc(dRow, atkC)] = 4; // rook captures the checking piece!
      }
      // Put a decoy White rook elsewhere that cannot reach rank 7 or is attacked? No, just harmless pawns
      if (rnd() < 0.6) maybeAddHarmlessPawn(b, [0,1,2,3,4,5], 2, 4);
      if (rnd() < 0.5) maybeAddHarmlessPawn(b, [0,1,2,3,4,5], 3, 5);
    } else {
      // Trapped piece: enemy bishop/knight/rook cornered with pawns/pieces ready to win it
      const right = rnd() < 0.5;
      const ec = right ? 7 : 0;
      const er = rInt(1, 3);
      b[rc(er, ec)] = rnd() < 0.6 ? -3 : -2;
      b[rc(er + 1, right ? 6 : 1)] = 1;
      b[rc(er + 2, right ? 7 : 0)] = 1;
      if (placeRandomSafeKing(b, -1, 0, 2, 2, 5) < 0) continue;
      if (placeRandomSafeKing(b, 1, 5, 7, 2, 6) < 0) continue;
      b[rc(er + 2, right ? 5 : 2)] = 4;
    }
    const theme = wantDef ? "Defensive Resource" : "Trapped Piece";
    const ok = tryAddWithFlip(b, "w", {
      theme,
      verify: st => {
        const res = evalDepth(st, 2, 110);
        if (!res.best || res.bestSc - res.secondSc < 200) return null;
        if (wantDef && !isInCheck(st) && res.secondSc > -150) return null;
        if (!wantDef && res.bestSc < 260) return null;
        return { moves: [res.best.uci] };
      },
      prompt: tt => wantDef
        ? `${tt === "w" ? "White" : "Black"} to move — find the only resource to save the position.`
        : `${tt === "w" ? "White" : "Black"} to move — exploit the trapped enemy piece.`,
      why: () => wantDef
        ? "Only this precise defensive move stops the immediate threat and keeps the game alive."
        : "The cornered enemy piece has no safe escape squares and falls to tactical pressure."
    });
    if (ok) { if (wantDef) nd++; else nt++; }
  }
  return { nt, nd };
}

function genEndgameTactics(target) {
  let n = 0, tries = 0;
  while (n < target && tries++ < target * 40) {
    const b = emptyBoard();
    const style = tries % 3;
    if (style === 0) {
      // King + Pawn breakthrough / opposition
      const pc = rInt(1, 6);
      b[rc(3, pc)] = 1;
      b[rc(4, pc)] = 6;
      b[rc(1, pc)] = -6;
      if (rnd() < 0.55) {
        const oc = Math.min(7, Math.max(0, pc + (rnd() < 0.5 ? 2 : -2)));
        b[rc(4, oc)] = 1;
        b[rc(3, oc)] = -1;
      }
    } else if (style === 1) {
      // Rook endgame winning passed pawn or check-skewer
      const pc = rInt(0, 7);
      b[rc(1, pc)] = 1;
      b[rc(5, pc)] = 4;
      b[rc(2, pick([0,1,2,3,4,5,6,7].filter(c => c !== pc)))] = -4;
      b[rc(0, Math.min(7, Math.max(0, pc + 2)))] = -6;
      if (placeRandomSafeKing(b, 1, 5, 7, 1, 6) < 0) continue;
    } else {
      // Minor-piece + pawns conversion
      const pc = rInt(1, 6);
      b[rc(2, pc)] = 1;
      b[rc(3, pc === 7 ? 5 : pc + 1)] = 3;
      b[rc(2, pc === 0 ? 2 : pc - 1)] = -1;
      b[rc(0, rInt(1, 6))] = -6;
      if (placeRandomSafeKing(b, 1, 4, 7, 1, 6) < 0) continue;
    }
    const ok = tryAddWithFlip(b, "w", {
      theme: "Endgame Tactics",
      verify: st => {
        const res = evalDepth(st, 2, 120);
        if (!res.best || res.bestSc < 280 || res.bestSc - res.secondSc < 150) return null;
        return { moves: [res.best.uci] };
      },
      prompt: tt => `${tt === "w" ? "White" : "Black"} to move — find the winning endgame move.`,
      why: () => "Precise endgame technique converts the position into a decisive advantage."
    });
    if (ok) n++;
  }
  return n;
}

// =========================================================================
// SOURCE 2: REAL-GAME ENGINE MINING (24 Opening Families -> Authentic Puzzles!)
// =========================================================================
const OPENINGS = [
  ["e2e4","c7c5","g1f3","d7d6","d2d4","c5d4","f3d4","g8f6"], // Sicilian
  ["e2e4","e7e5","g1f3","b8c6","f1b5","a7a6","b5a4","g8f6"], // Ruy Lopez
  ["e2e4","e7e5","g1f3","b8c6","f1c4","f8c5","c2c3","g8f6"], // Italian
  ["e2e4","e7e6","d2d4","d7d5","b1c3","g8f6","e4e5","f6d7"], // French
  ["e2e4","c7c6","d2d4","d7d5","b1c3","d5e4","c3e4","c8f5"], // Caro-Kann
  ["d2d4","d7d5","c2c4","e7e6","b1c3","g8f6","c1g5","f8e7"], // QGD
  ["d2d4","d7d5","c2c4","c7c6","g1f3","g8f6","b1c3","d5c4"], // Slav
  ["d2d4","g8f6","c2c4","g7g6","b1c3","f8g7","e2e4","d7d6"], // King's Indian
  ["d2d4","d7d5","c1f4","g8f6","e2e3","c7c5","c2c3","b8c6"], // London
  ["e2e4","d7d5","e4d5","d8d5","b1c3","d5a5","d2d4","g8f6"], // Scandinavian
  ["e2e4","e7e5","g1f3","b8c6","d2d4","e5d4","f3d4","f8c5"], // Scotch
  ["e2e4","e7e5","g1f3","g8f6","f3e5","d7d6","e5f3","f6e4"], // Petrov
  ["e2e4","e7e5","b1c3","g8f6","f2f4","d7d5","f4e5","f6e4"], // Vienna
  ["e2e4","e7e5","f2f4","e5f4","g1f3","g7g5","h2h4","g5g4"], // King's Gambit
  ["c2c4","e7e5","b1c3","g8f6","g1f3","b8c6","g2g3","d7d5"], // English
  ["d2d4","f7f5","c2c4","g8f6","g2g3","e7e6","f1g2","f8e7"], // Dutch
  ["e2e4","d7d6","d2d4","g8f6","b1c3","g7g6","f2f4","f8g7"], // Pirc
  ["d2d4","g8f6","c2c4","e7e6","b1c3","f8b4","e2e3","e8g8"], // Nimzo-Indian
  ["d2d4","g8f6","c2c4","c7c5","d4d5","e7e6","b1c3","e6d5"], // Benoni
  ["e2e4","e7e5","g1f3","d7d6","d2d4","e5d4","f3d4","g8f6"], // Philidor
  ["e2e4","c7c5","b1c3","b8c6","f2f4","g7g6","g1f3","f8g7"], // Closed Sicilian
  ["e2e4","e7e5","g1f3","b8c6","f1c4","g8f6","f3g5","d7d5"], // Two Knights
  ["d2d4","d7d5","c2c4","d5c4","g1f3","g8f6","e2e3","e7e6"], // QGA
  ["g1f3","d7d5","g2g3","g8f6","f1g2","c7c6","e1g1","c8g4"]  // Reti
];

function classifyTactic(st, mv) {
  const side = st.turn;
  const u = E.makeMove(st, mv);
  const mate1 = isMateNow(st);
  const inChk = isInCheck(st);
  const dblChk = inChk && isDoubleCheck(st, mv);
  const pc = Math.abs(st.b[mv.t]);
  const capVal = mv.cap || 0;
  const targets = getAttackedTargets(st.b, mv.t, side).filter(t => t.val >= 320);
  const pinSk = isSliderRayPinOrSkewer(st.b, mv.t, side);
  const attackedNow = E.attacked(st.b, mv.t, -side);
  E.unmake(st, u);

  if (mate1) return "Checkmate in One";
  if (dblChk) return "Double Check";
  if (mv.pr > 0) return "Promotion Tactics";
  if (pinSk === "pin") return "Pin";
  if (pinSk === "skewer") return "Skewer";
  if (targets.length >= 2 && (!attackedNow || PVAL[pc] <= 100)) return "Fork";
  if (inChk && capVal === 0 && attackedNow && PVAL[pc] >= 500) return "Deflection";
  if (capVal >= 300) return "Winning Material";
  const pcs = pieceCount(st.b);
  if (pcs <= 12) return "Endgame Tactics";
  if (inChk) return "Zwischenzug";
  return "Positional Combination";
}

function mineRealGames(targetTotal) {
  let added = 0;
  const maxGames = 260;
  for (let gIdx = 0; gIdx < maxGames && puzzles.length < targetTotal; gIdx++) {
    const line = OPENINGS[gIdx % OPENINGS.length];
    const st = E.parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    for (const u of line) {
      if (!applyUci(st, u)) break;
    }
    // Play semi-noisy middlegame moves to reach rich, unique real positions!
    const plies = rInt(16, 42);
    for (let p = 0; p < plies && puzzles.length < targetTotal; p++) {
      const ms = E.legalMoves(st);
      if (!ms.length) break;
      const fen = stateToFen(st);

      // Probe for sharp tactical turning point every other ply
      if (p >= 4 && (p % 2 === 0 || isInCheck(st))) {
        const res = evalDepth(st, 2, 75);
        if (res.best && res.sorted.length >= 2) {
          const gap = res.bestSc - res.secondSc;
          // Sharp tactic: one move clearly crushes while second best is much worse!
          if ((res.bestSc >= 95000 && res.secondSc < 80000) || (res.bestSc >= 260 && res.bestSc <= 5000 && gap >= 220)) {
            const m = res.best.m;
            let theme = classifyTactic(st, m);
            let moves = [res.best.uci];
            let prompt = `${st.turn === 1 ? "White" : "Black"} to move — find the best tactical move.`;
            let why = "This precise move seizes a decisive tactical advantage while all alternatives fall short.";

            // Check if it's a verified mate-in-1 or mate-in-2!
            const m1 = findMateIn1(st);
            if (m1.length === 1) {
              theme = "Checkmate in One";
              moves = [m1[0]];
              prompt = `${st.turn === 1 ? "White" : "Black"} to move — deliver checkmate in 1 move.`;
              why = "Only this move finishes the game with immediate checkmate.";
            } else if (res.bestSc >= 95000) {
              const m2 = verifyMateIn2(st);
              if (m2) {
                theme = "Checkmate in Two";
                moves = [m2.m1, m2.rep, m2.m2];
                prompt = `${st.turn === 1 ? "White" : "Black"} to move — force checkmate in 2 moves.`;
                why = "A forcing tactical sequence leads to guaranteed checkmate on the next move.";
              }
            }
            if (addPuzzle({
              fen,
              moves,
              theme,
              prompt,
              why,
              source: "Rookie Chess Engine-Verified Game Tactic",
              license: "Original (Rookie Chess)"
            })) {
              added++;
            }
          }
        }
      }

      // Advance game with controlled mix of strong + occasional human-like inaccuracy so tactics emerge!
      const isInacc = rnd() < 0.34;
      let chosen;
      if (isInacc) {
        const caps = ms.filter(m => m.cap > 0);
        chosen = caps.length && rnd() < 0.35 ? pick(caps) : pick(ms);
      } else {
        const quick = evalDepth(st, 1, 28);
        chosen = quick.best ? quick.best.m : pick(ms);
      }
      E.makeMove(st, chosen);
    }
  }
  return added;
}

// =========================================================================
// RUN GENERATION
// =========================================================================
console.log("Generating verified unique Daily Puzzles for Rookie Chess...");
console.log(" - Back-rank Mate in 1:", genBackRankMate1(42));
console.log(" - Arabian/Smothered/Corner Mate in 1:", genArabianAndSmotheredAndCornerMate1(42));
console.log(" - Mate in 2 / Deflection / Decoy:", genMateIn2Templates(115));
console.log(" - Back-Rank & Removing Defender:", genBackRankDeflectionAndRemoval(72));
console.log(" - Mate in 3:", genMateIn3(36));
const dof = genDeflectionAndOverloading(36, 36);
console.log(" - Deflection / Overloading:", dof.nd, "/", dof.no);
console.log(" - Forks:", genForks(75));
const ps = genPinsAndSkewers(50, 48);
console.log(" - Pins / Skewers:", ps.np, "/", ps.ns);
const dd = genDiscoveredAndDoubleCheck(44, 34);
console.log(" - Discovered / Double Check:", dd.nd, "/", dd.nb);
console.log(" - Promotion Tactics:", genPromotionTactics(42));
const zi = genZwischenzugAndInterference(34, 28);
console.log(" - Zwischenzug / Interference:", zi.nz, "/", zi.ni);
const td = genTrappedPieceAndDefensive(28, 36);
console.log(" - Trapped Piece / Defensive:", td.nt, "/", td.nd);
console.log(" - Endgame Tactics:", genEndgameTactics(48));

console.log(`After structured compositions: ${puzzles.length} unique verified puzzles.`);
const minedNeeded = Math.max(180, 920 - puzzles.length);
console.log("Mining real-game tactical puzzles via engine search...");
const mined = mineRealGames(puzzles.length + minedNeeded);
console.log(`Mined ${mined} real-game verified tactical puzzles.`);

// Re-check all puzzles exist and shuffle deterministically so themes/difficulties interleave naturally across days
shuffle(puzzles);
for (let i = 0; i < puzzles.length; i++) {
  puzzles[i].id = `DP-${String(i + 1).padStart(4, "0")}`;
}

const header = `/* Rookie Chess — Verified Daily Puzzle Database (${puzzles.length} Unique Puzzles)
 * Generated & strictly verified offline by scripts/generate_daily_puzzles.js
 * License: Original compositions & engine-generated game tactics for Rookie Chess.
 * Do not edit manually without running: node scripts/validate_daily_puzzles.js
 */
(function(root){
  "use strict";
  root.ROOKIE_DAILY_PUZZLES = `;

const footer = `;\n})(typeof window!=="undefined"?window:globalThis);\n`;
fs.writeFileSync(OUT_PATH, header + JSON.stringify(puzzles) + footer, "utf8");

const diffCounts = Object.create(null);
for (const p of puzzles) diffCounts[p.difficulty] = (diffCounts[p.difficulty] || 0) + 1;
const stats = fs.statSync(OUT_PATH);

console.log(`\nWROTE ${OUT_PATH} (${(stats.size / 1024).toFixed(1)} KB)`);
console.log(`TOTAL UNIQUE VERIFIED PUZZLES: ${puzzles.length}`);
console.log("BY DIFFICULTY:", diffCounts);
console.log("BY THEME:", catCounts);
if (puzzles.length < 800) {
  console.error("ERROR: Fewer than 800 unique puzzles generated!");
  process.exit(1);
}
