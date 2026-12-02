// Logique pure (sans DOM) : testable avec Node.
export const LETTERS = ["A", "B", "C", "D"];
export const PREFIX = "QRQC:";
export const TOLERANCE_DEG = 30;

export function newId() {
  return (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : "id" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Texte collé (un prénom par ligne) → liste de prénoms nettoyés. */
export function parseNames(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+\s*[.)\-:]\s+/, "").trim()) // enlève une numérotation éventuelle « 1. »
    .filter(Boolean);
}

/** Ajoute des élèves à une classe. Les numéros ne sont jamais réutilisés. */
export function addStudents(cls, names) {
  for (const name of names) {
    cls.students.push({ num: cls.nextNum, name });
    cls.nextNum++;
  }
  return cls;
}

/** Angle (° horaire) → { k: 0..3, diff: écart (°) au multiple de 90 le plus proche, angle: 0..360 } */
export function classifyAngle(angle) {
  const a = ((angle % 360) + 360) % 360;
  const k = Math.round(a / 90);
  return { k: k % 4, diff: Math.abs(a - k * 90), angle: a };
}

/**
 * Résultats bruts zxing-wasm → lecture exploitable.
 * rosterNums : Set des numéros d'élèves de la classe.
 * Retourne { reads: Map num→{answer,state,angle,pos}, unknown:[], mirrored:[], dups:Set }
 * state : "ok" | "incertain" | "doublon"
 */
export function interpretDetections(raw, rosterNums) {
  const reads = new Map();
  const unknown = [];
  const mirrored = [];
  const dups = new Set();
  for (const r of raw) {
    const m = new RegExp("^" + PREFIX + "(\\d+)$").exec(r.text || "");
    const cls = classifyAngle(r.orientation);
    const base = { text: r.text, angle: cls.angle, diff: cls.diff, pos: r.position };
    if (!m) { unknown.push({ ...base, why: "QR code étranger" }); continue; }
    const num = +m[1];
    if (!rosterNums.has(num)) { unknown.push({ ...base, num, why: "n° inconnu dans cette classe" }); continue; }
    if (r.isMirrored) { mirrored.push({ ...base, num }); continue; } // reflet : ignoré, jamais compté
    if (reads.has(num)) { dups.add(num); reads.get(num).state = "doublon"; reads.get(num).answer = null; continue; }
    const incertain = cls.diff > TOLERANCE_DEG;
    reads.set(num, { ...base, num, state: incertain ? "incertain" : "ok", answer: incertain ? null : LETTERS[cls.k] });
  }
  return { reads, unknown, mirrored, dups };
}

/**
 * Réponse retenue pour un élève.
 * manual : "absent" | "none" | "A".."D" | undefined
 * Retourne { answer, status, issue }  status ∈ detected|manual|absent|not_detected
 */
export function resolveStudent(num, reads, manual) {
  const mv = manual ? manual[num] : undefined;
  if (mv === "absent") return { answer: null, status: "absent" };
  if (LETTERS.includes(mv)) return { answer: mv, status: "manual" };
  if (mv === "none") return { answer: null, status: "not_detected" };
  const r = reads && reads.get(num);
  if (r && r.state === "ok") return { answer: r.answer, status: "detected" };
  if (r && r.state === "doublon") return { answer: null, status: "not_detected", issue: "doublon" };
  if (r && r.state === "incertain") return { answer: null, status: "not_detected", issue: "incertain" };
  return { answer: null, status: "not_detected" };
}

/** Élèves dont un doublon n'est pas résolu : bloquent la validation. */
export function unresolvedDuplicates(students, reads, manual) {
  return students.filter((s) => {
    const r = reads.get(s.num);
    return r && r.state === "doublon" && !(manual && manual[s.num]);
  });
}

/** Scores. quiz.answers = corrigé ; quiz.responses[q][num] = {answer,status}. */
export function computeScores(quiz, students) {
  const validated = quiz.validated || {};
  const rows = students.map((s) => {
    let score = 0;
    const perQ = quiz.answers.map((key, q) => {
      if (!validated[q]) return { answer: null, status: "pending", correct: null };
      const resp = (quiz.responses[q] || {})[s.num] || { answer: null, status: "not_detected" };
      const correct = resp.answer != null && resp.answer === key;
      if (correct) score++;
      return { answer: resp.answer, status: resp.status, correct };
    });
    return { num: s.num, name: s.name, score, perQ };
  });
  return rankRows(rows);
}

/** Classement « à la compétition » : ex æquo = même rang, rang suivant sauté (1, 2, 2, 4). */
export function rankRows(rows) {
  const sorted = [...rows].sort((a, b) => b.score - a.score || a.num - b.num);
  sorted.forEach((r) => { r.rank = 1 + sorted.filter((o) => o.score > r.score).length; });
  return sorted;
}

function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** CSV UTF-8 (séparateur « ; », compatible Excel en français). « * » = réponse saisie à la main. */
export function resultsCSV(quiz, className, scoredRows, dateStr) {
  const n = quiz.answers.length;
  const head = ["Rang", "N°", "Prénom", "Score", "Sur", ...quiz.answers.map((_, i) => "Q" + (i + 1))];
  const lines = [
    ["Quiz", quiz.title].map(csvCell).join(";"),
    ["Classe", className].map(csvCell).join(";"),
    ["Date", dateStr].map(csvCell).join(";"),
    "",
    head.map(csvCell).join(";"),
    ["", "", "Corrigé", "", "", ...quiz.answers].map(csvCell).join(";"),
  ];
  for (const r of scoredRows) {
    const cells = r.perQ.map((p) => {
      if (p.status === "pending") return "";
      if (p.status === "absent") return "abs";
      if (p.answer == null) return "?";
      return p.answer + (p.status === "manual" ? "*" : "");
    });
    lines.push([r.rank, r.num, r.name, r.score, n, ...cells].map(csvCell).join(";"));
  }
  lines.push("", "* = réponse saisie ou corrigée à la main ; ? = non détecté ; abs = absent");
  return "﻿" + lines.join("\r\n");
}

/**
 * Stabilisation des lectures en direct : une réponse n'est retenue que si elle
 * revient `need` fois parmi les `windowSize` dernières analyses.
 */
export class Stabilizer {
  constructor(windowSize = 5, need = 3) {
    this.windowSize = windowSize; this.need = need; this.hist = new Map(); this.sig = ""; this.sigSince = 0;
  }
  reset() { this.hist.clear(); this.sig = ""; this.sigSince = 0; }
  /** scan : Map num → réponse ("A".."D") ou null (vu mais incertain/doublon). Retourne Map num→réponse stable. */
  update(scan, now = Date.now()) {
    for (const num of scan.keys()) if (!this.hist.has(num)) this.hist.set(num, []);
    for (const [num, h] of this.hist) {
      h.push(scan.has(num) ? scan.get(num) : null);
      if (h.length > this.windowSize) h.shift();
    }
    const stable = new Map();
    for (const [num, h] of this.hist) {
      const counts = {};
      for (const a of h) if (a) counts[a] = (counts[a] || 0) + 1;
      const best = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
      if (best && best[1] >= this.need) stable.set(num, best[0]);
    }
    const sig = [...stable].sort((a, b) => a[0] - b[0]).map(([n, a]) => n + a).join(",");
    if (sig !== this.sig) { this.sig = sig; this.sigSince = now; }
    return stable;
  }
  /** durée (ms) pendant laquelle l'ensemble des réponses stables n'a pas changé */
  stableForMs(now = Date.now()) { return this.sig ? now - this.sigSince : 0; }
}
