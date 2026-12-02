import test from "node:test"; import assert from "node:assert/strict";
import { parseText, parseAny, exportText, exportJSON } from "../js/qio.js";
const sample = `Q1: Résoudre $x^2=4$
A) 1
B) $x=2$
C) $x=\\pm 2$
D) aucune
R: C

Question 2. Combien font 2+2 ?
sur deux lignes
a) 3
b) 4
c) 5
d) 6
Réponse: B`;
test("texte → questions", () => { const q = parseText(sample); assert.equal(q.length, 2); assert.equal(q[0].answer, "C"); assert.equal(q[0].opts[2], "$x=\\pm 2$"); assert.equal(q[1].text, "Combien font 2+2 ?\nsur deux lignes"); assert.equal(q[1].answer, "B"); });
test("aller-retour texte", () => { const quiz = { answers: ["C", "B"], content: parseText(sample) }; const q = parseText(exportText(quiz)); assert.deepEqual(q.map((x) => x.answer), ["C", "B"]); assert.deepEqual(q[0].opts, quiz.content[0].opts); });
test("aller-retour JSON, image non sûre retirée", () => {
  const quiz = { title: "t", answers: ["D"], content: [{ text: "x", img: "javascript:alert(1)", opts: ["1", "2", "3", "4"] }] };
  const q = parseAny(exportJSON(quiz)); assert.equal(q[0].answer, "D"); assert.equal(q[0].img, ""); assert.equal(q[0].opts[3], "4");
});
test("JSON invalide / étranger rejeté", () => { assert.throws(() => parseAny("{oups")); assert.throws(() => parseAny('{"a":1}')); assert.throws(() => parseAny("rien de reconnaissable")); });
test("limite 60 questions", () => assert.equal(parseAny(JSON.stringify(Array(100).fill({ answer: "A", text: "q" }))).length, 60));
