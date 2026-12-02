import { questionHTML, renderRich } from "./rich.js";
export function mathFn(tex, display) {
  if (!window.katex) return null;
  try { return window.katex.renderToString(tex, { displayMode: display, throwOnError: true, trust: false, maxExpand: 1000, maxSize: 20 }); } catch (e) { return null; }
}
export const rich = (t) => renderRich(t, mathFn);
export const qHTML = (c, n, opt) => questionHTML(c, n, mathFn, opt);
