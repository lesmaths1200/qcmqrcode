// Éditeur du contenu des questions (texte, formules, image) avec aperçu en direct.
import * as db from "./store.js";
import { rich, qHTML } from "./render.js";
import { emptyContent, isSafeImg } from "./rich.js";
import { exportJSON, exportText, parseAny } from "./qio.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function resizeImage(file, maxSide = 1000, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image illisible")); };
    img.src = url;
  });
}

export async function viewQuestions(id, $app, toast) {
  const quiz = await db.get("quizzes", id);
  if (!quiz) return (location.hash = "#/");
  quiz.content = quiz.content || [];
  while (quiz.content.length < quiz.answers.length) quiz.content.push(emptyContent());
  quiz.content.length = quiz.answers.length;
  quiz.content = quiz.content.map((c) => ({ ...emptyContent(), ...c }));

  let timer;
  const save = () => { clearTimeout(timer); timer = setTimeout(() => db.put("quizzes", quiz).then(() => { const s = document.getElementById("saved"); if (s) s.textContent = "Enregistré ✓"; }), 400); const s = document.getElementById("saved"); if (s) s.textContent = "…"; };

  $app.innerHTML = `
    <p><a href="#/quiz/${quiz.id}">← ${esc(quiz.title)}</a></p>
    <div class="card"><h2>Contenu des questions <small id="saved" class="muted"></small></h2>
      <p class="hint">Ce contenu s'affiche au vidéoprojecteur. Formules : <code>$x^2+1$</code> (dans le texte) ou <code>$$\\frac{a}{b}$$</code> (centrée). Gras : <code>**mot**</code>, italique : <code>*mot*</code>. Il reste dans ce navigateur (sauvegarde JSON incluse), jamais sur GitHub.</p>
      <p><a class="btn" href="#/session/${quiz.id}">Aller à la session</a></p>
      <details class="io"><summary>Importer / exporter les questions</summary>
        <p class="hint">Export <b>JSON</b> : complet (images, corrigé). Export <b>texte</b> : simple à relire, à écrire à la main ou à faire générer (format : <code>Q1: énoncé</code>, lignes <code>A) …</code> à <code>D) …</code>, puis <code>R: C</code>).</p>
        <div class="row"><button id="x-json">Exporter (JSON)</button><button id="x-txt">Exporter (texte)</button></div>
        <div class="row"><label>À l'import <select id="i-mode"><option value="add">ajouter à la suite</option><option value="replace">remplacer toutes les questions</option></select></label>
          <label class="filebtn">Importer un fichier<input id="i-file" type="file" accept=".json,.txt,.md,text/plain,application/json"></label></div>
        <textarea id="i-paste" rows="4" placeholder="…ou collez ici des questions au format texte"></textarea>
        <div class="row"><button id="i-go">Importer le texte collé</button></div>
      </details></div>
    ${quiz.answers.map((a, i) => `
    <div class="card qedit" data-i="${i}">
      <h3>Question ${i + 1} <span class="muted">— bonne réponse : ${a}</span></h3>
      <textarea class="qt" rows="3" placeholder="Énoncé (texte et formules)"></textarea>
      <div class="row"><label class="filebtn">🖼️ Ajouter une image<input type="file" accept="image/*" class="qf"></label><button class="qrm" hidden>Retirer l'image</button></div>
      <div class="optgrid">${["A", "B", "C", "D"].map((l, k) => `<label><b>${l}</b> <input class="qo" data-k="${k}" placeholder="Réponse ${l}"></label>`).join("")}</div>
      <div class="preview"></div>
    </div>`).join("")}`;

  const dl = (name, text, type) => {
    const f = new File([text], name, { type });
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  const base = (quiz.title || "quiz").replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 40) || "quiz";
  document.getElementById("x-json").onclick = () => dl(`questions_${base}.json`, exportJSON(quiz), "application/json");
  document.getElementById("x-txt").onclick = () => dl(`questions_${base}.txt`, exportText(quiz), "text/plain");
  const doImport = async (raw) => {
    let qs; try { qs = parseAny(raw); } catch (e) { return toast(e.message, true); }
    const replace = document.getElementById("i-mode").value === "replace";
    const locked = Object.keys(quiz.validated || {}).length > 0;
    if (replace && locked && !confirm("Des questions sont déjà validées : remplacer le corrigé recalcule les scores. Continuer ?")) return;
    if (!replace && quiz.answers.length + qs.length > 60) return toast("Maximum 60 questions par quiz.", true);
    if (replace) { quiz.answers = []; quiz.content = []; for (const k of Object.keys(quiz.validated)) { if (+k >= qs.length) { delete quiz.validated[k]; delete quiz.responses[k]; } } }
    for (const q of qs) { quiz.answers.push(q.answer); quiz.content.push({ text: q.text, img: q.img, opts: q.opts }); }
    await db.put("quizzes", quiz);
    toast(`${qs.length} question(s) importée(s).`);
    viewQuestions(id, $app, toast);
  };
  document.getElementById("i-file").onchange = async (e) => { const f = e.target.files[0]; if (f) doImport(await f.text()); e.target.value = ""; };
  document.getElementById("i-go").onclick = () => doImport(document.getElementById("i-paste").value);

  const paint = (card) => {
    const i = +card.dataset.i, c = quiz.content[i];
    card.querySelector(".preview").innerHTML = qHTML(c, i + 1, { reveal: false });
    card.querySelector(".qrm").hidden = !c.img;
  };
  $app.querySelectorAll(".qedit").forEach((card) => {
    const i = +card.dataset.i, c = quiz.content[i];
    card.querySelector(".qt").value = c.text;
    card.querySelectorAll(".qo").forEach((inp) => (inp.value = c.opts[+inp.dataset.k] || ""));
    card.querySelector(".qt").oninput = (e) => { c.text = e.target.value; paint(card); save(); };
    card.querySelectorAll(".qo").forEach((inp) => (inp.oninput = () => { c.opts[+inp.dataset.k] = inp.value; paint(card); save(); }));
    card.querySelector(".qf").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const d = await resizeImage(f); if (!isSafeImg(d)) throw new Error("format"); c.img = d; paint(card); save(); } catch (err) { toast("Image non utilisable : " + err.message, true); }
      e.target.value = "";
    };
    card.querySelector(".qrm").onclick = () => { c.img = ""; paint(card); save(); };
    paint(card);
  });
}
