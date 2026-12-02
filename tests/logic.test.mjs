import test from "node:test";
import assert from "node:assert/strict";
import { parseNames, addStudents, classifyAngle, interpretDetections, resolveStudent, unresolvedDuplicates,
  computeScores, rankRows, resultsCSV, Stabilizer } from "../js/logic.js";

const det = (num, orientation, extra = {}) => ({ text: "QRQC:" + num, orientation, position: {}, isMirrored: false, ...extra });

test("parseNames : lignes vides et numérotation retirées", () => {
  assert.deepEqual(parseNames("1. Léa\n\n  Noah \r\n2) Emma\n"), ["Léa", "Noah", "Emma"]);
});

test("numéros stables, jamais réutilisés", () => {
  const c = addStudents({ students: [], nextNum: 1 }, ["A", "B", "C"]);
  c.students = c.students.filter((s) => s.num !== 3);
  addStudents(c, ["D"]);
  assert.deepEqual(c.students.map((s) => s.num), [1, 2, 4]);
});

test("angles : 0/90/180/270 → A/B/C/D, négatifs, incertain", () => {
  assert.deepEqual([0, 90, 180, 270, -90, 359, 91, 181].map((a) => classifyAngle(a).k), [0, 1, 2, 3, 3, 0, 1, 2]);
  assert.ok(classifyAngle(45).diff > 30);
  assert.ok(classifyAngle(20).diff <= 30);
});

test("interprétation : réponses, inconnus, miroir, doublon, incertain", () => {
  const roster = new Set([1, 2, 3, 4]);
  const r = interpretDetections([
    det(1, 0), det(2, 90), det(3, -90, { isMirrored: false }), det(4, 45),
    det(9, 0), { text: "http://x", orientation: 0, position: {} },
    det(2, 180), det(1, 0, { isMirrored: true }),
  ], roster);
  assert.equal(r.reads.get(1).answer, "A");
  assert.equal(r.reads.get(2).state, "doublon");
  assert.equal(r.reads.get(2).answer, null);
  assert.equal(r.reads.get(3).answer, "D");
  assert.equal(r.reads.get(4).state, "incertain");
  assert.equal(r.reads.get(4).answer, null);
  assert.equal(r.unknown.length, 2);
  assert.equal(r.mirrored.length, 1);
  assert.deepEqual([...r.dups], [2]);
});

test("résolution : manuel > lu ; absent ; non détecté ; jamais deviné", () => {
  const { reads } = interpretDetections([det(1, 0), det(2, 45)], new Set([1, 2, 3]));
  assert.deepEqual(resolveStudent(1, reads, {}), { answer: "A", status: "detected" });
  assert.deepEqual(resolveStudent(1, reads, { 1: "C" }), { answer: "C", status: "manual" });
  assert.equal(resolveStudent(2, reads, {}).answer, null);
  assert.equal(resolveStudent(2, reads, {}).issue, "incertain");
  assert.equal(resolveStudent(3, reads, {}).status, "not_detected");
  assert.equal(resolveStudent(3, reads, { 3: "absent" }).status, "absent");
});

test("doublon non résolu bloque la validation", () => {
  const { reads } = interpretDetections([det(1, 0), det(1, 90)], new Set([1, 2]));
  const studs = [{ num: 1 }, { num: 2 }];
  assert.equal(unresolvedDuplicates(studs, reads, {}).length, 1);
  assert.equal(unresolvedDuplicates(studs, reads, { 1: "B" }).length, 0);
});

const quiz = () => ({
  answers: ["A", "B", "C"], validated: { 0: true, 1: true, 2: true },
  responses: {
    0: { 1: { answer: "A", status: "detected" }, 2: { answer: "B", status: "detected" }, 3: { answer: null, status: "absent" } },
    1: { 1: { answer: "B", status: "manual" }, 2: { answer: "B", status: "detected" }, 3: { answer: null, status: "not_detected" } },
    2: { 1: { answer: "C", status: "detected" }, 2: { answer: "D", status: "detected" }, 3: { answer: "C", status: "detected" } },
  },
});
const studs = [{ num: 1, name: "Léa" }, { num: 2, name: "Noah" }, { num: 3, name: "Emma" }];

test("scores : bonne réponse = 1 point, absent/non détecté/faux = 0", () => {
  const rows = computeScores(quiz(), studs);
  const by = Object.fromEntries(rows.map((r) => [r.num, r.score]));
  assert.deepEqual(by, { 1: 3, 2: 1, 3: 1 });
});

test("classement : ex æquo partagent le rang (1,2,2)", () => {
  const rows = computeScores(quiz(), studs);
  assert.deepEqual(rows.map((r) => r.rank), [1, 2, 2]);
  assert.deepEqual(rankRows([{ num: 1, score: 5 }, { num: 2, score: 5 }, { num: 3, score: 5 }]).map((r) => r.rank), [1, 1, 1]);
  assert.deepEqual(rankRows([{ num: 1, score: 5 }, { num: 2, score: 5 }, { num: 3, score: 4 }]).map((r) => r.rank), [1, 1, 3]);
});

test("question non validée : ne compte pas", () => {
  const q = quiz(); q.validated = { 0: true };
  assert.equal(computeScores(q, studs).find((r) => r.num === 1).score, 1);
});

test("modifier une réponse recalcule le score", () => {
  const q = quiz(); q.responses[2][2] = { answer: "C", status: "manual" };
  assert.equal(computeScores(q, studs).find((r) => r.num === 2).score, 2);
});

test("CSV : séparateur ;, BOM, marquage manuel", () => {
  const rows = computeScores(quiz(), studs);
  const csv = resultsCSV({ title: "Test; \"x\"", answers: quiz().answers }, "6A", rows, "2026-12-02");
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes('"Test; ""x"""'));
  assert.ok(csv.includes("1;1;Léa;3;3;A;B*;C"));
  assert.ok(csv.includes("abs"));
});

test("stabilisation : 3 lectures identiques sur 5, une lecture isolée ne passe pas", () => {
  const s = new Stabilizer(5, 3);
  let st;
  st = s.update(new Map([[1, "A"], [2, "B"]]));
  assert.equal(st.size, 0);
  st = s.update(new Map([[1, "A"], [2, "C"]]));
  st = s.update(new Map([[1, "A"], [2, "B"]]));
  assert.equal(st.get(1), "A");
  assert.equal(st.has(2), false);          // B, C, B : pas 3 fois la même
  st = s.update(new Map([[1, "A"], [2, "B"]]));
  assert.equal(st.get(2), "B");
  // le 1 disparaît : sa réponse est retirée progressivement
  for (let i = 0; i < 3; i++) st = s.update(new Map([[2, "B"]]));
  assert.equal(st.has(1), false);
});

test("stabilisation : la durée de stabilité se remet à zéro quand l'ensemble change", () => {
  const s = new Stabilizer(3, 2);
  s.update(new Map([[1, "A"]]), 0); s.update(new Map([[1, "A"]]), 100);
  assert.equal(s.stableForMs(2100), 2000);
  s.update(new Map([[1, "A"], [2, "B"]]), 2200); s.update(new Map([[1, "A"], [2, "B"]]), 2300);
  assert.ok(s.stableForMs(2400) < 300);
});
