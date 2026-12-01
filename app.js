"use strict";
/* QCM QR — preuve de concept (étape 1).
   Objectif : valider la lecture de l'orientation physique d'une pancarte QR. */

const PREFIX = "QRQC:";
const LETTERS = ["A", "B", "C", "D"];       // 0°, 90°, 180°, 270° (sens horaire)
const TOLERANCE_DEG = 30;                    // au-delà : orientation « incertaine »
const MAX_SIDE = 2800;                       // redimensionnement avant analyse
document.getElementById("tol").textContent = TOLERANCE_DEG;

const $ = (s) => document.querySelector(s);

/* ---------- onglets ---------- */
document.querySelectorAll("nav button").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + b.dataset.tab));
  };
});

/* ---------- génération des pancartes ---------- */
function qrModules(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const rows = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) rows.push([c, r]);
  return { n, dark: rows };
}

/* Convention : lettre située EN HAUT quand on tient la pancarte = réponse.
   Rotation de 90° horaire : le bord gauche passe en haut → B à gauche ; C en bas ; D à droite. */
function pancarteSVG(num) {
  const { n, dark } = qrModules(PREFIX + num);
  const size = 54, x0 = 23, y0 = 23, m = size / n;
  let path = "";
  for (const [c, r] of dark) path += `M${(x0 + c * m).toFixed(3)} ${(y0 + r * m).toFixed(3)}h${(m + 0.02).toFixed(3)}v${(m + 0.02).toFixed(3)}h-${(m + 0.02).toFixed(3)}z`;
  const letter = (ch, x, y, rot) =>
    `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" font-family="Arial,Helvetica,sans-serif">${ch}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect x="0.5" y="0.5" width="99" height="99" fill="#fff" stroke="#999" stroke-width="0.4" stroke-dasharray="2 1.5"/>
    <rect x="${x0 - 4}" y="${y0 - 4}" width="${size + 8}" height="${size + 8}" fill="#fff"/>
    <path d="${path}" fill="#000"/>
    ${letter("A", 50, 11, 0)}${letter("B", 11, 50, -90)}${letter("C", 50, 89, 180)}${letter("D", 89, 50, 90)}
    <text x="5" y="6" font-size="5" font-family="Arial,Helvetica,sans-serif" fill="#555">n° ${num}</text>
  </svg>`;
}

function generate() {
  let a = +$("#from").value, b = +$("#to").value;
  if (!(a >= 1)) a = 1;
  if (!(b >= a)) b = a;
  if (b - a > 59) b = a + 59;
  const per = +$("#layout").value;
  const sheet = $("#sheet");
  sheet.innerHTML = "";
  let page;
  for (let i = a, k = 0; i <= b; i++, k++) {
    if (k % per === 0) { page = document.createElement("div"); page.className = "page p" + per; sheet.appendChild(page); }
    const d = document.createElement("div");
    d.className = "cardsign";
    d.innerHTML = pancarteSVG(i);
    page.appendChild(d);
  }
}
$("#btn-gen").onclick = generate;
$("#btn-print").onclick = () => { if (!$("#sheet").children.length) generate(); window.print(); };
generate();

/* ---------- lecture ---------- */
let zxingReady = null;
function loadZXing() {
  if (!zxingReady) {
    zxingReady = ZXingWASM.prepareZXingModule({
      overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? "vendor/zxing_reader.wasm" : prefix + p) },
      fireImmediately: true,
    });
  }
  return zxingReady;
}

/** angle (° horaire, 0..360) → { k: 0..3, diff: écart au multiple de 90 le plus proche } */
function classifyAngle(angle) {
  const a = ((angle % 360) + 360) % 360;
  const k = Math.round(a / 90);
  return { k: k % 4, diff: Math.abs(a - k * 90), angle: a };
}

function analyzeResults(raw) {
  const dets = raw.map((r) => {
    const m = /^QRQC:(\d+)$/.exec(r.text);
    const cls = classifyAngle(r.orientation);
    const d = {
      text: r.text, id: m ? +m[1] : null, angle: cls.angle, diff: cls.diff,
      mirrored: !!r.isMirrored, pos: r.position, answer: null, state: "ok",
    };
    if (!m) d.state = "inconnu";
    else if (d.mirrored) d.state = "miroir";
    else if (cls.diff > TOLERANCE_DEG) d.state = "incertain";
    else d.answer = LETTERS[cls.k];
    return d;
  });
  const count = {};
  dets.forEach((d) => { if (d.id != null) count[d.id] = (count[d.id] || 0) + 1; });
  dets.forEach((d) => { if (d.id != null && count[d.id] > 1) { d.state = "doublon"; d.answer = null; } });
  dets.sort((a, b) => (a.id ?? 1e9) - (b.id ?? 1e9));
  return dets;
}

async function toImageData(source) {
  const w0 = source.width, h0 = source.height;
  const s = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const c = document.createElement("canvas");
  c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(source, 0, 0, c.width, c.height);
  return { canvas: c, data: g.getImageData(0, 0, c.width, c.height) };
}

const COLORS = { ok: "#1a9850", incertain: "#f59e0b", inconnu: "#dc2626", doublon: "#dc2626", miroir: "#dc2626" };
let current = null; // { name, dets, canvas, expected }

function draw() {
  const { canvas, dets } = current;
  const view = $("#view");
  view.width = canvas.width; view.height = canvas.height;
  const g = view.getContext("2d");
  g.drawImage(canvas, 0, 0);
  const lw = Math.max(3, canvas.width / 400), fs = Math.max(16, canvas.width / 45);
  dets.forEach((d) => {
    const p = d.pos, pts = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft];
    g.lineWidth = lw; g.strokeStyle = COLORS[d.state] || "#dc2626";
    g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.stroke();
    // coin « haut-gauche » du QR (dans son propre repère) : petit disque, pour contrôler l'orientation
    g.fillStyle = COLORS[d.state] || "#dc2626";
    g.beginPath(); g.arc(p.topLeft.x, p.topLeft.y, lw * 2.2, 0, 7); g.fill();
    const cx = pts.reduce((s, q) => s + q.x, 0) / 4, cy = pts.reduce((s, q) => s + q.y, 0) / 4;
    const label = (d.id != null ? d.id : "?") + (d.answer ? " → " + d.answer : d.state === "incertain" ? " ?" : " ✗");
    g.font = `bold ${fs}px system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const tw = g.measureText(label).width + 10;
    g.fillStyle = "rgba(255,255,255,.88)"; g.fillRect(cx - tw / 2, cy - fs / 2 - 3, tw, fs + 6);
    g.fillStyle = "#000"; g.fillText(label, cx, cy);
  });
}

function stateLabel(d) {
  return { ok: "lu", incertain: "orientation incertaine", inconnu: "QR inconnu", doublon: "doublon", miroir: "QR en miroir" }[d.state];
}

function renderTable() {
  const tb = $("#results tbody");
  tb.innerHTML = "";
  current.dets.forEach((d, i) => {
    const tr = document.createElement("tr");
    const exp = current.expected[d.id] || "";
    tr.innerHTML = `<td>${d.id ?? "?"}</td><td>${Math.round(d.angle)}°</td><td><b>${d.answer ?? "—"}</b></td>
      <td class="${d.state === "ok" ? "ok" : "warn"}">${stateLabel(d)}</td>
      <td><select data-i="${i}"><option value="">?</option>${LETTERS.map((l) => `<option ${l === exp ? "selected" : ""}>${l}</option>`).join("")}</select></td>
      <td class="verdict"></td>`;
    tb.appendChild(tr);
  });
  tb.querySelectorAll("select").forEach((s) => (s.onchange = () => { current.expected[current.dets[+s.dataset.i].id] = s.value; verdicts(); }));
  verdicts();
}
function verdicts() {
  document.querySelectorAll("#results tbody tr").forEach((tr, i) => {
    const d = current.dets[i], exp = current.expected[d.id], v = tr.querySelector(".verdict");
    if (!exp) { v.textContent = ""; return; }
    if (d.answer === exp) { v.textContent = "✓"; v.className = "verdict ok"; }
    else { v.textContent = d.answer ? "✗ erreur" : "✗ non lu"; v.className = "verdict ko"; }
  });
}

async function analyze(source, name, expected = {}) {
  const st = $("#status");
  st.textContent = "Analyse en cours…";
  try {
    await loadZXing();
    const { canvas, data } = await toImageData(source);
    const t0 = performance.now();
    const raw = await ZXingWASM.readBarcodes(data, { formats: ["QRCode"], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 60 });
    const ms = Math.round(performance.now() - t0);
    const dets = analyzeResults(raw);
    current = { name, dets, canvas, expected: { ...expected } };
    $("#result-card").hidden = false;
    draw(); renderTable();
    const ok = dets.filter((d) => d.answer).length;
    st.textContent = `${dets.length} QR code(s) détecté(s), ${ok} réponse(s) lue(s) — ${ms} ms (${canvas.width}×${canvas.height}px)`;
  } catch (e) {
    console.error(e);
    st.textContent = "Erreur : " + e.message;
  }
}

$("#file").onchange = async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  try {
    // 'from-image' : applique l'orientation EXIF pour obtenir une photo « à l'endroit »
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
    await analyze(bmp, f.name || "photo");
  } catch (e) {
    $("#status").textContent = "Format d'image non pris en charge (JPEG, PNG, WebP).";
  }
  ev.target.value = "";
};

/* ---------- test synthétique : 25 pancartes, rotations aléatoires ---------- */
$("#btn-synth").onclick = async () => {
  const W = 2000, H = 1400, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#cfd3d8"; g.fillRect(0, 0, W, H);
  const expected = {};
  let n = 0;
  for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) {
    n++;
    const ans = Math.floor(Math.random() * 4);
    expected[n] = LETTERS[ans];
    const { n: cnt, dark } = qrModules(PREFIX + n);
    const q = 8, quiet = 2, side = (cnt + 2 * quiet) * q;
    const jitter = ((Math.random() - 0.5) * 30 * Math.PI) / 180;
    g.save();
    g.translate(200 + k * 400, 140 + r * 280);
    g.rotate((ans * Math.PI) / 2 + jitter);
    g.fillStyle = "#fff"; g.fillRect(-side / 2, -side / 2, side, side);
    g.fillStyle = "#000";
    dark.forEach(([cx, cy]) => g.fillRect(-side / 2 + (quiet + cx) * q, -side / 2 + (quiet + cy) * q, q, q));
    g.restore();
  }
  await analyze(c, "synthétique", expected);
};

/* ---------- journal de test ---------- */
const LOG_KEY = "qcmqr-poc-log";
let log = [];
try { log = JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e) { log = []; }
function saveLog() { try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) { /* ignore */ } }

$("#btn-log").onclick = () => {
  if (!current) return;
  let added = 0;
  current.dets.forEach((d) => {
    const exp = current.expected[d.id];
    if (!exp) return;
    log.push({ photo: current.name, id: d.id, expected: exp, read: d.answer || (d.state === "incertain" ? "incertain" : "non lu") });
    added++;
  });
  saveLog(); renderLog();
  $("#status").textContent = added ? `${added} ligne(s) ajoutée(s) au journal.` : "Renseignez d'abord la colonne « Réel » (réponse réellement montrée).";
};
function renderLog() {
  const tb = $("#log tbody");
  tb.innerHTML = "";
  log.forEach((l) => {
    const good = l.expected === l.read;
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${l.photo}</td><td>${l.id}</td><td>${l.expected}</td><td>${l.read}</td><td class="${good ? "ok" : "ko"}">${good ? "✓" : "✗"}</td>`;
    tb.appendChild(tr);
  });
  const good = log.filter((l) => l.expected === l.read).length;
  const wrong = log.filter((l) => !["incertain", "non lu"].includes(l.read) && l.expected !== l.read).length;
  $("#log-summary").textContent = log.length
    ? `${good}/${log.length} corrects (${Math.round((100 * good) / log.length)} %) — ${wrong} fausse(s) réponse(s) lue(s), ${log.length - good - wrong} non lue(s)/incertaine(s).`
    : "Aucun essai enregistré.";
}
$("#btn-clear").onclick = () => { if (confirm("Vider le journal de test ?")) { log = []; saveLog(); renderLog(); } };
$("#btn-csv").onclick = () => {
  const lines = ["photo;numero;reel;lu;correct", ...log.map((l) => [l.photo, l.id, l.expected, l.read, l.expected === l.read ? "oui" : "non"].join(";"))];
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "journal-test-orientation.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
renderLog();
