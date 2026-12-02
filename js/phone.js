// Vue « téléphone » : caméra déportée. Ne connaît ni la classe ni les prénoms : il envoie au PC
// uniquement, pour chaque QR code lu, son texte, son orientation et son indicateur de miroir.
import { interpretDetections } from "./logic.js";
import { LiveScanner, drawOverlay, COLORS } from "./scan.js";
import { openPhoneChannel, relayAvailable, randomToken } from "./remote.js";
import { VERSION } from "./version.js";

const ANY = { has: () => true };

export function viewPhone(session, brokerParam, $app, toast) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  $app.innerHTML = `
    <div class="card">
      <h2>📱 Caméra pour l'ordinateur <small class="muted">${VERSION}</small></h2>
      <div id="pstatus" class="status">Connexion au relais…</div>
      <div class="row"><button class="primary big" id="pstart">Démarrer la caméra</button></div>
      <div id="pcam" class="status"></div>
      <div class="canvaswrap phonecam" id="pwrap" hidden><video id="video" playsinline muted hidden></video><canvas id="view"></canvas></div>
      <div class="row zoombar" id="pzoom" hidden>
        <button id="zout" aria-label="Dézoomer">−</button>
        <input type="range" id="zr" min="1" max="5" step="0.1" value="1" aria-label="Zoom">
        <button id="zin" aria-label="Zoomer">+</button>
        <span id="zv" class="muted">×1,0</span>
        <button id="pstop" class="danger">Arrêter la caméra</button>
      </div>
      <div id="pseen" class="muted"></div>
      <div id="pinfo" class="status"></div>
      <div id="pmsg" class="status"></div>
      <div class="row"><button id="pforce" class="danger" hidden>Valider quand même</button></div>
      <div id="pdiag" class="muted"></div>
      <div class="row stickybar"><button class="primary big" id="pvalid">Valider la question</button></div>
      <p class="hint">Cet appareil n'envoie à l'ordinateur que les numéros des pancartes et leur orientation : ni photo, ni prénom.</p>
    </div>`;
  const st = document.getElementById("pstatus"), info = document.getElementById("pinfo"), cam = document.getElementById("pcam"), diag = document.getElementById("pdiag"), seen = document.getElementById("pseen"), msg = document.getElementById("pmsg"), btnForce = document.getElementById("pforce");
  const btnStart = document.getElementById("pstart"), btnValid = document.getElementById("pvalid");
  const me = randomToken(10);
  let chan, scanner, wake, lastSend = 0, lastDiag = 0, closed = false, relayOk = false, lastInfo = 0, pcSaysBusy = false, timer;

  if (!relayAvailable()) { st.textContent = "Module de liaison indisponible."; return () => {}; }

  const refresh = () => {
    const alive = performance.now() - lastInfo < 5000 && lastInfo > 0;
    if (!relayOk) return;
    if (pcSaysBusy) st.textContent = "⛔ Un autre téléphone est déjà connecté à cet ordinateur.";
    else if (alive) st.textContent = "✅ Connecté à l'ordinateur.";
    else st.textContent = "Relais joint, en attente de l'ordinateur… (le PC doit afficher le QR code, mode « Téléphone »)";
  };
  chan = openPhoneChannel({
    session,
    hasReply: () => lastInfo > 0 && performance.now() - lastInfo < 8000,
    onStatus: (s) => {
      relayOk = s.state === "connected";
      const host = new URL(s.url.replace(/^ws/, "http")).host;
      diag.textContent = "Relais : " + host + ` (${s.idx + 1}/3)`;
      if (s.state === "connecting") st.textContent = "Connexion au relais…";
      else if (s.state === "connected") { chan.send({ type: "hello", c: me }, 1); refresh(); }
      else st.textContent = "⚠ Relais injoignable, nouvel essai… (si cela dure : changez de réseau Wi-Fi ↔ 5G)";
    },
    onMessage: (m) => {
      if (m.type === "info") {
        lastInfo = performance.now(); pcSaysBusy = !!m.phone && m.phone !== me;
        info.textContent = `Question ${m.q}/${m.n} — ${m.stable}/${m.total} lus${m.missing ? `, ${m.missing} manquant(s)` : ""}${m.validated ? " (déjà validée)" : ""}`;
        refresh();
      } else if (m.type === "refused" && m.to === me) {
        showMsg("⚠ " + m.why, 15000); btnForce.hidden = !m.canForce; if (navigator.vibrate) navigator.vibrate(200);
      } else if (m.type === "validated") {
        btnForce.hidden = true; showMsg(`✅ Question ${m.q} validée.`, 6000); if (navigator.vibrate) navigator.vibrate(80);
        if (m.last) { stopCamera("🏁 Quiz terminé : caméra arrêtée."); showMsg("🏁 Dernière question validée, le quiz est terminé.", 20000); }
      }
    },
  });
  timer = setInterval(() => { if (relayOk) { chan.send({ type: "ping", c: me }); refresh(); } }, 2000);

  let msgTimer;
  function showMsg(t, ms) { msg.textContent = t; clearTimeout(msgTimer); msgTimer = setTimeout(() => { msg.textContent = ""; btnForce.hidden = true; }, ms); }
  const sendValidate = (force) => chan.send({ type: "validate", c: me, id: randomToken(6), force: !!force }, 1);
  btnForce.onclick = () => { if (confirm("Les élèves non lus auront 0 point. Valider quand même ?")) { sendValidate(true); btnForce.hidden = true; showMsg("Validation envoyée…", 4000); } };
  btnValid.onclick = () => {
    if (performance.now() - lastInfo > 5000) { showMsg("⚠ Pas de réponse de l'ordinateur : validez depuis le PC, ou vérifiez qu'il affiche le QR code.", 8000); return; }
    sendValidate(false); showMsg("Validation envoyée…", 4000);
  };
  const wrap = document.getElementById("pwrap"), zbar = document.getElementById("pzoom"), zr = document.getElementById("zr"), zv = document.getElementById("zv");
  function stopCamera(text) {
    try { if (scanner) scanner.stop(); } catch (e) { /* ignore */ }
    scanner = null;
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    wake = null; wrap.hidden = true; zbar.hidden = true; btnStart.disabled = false; btnStart.textContent = "Redémarrer la caméra";
    cam.textContent = text || "Caméra arrêtée."; seen.textContent = "";
  }
  document.getElementById("pstop").onclick = () => stopCamera("Caméra arrêtée.");
  const applyZoom = (z) => { if (!scanner) return; z = scanner.setZoom(z); zr.value = z; zv.textContent = "×" + z.toFixed(1).replace(".", ","); };
  document.getElementById("zin").onclick = () => applyZoom((scanner ? scanner.zoomShown || 1 : 1) + 0.5);
  document.getElementById("zout").onclick = () => applyZoom((scanner ? scanner.zoomShown || 1 : 1) - 0.5);
  zr.oninput = () => applyZoom(+zr.value);
  // pincer / déplacer sur l'image : agit sur la caméra, jamais sur la page
  const view = document.getElementById("view"), ptrs = new Map(); let lastDist = 0;
  view.style.touchAction = "none";
  const block = (e) => e.preventDefault();
  ["gesturestart", "gesturechange", "gestureend"].forEach((ev) => wrap.addEventListener(ev, block));
  wrap.addEventListener("touchmove", block, { passive: false });
  view.addEventListener("pointerdown", (e) => { ptrs.set(e.pointerId, e); try { view.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } lastDist = 0; });
  view.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, e);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (lastDist && scanner) applyZoom((scanner.zoomShown || 1) * (d / lastDist));
      lastDist = d;
    } else if (ptrs.size === 1 && scanner && scanner.zoom > 1) {
      const r = view.getBoundingClientRect();
      scanner.pan(-(e.clientX - prev.clientX) / r.width / scanner.zoom, -(e.clientY - prev.clientY) / r.height / scanner.zoom);
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); lastDist = 0; };
  view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
  // page non zoomable pendant l'usage de la caméra
  const vp = document.querySelector('meta[name="viewport"]'), vpOld = vp ? vp.content : null;
  if (vp) vp.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";

  btnStart.onclick = async () => {
    btnStart.disabled = true;
    cam.textContent = "Ouverture de la caméra… (acceptez l'autorisation si le téléphone la demande)";
    wrap.hidden = false;
    scanner = new LiveScanner(document.getElementById("video"), document.getElementById("view"), (raw, canvas, stats) => {
      const it = interpretDetections(raw, ANY);
      const items = [];
      for (const r of it.reads.values()) items.push({ pos: r.pos, color: r.state === "ok" ? COLORS.ok : COLORS.incertain, label: `${r.num}${r.answer ? " → " + r.answer : " ?"}` });
      for (const m of it.mirrored) items.push({ pos: m.pos, color: COLORS.miroir, label: "reflet" });
      for (const u of it.unknown) items.push({ pos: u.pos, color: COLORS.inconnu, label: "?" });
      drawOverlay(canvas, items);
      const now = performance.now();
      if (now - lastDiag > 500) {
        lastDiag = now;
        const okN = [...it.reads.values()].filter((r) => r.state === "ok").length;
        seen.textContent = `Vu : ${raw.length} QR code(s), ${okN} réponse(s) lue(s) · ${stats.fps.toFixed(1)} analyses/s · image ${canvas.width}×${canvas.height}`;
      }
      if (relayOk && now - lastSend > 250) {
        lastSend = now;
        chan.send({ type: "frame", c: me, fps: Math.round(stats.fps), d: raw.map((r) => [r.text, Math.round(r.orientation * 10) / 10, r.isMirrored ? 1 : 0]) });
      }
    });
    try {
      await scanner.start();
      cam.textContent = "📷 Caméra active. Pincez l'image ou utilisez − / + pour zoomer (la page ne bouge pas).";
      zbar.hidden = false; applyZoom(1);
      try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* facultatif */ }
    } catch (e) {
      const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      cam.innerHTML = "⚠ Caméra impossible : " + esc(e.message || e.name) + (denied ? "<br>Autorisez la caméra : Réglages iPhone → Safari → Caméra → « Demander » ou « Autoriser », puis rechargez cette page." : "");
      wrap.hidden = true; zbar.hidden = true; btnStart.disabled = false;
    }
  };

  return () => {
    closed = true; clearInterval(timer); clearTimeout(msgTimer);
    if (vp && vpOld) vp.content = vpOld;
    try { if (scanner) scanner.stop(); } catch (e) { /* ignore */ }
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    try { if (chan) chan.close(); } catch (e) { /* ignore */ }
  };
}
