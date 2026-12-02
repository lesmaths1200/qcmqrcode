// Vue « téléphone » : caméra déportée. Ne connaît ni la classe ni les prénoms : il envoie au PC
// uniquement, pour chaque QR code lu, son texte, son orientation et son indicateur de miroir.
import { interpretDetections } from "./logic.js";
import { LiveScanner, drawOverlay, COLORS } from "./scan.js";
import { openChannel, relayAvailable, randomToken } from "./remote.js";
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
      <div class="canvaswrap" id="pwrap" hidden><video id="video" playsinline muted hidden></video><canvas id="view"></canvas></div>
      <div id="pseen" class="muted"></div>
      <div id="pinfo" class="status"></div>
      <div id="pdiag" class="muted"></div>
      <div class="row stickybar"><button class="primary big" id="pvalid">Valider la question</button></div>
      <p class="hint">Cet appareil n'envoie à l'ordinateur que les numéros des pancartes et leur orientation : ni photo, ni prénom.</p>
    </div>`;
  const st = document.getElementById("pstatus"), info = document.getElementById("pinfo"), cam = document.getElementById("pcam"), diag = document.getElementById("pdiag"), seen = document.getElementById("pseen");
  const btnStart = document.getElementById("pstart"), btnValid = document.getElementById("pvalid");
  const me = randomToken(10);
  let chan, scanner, wake, lastSend = 0, lastDiag = 0, closed = false, relayOk = false, lastInfo = 0, pcSaysBusy = false, timer;

  if (!relayAvailable()) { st.textContent = "Module de liaison indisponible."; return () => {}; }
  const bIdx = /^\d+$/.test(brokerParam || "") ? +brokerParam : 0;

  const refresh = () => {
    const alive = performance.now() - lastInfo < 5000 && lastInfo > 0;
    if (!relayOk) return;
    if (pcSaysBusy) st.textContent = "⛔ Un autre téléphone est déjà connecté à cet ordinateur.";
    else if (alive) st.textContent = "✅ Connecté à l'ordinateur.";
    else st.textContent = "Relais joint, en attente de l'ordinateur… (le PC doit afficher le QR code, mode « Téléphone »)";
  };
  chan = openChannel({
    role: "phone", session, broker: bIdx,
    onStatus: (s) => {
      relayOk = s.state === "connected";
      if (s.state === "connecting") st.textContent = "Connexion au relais…";
      else if (s.state === "connected") { diag.textContent = "Relais : " + new URL(s.url.replace(/^ws/, "http")).host; chan.send({ type: "hello", c: me }, 1); refresh(); }
      else if (s.state === "lost" || s.state === "retry") st.textContent = "⚠ Relais injoignable, nouvel essai… (si cela dure : changez de réseau Wi-Fi ↔ 5G)";
    },
    onMessage: (m) => {
      if (m.type === "info") {
        lastInfo = performance.now(); pcSaysBusy = !!m.phone && m.phone !== me;
        info.textContent = `Question ${m.q}/${m.n} — ${m.stable}/${m.total} lus${m.missing ? `, ${m.missing} manquant(s)` : ""}${m.validated ? " (déjà validée)" : ""}`;
        refresh();
      } else if (m.type === "refused" && m.to === me) { info.textContent = "⚠ " + m.why; if (navigator.vibrate) navigator.vibrate(200); }
    },
  });
  timer = setInterval(() => { if (relayOk) { chan.send({ type: "ping", c: me }); refresh(); } }, 2000);

  btnValid.onclick = () => {
    if (performance.now() - lastInfo > 5000) { info.textContent = "⚠ Pas de réponse de l'ordinateur : validez depuis le PC, ou vérifiez qu'il affiche le QR code."; return; }
    chan.send({ type: "validate", c: me, id: randomToken(6) }, 1); info.textContent = "Validation envoyée…";
  };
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
      cam.textContent = "📷 Caméra active.";
      try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* facultatif */ }
    } catch (e) {
      const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      cam.innerHTML = "⚠ Caméra impossible : " + esc(e.message || e.name) + (denied ? "<br>Autorisez la caméra : Réglages iPhone → Safari → Caméra → « Demander » ou « Autoriser », puis rechargez cette page." : "");
      document.getElementById("pwrap").hidden = true; btnStart.disabled = false;
    }
  };

  return () => {
    closed = true; clearInterval(timer);
    try { if (scanner) scanner.stop(); } catch (e) { /* ignore */ }
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    try { if (chan) chan.close(); } catch (e) { /* ignore */ }
  };
}
