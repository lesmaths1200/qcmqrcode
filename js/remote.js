// Liaison PC ↔ téléphone par relais MQTT (WebSocket sécurisé).
// Pourquoi pas du pair-à-pair (WebRTC) ? Il échoue sur beaucoup de réseaux (5G, Wi-Fi d'école ou domestique).
// Un relais en WebSocket sécurisé (port 443/8084/8884) passe presque partout.
//
// Confidentialité : seuls transitent, sous un identifiant de session aléatoire de ~80 bits, des numéros de
// pancartes, des angles et des commandes. Ni photo, ni prénom, ni nom de classe. Le relais public ne voit que ces messages.
// Pour un relais privé : localStorage["qcmqr-relay"] = ["wss://mon-relais.example/mqtt"].

export const DEFAULT_BROKERS = [
  "wss://mqtt.eclipseprojects.io:443/mqtt",
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
];

export function brokers() {
  try { const o = JSON.parse(localStorage.getItem("qcmqr-relay") || "null"); if (Array.isArray(o) && o.length) return o; } catch (e) { /* ignore */ }
  return DEFAULT_BROKERS;
}
export function randomToken(len = 16) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => abc[b % abc.length]).join("");
}
export const pairUrl = (session) => `${location.origin}${location.pathname}#/telephone/${session}`;
export const relayAvailable = () => !!(window.mqtt && typeof window.mqtt.connect === "function");

/** Connexion MQTT à un relais, avec reconnexion automatique sans fin. */
function connectOne({ url, sub, onMessage, onState }) {
  let closed = false, client = null, timer = null;
  function attempt() {
    if (closed) return;
    let ok = false, dead = false;
    const c = (client = window.mqtt.connect(url, { clean: true, connectTimeout: 7000, reconnectPeriod: 0, keepalive: 20, protocolVersion: 4,
      clientId: "qcmqr_" + Math.random().toString(16).slice(2, 12) }));
    const lost = () => {
      if (dead || closed) return;
      dead = true; try { c.end(true); } catch (e) { /* ignore */ }
      onState(false);
      timer = setTimeout(attempt, ok ? 1500 : 3000);
    };
    c.on("connect", () => { ok = true; c.subscribe(sub, { qos: 1 }, () => {}); onState(true); });
    c.on("message", (t, payload) => { try { onMessage(JSON.parse(payload.toString())); } catch (e) { /* message invalide ignoré */ } });
    c.on("error", lost); c.on("close", lost);
  }
  attempt();
  return {
    get connected() { return !!(client && client.connected); },
    publish(topic, text, qos) { try { if (client && client.connected) client.publish(topic, text, { qos }); } catch (e) { /* ignore */ } },
    stop() { closed = true; clearTimeout(timer); try { if (client) client.end(true); } catch (e) { /* ignore */ } },
  };
}
const topics = (session) => ({ up: `qcmqr/v1/${session}/up`, down: `qcmqr/v1/${session}/down` });

/**
 * Canal du PC : connecté à TOUS les relais en même temps (un relais instable ou bloqué ne gêne pas).
 * onStatus({state:"connecting"|"connected"|"failed", count}) — « failed » : aucun relais joint après 20 s (la reconnexion continue).
 */
export function openPcChannel({ session, onMessage, onStatus }) {
  const list = brokers(), { up, down } = topics(session);
  let closed = false;
  const ups = new Array(list.length).fill(false);
  const report = () => {
    const count = ups.filter(Boolean).length;
    if (count) onStatus({ state: "connected", count });
    else if (performance.now() - t0 > 20000) onStatus({ state: "failed", count: 0 });
    else onStatus({ state: "connecting", count: 0 });
  };
  const t0 = performance.now();
  const conns = list.map((url, i) => connectOne({ url, sub: up, onMessage, onState: (ok) => { ups[i] = ok; report(); } }));
  const watchdog = setInterval(() => { if (!ups.some(Boolean)) report(); }, 2000);
  report();
  return {
    send(msg, qos = 0) { const t = JSON.stringify(msg); conns.forEach((c) => c.publish(down, t, qos)); },
    close() { closed = true; clearInterval(watchdog); conns.forEach((c) => c.stop()); },
    get closed() { return closed; },
  };
}

/**
 * Canal du téléphone : essaie les relais l'un après l'autre. Si le relais choisi est joint mais que le PC n'y répond pas
 * dans les 7 s (hasReply() faux), passe au suivant. Une fois le PC joint, reste sur ce relais.
 * onStatus({state:"connecting"|"connected"|"down", idx, url})
 */
export function openPhoneChannel({ session, onMessage, onStatus, hasReply }) {
  const list = brokers(), { up, down } = topics(session);
  let idx = 0, conn = null, closed = false, timer = null, cycleTimer = null;
  function start() {
    if (closed) return;
    const url = list[idx];
    onStatus({ state: "connecting", idx, url });
    clearTimeout(cycleTimer);
    conn = connectOne({
      url, sub: down, onMessage,
      onState: (ok) => {
        if (ok) { onStatus({ state: "connected", idx, url }); clearTimeout(cycleTimer); cycleTimer = setTimeout(checkReply, 7000); }
        else { onStatus({ state: "down", idx, url }); clearTimeout(cycleTimer); cycleTimer = setTimeout(checkReply, 7000); }
      },
    });
  }
  function checkReply() {
    if (closed) return;
    if (hasReply()) return;             // le PC répond : on reste
    if (list.length < 2) return;
    conn.stop(); idx = (idx + 1) % list.length; start();
  }
  // vérification périodique : si le PC cesse de répondre longtemps, on essaie un autre relais
  timer = setInterval(() => { if (!closed && !hasReply() && conn && !conn.connected) checkReply(); }, 5000);
  start();
  return {
    get brokerIdx() { return idx; },
    send(msg, qos = 0) { if (conn) conn.publish(up, JSON.stringify(msg), qos); },
    get connected() { return !!(conn && conn.connected); },
    close() { closed = true; clearInterval(timer); clearTimeout(cycleTimer); if (conn) conn.stop(); },
  };
}
