// Projection : affiche une question en grand (plein écran dans la page, ou fenêtre séparée pour le vidéoprojecteur).
import { qHTML } from "./render.js";
import { emptyContent, hasContent } from "./rich.js";
import { escHTML } from "./rich.js";

export const chanName = (id) => "qcmqr-proj-" + id;

export function paintQuestion(el, quiz, st) {
  const c = (quiz.content || [])[st.q];
  const n = st.q + 1;
  if (!hasContent(c)) {
    el.innerHTML = `<div class="qtitle">Question ${n}</div><div class="qtext dim">Aucun contenu saisi pour cette question.</div>`;
    return;
  }
  el.innerHTML = qHTML({ ...emptyContent(), ...c }, n, { reveal: !!st.reveal, answer: quiz.answers[st.q] });
}

export async function goFullscreen(el) {
  try { if (el.requestFullscreen) await el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen(); } catch (e) { /* ignore */ }
}

// Superposition plein écran dans la page courante.
export function openOverlay(quiz, getState, { onReveal, onNext, onClose }) {
  const ov = document.createElement("div");
  ov.className = "projection overlay";
  ov.innerHTML = `<div class="pbar"><button id="pj-rev">Réponse</button><button id="pj-next">Question suivante ▶</button><button id="pj-close">✕ Fermer</button></div><div class="pbody"></div>`;
  document.body.appendChild(ov);
  const body = ov.querySelector(".pbody");
  const repaint = () => paintQuestion(body, quiz, getState());
  const close = () => { document.removeEventListener("keydown", key); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); onClose && onClose(); };
  const key = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", key);
  ov.querySelector("#pj-close").onclick = close;
  ov.querySelector("#pj-rev").onclick = () => onReveal && onReveal();
  ov.querySelector("#pj-next").onclick = () => onNext && onNext();
  repaint(); goFullscreen(ov);
  return { repaint, close, el: ov };
}

// Page de projection (fenêtre séparée) : #/projection/:quizId
import * as db from "./store.js";
export function viewProjection(id, $app) {
  document.body.classList.add("projbody");
  $app.innerHTML = `<div class="projection"><div class="pbody"><div class="qtitle">En attente de la session…</div></div><div class="pbar"><button id="pj-full">Plein écran</button></div></div>`;
  const body = $app.querySelector(".pbody");
  let quiz = null, st = { q: 0, reveal: false };
  const chan = new BroadcastChannel(chanName(id));
  const show = async () => { quiz = await db.get("quizzes", id); if (!quiz) { body.innerHTML = `<div class="qtext">Quiz introuvable.</div>`; return; } paintQuestion(body, quiz, st); };
  chan.onmessage = (e) => { if (e.data && e.data.type === "state") { st = { q: +e.data.q || 0, reveal: !!e.data.reveal }; show(); } };
  chan.postMessage({ type: "need" });
  show();
  $app.querySelector("#pj-full").onclick = () => goFullscreen($app.querySelector(".projection"));
  return () => { chan.close(); document.body.classList.remove("projbody"); };
}
export { escHTML };
