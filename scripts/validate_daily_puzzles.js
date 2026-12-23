#!/usr/bin/env node
"use strict";

/**
 * Rookie Chess — Strict Automated Daily Puzzle Database Validator
 * Verifies every single puzzle in www/daily_puzzles_db.js:
 *  - Unique IDs
 *  - Valid FEN (kings, pawn ranks, legal turn/check state)
 *  - Unique normalized positions (zero duplicates)
 *  - Unique position+solution signatures
 *  - 100% legal complete move sequences
 *  - Mate objectives genuinely deliver checkmate
 *  - Difficulty & tactical theme coverage
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const HTML_PATH = path.join(ROOT, "www", "index.html");
const DB_PATH = path.join(ROOT, "www", "daily_puzzles_db.js");

const html = fs.readFileSync(HTML_PATH, "utf8");
const ws = html.indexOf("const AI_WORKER_SRC=`");
const we = html.indexOf("`;\n\nlet aiWorker", ws);
if (ws < 0 || we < 0) throw new Error("Cannot locate AI_WORKER_SRC");
const wc = html.slice(ws + "const AI_WORKER_SRC=`".length, we);
const E = {
  Math, Number, Object, Array, Set, Map, Date, console,
  performance: { now: () => Date.now() },
  self: { onmessage: null, postMessage: () => {} }
};
vm.createContext(E);
vm.runInContext(wc, E);

const dbSb = { globalThis: null };
dbSb.globalThis = dbSb;
vm.createContext(dbSb);
vm.runInContext(fs.readFileSync(DB_PATH, "utf8"), dbSb);
const DB = dbSb.ROOKIE_DAILY_PUZZLES;
if (!Array.isArray(DB)) {
  console.error("FAIL: ROOKIE_DAILY_PUZZLES is not an array");
  process.exit(1);
}

const PR_CHR = ["", "", "n", "b", "r", "q", ""];
const seenIds = new Set();
const seenFen = new Set();
const seenSig = new Set();
const themes = Object.create(null);
const diffs = Object.create(null);
const turns = { w: 0, b: 0 };
const errors = [];

for (let i = 0; i < DB.length; i++) {
  const p = DB[i];
  const tag = `[${i}] ${p && p.id}`;
  if (!p || !p.id || !p.fen || !Array.isArray(p.moves) || !p.moves.length) {
    errors.push(`${tag}: missing required fields`);
    continue;
  }
  if (seenIds.has(p.id)) errors.push(`${tag}: duplicate ID`);
  seenIds.add(p.id);

  const k4 = String(p.fen).trim().split(/\s+/).slice(0, 4).join(" ");
  if (seenFen.has(k4)) errors.push(`${tag}: duplicate normalized position ${k4}`);
  seenFen.add(k4);

  const sig = `${k4}|${p.moves.join(",")}`;
  if (seenSig.has(sig)) errors.push(`${tag}: duplicate solution signature`);
  seenSig.add(sig);

  let st;
  try { st = E.parseFen(p.fen); } catch {
    errors.push(`${tag}: invalid FEN ${p.fen}`);
    continue;
  }
  let wk = 0, bk = 0, badPawn = false;
  for (let sq = 0; sq < 64; sq++) {
    const v = st.b[sq];
    if (v === 6) wk++;
    if (v === -6) bk++;
    if (Math.abs(v) === 1 && (sq < 8 || sq >= 56)) badPawn = true;
  }
  if (wk !== 1 || bk !== 1 || badPawn) {
    errors.push(`${tag}: illegal king/pawn setup`);
    continue;
  }
  const actualTurn = st.turn === 1 ? "w" : "b";
  if (p.turn !== actualTurn) {
    errors.push(`${tag}: turn mismatch (${p.turn} vs ${actualTurn})`);
    continue;
  }
  const oppK = st.turn === 1 ? st.bk : st.wk;
  if (E.attacked(st.b, oppK, st.turn)) {
    errors.push(`${tag}: side not to move already in check`);
    continue;
  }
  if (p.moves.length % 2 === 0) {
    errors.push(`${tag}: move sequence must have odd length (end on player move)`);
    continue;
  }

  let okSeq = true;
  for (let m = 0; m < p.moves.length; m++) {
    const uci = p.moves[m];
    const legal = E.legalMoves(st);
    const mv = legal.find(x => (E.sqToStr(x.f) + E.sqToStr(x.t) + PR_CHR[x.pr]) === uci);
    if (!mv) {
      errors.push(`${tag}: illegal move #${m + 1} (${uci}) in ${p.fen}`);
      okSeq = false;
      break;
    }
    E.makeMove(st, mv);
  }
  if (!okSeq) continue;

  const isMate = E.attacked(st.b, st.turn === 1 ? st.wk : st.bk, -st.turn) && E.legalMoves(st).length === 0;
  if (p.theme.startsWith("Checkmate") && !isMate) {
    errors.push(`${tag}: theme=${p.theme} but final position is NOT checkmate`);
  }
  if (p.mate > 0 && !isMate) {
    errors.push(`${tag}: mate=${p.mate} but final position is NOT checkmate`);
  }
  themes[p.theme] = (themes[p.theme] || 0) + 1;
  diffs[p.difficulty] = (diffs[p.difficulty] || 0) + 1;
  turns[p.turn]++;
}

console.log(`VALIDATED ${DB.length} puzzles from ${DB_PATH}`);
console.log(`UNIQUE IDs: ${seenIds.size}`);
console.log(`UNIQUE NORMALIZED POSITIONS: ${seenFen.size}`);
console.log(`SIDE TO MOVE: white=${turns.w} black=${turns.b}`);
console.log(`DIFFICULTIES:`, diffs);
console.log(`THEMES (${Object.keys(themes).length}):`, themes);

if (DB.length < 800) errors.push(`Database has ${DB.length} puzzles (< 800 required)`);
if (errors.length) {
  console.error(`\nVALIDATION FAILED (${errors.length} errors):`);
  errors.slice(0, 30).forEach(e => console.error("  -", e));
  process.exit(1);
}
console.log("\nDAILY_PUZZLE_DB_VALIDATION_PASSED");
