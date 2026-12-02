// Lecture des QR codes (zxing-wasm, chargé via <script> classique : global ZXingWASM).
import { Stabilizer } from "./logic.js";

let ready = null;
export function loadZXing() {
  if (!ready) {
    ready = ZXingWASM.prepareZXingModule({
      overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? "vendor/zxing_reader.wasm" : prefix + p) },
      fireImmediately: true,
    });
  }
  return ready;
}

export async function readImageData(imageData, { fast = false } = {}) {
  await loadZXing();
  return ZXingWASM.readBarcodes(imageData, {
    formats: ["QRCode"], tryHarder: !fast, tryRotate: true, tryDownscale: true, maxNumberOfSymbols: 80,
  });
}

/** Dessine une source (image, canvas, vidéo) redimensionnée dans un canvas de travail. */
export function toWorkCanvas(source, w, h, maxSide, canvas) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  const c = canvas || document.createElement("canvas");
  const W = Math.round(w * s), H = Math.round(h * s);
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(source, 0, 0, W, H);
  return c;
}

export const COLORS = { ok: "#1a9850", stable: "#1a9850", instable: "#f59e0b", incertain: "#f59e0b", doublon: "#dc2626", inconnu: "#dc2626", miroir: "#9ca3af" };

/**
 * Superpose cadres + étiquettes.
 * items : [{ pos, color, label, dot }]
 */
export function drawOverlay(canvas, items) {
  const g = canvas.getContext("2d");
  const lw = Math.max(3, canvas.width / 380), fs = Math.max(15, canvas.width / 48);
  for (const it of items) {
    const p = it.pos;
    if (!p || !p.topLeft) continue;
    const pts = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft];
    g.lineWidth = lw; g.strokeStyle = it.color; g.fillStyle = it.color;
    g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.stroke();
    g.beginPath(); g.arc(p.topLeft.x, p.topLeft.y, lw * 2, 0, 7); g.fill();
    const cx = pts.reduce((s, q) => s + q.x, 0) / 4, cy = pts.reduce((s, q) => s + q.y, 0) / 4;
    g.font = `bold ${fs}px system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const tw = g.measureText(it.label).width + 10;
    g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(cx - tw / 2, cy - fs / 2 - 3, tw, fs + 6);
    g.fillStyle = "#000"; g.fillText(it.label, cx, cy);
  }
}

/** Lecture en direct depuis la caméra. onFrame(raw, canvas, stats) est appelé après chaque analyse. */
export class LiveScanner {
  constructor(video, canvas, onFrame, maxSide = 1920, fast = false) {
    this.video = video; this.canvas = canvas; this.onFrame = onFrame; this.maxSide = maxSide; this.fast = fast;
    this.running = false; this.stream = null; this.fps = 0;
  }
  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Caméra indisponible dans ce navigateur (HTTPS requis).");
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    this.video.srcObject = this.stream;
    this.video.setAttribute("playsinline", ""); this.video.muted = true;
    await this.video.play();
    await loadZXing();
    this.running = true;
    this._loop();
  }
  async _loop() {
    let last = performance.now();
    while (this.running) {
      const v = this.video;
      if (v.videoWidth) {
        toWorkCanvas(v, v.videoWidth, v.videoHeight, this.maxSide, this.canvas);
        const img = this.canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, this.canvas.width, this.canvas.height);
        let raw = [];
        try { raw = await readImageData(img, { fast: this.fast }); } catch (e) { console.error(e); }
        if (!this.running) break;
        const now = performance.now();
        this.fps = 0.8 * this.fps + 0.2 * (1000 / Math.max(1, now - last)); last = now;
        this.onFrame(raw, this.canvas, { fps: this.fps });
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
  }
  stop() {
    this.running = false;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

export { Stabilizer };
