// Éditeur du contenu des questions (texte, formules, image) avec aperçu en direct.
import * as db from "./store.js";
import { rich, qHTML } from "./render.js";
import { emptyContent, isSafeImg } from "./rich.js";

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
      <p><a class="btn" href="#/session/${quiz.id}">Aller à la session</a></p></div>
    ${quiz.answers.map((a, i) => `
    <div class="card qedit" data-i="${i}">
      <h3>Question ${i + 1} <span class="muted">— bonne réponse : ${a}</span></h3>
      <textarea class="qt" rows="3" placeholder="Énoncé (texte et formules)"></textarea>
      <div class="row"><label class="filebtn">🖼️ Ajouter une image<input type="file" accept="image/*" class="qf"></label><button class="qrm" hidden>Retirer l'image</button></div>
      <div class="optgrid">${["A", "B", "C", "D"].map((l, k) => `<label><b>${l}</b> <input class="qo" data-k="${k}" placeholder="Réponse ${l}"></label>`).join("")}</div>
      <div class="preview"></div>
    </div>`).join("")}`;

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
