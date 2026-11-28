/* ALTARIS™ — devenir coach : pièces justificatives et état de la demande
   © 2026 ALTARIS™. All rights reserved.

   Logique pure (testée sous Node). Le dessin du filigrane sur canvas et la
   lecture des PDF sont dans src/prodocs.js ; l'écran dans src/views/pro.js. */

/** Les deux pièces demandées, dans l'ordre d'affichage. */
const PRO_DOCS = ["card", "insurance"];

/** Ce que l'on accepte au choix du fichier (photo, scan ou PDF). */
const PRO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf";
const MAX_INPUT_BYTES = 20 * 1024 * 1024;      // fichier choisi, avant traitement
const MAX_SIDE = 2000;                         // plus grand côté de l'image envoyée (px)
const PDF_MAX_PAGES = 4;                       // pages d'un PDF gardées (empilées en une image)
const PDF_PAGE_WIDTH = 1240;                   // largeur de rendu d'une page de PDF (px)

const isPdf = (f) => !!f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""));
const isImage = (f) => !!f && (/^image\//.test(f.type || "") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || ""));

/** null si le fichier convient, sinon "type" ou "size". */
function checkProFile(f){
  if (!f) return "type";
  if (!isPdf(f) && !isImage(f)) return "type";
  if (f.size > MAX_INPUT_BYTES) return "size";
  return null;
}

/** Dimensions réduites pour que le plus grand côté ne dépasse pas max (jamais agrandies). */
function fitSize(w, h, max){
  const m = max || MAX_SIDE;
  const k = Math.min(1, m / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Pages de PDF (largeur, hauteur) empilées verticalement, séparées de gap px. */
function stackLayout(pages, gap){
  const g = gap || 0;
  let y = 0;
  const at = pages.map((p, i) => { const r = { x: 0, y, w: p.w, h: p.h }; y += p.h + (i < pages.length - 1 ? g : 0); return r; });
  return { w: Math.max(0, ...pages.map(p => p.w)), h: y, at };
}

/**
 * Filigrane : taille du texte et positions d'une grille couvrant toute l'image
 * une fois tournée de angle (radians). Les points sont dans le repère tourné,
 * centré sur l'image, et débordent pour qu'aucun coin ne reste vierge.
 */
function watermarkGrid(w, h, textWidthPerPx, angle){
  const font = Math.max(14, Math.round(Math.min(w, h) / 22));
  const stepX = Math.max(font * 4, Math.round(textWidthPerPx * font + font * 3));
  const stepY = Math.round(font * 4.2);
  const diag = Math.ceil(Math.hypot(w, h) / 2);
  const pts = [];
  let row = 0;
  for (let y = -diag; y <= diag; y += stepY, row++){
    const shift = row % 2 ? stepX / 2 : 0;          // rangées en quinconce
    for (let x = -diag - stepX; x <= diag; x += stepX) pts.push({ x: x + shift, y });
  }
  return { font, stepX, stepY, angle: angle == null ? -Math.PI / 6 : angle, pts };
}

/** Texte du filigrane, toujours avec la date : une copie ne sert qu'à cette vérification. */
function watermarkLabel(tpl, name, date){
  return String(tpl || "").replace("{name}", name || "").replace("{date}", date || "").replace(/\s+/g, " ").trim();
}

/** Demande la plus récente de cette personne (ou null). */
function latestApplication(apps, userId){
  return (apps || []).filter(a => a.user_id === userId)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
}

/** "none" | "pending" | "rejected" | "approved" : où en est la personne. */
function applicationState(apps, userId){
  const a = latestApplication(apps, userId);
  return a ? a.status : "none";
}

/** Demandes en attente, les plus anciennes d'abord (premier arrivé, premier servi). */
function pendingApplications(apps){
  return (apps || []).filter(a => a.status === "pending")
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

export { MAX_INPUT_BYTES, MAX_SIDE, PDF_MAX_PAGES, PDF_PAGE_WIDTH, PRO_ACCEPT, PRO_DOCS, applicationState, checkProFile, fitSize, isImage, isPdf,
  latestApplication, pendingApplications, stackLayout, watermarkGrid, watermarkLabel };
