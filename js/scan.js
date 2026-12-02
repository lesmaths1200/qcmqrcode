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

/** Recadre (zoom numérique) la vidéo vers un canvas de travail, en gardant la résolution native de la zone. */
export function cropToWorkCanvas(source, vw, vh, zoom, cx, cy, maxSide, canvas) {
  const sw = vw / zoom, sh = vh / zoom;
  const sx = Math.min(Math.max(cx * vw - sw / 2, 0), vw - sw), sy = Math.min(Math.max(cy * vh - sh / 2, 0), vh - sh);
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const W = Math.round(sw * k), H = Math.round(sh * k);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  canvas.getContext("2d", { willReadFrequently: true }).drawImage(source, sx, sy, sw, sh, 0, 0, W, H);
  return canvas;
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
    this.zoom = 1; this.cx = 0.5; this.cy = 0.5; this.track = null; this.hwZoom = null;
  }
  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Caméra indisponible dans ce navigateur (HTTPS requis).");
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    this.track = this.stream.getVideoTracks()[0];
    try { const caps = this.track.getCapabilities ? this.track.getCapabilities() : {}; this.hwZoom = caps && caps.zoom ? caps.zoom : null; } catch (e) { this.hwZoom = null; }
    this.video.srcObject = this.stream;
    this.video.setAttribute("playsinline", ""); this.video.muted = true;
    await this.video.play();
    await loadZXing();
    this.running = true;
    this._loop();
  }
  /** Zoom : matériel si la caméra le permet (Android), sinon recadrage numérique. Retourne le zoom appliqué. */
  setZoom(z) {
    z = Math.min(5, Math.max(1, z));
    if (this.hwZoom && this.track) {
      const zz = Math.min(this.hwZoom.max, Math.max(this.hwZoom.min, z * this.hwZoom.min));
      this.track.applyConstraints({ advanced: [{ zoom: zz }] }).catch(() => { this.hwZoom = null; });
      this.zoom = 1; this.zoomShown = z; return z;
    }
    this.zoom = z; this.zoomShown = z;
    if (z === 1) { this.cx = 0.5; this.cy = 0.5; }
    return z;
  }
  /** Déplace la zone zoomée (fractions de l'image). */
  pan(dx, dy) { if (this.zoom > 1) { this.cx = Math.min(1, Math.max(0, this.cx + dx)); this.cy = Math.min(1, Math.max(0, this.cy + dy)); } }
  async _loop() {
    let last = performance.now();
    while (this.running) {
      const v = this.video;
      if (v.videoWidth) {
        cropToWorkCanvas(v, v.videoWidth, v.videoHeight, this.zoom, this.cx, this.cy, this.maxSide, this.canvas);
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
