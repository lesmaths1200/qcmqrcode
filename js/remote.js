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
export const pairUrl = (session, brokerIdx) => `${location.origin}${location.pathname}#/telephone/${session}/${brokerIdx}`;
export const relayAvailable = () => !!(window.mqtt && typeof window.mqtt.connect === "function");

/**
 * Canal bidirectionnel. role : "pc" | "phone".
 * broker : indice imposé (téléphone) ; absent (PC) = essaie les relais dans l'ordre jusqu'à en trouver un.
 * onStatus({state: "connecting"|"connected"|"lost"|"retry"|"failed", idx, url})
 */
export function openChannel({ role, session, broker, onMessage, onStatus }) {
  const list = brokers();
  const up = `qcmqr/v1/${session}/up`, down = `qcmqr/v1/${session}/down`;
  const sub = role === "pc" ? up : down, pub = role === "pc" ? down : up;
  let closed = false, client = null, timer = null, tries = 0, idxNow = null;

  function attempt(idx) {
    if (closed) return;
    const url = list[idx];
    if (!url) { onStatus({ state: "failed" }); return; }
    onStatus({ state: "connecting", idx, url });
    let ok = false, dead = false;
    const c = (client = window.mqtt.connect(url, { clean: true, connectTimeout: 7000, reconnectPeriod: 0, keepalive: 20, protocolVersion: 4,
      clientId: "qcmqr_" + Math.random().toString(16).slice(2, 12) }));
    const lost = () => {
      if (dead || closed) return;
      dead = true; try { c.end(true); } catch (e) { /* ignore */ }
      if (ok) { onStatus({ state: "lost", idx, url }); timer = setTimeout(() => attempt(idx), 2000); return; }
      tries++;
      if (broker === undefined) {
        if (tries >= list.length * 2) { onStatus({ state: "failed" }); return; }
        onStatus({ state: "retry", idx, url }); timer = setTimeout(() => attempt((idx + 1) % list.length), 300);
      } else { onStatus({ state: "retry", idx, url }); timer = setTimeout(() => attempt(idx), 2000); }
    };
    c.on("connect", () => { ok = true; tries = 0; idxNow = idx; c.subscribe(sub, { qos: 1 }, () => {}); onStatus({ state: "connected", idx, url }); });
    c.on("message", (t, payload) => { try { onMessage(JSON.parse(payload.toString())); } catch (e) { /* message invalide ignoré */ } });
    c.on("error", lost); c.on("close", lost);
  }
  attempt(broker !== undefined ? broker : 0);
  return {
    get brokerIdx() { return idxNow; },
    send(msg, qos = 0) { try { if (client && client.connected) client.publish(pub, JSON.stringify(msg), { qos }); } catch (e) { /* ignore */ } },
    close() { closed = true; clearTimeout(timer); try { if (client) client.end(true); } catch (e) { /* ignore */ } },
  };
}
