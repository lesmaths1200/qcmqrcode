// Liaison PC ↔ téléphone (PeerJS : WebRTC pair-à-pair).
// Le service de mise en relation (par défaut 0.peerjs.com) ne voit passer que l'établissement de la connexion ;
// les messages (numéros de pancartes + orientations) circulent directement entre les deux appareils.
// Ni photos ni prénoms ne sont transmis.

export function randomId(len = 12) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return "qcmqr-" + [...bytes].map((b) => abc[b % abc.length]).join("");
}
/** Options de PeerJS ; surchargeables (tests, serveur de mise en relation privé) via localStorage « qcmqr-peer ». */
export function peerOptions() {
  try { const o = JSON.parse(localStorage.getItem("qcmqr-peer") || "null"); if (o && typeof o === "object") return { debug: 0, ...o }; } catch (e) { /* ignore */ }
  return {
    debug: 0,
    config: {
      iceServers: [
        { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
        // relais TURN (nécessaires quand le téléphone est en 5G et le PC sur un autre réseau) ; le contenu reste chiffré (DTLS)
        { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
        { urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp", "turns:openrelay.metered.ca:443"], username: "openrelayproject", credential: "openrelayproject" },
      ],
    },
  };
}
export function pairUrl(id) { return `${location.origin}${location.pathname}#/telephone/${id}`; }
export const peerAvailable = () => typeof window.Peer === "function";
