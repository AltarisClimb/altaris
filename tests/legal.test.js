/* ALTARIS™ — pages légales et acceptation à l'inscription
   © 2026 ALTARIS™. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import fr from "../src/i18n/fr-FR.js";
import en from "../src/i18n/en-US.js";
import { LEGAL_DRAFT, LEGAL_INFO, MIN_AGE, PLAN_PRICES, TERMS_VERSION } from "../src/config.js";
import { LEGAL_DOCS, VERSION_RE, legalHtml, legalInline, legalVars } from "../src/domain/legal.js";
import { Remote } from "../src/remote.js";

const DICT = { fr, en };
const vars = (lang, info = LEGAL_INFO) => legalVars({ info, prices: PLAN_PRICES, minAge: MIN_AGE, lang, todo: k => "TODO " + k });
const used = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]);

test("chaque page existe dans les deux langues, avec les mêmes informations et les mêmes titres", () => {
  for (const d of LEGAL_DOCS){
    const a = fr[`lgl.${d}.body`], b = en[`lgl.${d}.body`];
    assert.deepEqual([...new Set(used(a))].sort(), [...new Set(used(b))].sort(), d);
    assert.equal(a.match(/^## /gm).length, b.match(/^## /gm).length, d + " : titres");
    assert.equal(a.match(/^--? /gm).length, b.match(/^--? /gm).length, d + " : listes");
  }
});

test("chaque information de config.js est utilisée et a un libellé ; aucune variable inconnue", () => {
  const all = new Set(LEGAL_DOCS.flatMap(d => used(fr[`lgl.${d}.body`])));
  const known = vars("fr");
  assert.deepEqual([...all].filter(k => !(k in known)), []);
  for (const k in LEGAL_INFO){
    assert.ok(all.has(k), k + " n'apparaît dans aucune page");
    for (const l of ["fr", "en"]) assert.ok(DICT[l]["lgl.f." + k], `lgl.f.${k} (${l})`);
  }
});

test("une information vide reste visible, une information remplie la remplace", () => {
  assert.match(legalInline(vars("fr", { company: "" }).company), /<mark class="lgl-todo">TODO company<\/mark>/);
  assert.equal(vars("en", { company: { fr: "A", en: "B" } }).company, "B");
  assert.equal(vars("en", { company: { fr: "A" } }).company, "A");
});

test("le bandeau « projet » reste tant qu'il manque une information", () => {
  const missing = Object.keys(LEGAL_INFO).filter(k => !vars("fr")[k] || vars("fr")[k].startsWith("[["));
  assert.ok(LEGAL_DRAFT || !missing.length, "à compléter : " + missing.join(", "));
});

test("la mise en forme échappe le HTML et n'accepte que nos liens", () => {
  const h = legalHtml('## A <b>\n- **x** <img src=x onerror=1>\n-- y\n[a](javascript:alert) [b](https://e.fr/?a=1&b=2) [c](#legal/terms)');
  assert.ok(!/<img|<b>|href="javascript/.test(h));
  assert.match(h, /<h2>A &lt;b&gt;<\/h2><ul><li><strong>x<\/strong>.*<li class="sub">y<\/li><\/ul>/);
  assert.match(h, /href="https:\/\/e\.fr\/\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"/);
  assert.match(h, /href="#legal\/terms">c</);
});

test("aucun balisage ne reste visible dans les pages", () => {
  for (const l of ["fr", "en"]) for (const d of LEGAL_DOCS){
    let s = DICT[l][`lgl.${d}.body`]; const v = vars(l);
    for (const k in v) s = s.split("{" + k + "}").join(v[k]);
    const text = legalHtml(s).replace(/<[^>]+>/g, "");
    assert.ok(!/\*\*|\]\(|\[\[|^#|[{}]/m.test(text), l + " " + d);
  }
});

test("aucune promesse chiffrée sur le risque de blessure", () => {
  for (const l of ["fr", "en"]) for (const d of LEGAL_DOCS)
    for (const line of DICT[l][`lgl.${d}.body`].split("\n"))
      assert.ok(!(/bless|injur/i.test(line) && /\d\s?%/.test(line)), line);
});

test("la version suit la règle du serveur", () => {
  assert.match(TERMS_VERSION, VERSION_RE);
  const sql = readFileSync(new URL("../supabase/migrations/20261012000000_terms_acceptance.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("'" + VERSION_RE.source + "'"));
});

test("l'inscription envoie la version acceptée et l'âge, et refuse sans acceptation", async () => {
  const before = Remote.client, loc = globalThis.location;
  let sent = null;
  globalThis.location = { origin: "https://x", pathname: "/" };
  Remote.client = { auth: { signUp: async (a) => { sent = a; return { data: { session: null }, error: null }; } } };
  try{
    const names = { first: "Lou", last: "MARTIN", full: "Lou MARTIN" };
    await assert.rejects(Remote.signUp("a@b.fr", "12345678", names, false));
    assert.equal(sent, null);
    await Remote.signUp("a@b.fr", "12345678", names, false, { version: TERMS_VERSION, minAge: MIN_AGE });
    assert.equal(sent.options.data.terms_version, TERMS_VERSION);
    assert.equal(sent.options.data.min_age, String(MIN_AGE));
  } finally { Remote.client = before; globalThis.location = loc; }
});
