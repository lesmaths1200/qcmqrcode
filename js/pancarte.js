// Génération des pancartes (SVG). Le QR ne contient qu'un numéro : « QRQC:n ».
import { PREFIX } from "./logic.js";

export function qrModules(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), dark = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) dark.push([c, r]);
  return { n, dark };
}

/* Lettre en haut = réponse. Rotation de 90° horaire : le bord gauche passe en haut → B à gauche, C en bas, D à droite. */
export function pancarteSVG(num) {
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

export function pancartesHTML(nums, perPage) {
  let html = "", page = "";
  nums.forEach((n, i) => {
    page += `<div class="cardsign">${pancarteSVG(n)}</div>`;
    if ((i + 1) % perPage === 0 || i === nums.length - 1) { html += `<div class="page p${perPage}">${page}</div>`; page = ""; }
  });
  return html;
}

/** QR code quelconque (ex. lien d'appairage) en SVG. */
export function qrSvg(text, px = 220) {
  const { n, dark } = qrModules(text);
  const q = 4, total = n + 2 * q;
  const path = dark.map(([c, r]) => `M${c + q} ${r + q}h1v1h-1z`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
