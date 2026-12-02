// Génération de PDF (jsPDF, vendor/jspdf.umd.min.js) : pancartes vectorielles et liste de classe.
import { PREFIX } from "./logic.js";
import { qrModules } from "./pancarte.js";

const MM_TO_PT = 72 / 25.4;

/** Texte centré en (cx,cy) avec rotation (angle jsPDF : degrés, sens antihoraire). */
function centeredText(doc, str, cx, cy, sizeMm, angleDeg) {
  doc.setFontSize(sizeMm * MM_TO_PT);
  const w = doc.getTextWidth(str), h = sizeMm * 0.716; // hauteur des capitales (Helvetica)
  const t = (angleDeg * Math.PI) / 180;
  const d = [Math.cos(t), -Math.sin(t)], u = [-Math.sin(t), -Math.cos(t)];
  doc.text(str, cx - d[0] * (w / 2) - u[0] * (h / 2), cy - d[1] * (w / 2) - u[1] * (h / 2), { angle: angleDeg });
}

function drawSign(doc, num, x, y, size) {
  const k = size / 100;
  const { n, dark } = qrModules(PREFIX + num);
  doc.setLineWidth(0.25); doc.setDrawColor(150); doc.setLineDashPattern([2, 1.5], 0);
  doc.rect(x, y, size, size, "S");
  doc.setLineDashPattern([], 0);
  doc.setFillColor(255, 255, 255); doc.rect(x + 19 * k, y + 19 * k, 62 * k, 62 * k, "F");
  // modules noirs, regroupés en bandes horizontales (évite les fines lignes blanches)
  const q = (54 * k) / n, ox = x + 23 * k, oy = y + 23 * k;
  doc.setFillColor(0, 0, 0);
  const grid = Array.from({ length: n }, () => Array(n).fill(false));
  dark.forEach(([c, r]) => (grid[r][c] = true));
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!grid[r][c]) { c++; continue; }
      let e = c; while (e < n && grid[r][e]) e++;
      doc.rect(ox + c * q, oy + r * q - 0.01, (e - c) * q, q + 0.02, "F");
      c = e;
    }
  }
  doc.setFont("helvetica", "bold"); doc.setTextColor(0, 0, 0);
  // Lettre en haut = réponse. A en haut, B à gauche, C en bas, D à droite (chacune lisible une fois en haut)
  centeredText(doc, "A", x + 50 * k, y + 11 * k, 13 * k, 0);
  centeredText(doc, "B", x + 11 * k, y + 50 * k, 13 * k, 90);
  centeredText(doc, "C", x + 50 * k, y + 89 * k, 13 * k, 180);
  centeredText(doc, "D", x + 89 * k, y + 50 * k, 13 * k, -90);
  doc.setFont("helvetica", "normal"); doc.setTextColor(90);
  doc.setFontSize(5 * k * MM_TO_PT); doc.text("n° " + num, x + 4 * k, y + 7.2 * k);
  doc.setTextColor(0);
}

export function signsPDF(nums, perPage) {
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const size = perPage === 4 ? 95 : 135;
  const pos = perPage === 4
    ? [[8, 51.5], [107, 51.5], [8, 150.5], [107, 150.5]]
    : [[37.5, 11], [37.5, 151]];
  nums.forEach((num, i) => {
    if (i > 0 && i % perPage === 0) doc.addPage();
    const [x, y] = pos[i % perPage];
    drawSign(doc, num, x, y, size);
  });
  return doc.output("blob");
}

export function listPDF(className, students) {
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const perPage = 40;
  const head = () => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(0);
    doc.text(`${className} - correspondance n° / prénom (confidentiel)`, 15, 18);
    doc.setFontSize(11); doc.text("N°", 15, 28); doc.text("Prénom", 35, 28);
    doc.setLineWidth(0.3); doc.line(15, 30, 195, 30); doc.setFont("helvetica", "normal");
  };
  head();
  students.forEach((s, i) => {
    if (i > 0 && i % perPage === 0) { doc.addPage(); head(); }
    const y = 37 + (i % perPage) * 6.4;
    doc.text(String(s.num), 15, y); doc.text(String(s.name), 35, y);
  });
  return doc.output("blob");
}
