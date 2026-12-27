/* ALTARIS™ — pages légales : mise en forme des textes
   © 2026 ALTARIS™. All rights reserved.

   Logique pure. Les textes (src/i18n/legal-*.js) utilisent un balisage réduit :
   « ## » titre, « - » liste, « -- » sous-liste, **gras**, [texte](adresse), et
   [[…]] pour une information encore à compléter. Tout est échappé avant la mise en forme. */
import { esc } from "../core.js";

const LEGAL_DOCS = ["notice", "terms", "privacy"];

/** Ce que le serveur accepte d'enregistrer comme version (même règle que handle_new_user). */
const VERSION_RE = /^[0-9A-Za-z._-]{1,32}$/;

function legalInline(s){
  return esc(s)
    /* Espaces insécables du français : « mot », mot : — jamais coupés en fin de ligne. */
    .replace(/« /g, "«\u00a0").replace(/ ([»:;!?])/g, "\u00a0$1")
    .replace(/\[\[([^\]]+)\]\]/g, '<mark class="lgl-todo">$1</mark>')
    /* Seulement nos pages et du https : une valeur de config ne peut pas créer d'autre lien. */
    .replace(/\[([^\]]+)\]\((#legal\/[a-z]+|https:\/\/[^\s)]+)\)/g, (m, label, url) =>
      '<a href="' + url + '"' + (url[0] === "#" ? "" : ' target="_blank" rel="noopener noreferrer"') + '>' + label + '</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function legalHtml(markup){
  let out = "", list = false;
  const end = () => { if (list){ out += "</ul>"; list = false; } };
  for (const raw of String(markup).split("\n")){
    const line = raw.trim();
    const li = /^(--?) (.*)$/.exec(line);
    if (li){
      if (!list){ out += "<ul>"; list = true; }
      out += (li[1] === "--" ? '<li class="sub">' : "<li>") + legalInline(li[2]) + "</li>";
      continue;
    }
    end();
    if (!line) continue;
    out += line.startsWith("## ") ? "<h2>" + legalInline(line.slice(3)) + "</h2>" : "<p>" + legalInline(line) + "</p>";
  }
  end();
  return out;
}

/** Valeur d'une information : texte, { fr, en }, ou "" si elle manque. */
function legalValue(v, lang){
  const s = v && typeof v === "object" ? v[lang] || v.fr || "" : v;
  return String(s || "").trim();
}

/** Variables des textes : informations de l'entreprise (ou mention « à compléter »), prix, âge. */
function legalVars({ info, prices, minAge, lang, todo }){
  const vars = {};
  for (const k in info) vars[k] = legalValue(info[k], lang) || "[[" + todo(k) + "]]";
  const price = (plan, period) => (prices[plan] && prices[plan][period]) || "—";
  return Object.assign(vars, {
    stdMonth: price("standard", "month"), stdYear: price("standard", "year"),
    preMonth: price("premium", "month"), preYear: price("premium", "year"), minAge: String(minAge)
  });
}

export { LEGAL_DOCS, VERSION_RE, legalHtml, legalInline, legalValue, legalVars };
