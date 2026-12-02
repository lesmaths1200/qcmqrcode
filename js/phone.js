// Vue « téléphone » : caméra déportée. Ne connaît ni la classe ni les prénoms : il envoie au PC
// uniquement, pour chaque QR code lu, son texte, son orientation et son indicateur de miroir.
import { interpretDetections } from "./logic.js";
import { LiveScanner, drawOverlay, COLORS } from "./scan.js";
import { peerOptions, peerAvailable } from "./remote.js";
import { VERSION } from "./version.js";

const ANY = { has: () => true };

export function viewPhone(id, $app, toast) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  $app.innerHTML = `
    <div class="card">
      <h2>📱 Caméra pour l'ordinateur <small class="muted">${VERSION}</small></h2>
      <div id="pstatus" class="status">Connexion à l'ordinateur…</div>
      <div class="row"><button class="primary big" id="pstart">Démarrer la caméra</button></div>
      <div id="pcam" class="status"></div>
      <div class="canvaswrap" id="pwrap" hidden><video id="video" playsinline muted hidden></video><canvas id="view"></canvas></div>
      <div id="pinfo" class="status"></div>
      <div id="pdiag" class="muted"></div>
      <div class="row stickybar"><button class="primary big" id="pvalid">Valider la question</button></div>
      <p class="hint">Cet appareil n'envoie à l'ordinateur que les numéros des pancartes et leur orientation : ni photo, ni prénom.</p>
    </div>`;
  const st = document.getElementById("pstatus"), info = document.getElementById("pinfo"), cam = document.getElementById("pcam"), diag = document.getElementById("pdiag");
  const btnStart = document.getElementById("pstart"), btnValid = document.getElementById("pvalid");
  let peer, conn, scanner, wake, lastSend = 0, closed = false;

  if (!peerAvailable()) { st.textContent = "Module de liaison indisponible."; return () => {}; }

  const waiting = setTimeout(() => {
    if (!(conn && conn.open)) st.innerHTML = "⏳ Toujours pas connecté à l'ordinateur. Vérifiez que l'écran du PC affiche encore le QR code (mode « Téléphone »), puis que les deux appareils ont Internet. Essayez les <b>données mobiles</b> du téléphone si le Wi-Fi est celui d'un établissement. Vous pouvez quand même démarrer la caméra pour tester.";
  }, 12000);
  let attempt = 0, retryTimer = null;
  const retryBtn = document.createElement("button");
  retryBtn.textContent = "Réessayer la liaison"; retryBtn.hidden = true; retryBtn.className = "small";
  st.after(retryBtn);
  const teardown = () => { try { if (conn) conn.close(); } catch (e) { /* ignore */ } try { if (peer) peer.destroy(); } catch (e) { /* ignore */ } conn = null; peer = null; };
  const fail = (msg, auto = true) => {
    st.innerHTML = msg; retryBtn.hidden = false;
    if (auto && attempt < 5 && !closed) { clearTimeout(retryTimer); retryTimer = setTimeout(() => connect(), 3000); st.innerHTML += `<br><small>Nouvel essai automatique… (${attempt}/5)</small>`; }
  };
  function connect() {
    if (closed) return;
    attempt++; teardown(); retryBtn.hidden = true;
    st.textContent = "Connexion à l'ordinateur…";
    peer = new window.Peer(undefined, peerOptions());
    peer.on("disconnected", () => { try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) { /* ignore */ } });
    peer.on("error", (e) => {
      if (e.type === "peer-unavailable") fail("Ordinateur introuvable : l'écran du PC doit afficher le QR code (mode « Téléphone »). Si la page du PC a été rechargée, rescannez le nouveau QR code.", false);
      else fail(`⚠ Liaison impossible (${e.type}) : le téléphone n'atteint pas le service de mise en relation. Changez de réseau (Wi-Fi ↔ données mobiles) puis réessayez.<br><small>Détail : ${esc(e.message || e.type)} · navigateur : ${esc(navigator.userAgent.replace(/^Mozilla\/5.0 /, "").slice(0, 70))}</small>`);
    });
    peer.on("open", (pid) => {
      st.textContent = "Téléphone enregistré (" + pid.slice(0, 8) + "…), recherche de l'ordinateur…";
      conn = peer.connect(id, { reliable: true, serialization: "json" });
      diag.textContent = "Liaison directe : démarrage…";
      conn.on("iceStateChanged", (s) => { diag.textContent = "Liaison directe : " + s; });
      conn.on("open", () => { attempt = 0; clearTimeout(waiting); st.textContent = "✅ Connecté à l'ordinateur."; retryBtn.hidden = true; btnValid.disabled = false; conn.send({ type: "hello" }); });
      conn.on("close", () => { if (!closed) fail("Connexion perdue avec l'ordinateur."); });
      conn.on("data", (m) => {
        if (m.type === "info") info.textContent = `Question ${m.q}/${m.n} — ${m.stable}/${m.total} lus${m.missing ? `, ${m.missing} manquant(s)` : ""}${m.validated ? " (déjà validée)" : ""}`;
        else if (m.type === "refused") { info.textContent = "⚠ " + m.why; if (navigator.vibrate) navigator.vibrate(200); }
        else if (m.type === "busy") st.textContent = "Un autre téléphone est déjà connecté à cet ordinateur.";
      });
    });
  }
  retryBtn.onclick = () => { attempt = 0; connect(); };
  connect();

  btnValid.onclick = () => { if (conn && conn.open) conn.send({ type: "validate" }); else info.textContent = "⚠ Pas connecté à l'ordinateur : validez depuis le PC ou appuyez sur « Réessayer la liaison »."; };
  btnStart.onclick = async () => {
    btnStart.disabled = true;
    cam.textContent = "Ouverture de la caméra… (acceptez l'autorisation si le téléphone la demande)";
    document.getElementById("pwrap").hidden = false;
    scanner = new LiveScanner(document.getElementById("video"), document.getElementById("view"), (raw, canvas, stats) => {
      const it = interpretDetections(raw, ANY);
      const items = [];
      for (const r of it.reads.values()) items.push({ pos: r.pos, color: r.state === "ok" ? COLORS.ok : COLORS.incertain, label: `${r.num}${r.answer ? " → " + r.answer : " ?"}` });
      for (const m of it.mirrored) items.push({ pos: m.pos, color: COLORS.miroir, label: "reflet" });
      for (const u of it.unknown) items.push({ pos: u.pos, color: COLORS.inconnu, label: "?" });
      drawOverlay(canvas, items);
      const now = performance.now();
      if (conn && conn.open && now - lastSend > 150) {
        lastSend = now;
        conn.send({ type: "frame", fps: Math.round(stats.fps), d: raw.map((r) => [r.text, Math.round(r.orientation * 10) / 10, r.isMirrored ? 1 : 0]) });
      }
    });
    try {
      await scanner.start();
      cam.textContent = "📷 Caméra active.";
      try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* facultatif */ }
    } catch (e) {
      const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      cam.innerHTML = "⚠ Caméra impossible : " + esc(e.message || e.name) + (denied ? "<br>Autorisez la caméra : Réglages iPhone → Safari → Caméra → « Demander » ou « Autoriser », puis rechargez cette page." : "");
      document.getElementById("pwrap").hidden = true; btnStart.disabled = false;
    }
  };

  return () => {
    closed = true; clearTimeout(waiting); clearTimeout(retryTimer);
    try { if (scanner) scanner.stop(); } catch (e) { /* ignore */ }
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    try { if (conn) conn.close(); if (peer) peer.destroy(); } catch (e) { /* ignore */ }
  };
}
