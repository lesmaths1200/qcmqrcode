// Import / export des questions (JSON complet avec images, ou texte simple facile à écrire / faire générer).
import { isSafeImg } from "./rich.js";
const L = ["A", "B", "C", "D"], MAXQ = 60, MAXLEN = 4000;
const cut = (s) => String(s ?? "").slice(0, MAXLEN);

export function exportJSON(quiz) {
  return JSON.stringify({ format: "qcmqr-questions", version: 1, title: quiz.title || "", questions: quiz.answers.map((a, i) => ({ answer: a, ...((quiz.content || [])[i] || { text: "", img: "", opts: ["", "", "", ""] }) })) }, null, 1);
}

export function exportText(quiz) {
  return quiz.answers.map((a, i) => {
    const c = (quiz.content || [])[i] || { text: "", opts: [] };
    return `Q${i + 1}: ${c.text || ""}\n` + L.map((l, k) => `${l}) ${(c.opts || [])[k] || ""}`).join("\n") + `\nR: ${a}\n`;
  }).join("\n");
}

const QRE = /^\s*(?:Q(?:uestion)?\s*\d*\s*[:.)])\s*(.*)$/i, ORE = /^\s*[-*]?\s*\(?([A-D])\s*[).:]\s*(.*)$/i, RRE = /^\s*(?:R|Rép(?:onse)?|Rep|Answer|Corrigé)\s*[:=]\s*\(?([A-D])\)?\s*$/i;

export function parseText(txt) {
  const out = []; let cur = null, last = null;
  for (const raw of String(txt).replace(/\r/g, "").split("\n")) {
    let m;
    if ((m = raw.match(QRE))) { cur = { text: m[1], img: "", opts: ["", "", "", ""], answer: "A" }; out.push(cur); last = "t"; continue; }
    if (!cur) { if (!raw.trim()) continue; cur = { text: "", img: "", opts: ["", "", "", ""], answer: "A" }; out.push(cur); last = "t"; }
    if ((m = raw.match(RRE))) { cur.answer = m[1].toUpperCase(); last = null; continue; }
    if ((m = raw.match(ORE))) { last = L.indexOf(m[1].toUpperCase()); cur.opts[last] = m[2]; continue; }
    if (!raw.trim()) { continue; }
    if (last === "t") cur.text += (cur.text ? "\n" : "") + raw;
    else if (typeof last === "number") cur.opts[last] += " " + raw.trim();
  }
  return out.slice(0, MAXQ).map((q) => ({ ...q, text: cut(q.text.trim()), opts: q.opts.map((o) => cut(o.trim())) }));
}

// Lecture d'un fichier : JSON (format ci-dessus) sinon texte simple. Renvoie [{answer,text,img,opts}].
export function parseAny(raw) {
  const s = String(raw).replace(/^﻿/, "").trim();
  if (s.startsWith("{") || s.startsWith("[")) {
    let j; try { j = JSON.parse(s); } catch (e) { throw new Error("JSON invalide"); }
    const arr = Array.isArray(j) ? j : j && j.format === "qcmqr-questions" ? j.questions : null;
    if (!Array.isArray(arr)) throw new Error("Ce fichier n'est pas un export de questions");
    return arr.slice(0, MAXQ).map((q) => ({
      answer: L.includes(String(q && q.answer).toUpperCase()) ? String(q.answer).toUpperCase() : "A",
      text: cut(q && q.text), img: isSafeImg(q && q.img) ? q.img : "",
      opts: [0, 1, 2, 3].map((k) => cut(q && q.opts && q.opts[k])),
    }));
  }
  const r = parseText(s);
  if (!r.some((q) => q.opts.some(Boolean))) throw new Error("Aucune question reconnue (format : Q: énoncé, A) B) C) D), R: lettre)");
  return r;
}
