import { LETTERS, parseNames, addStudents, interpretDetections, resolveStudent, unresolvedDuplicates,
  computeScores, resultsCSV, Stabilizer, newId } from "./logic.js";
import * as db from "./store.js";
import { readImageData, toWorkCanvas, drawOverlay, COLORS, LiveScanner } from "./scan.js";
import { pancartesHTML, qrSvg } from "./pancarte.js";
import { randomToken, pairUrl, relayAvailable, openPcChannel } from "./remote.js";
import { viewPhone } from "./phone.js";
import { VERSION } from "./version.js";
import { signsPDF, listPDF } from "./pdf.js";
import { viewQuestions } from "./editor.js";
import { paintQuestion, openOverlay, chanName, viewProjection } from "./present.js";

const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (iso) => new Date(iso).toLocaleDateString("fr-CH", { day: "2-digit", month: "2-digit", year: "numeric" });
let toastTimer;
function toast(msg, bad) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "show" + (bad ? " bad" : "");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ""), 3500);
}
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
const canShareFiles = (f) => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
async function shareFile(name, blob) {
  const f = new File([blob], name, { type: blob.type });
  if (!canShareFiles(f)) return toast("Le partage n'est pas disponible ici : utilisez « Télécharger ».", true);
  try { await navigator.share({ files: [f], title: name }); } catch (e) { if (e.name !== "AbortError") toast("Partage impossible : " + e.message, true); }
}
const shareBtn = (id) => (typeof navigator.canShare === "function" ? `<button id="${id}">Partager / envoyer par mail</button>` : "");
const nameOf = (cls, num) => (cls.students.find((s) => s.num === num) || {}).name || "n° " + num;

/* ================= routeur ================= */
let cleanup = null;
async function route() {
  if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
  document.body.dataset.print = "";
  const [, view, id, extra] = location.hash.split("/");
  try {
    if (view === "classe") await viewClass(id);
    else if (view === "pancartes") await viewSigns(id);
    else if (view === "quiz") await viewQuiz(id);
    else if (view === "questions") await viewQuestions(id, $app, toast);
    else if (view === "projection") cleanup = viewProjection(id, $app);
    else if (view === "session") await viewSession(id);
    else if (view === "resultats") await viewResults(id);
    else if (view === "donnees") await viewData();
    else if (view === "telephone") cleanup = viewPhone(id, extra, $app, toast);
    else await viewHome();
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="card"><h2>Erreur</h2><p>${esc(e.message)}</p><a class="btn" href="#/">Accueil</a></div>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

/* ================= accueil ================= */
async function viewHome() {
  const classes = await db.getAll("classes"), quizzes = await db.getAll("quizzes");
  quizzes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cname = (id) => (classes.find((c) => c.id === id) || {}).name || "(classe supprimée)";
  const stLabel = { draft: "brouillon", in_progress: "en cours", completed: "terminé" };
  $app.innerHTML = `
    <div class="card">
      <h2>Classes</h2>
      ${classes.length ? `<ul class="list">${classes.map((c) => `<li><a href="#/classe/${c.id}"><b>${esc(c.name)}</b> <span class="muted">${c.students.length} élève(s)</span></a></li>`).join("")}</ul>` : `<p class="muted">Aucune classe. Commencez par en créer une.</p>`}
      <div class="row"><input id="newclass" placeholder="Nom de la classe (ex. 8P-A)"><button class="primary" id="addclass">Créer la classe</button></div>
    </div>
    <div class="card">
      <h2>Quiz</h2>
      ${quizzes.length ? `<ul class="list">${quizzes.map((q) => `<li><a href="#/quiz/${q.id}"><b>${esc(q.title)}</b> <span class="muted">${esc(cname(q.classId))} · ${q.answers.length} question(s) · ${stLabel[q.status]} · ${fmtDate(q.createdAt)}</span></a></li>`).join("")}</ul>` : `<p class="muted">Aucun quiz.</p>`}
      <a class="btn primary" href="#/quiz/new" ${classes.length ? "" : 'aria-disabled="true"'}>Nouveau quiz</a>
    </div>`;
  document.getElementById("addclass").onclick = async () => {
    const name = document.getElementById("newclass").value.trim();
    if (!name) return toast("Donnez un nom à la classe.", true);
    const c = { id: newId(), name, students: [], nextNum: 1, createdAt: new Date().toISOString() };
    await db.put("classes", c);
    location.hash = "#/classe/" + c.id;
  };
}

/* ================= classe ================= */
async function viewClass(id) {
  const cls = await db.get("classes", id);
  if (!cls) return (location.hash = "#/");
  const render = () => {
    $app.innerHTML = `
      <p><a href="#/">← Accueil</a></p>
      <div class="card">
        <h2>Classe : <input id="cname" value="${esc(cls.name)}" class="inline"></h2>
        <p class="hint">Les prénoms restent <b>uniquement dans ce navigateur</b>. Les pancartes ne portent qu'un numéro.</p>
        <table><thead><tr><th>N°</th><th>Prénom</th><th></th></tr></thead><tbody>
          ${cls.students.map((s) => `<tr><td>${s.num}</td><td><input class="inline name" data-num="${s.num}" value="${esc(s.name)}"></td><td><button class="small del" data-num="${s.num}">Supprimer</button></td></tr>`).join("") || `<tr><td colspan="3" class="muted">Aucun élève.</td></tr>`}
        </tbody></table>
      </div>
      <div class="card">
        <h2>Ajouter des élèves</h2>
        <p class="hint">Collez une liste de prénoms, un par ligne. Chaque élève reçoit le numéro suivant ; un numéro n'est jamais réattribué.</p>
        <textarea id="paste" rows="5" placeholder="Léa&#10;Noah&#10;Emma"></textarea>
        <div class="row"><button class="primary" id="addnames">Ajouter</button></div>
      </div>
      <div class="card">
        <a class="btn primary" href="#/pancartes/${cls.id}">Pancartes et liste à imprimer</a>
        <button id="delclass" class="danger">Supprimer la classe</button>
      </div>`;
    const save = async () => { await db.put("classes", cls); };
    document.getElementById("cname").onchange = async (e) => { cls.name = e.target.value.trim() || cls.name; await save(); toast("Nom enregistré."); };
    document.getElementById("addnames").onclick = async () => {
      const names = parseNames(document.getElementById("paste").value);
      if (!names.length) return toast("Aucun prénom à ajouter.", true);
      addStudents(cls, names); await save(); render(); toast(names.length + " élève(s) ajouté(s).");
    };
    $app.querySelectorAll("input.name").forEach((inp) => (inp.onchange = async () => {
      const s = cls.students.find((x) => x.num === +inp.dataset.num);
      s.name = inp.value.trim() || s.name; await save(); toast("Prénom enregistré.");
    }));
    $app.querySelectorAll("button.del").forEach((b) => (b.onclick = async () => {
      const s = cls.students.find((x) => x.num === +b.dataset.num);
      if (!confirm(`Supprimer ${s.name} (n° ${s.num}) ? Ses réponses dans les quiz existants seront conservées mais plus affichées.`)) return;
      cls.students = cls.students.filter((x) => x !== s); await save(); render();
    }));
    document.getElementById("delclass").onclick = async () => {
      if (!confirm(`Supprimer la classe « ${cls.name} » et tous ses quiz ? Cette action est définitive.`)) return;
      for (const q of (await db.getAll("quizzes")).filter((q) => q.classId === cls.id)) await db.del("quizzes", q.id);
      await db.del("classes", cls.id); location.hash = "#/";
    };
  };
  render();
}

/* ================= pancartes ================= */
async function viewSigns(id) {
  const cls = await db.get("classes", id);
  if (!cls) return (location.hash = "#/");
  const nums = cls.students.map((s) => s.num);
  const safe = cls.name.replace(/[^\w\-]+/g, "_") || "classe";
  $app.innerHTML = `
    <p><a href="#/classe/${cls.id}">← ${esc(cls.name)}</a></p>
    <div class="card">
      <h2>Pancartes — ${esc(cls.name)}</h2>
      <p>${nums.length} pancarte(s), numéros ${nums.join(", ") || "—"}. Imprimez le PDF à 100 % (« taille réelle », sans ajuster à la page), papier blanc mat, puis découpez.</p>
      <div class="row"><label>Format <select id="layout"><option value="2">Grand (2 par page A4)</option><option value="4">Moyen (4 par page A4)</option></select></label></div>
      <div class="row"><button class="primary" id="dl-signs">Télécharger le PDF des pancartes</button>${shareBtn("sh-signs")}</div>
      <h3>Liste n° ↔ prénom</h3>
      <p class="hint">Pour vous seul(e) : ne la distribuez pas.</p>
      <div class="row"><button id="dl-list">Télécharger la liste (PDF)</button>${shareBtn("sh-list")}</div>
      <p class="hint">Sur iPhone, « Partager » ouvre la feuille de partage : Mail, Enregistrer dans Fichiers, Imprimer…</p>
    </div>
    <div class="card"><h3>Aperçu</h3><div id="sheet" class="printsheet"></div></div>`;
  const per = () => +document.getElementById("layout").value;
  const draw = () => { document.getElementById("sheet").innerHTML = pancartesHTML(nums, per()); };
  document.getElementById("layout").onchange = draw; draw();
  const signs = () => ({ name: `pancartes-${safe}.pdf`, blob: signsPDF(nums, per()) });
  const list = () => ({ name: `liste-${safe}.pdf`, blob: listPDF(cls.name, cls.students) });
  document.getElementById("dl-signs").onclick = () => { const f = signs(); download(f.name, f.blob); toast("PDF des pancartes généré."); };
  document.getElementById("dl-list").onclick = () => { const f = list(); download(f.name, f.blob); toast("Liste générée."); };
  const s1 = document.getElementById("sh-signs"), s2 = document.getElementById("sh-list");
  if (s1) s1.onclick = () => { const f = signs(); shareFile(f.name, f.blob); };
  if (s2) s2.onclick = () => { const f = list(); shareFile(f.name, f.blob); };
}

/* ================= quiz : création / aperçu ================= */
async function viewQuiz(id) {
  const classes = await db.getAll("classes");
  let quiz;
  if (id === "new") {
    if (!classes.length) return (location.hash = "#/");
    quiz = { id: newId(), title: "", classId: classes[0].id, createdAt: new Date().toISOString(), status: "draft", answers: Array(5).fill("A"), responses: {}, validated: {}, isNew: true };
  } else {
    quiz = await db.get("quizzes", id);
    if (!quiz) return (location.hash = "#/");
  }
  const locked = Object.keys(quiz.validated || {}).length > 0;
  const render = () => {
    $app.innerHTML = `
      <p><a href="#/">← Accueil</a></p>
      <div class="card">
        <h2>${quiz.isNew ? "Nouveau quiz" : "Quiz"}</h2>
        <div class="row">
          <label style="flex:1">Titre <input id="title" value="${esc(quiz.title)}" placeholder="Ex. Fractions — contrôle 1"></label>
          <label>Classe <select id="cls" ${locked ? "disabled" : ""}>${classes.map((c) => `<option value="${c.id}" ${c.id === quiz.classId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
          <label>Questions <input id="nq" type="number" min="1" max="60" value="${quiz.answers.length}" style="width:5rem"></label>
        </div>
        <h3>Corrigé</h3>
        <div class="key">${quiz.answers.map((a, i) => `<div class="keyrow"><span>Q${i + 1}</span>${LETTERS.map((l) => `<button class="seg ${l === a ? "on" : ""}" data-q="${i}" data-l="${l}">${l}</button>`).join("")}</div>`).join("")}</div>
        ${locked ? `<p class="hint">Des questions sont déjà validées : modifier le corrigé recalcule les scores.</p>` : ""}
        <div class="row"><button class="primary" id="save">${quiz.isNew ? "Créer le quiz" : "Enregistrer"}</button></div>
      </div>
      ${quiz.isNew ? "" : `<div class="card">
        <a class="btn primary" href="#/session/${quiz.id}">${quiz.status === "completed" ? "Rouvrir la collecte" : locked ? "Reprendre le quiz" : "Démarrer le quiz"}</a>
        <a class="btn" href="#/questions/${quiz.id}">Contenu des questions (écran)</a>
        <a class="btn" href="#/resultats/${quiz.id}">Résultats</a>
        <button class="danger" id="delquiz">Supprimer</button>
      </div>`}`;
    document.getElementById("title").oninput = (e) => (quiz.title = e.target.value);
    document.getElementById("cls").onchange = (e) => (quiz.classId = e.target.value);
    document.getElementById("nq").onchange = (e) => {
      let n = Math.max(1, Math.min(60, +e.target.value || 1));
      if (n < quiz.answers.length && locked && !confirm("Réduire le nombre de questions supprime les réponses des dernières questions. Continuer ?")) return render();
      while (quiz.answers.length < n) quiz.answers.push("A");
      if (n < quiz.answers.length) { quiz.answers.length = n; for (const k of Object.keys(quiz.validated)) if (+k >= n) { delete quiz.validated[k]; delete quiz.responses[k]; } }
      render();
    };
    $app.querySelectorAll(".seg").forEach((b) => (b.onclick = () => { quiz.answers[+b.dataset.q] = b.dataset.l; render(); }));
    document.getElementById("save").onclick = async () => {
      quiz.title = quiz.title.trim();
      if (!quiz.title) return toast("Donnez un titre au quiz.", true);
      delete quiz.isNew; await db.put("quizzes", quiz); toast("Quiz enregistré.");
      if (location.hash !== "#/quiz/" + quiz.id) location.hash = "#/quiz/" + quiz.id; else route();
    };
    const dq = document.getElementById("delquiz");
    if (dq) dq.onclick = async () => { if (confirm(`Supprimer le quiz « ${quiz.title} » et ses résultats ? Cette action est définitive.`)) { await db.del("quizzes", quiz.id); location.hash = "#/"; } };
  };
  render();
}

/* ================= session de collecte ================= */
async function viewSession(id) {
  const quiz = await db.get("quizzes", id);
  if (!quiz) return (location.hash = "#/");
  const cls = await db.get("classes", quiz.classId);
  if (!cls) { $app.innerHTML = `<div class="card"><p>La classe de ce quiz n'existe plus.</p><a class="btn" href="#/">Accueil</a></div>`; return; }
  if (quiz.status === "draft") { quiz.status = "in_progress"; await db.put("quizzes", quiz); }
  const roster = new Set(cls.students.map((s) => s.num));

  const S = {
    q: Math.max(0, quiz.answers.findIndex((_, i) => !quiz.validated[i])),
    reads: new Map(), manual: {}, unknown: [], mirrored: [],
    mode: "photo", live: null, remote: null, stab: new Stabilizer(5, 3), auto: localStorage.getItem("qcmqr-auto") !== "0", lastCanvas: null, dirty: false,
    qStart: performance.now(), autoSince: 0, cancelSig: null,
  };
  if (S.q < 0) S.q = 0;
  if (quiz.answers.every((_, i) => quiz.validated[i])) S.q = quiz.answers.length - 1;

  const P = { q: S.q, reveal: false, ov: null, chan: typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(chanName(quiz.id)) : null };
  const pState = () => ({ q: P.q, reveal: P.reveal });
  const pSync = () => { if (P.chan) P.chan.postMessage({ type: "state", ...pState() }); if (P.ov) P.ov.repaint(); };
  const pButtons = () => { const b = document.getElementById("p-rev"); if (b) b.textContent = P.reveal ? "Masquer la réponse" : "Montrer la réponse"; const n = document.getElementById("p-next"); if (n) { n.hidden = P.q === S.q; n.textContent = `▶ Projeter la question ${S.q + 1}`; } };
  const toggleReveal = () => { P.reveal = !P.reveal; pSync(); pButtons(); };
  const projectNext = () => { P.q = S.q; P.reveal = false; pSync(); pButtons(); };
  if (P.chan) P.chan.onmessage = (e) => { if (e.data && e.data.type === "need") pSync(); };
  const stopLive = () => { if (S.live) { S.live.stop(); S.live = null; } };
  const closeRemote = () => { if (S.remote) { const R = S.remote; S.remote = null; try { clearInterval(R.timer); setTimeout(() => R.chan.close(), 800); } catch (e) { /* ignore */ } } };
  cleanup = () => { stopLive(); closeRemote(); if (P.ov) P.ov.close(); if (P.chan) P.chan.close(); };

  function loadQuestion(q) {
    stopLive(); S.q = q; S.reads = new Map(); S.manual = {}; S.unknown = []; S.mirrored = []; S.mode = S.remote && remoteAlive() ? "remote" : "photo"; S.stab.reset(); S.lastCanvas = null; S.dirty = false; S.qStart = performance.now(); S.autoSince = 0; S.cancelSig = null;
    const stored = quiz.responses[q];
    if (quiz.validated[q] && stored) {
      for (const s of cls.students) {
        const r = stored[s.num];
        if (!r) continue;
        if (r.status === "detected") S.reads.set(s.num, { num: s.num, state: "ok", answer: r.answer, angle: 0 });
        else if (r.status === "manual") S.manual[s.num] = r.answer;
        else if (r.status === "absent") S.manual[s.num] = "absent";
        else S.manual[s.num] = "none";
      }
    }
    if (!P.reveal || P.q === q) { P.q = q; P.reveal = false; }
    render(); pSync();
    sendInfo(true);
  }

  function finals() { return cls.students.map((s) => ({ s, f: resolveStudent(s.num, S.reads, S.manual) })); }

  function render() {
    const q = S.q, n = quiz.answers.length, validated = !!quiz.validated[q];
    $app.innerHTML = `
      <p class="muted"><a href="#/quiz/${quiz.id}">← ${esc(quiz.title)}</a> · ${esc(cls.name)}</p>
      <div class="qnav">${quiz.answers.map((_, i) => `<button class="chip ${i === q ? "cur" : ""} ${quiz.validated[i] ? "done" : ""}" data-q="${i}">${i + 1}${quiz.validated[i] ? "✓" : ""}</button>`).join("")}</div>
      <div class="card">
        <h2>Question ${q + 1} / ${n} ${validated ? '<span class="badge ok">validée</span>' : ""}</h2>
        ${validated ? `<p class="hint">Cette question est déjà validée. Modifier puis re-valider remplace les réponses enregistrées et recalcule les scores.</p>` : ""}
        <div class="row projrow">
          <button id="p-show">🖥️ Afficher la question</button>
          <button id="p-win">🪟 Fenêtre de projection</button>
          <button id="p-rev">${P.reveal ? "Masquer la réponse" : "Montrer la réponse"}</button>
          <button id="p-next" class="primary" ${P.q === S.q ? "hidden" : ""}>▶ Projeter la question ${S.q + 1}</button>
          <a href="#/questions/${quiz.id}" class="btn">Modifier le contenu</a>
        </div>
        <div class="row">
          <button id="m-photo" class="${S.mode === "photo" ? "primary" : ""}">📷 Photo</button>
          <button id="m-live" class="${S.mode === "live" ? "primary" : ""}">🎥 Direct</button>
          <button id="m-remote" class="${S.mode === "remote" ? "primary" : ""}">📱 Téléphone</button>
          ${S.mode === "photo" ? `<label class="filebtn">Prendre / choisir une photo<input id="file" type="file" accept="image/*"></label>` : ""}
        </div>
        ${S.mode === "live" || S.mode === "remote" ? `<label class="check"><input type="checkbox" id="auto" ${S.auto ? "checked" : ""}> Validation automatique quand tous les élèves non absents sont lus (compte à rebours de 3 s, annulable)</label>
        <div id="autobanner" class="banner" hidden></div>` : ""}
        <div id="status" class="status"></div>
        <div id="remotebox" ${S.mode === "remote" ? "" : "hidden"}></div>
        <div class="canvaswrap" id="vwrap" ${(S.mode === "photo" && !S.lastCanvas) || S.mode === "remote" ? "hidden" : ""}><video id="video" playsinline muted hidden></video><canvas id="view"></canvas></div>
        <div class="legend"><span><i style="background:#1a9850"></i>lu (stable)</span><span><i style="background:#f59e0b"></i>instable / incertain</span><span><i style="background:#dc2626"></i>doublon / inconnu</span><span><i style="background:#9ca3af"></i>reflet ignoré</span></div>
      </div>
      <div class="card">
        <h3>Élèves <span id="count" class="muted"></span></h3>
        <div id="anomalies"></div>
        <table id="rows"><thead><tr><th>N°</th><th>Élève</th><th>Lu</th><th>Réponse retenue</th></tr></thead><tbody>
          ${cls.students.map((s) => `<tr data-num="${s.num}"><td>${s.num}</td><td>${esc(s.name)}</td><td class="read"></td><td><select data-num="${s.num}">
              <option value="">auto</option>${LETTERS.map((l) => `<option value="${l}">${l}</option>`).join("")}<option value="absent">absent(e)</option><option value="none">non détecté(e)</option></select></td></tr>`).join("")}
        </tbody></table>
        <div class="row stickybar">
          <button class="primary big" id="validate">${validated ? "Re-valider la question" : "Valider la question"}</button>
          ${q < n - 1 ? `<button id="skip">Question suivante →</button>` : `<a class="btn" href="#/resultats/${quiz.id}">Résultats</a>`}
        </div>
      </div>
      <div class="card"><h3>Classement actuel</h3><div id="board"></div></div>`;
    // état des sélecteurs
    $app.querySelectorAll("#rows select").forEach((sel) => {
      sel.value = S.manual[+sel.dataset.num] || "";
      sel.onchange = () => { if (sel.value) S.manual[+sel.dataset.num] = sel.value; else delete S.manual[+sel.dataset.num]; S.dirty = true; updateRows(); };
    });
    $app.querySelectorAll(".qnav .chip").forEach((b) => (b.onclick = () => {
      if (S.dirty && !confirm("Les réponses non validées de cette question seront perdues. Continuer ?")) return;
      loadQuestion(+b.dataset.q);
    }));
    document.getElementById("p-show").onclick = () => { if (P.ov) P.ov.close(); P.ov = openOverlay(quiz, pState, { onReveal: toggleReveal, onNext: projectNext, onClose: () => (P.ov = null) }); };
    document.getElementById("p-win").onclick = () => { const w = window.open(location.pathname + "#/projection/" + quiz.id, "qcmqr-projection", "popup,width=1024,height=640"); if (!w) toast("Fenêtre bloquée : autorisez les pop-ups, ou utilisez « Afficher la question ».", true); else setTimeout(pSync, 700); };
    document.getElementById("p-rev").onclick = toggleReveal;
    document.getElementById("p-next").onclick = projectNext;
    document.getElementById("m-photo").onclick = () => { if (S.mode !== "photo") { stopLive(); S.mode = "photo"; render(); } };
    document.getElementById("m-live").onclick = () => startLive();
    document.getElementById("m-remote").onclick = () => startRemote();
    const f = document.getElementById("file");
    if (f) f.onchange = onFile;
    const au = document.getElementById("auto"); if (au) au.onchange = () => { S.auto = au.checked; try { localStorage.setItem("qcmqr-auto", au.checked ? "1" : "0"); } catch (e) { /* ignore */ } };
    document.getElementById("validate").onclick = () => validate(false);
    const sk = document.getElementById("skip");
    if (sk) sk.onclick = () => { if (S.dirty && !confirm("Les réponses non validées de cette question seront perdues. Continuer ?")) return; loadQuestion(q + 1); };
    if (S.lastCanvas && S.mode === "photo") paintStill();
    if (S.mode === "remote") paintRemote();
    updateRows(); updateBoard();
  }

  function readLabel(num) {
    const r = S.reads.get(num);
    if (!r) return '<span class="muted">non vu</span>';
    if (r.state === "ok") return `<b>${r.answer}</b>`;
    if (r.state === "doublon") return '<span class="ko">doublon</span>';
    return '<span class="warn">incertain</span>';
  }
  function updateRows() {
    let ok = 0, abs = 0;
    for (const { s, f } of finals()) {
      const tr = $app.querySelector(`#rows tr[data-num="${s.num}"]`);
      if (!tr) continue;
      tr.querySelector(".read").innerHTML = readLabel(s.num);
      tr.className = f.status === "absent" ? "absent" : f.answer ? "" : "missing";
      if (f.answer) ok++; if (f.status === "absent") abs++;
      const sel = tr.querySelector("select");
      if (document.activeElement !== sel) sel.value = S.manual[s.num] || "";
      tr.querySelector(".read").title = f.status === "manual" ? "saisie manuelle" : "";
    }
    const total = cls.students.length;
    document.getElementById("count").textContent = `— ${ok}/${total} réponses, ${abs} absent(s), ${total - ok - abs} manquant(s)`;
    const an = [];
    if (S.unknown.length) an.push(`<p class="warn">⚠ ${S.unknown.length} QR code(s) inconnu(s) ignoré(s) (${S.unknown.map((u) => esc(u.num ? "n° " + u.num : u.text.slice(0, 20))).join(", ")}).</p>`);
    if (S.mirrored.length) an.push(`<p class="muted">Reflet(s) en miroir ignoré(s) : ${S.mirrored.map((m) => "n° " + m.num).join(", ")}.</p>`);
    const dups = unresolvedDuplicates(cls.students, S.reads, S.manual);
    if (dups.length) an.push(`<p class="ko">⛔ Doublon : ${dups.map((s) => esc(s.name)).join(", ")} — choisissez la réponse à la main (ou absent / non détecté) pour pouvoir valider.</p>`);
    document.getElementById("anomalies").innerHTML = an.join("");
  }
  function updateBoard() {
    const rows = computeScores(quiz, cls.students);
    const done = Object.keys(quiz.validated).length;
    document.getElementById("board").innerHTML = done
      ? `<table><tbody>${rows.slice(0, 8).map((r) => `<tr><td>${r.rank}</td><td>${esc(r.name)}</td><td><b>${r.score}</b> / ${done}</td></tr>`).join("")}</tbody></table><a href="#/resultats/${quiz.id}">Classement complet →</a>`
      : '<p class="muted">Apparaît dès la première question validée.</p>';
  }

  /* ---- photo ---- */
  function paintStill() {
    const view = document.getElementById("view"), c = S.lastCanvas;
    view.width = c.width; view.height = c.height;
    view.getContext("2d").drawImage(c, 0, 0);
    drawOverlay(view, overlayItems(S.stillStable));
  }
  function overlayItems(stableMap) {
    const items = [];
    for (const r of S.reads.values()) {
      const stable = stableMap ? stableMap.has(r.num) : r.state === "ok";
      items.push({ pos: r.pos, color: r.state === "doublon" ? COLORS.doublon : stable && r.state === "ok" ? COLORS.stable : COLORS.instable,
        label: `${r.num}${r.answer ? " → " + r.answer : r.state === "doublon" ? " ✗" : " ?"}` });
    }
    S.unknown.forEach((u) => items.push({ pos: u.pos, color: COLORS.inconnu, label: u.num ? "n°" + u.num + "?" : "?" }));
    S.mirrored.forEach((m) => items.push({ pos: m.pos, color: COLORS.miroir, label: "reflet" }));
    return items;
  }
  async function onFile(ev) {
    const file = ev.target.files[0]; if (!file) return;
    const st = document.getElementById("status"); st.textContent = "Analyse en cours…";
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const c = toWorkCanvas(bmp, bmp.width, bmp.height, 2800);
      const img = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      const t0 = performance.now();
      const raw = await readImageData(img);
      const it = interpretDetections(raw, roster);
      S.reads = it.reads; S.unknown = it.unknown; S.mirrored = it.mirrored; S.lastCanvas = c; S.stillStable = null; S.dirty = true;
      document.getElementById("vwrap").hidden = false;
      paintStill(); updateRows();
      const okN = [...S.reads.values()].filter((r) => r.state === "ok").length;
      st.textContent = `${raw.length} QR code(s) détecté(s), ${okN} réponse(s) lue(s) — ${Math.round(performance.now() - t0)} ms.`;
    } catch (e) { console.error(e); st.textContent = "Photo illisible : " + e.message; }
    ev.target.value = "";
  }

  /* analyse brute (zxing) → brouillon, avec stabilisation ; retourne les réponses stables */
  function ingest(raw) {
    const it = interpretDetections(raw, roster);
    const scan = new Map();
    for (const [num, r] of it.reads) scan.set(num, r.state === "ok" ? r.answer : null);
    const stable = S.stab.update(scan);
    // les réponses stables alimentent le brouillon ; les autres restent « instables »
    const reads = new Map();
    for (const [num, r] of it.reads) {
      if (r.state === "ok" && stable.get(num) === r.answer) reads.set(num, r);
      else if (r.state === "ok") reads.set(num, { ...r, state: "incertain", answer: null });
      else reads.set(num, r);
    }
    for (const [num, ans] of stable) if (!reads.has(num)) {
      const old = S.reads.get(num);
      if (old && old.state === "ok" && old.answer === ans) reads.set(num, { ...old, pos: null }); // lu récemment, momentanément caché
    }
    S.reads = reads; S.unknown = it.unknown; S.mirrored = it.mirrored; S.dirty = true;
    return stable;
  }

  /* ---- téléphone (caméra déportée, relais MQTT) ---- */
  const remoteAlive = () => !!(S.remote && S.remote.phone && performance.now() - S.remote.lastSeen < 6000);
  function paintRemote() {
    const box = document.getElementById("remotebox"); if (!box || !S.remote) return;
    const R = S.remote; let html;
    if (R.error) html = `<p class="ko">Aucun relais joignable depuis cet ordinateur. Le réseau bloque peut-être les connexions WebSocket sécurisées : utilisez la photo ou le direct sur cet appareil.</p><button id="unpair" class="small">Fermer</button>`;
    else if (remoteAlive()) html = `<p class="ok">📱 Téléphone connecté${R.fps ? ` — ${R.fps} analyses/s` : " — en attente des premières lectures (lancez la caméra sur le téléphone)"}. Photographiez la classe avec le téléphone ; la validation peut se faire depuis le téléphone ou ici.</p><button id="unpair" class="small">Déconnecter le téléphone</button>`;
    else if (!R.everOpen) html = `<p class="muted">Connexion au relais…</p>`;
    else html = `${R.open ? "" : '<p class="warn">Relais instable, reconnexion… (le QR code reste valable)</p>'}<div class="pair"><div>${qrSvg(pairUrl(R.session), 200)}</div><div><p><b>Scannez ce QR code avec l'appareil photo de l'iPhone</b> et ouvrez le lien. Le téléphone devient la caméra de cet écran.</p><p class="muted">Lien propre à cette session. Seuls les numéros et orientations transitent, ni photo ni prénom.</p></div></div>`;
    if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
    const u = document.getElementById("unpair"); if (u) u.onclick = () => { closeRemote(); S.mode = "photo"; render(); };
  }
  function startRemote() {
    if (!relayAvailable()) return toast("Module de liaison indisponible.", true);
    stopLive(); S.mode = "remote"; S.stab.reset(); S.lastCanvas = null;
    render();
    if (S.remote) return;
    const R = (S.remote = { session: randomToken(16), chan: null, open: false, everOpen: false, phone: null, lastSeen: 0, fps: 0, error: false, lastInfo: 0, lastUi: 0, was: false, seen: new Set(), timer: null });
    R.chan = openPcChannel({
      session: R.session,
      onStatus: (st) => { R.open = st.state === "connected"; if (R.open) { R.everOpen = true; R.error = false; } R.error = st.state === "failed" && !R.everOpen; paintRemote(); if (R.open) sendInfo(true); },
      onMessage: onRemoteData,
    });
    R.timer = setInterval(() => {
      if (S.remote !== R) return;
      sendInfo(true);
      if (S.auto && S.mode === "remote") autoCheck();
      const alive = remoteAlive();
      if (alive !== R.was) {
        R.was = alive;
        if (alive) { S.mode = "remote"; render(); toast("Téléphone connecté."); } else { paintRemote(); toast("Téléphone déconnecté.", true); }
      }
    }, 1000);
  }
  function sendInfo(force) {
    const R = S.remote; if (!R || !R.open) return;
    const now = performance.now(); if (!force && now - R.lastInfo < 400) return; R.lastInfo = now;
    const fin = finals();
    R.chan.send({ type: "info", phone: R.phone, q: S.q + 1, n: quiz.answers.length, total: fin.filter(({ f }) => f.status !== "absent").length,
      stable: fin.filter(({ f }) => f.answer).length, missing: fin.filter(({ f }) => f.status === "not_detected").length, validated: !!quiz.validated[S.q] });
  }
  function onRemoteData(m) {
    const R = S.remote; if (!R || !m || !m.c) return;
    const now = performance.now();
    // un seul téléphone : le premier (ou celui qui s'annonce explicitement par « hello ») ; un autre est ignoré tant que le premier est actif
    if (R.phone && R.phone !== m.c) {
      if (m.type === "hello" || now - R.lastSeen > 10000) R.phone = m.c; else return;
    }
    if (!R.phone) R.phone = m.c;
    R.lastSeen = now;
    if (m.type === "hello") { sendInfo(true); }
    else if (m.type === "frame" && S.mode === "remote" && Array.isArray(m.d)) {
      ingest(m.d.map(([text, orientation, mir]) => ({ text, orientation: +orientation, isMirrored: !!mir, position: null })));
      R.fps = m.fps || 0;
      if (now - R.lastUi > 300) {
        R.lastUi = now; updateRows();
        const stable = finals().filter(({ f }) => f.answer).length;
        const st = document.getElementById("status"); if (st) st.textContent = `Téléphone — ${R.fps} analyses/s · ${stable}/${cls.students.length} réponses`;
      }
      sendInfo(false);
      if (S.auto) autoCheck();
    } else if (m.type === "validate") {
      if (R.seen.has(m.id)) return; R.seen.add(m.id);
      const dups = unresolvedDuplicates(cls.students, S.reads, S.manual);
      const missing = finals().filter(({ f }) => f.status === "not_detected").length;
      if (dups.length) R.chan.send({ type: "refused", to: m.c, why: "Doublon à résoudre sur l'ordinateur." }, 1);
      else if (missing && !m.force) R.chan.send({ type: "refused", to: m.c, canForce: true, why: `${missing} élève(s) non lu(s) : pancartes mal vues ? Rapprochez-vous et attendez, ou touchez « Valider quand même » (0 point pour eux).` }, 1);
      else validate(true);
    }
  }

  /* ---- direct ---- */
  async function startLive() {
    stopLive(); S.mode = "live"; S.stab.reset(); S.lastCanvas = null; render();
    const st = document.getElementById("status");
    st.textContent = "Ouverture de la caméra…";
    const video = document.getElementById("video"), view = document.getElementById("view");
    document.getElementById("vwrap").hidden = false;
    let lastUi = 0;
    S.live = new LiveScanner(video, view, (raw, canvas, stats) => {
      const stable = ingest(raw);
      drawOverlay(canvas, overlayItems(stable));
      const now = performance.now();
      if (now - lastUi > 300) {
        lastUi = now; updateRows();
        document.getElementById("status").textContent = `Direct — ${stats.fps.toFixed(1)} analyses/s · ${stable.size} lecture(s) stable(s) sur ${cls.students.length}`;
      }
      if (S.auto && S.live) autoCheck();
    });
    try { await S.live.start(); } catch (e) {
      S.mode = "photo"; stopLive(); render();
      document.getElementById("status").textContent = "Caméra impossible : " + (e.message || e.name) + ". Utilisez le mode Photo.";
    }
  }
  /* Validation automatique : tous les élèves non absents ont une réponse stable. Garde-fous : attente minimale de 6 s
     après l'affichage de la question (les élèves n'ont pas encore tourné leur pancarte), réponses inchangées depuis 2 s,
     puis compte à rebours de 3 s annulable. */
  function autoCheck() {
    const banner = document.getElementById("autobanner");
    const hide = () => { S.autoSince = 0; if (banner) banner.hidden = true; };
    const fin = finals();
    const need = fin.filter(({ f }) => f.status !== "absent");
    const ready = need.length > 0 && need.every(({ f }) => f.answer) && unresolvedDuplicates(cls.students, S.reads, S.manual).length === 0;
    const now = performance.now();
    if (!ready || S.stab.sig === S.cancelSig) return hide();
    const waitLeft = 6000 - (now - S.qStart), stableLeft = 2000 - S.stab.stableForMs();
    if (waitLeft > 0 || stableLeft > 0) { if (banner) { banner.hidden = false; banner.innerHTML = `Toutes les réponses sont lues — je vérifie qu'elles sont stables…`; } S.autoSince = 0; return; }
    if (!S.autoSince) S.autoSince = now;
    const left = 3000 - (now - S.autoSince);
    if (left <= 0) { hide(); return validate(true); }
    if (banner) {
      banner.hidden = false;
      banner.innerHTML = `✅ Toutes les réponses sont lues — validation dans <b>${Math.ceil(left / 1000)} s</b> <button class="small" id="autocancel">Annuler</button>`;
      document.getElementById("autocancel").onclick = () => { S.cancelSig = S.stab.sig; hide(); toast("Validation automatique annulée pour ces réponses."); };
    }
  }

  /* ---- validation ---- */
  async function validate(auto) {
    const dups = unresolvedDuplicates(cls.students, S.reads, S.manual);
    if (dups.length) return toast("Résolvez les doublons avant de valider.", true);
    const fin = finals();
    const missing = fin.filter(({ f }) => f.status === "not_detected").length;
    if (!auto && missing && !confirm(`${missing} élève(s) sans réponse (non détectés). Ils auront 0 point. Valider quand même ?`)) return;
    if (!auto && quiz.validated[S.q] && !S.dirty && !confirm("Cette question est déjà validée. La remplacer ?")) return;
    const resp = {};
    for (const { s, f } of fin) resp[s.num] = { answer: f.answer, status: f.status };
    quiz.responses[S.q] = resp; quiz.validated[S.q] = true;
    P.q = S.q; P.reveal = true; // la bonne réponse apparaît à l'écran dès la validation
    quiz.status = quiz.answers.every((_, i) => quiz.validated[i]) ? "completed" : "in_progress";
    await db.put("quizzes", quiz);
    stopLive(); S.dirty = false;
    if (S.remote && S.remote.open) S.remote.chan.send({ type: "validated", to: S.remote.phone, q: S.q + 1, last: quiz.answers.every((_, i) => quiz.validated[i]) }, 1);
    const next = quiz.answers.findIndex((_, i) => !quiz.validated[i]);
    toast(`Question ${S.q + 1} validée.`);
    if (next >= 0) loadQuestion(next);
    else location.hash = "#/resultats/" + quiz.id;
  }

  loadQuestion(S.q);
}

/* ================= résultats ================= */
async function viewResults(id) {
  const quiz = await db.get("quizzes", id);
  if (!quiz) return (location.hash = "#/");
  const cls = (await db.get("classes", quiz.classId)) || { name: "(classe supprimée)", students: [] };
  // élèves supprimés : on les retrouve via les réponses
  const known = new Set(cls.students.map((s) => s.num));
  const students = [...cls.students];
  for (const r of Object.values(quiz.responses)) for (const num of Object.keys(r)) if (!known.has(+num)) { known.add(+num); students.push({ num: +num, name: "n° " + num + " (supprimé)" }); }
  const rows = computeScores(quiz, students);
  const done = Object.keys(quiz.validated).length, n = quiz.answers.length;
  let hide = false;
  const render = () => {
    $app.innerHTML = `
      <p class="noprint"><a href="#/quiz/${quiz.id}">← ${esc(quiz.title)}</a></p>
      <div class="card" id="board">
        <h2>${esc(quiz.title)} — classement</h2>
        <p class="muted">${esc(cls.name)} · ${done}/${n} question(s) validée(s) · score maximum : ${done}</p>
        <table class="rank"><thead><tr><th>Rang</th><th>Élève</th><th>Score</th></tr></thead><tbody>
          ${rows.map((r) => `<tr class="${r.rank <= 3 ? "top" + r.rank : ""}"><td>${r.rank}${rows.filter((o) => o.rank === r.rank).length > 1 ? " <small>ex æquo</small>" : ""}</td><td>${hide ? "n° " + r.num : esc(r.name)}</td><td><b>${r.score}</b> / ${done}</td></tr>`).join("") || `<tr><td colspan="3">Aucun élève.</td></tr>`}
        </tbody></table>
        <div class="row noprint">
          <label class="check"><input type="checkbox" id="hide" ${hide ? "checked" : ""}> Masquer les prénoms (afficher les numéros)</label>
          <button id="full">Plein écran</button>
        </div>
      </div>
      <div class="card">
        <h3>Détail par question</h3>
        <div class="scroll"><table class="detail"><thead><tr><th>Élève</th>${quiz.answers.map((a, i) => `<th>Q${i + 1}<br><small>${a}</small></th>`).join("")}</tr></thead><tbody>
          ${[...rows].sort((a, b) => a.num - b.num).map((r) => `<tr><td>${hide ? "n° " + r.num : esc(r.name)}</td>${r.perQ.map((p) => {
            if (p.status === "pending") return '<td class="muted">·</td>';
            if (p.status === "absent") return '<td class="muted" title="absent">abs</td>';
            if (p.answer == null) return '<td class="ko" title="non détecté">?</td>';
            return `<td class="${p.correct ? "ok" : "ko"}">${p.answer}${p.status === "manual" ? '<sup title="saisie manuelle">*</sup>' : ""}</td>`;
          }).join("")}</tr>`).join("")}
        </tbody></table></div>
        <p class="hint">* = réponse saisie ou corrigée à la main · ? = non détecté · abs = absent</p>
      </div>
      <div class="card noprint">
        <button class="primary" id="csv">Exporter en CSV (Excel)</button>${shareBtn("sh-csv")}
        <a class="btn" href="#/session/${quiz.id}">Retour à la collecte</a>
        ${quiz.status !== "completed" && done === n ? "" : ""}
      </div>`;
    document.getElementById("hide").onchange = (e) => { hide = e.target.checked; render(); };
    document.getElementById("full").onclick = () => { const el = document.getElementById("board"); (el.requestFullscreen || el.webkitRequestFullscreen || (() => toast("Plein écran indisponible ici.", true))).call(el); };
    const csvFile = () => ({
      name: `resultats-${quiz.title.replace(/[^\w\-]+/g, "_") || "quiz"}.csv`,
      blob: new Blob([resultsCSV(quiz, cls.name, rows, new Date(quiz.createdAt).toISOString().slice(0, 10))], { type: "text/csv" }),
    });
    document.getElementById("csv").onclick = () => { const f = csvFile(); download(f.name, f.blob); };
    const shc = document.getElementById("sh-csv"); if (shc) shc.onclick = () => { const f = csvFile(); shareFile(f.name, f.blob); };
  };
  render();
}

/* ================= données ================= */
async function viewData() {
  const classes = await db.getAll("classes"), quizzes = await db.getAll("quizzes");
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  $app.innerHTML = `
    <p><a href="#/">← Accueil</a></p>
    <div class="card">
      <h2>Sauvegarde et données</h2>
      <p>${classes.length} classe(s), ${quizzes.length} quiz.</p>
      <p class="hint">Les données sont stockées <b>uniquement dans ce navigateur</b>, sur cet appareil. Elles peuvent être perdues si vous effacez les données du site ou changez d'appareil : exportez régulièrement une sauvegarde. ${persisted ? "Le stockage est marqué « persistant »." : ""}</p>
      <div class="row">
        <button class="primary" id="exp">Exporter une sauvegarde (JSON)</button>${shareBtn("sh-exp")}
        <label class="filebtn">Restaurer une sauvegarde<input id="imp" type="file" accept="application/json,.json"></label>
      </div>
      <p class="hint">La sauvegarde contient les prénoms : conservez-la en lieu sûr.</p>
      <div class="row"><button class="danger" id="wipe">Tout effacer</button></div>
      <p class="muted"><a href="poc.html">Page de test d'orientation</a> · version ${VERSION}</p>
    </div>`;
  const backup = async () => ({ name: `qcmqr-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, blob: new Blob([JSON.stringify(await db.exportAll())], { type: "application/json" }) });
  document.getElementById("exp").onclick = async () => { const f = await backup(); download(f.name, f.blob); };
  const she = document.getElementById("sh-exp"); if (she) she.onclick = async () => { const f = await backup(); shareFile(f.name, f.blob); };
  document.getElementById("imp").onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!confirm("Restaurer cette sauvegarde ? Les classes et quiz de même identifiant seront remplacés.")) return;
      await db.importAll(data); toast("Sauvegarde restaurée."); route();
    } catch (err) { toast(err.message, true); }
  };
  document.getElementById("wipe").onclick = async () => {
    if (confirm("Effacer TOUTES les classes, élèves et quiz de ce navigateur ? Action définitive.") && confirm("Dernière confirmation : tout effacer ?")) { await db.clearAll(); toast("Données effacées."); location.hash = "#/"; route(); }
  };
}

db.requestPersistence();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
route();
