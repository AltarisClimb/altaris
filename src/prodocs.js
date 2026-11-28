/* ALTARIS™ — pièces justificatives des coachs : filigrane gravé avant l'envoi
   © 2026 ALTARIS™. All rights reserved.

   Le fichier d'origine ne quitte jamais l'appareil : on le dessine sur un
   canvas (un PDF est d'abord rendu en image par pdf.js, chargé seulement ici),
   on grave le filigrane par-dessus, et seule cette image JPEG est envoyée au
   bucket privé "pro-docs" (un dossier par personne). */
import { MAX_SIDE, PDF_MAX_PAGES, PDF_PAGE_WIDTH, checkProFile, fitSize, isPdf, stackLayout, watermarkGrid } from "./domain/proapp.js";
import { Remote } from "./remote.js";

const BUCKET = "pro-docs";
const LOCAL = new Map();          // mode local : chemin → URL d'objet

/* pdf.js (Apache-2.0, src/vendor/pdf.min.js) : ~1,4 Mo, chargé à la première pièce PDF. */
let _pdf = null;
function loadPdfJs(){
  if (_pdf) return _pdf;
  _pdf = new Promise((resolve, reject) => {
    if (globalThis.pdfjsLib) return resolve(globalThis.pdfjsLib);
    const s = document.createElement("script");
    s.src = "src/vendor/pdf.min.js";
    s.onload = () => {
      const lib = globalThis.pdfjsLib;
      if (!lib) return reject(new Error("pdf.js failed to load"));
      lib.GlobalWorkerOptions.workerSrc = "src/vendor/pdf.worker.min.js";
      resolve(lib);
    };
    s.onerror = () => { _pdf = null; reject(new Error("pdf.js failed to load")); };
    document.head.appendChild(s);
  });
  return _pdf;
}

function err(code){ const e = new Error(code); e.code = code; return e; }

function canvas(w, h){
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

/** Image (photo, scan) → canvas réduit, fond blanc (PNG transparents). */
async function imageCanvas(file){
  let src;
  try{ src = await createImageBitmap(file); }
  catch(e){
    /* Safari ancien : passer par <img>. Un HEIC non décodable finit ici en erreur. */
    src = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(err("decode")); };
      img.src = url;
    });
  }
  const { w, h } = fitSize(src.width, src.height, MAX_SIDE);
  const c = canvas(w, h), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.drawImage(src, 0, 0, w, h);
  if (src.close) src.close();
  return c;
}

/** PDF → ses premières pages rendues et empilées sur un seul canvas. */
async function pdfCanvas(file){
  const lib = await loadPdfJs();
  let doc;
  /* isEvalSupported: false — pas d'évaluation de code issu du PDF (la CSP l'interdit de toute façon). */
  try{ doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; }
  catch(e){ throw err(e && e.name === "PasswordException" ? "pdfLocked" : "decode"); }
  try{
    const n = Math.min(doc.numPages, PDF_MAX_PAGES), pages = [];
    for (let i = 1; i <= n; i++){
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: PDF_PAGE_WIDTH / base.width });
      const c = canvas(Math.round(vp.width), Math.round(vp.height)), g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      pages.push(c);
    }
    const lay = stackLayout(pages.map(p => ({ w: p.width, h: p.height })), 16);
    const out = canvas(lay.w, lay.h), g = out.getContext("2d");
    g.fillStyle = "#d0d4da"; g.fillRect(0, 0, lay.w, lay.h);
    lay.at.forEach((r, i) => g.drawImage(pages[i], r.x, r.y));
    return out;
  } finally { doc.destroy(); }
}

/** Grave le filigrane : texte répété en diagonale sur toute la surface, plus un bandeau en bas. */
function burn(c, label){
  const g = c.getContext("2d"), w = c.width, h = c.height;
  g.save();
  const probe = 100;
  g.font = "600 " + probe + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  const perPx = g.measureText(label).width / probe;
  const grid = watermarkGrid(w, h, perPx);
  g.font = "600 " + grid.font + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  g.textBaseline = "middle";
  g.translate(w / 2, h / 2);
  g.rotate(grid.angle);
  /* Contour sombre + remplissage clair : lisible sur fond blanc comme sur une photo sombre. */
  g.lineJoin = "round";
  g.lineWidth = Math.max(2, grid.font / 9);
  g.strokeStyle = "rgba(0,0,0,.28)";
  g.fillStyle = "rgba(255,255,255,.42)";
  for (const p of grid.pts){ g.strokeText(label, p.x, p.y); g.fillText(label, p.x, p.y); }
  g.restore();

  const band = Math.max(28, Math.round(grid.font * 1.8));
  g.fillStyle = "rgba(10,14,20,.78)";
  g.fillRect(0, h - band, w, band);
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  let size = Math.round(band * 0.46);
  g.font = "600 " + size + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  while (size > 9 && g.measureText(label).width > w - 24){ size--; g.font = "600 " + size + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif"; }
  g.fillText(label, 12, h - band / 2);
}

/** Fichier choisi → { blob (JPEG filigrané), url (aperçu) }. Erreurs : type, size, decode, pdfLocked. */
async function watermarkFile(file, label){
  const bad = checkProFile(file);
  if (bad) throw err(bad);
  const c = isPdf(file) ? await pdfCanvas(file) : await imageCanvas(file);
  burn(c, label);
  const blob = await new Promise(res => c.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw err("decode");
  return { blob, url: URL.createObjectURL(blob) };
}

/** Envoi dans le dossier de la personne ; renvoie le chemin. */
async function uploadProDoc(userId, blob){
  if (!Remote.client){
    const path = "local:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ".jpg";
    LOCAL.set(path, URL.createObjectURL(blob));
    return path;
  }
  return Remote.uploadMedia(userId, blob, "jpg", BUCKET);
}

/* La CSP n'ouvre img-src qu'à blob: et data: : on télécharge le fichier par l'API
   (connect-src) et on l'affiche par une URL d'objet, gardée le temps de la visite. */
const SHOWN = new Map();
async function proDocUrl(path){
  if (!path) return null;
  if (path.startsWith("local:")) return LOCAL.get(path) || null;
  if (SHOWN.has(path)) return SHOWN.get(path);
  try{
    const url = URL.createObjectURL(await Remote.downloadMedia(path, BUCKET));
    SHOWN.set(path, url);
    return url;
  }catch(e){ return null; }
}

/** Remplit les <img data-pro-doc="chemin"> sous root (liens temporaires d'une heure). */
function bindProDocs(root){
  (root || document).querySelectorAll("img[data-pro-doc]").forEach(async (img) => {
    if (img.dataset.bound) return;
    img.dataset.bound = "1";
    const url = await proDocUrl(img.dataset.proDoc);
    if (url) img.src = url; else img.alt = img.dataset.missing || "";
  });
}

export { BUCKET, bindProDocs, proDocUrl, uploadProDoc, watermarkFile };
