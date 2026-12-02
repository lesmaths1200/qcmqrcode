// Rendu « riche » sûr : **gras**, *italique*, retours à la ligne, $formule$ et $$formule$$.
// Tout le texte est échappé ; seules des balises produites ici (et le HTML de la fonction math) sont émises.
export const escHTML = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const MATH = /\$\$([\s\S]+?)\$\$|\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/g;

export function renderRich(text, mathFn) {
  const maths = [];
  const hold = (tex, display) => { maths.push({ tex, display }); return `\u0000${maths.length - 1}\u0000`; };
  let s = String(text ?? "").replace(/\u0000/g, "").replace(MATH, (m, a, b) => (a != null ? hold(a.trim(), true) : hold(b, false)));
  s = escHTML(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/\r?\n/g, "<br>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => {
    const { tex, display } = maths[+i];
    let out;
    try { out = mathFn ? mathFn(tex, display) : null; } catch (e) { out = null; }
    return out != null ? out : `<code class="mathfail">${escHTML(display ? "$$" + tex + "$$" : "$" + tex + "$")}</code>`;
  });
}

// Contenu d'une question : { text, img, opts:[A,B,C,D] }
export const emptyContent = () => ({ text: "", img: "", opts: ["", "", "", ""] });
export const hasContent = (c) => !!c && (!!(c.text || "").trim() || !!c.img || (c.opts || []).some((o) => (o || "").trim()));
export const isSafeImg = (u) => typeof u === "string" && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u);

export function questionHTML(c, num, mathFn, { reveal = false, answer = null } = {}) {
  const LET = ["A", "B", "C", "D"];
  const opts = (c.opts || []).map((o, i) => `<li class="opt${reveal && answer === LET[i] ? " good" : reveal ? " dim" : ""}"><b>${LET[i]}</b><span>${renderRich(o, mathFn)}</span></li>`).join("");
  return `<div class="qtitle">Question ${num}</div><div class="qtext">${renderRich(c.text, mathFn)}</div>`
    + (isSafeImg(c.img) ? `<img class="qimg" alt="" src="${c.img}">` : "")
    + (opts ? `<ul class="qopts">${opts}</ul>` : "");
}
