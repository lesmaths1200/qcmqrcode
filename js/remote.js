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
  return { debug: 0 };
}
export function pairUrl(id) { return `${location.origin}${location.pathname}#/telephone/${id}`; }
export const peerAvailable = () => typeof window.Peer === "function";
