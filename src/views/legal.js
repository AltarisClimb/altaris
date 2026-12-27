/* ALTARIS™ — lecteur des pages légales
   © 2026 ALTARIS™. All rights reserved.

   Mentions, conditions et confidentialité ont chacune une adresse (#legal/terms…),
   lisible sans compte et sans attendre le serveur. Le lecteur se pose par-dessus
   l'écran ou la fenêtre en cours : lire les conditions pendant l'inscription
   n'efface pas ce qui est déjà saisi. */
import { LEGAL_DRAFT, LEGAL_INFO, MIN_AGE, PLAN_PRICES, TERMS_VERSION } from "../config.js";
import { esc } from "../core.js";
import { LEGAL_DOCS, legalHtml, legalVars } from "../domain/legal.js";
import { LANG, t } from "../i18n/index.js";
import { ic } from "../ui/icons.js";

const PREFIX = "#legal/";
let back = null;                 // élément à refocaliser à la fermeture

function docFromHash(){
  const d = location.hash.startsWith(PREFIX) ? location.hash.slice(PREFIX.length) : "";
  return LEGAL_DOCS.includes(d) ? d : null;
}

/** Liens vers les trois pages (pied de page). */
function legalLinks(){
  return '<nav class="lgl-links noprint" aria-label="' + esc(t("lgl.pages")) + '">' + LEGAL_DOCS.map(d =>
    '<a href="' + PREFIX + d + '">' + esc(t("lgl." + d)) + '</a>').join("") + '</nav>';
}

function setBehind(inert){
  ["app", "modal-root"].forEach(id => { const el = document.getElementById(id); if (el) el.inert = inert; });
  document.documentElement.classList.toggle("lgl-open", inert);
}

function closeLegal(){
  const el = document.getElementById("lgl-pop");
  if (!el) return;
  el.remove();
  document.removeEventListener("keydown", onKey, true);
  setBehind(false);
  if (docFromHash()) history.replaceState(null, "", location.pathname + location.search);
  if (back && back.isConnected) back.focus({ preventScroll: true });
  back = null;
}
function onKey(e){ if (e.key === "Escape"){ e.stopPropagation(); closeLegal(); } }

function openLegal(doc){
  let el = document.getElementById("lgl-pop");
  if (!el){
    back = document.activeElement;
    el = document.createElement("div");
    el.id = "lgl-pop"; el.className = "lgl-pop";
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-lgl-close]")) return closeLegal();
      if (e.target.closest("[data-lgl-print]")) return window.print();
      /* D'une page à l'autre sans empiler l'historique : « Retour » ferme le lecteur. */
      const a = e.target.closest('a[href^="' + PREFIX + '"]');
      if (a){ e.preventDefault(); location.replace(a.getAttribute("href")); }
    });
    document.body.appendChild(el);
    document.addEventListener("keydown", onKey, true);
    setBehind(true);
  }
  const vars = legalVars({ info: LEGAL_INFO, prices: PLAN_PRICES, minAge: MIN_AGE, lang: LANG,
    todo: k => t("lgl.todo", { what: t("lgl.f." + k) }) });
  el.innerHTML = '<div class="lgl-doc" role="dialog" aria-modal="true" aria-labelledby="lgl-h">' +
    '<div class="lgl-bar noprint">' +
      '<nav class="lgl-tabs" aria-label="' + esc(t("lgl.pages")) + '">' + LEGAL_DOCS.map(d =>
        '<a href="' + PREFIX + d + '"' + (d === doc ? ' aria-current="page"' : '') + '>' + esc(t("lgl.s." + d)) + '</a>').join("") + '</nav>' +
      '<button type="button" class="btn icon sm ghost" data-lgl-close aria-label="' + esc(t("g.close")) + '">' + ic("x") + '</button>' +
    '</div>' +
    '<div class="lgl-scroll" tabindex="0"><article class="lgl-text">' +
      '<h1 id="lgl-h" tabindex="-1">' + esc(t("lgl." + doc)) + '</h1>' +
      '<p class="lgl-ver">ALTARIS™ · ' + esc(t("lgl.version", { version: TERMS_VERSION })) + '</p>' +
      (LEGAL_DRAFT ? '<div class="notice warn">' + ic("alert") + '<span>' + esc(t("lgl.draft")) + '</span></div>' : '') +
      legalHtml(t("lgl." + doc + ".body", vars)) +
      '<div class="noprint"><button type="button" class="btn sm" data-lgl-print>' + esc(t("g.print")) + '</button></div>' +
    '</article></div></div>';
  el.querySelector("#lgl-h").focus({ preventScroll: true });
}

function syncLegal(){ const d = docFromHash(); if (d) openLegal(d); else closeLegal(); }

if (typeof window !== "undefined" && window.addEventListener){
  window.addEventListener("hashchange", syncLegal);
  window.addEventListener("languagechange", () => { if (docFromHash()) syncLegal(); });
  if (docFromHash()) syncLegal();
}

export { legalLinks };
