/* ALTARIS™ — les deux langues ont exactement les mêmes clés
   © 2026 ALTARIS™. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fr from "../src/i18n/fr-FR.js";
import en from "../src/i18n/en-US.js";

test("fr-FR et en-US définissent les mêmes clés", () => {
  const f = Object.keys(fr), e = Object.keys(en);
  assert.deepEqual(f.filter(k => !(k in en)), [], "manquantes en en-US");
  assert.deepEqual(e.filter(k => !(k in fr)), [], "manquantes en fr-FR");
});

test("chaque catégorie d'exercice a un libellé", async () => {
  const { EX_CATS } = await import("../src/domain/exercises.js");
  assert.deepEqual(EX_CATS.filter(c => !fr["ex.cat." + c] || !en["ex.cat." + c]), []);
});

test("la langue automatique prend la première langue supportée du système", async () => {
  const { pickLang } = await import("../src/i18n/index.js");
  assert.equal(pickLang(["en-GB", "fr-FR"]), "en");
  assert.equal(pickLang(["de-DE", "en-US", "fr"]), "en");
  assert.equal(pickLang(["FR-ca"]), "fr");
  assert.equal(pickLang(["de-DE", "es-ES"]), "fr");
  assert.equal(pickLang([]), "fr");
  assert.equal(pickLang(undefined), "fr");
});

test("accord au singulier ou au pluriel selon le nombre", async () => {
  const { LANG, t } = await import("../src/i18n/index.js");
  const en = LANG === "en";
  assert.equal(t("td.weeks", { n: 1 }), en ? "1 week" : "1 semaine");
  assert.equal(t("td.weeks", { n: 10 }), en ? "10 weeks" : "10 semaines");
  assert.equal(t("td.weeks", { n: 0 }), en ? "0 weeks" : "0 semaine");
  assert.equal(t("ag.daySum", { s: 2, f: 1, b: 0 }), en ? "2 sessions, 1 open slot, 0 calls" : "2 séances, 1 disponibilité, 0 visio");
});

test("plus de « (s) » dans les textes, et des accords bien écrits", () => {
  for (const dict of [fr, en]) for (const [k, v] of Object.entries(dict)){
    assert.doesNotMatch(v, /\w\((s|x|es|ies)\)/, k);
    assert.doesNotMatch(v.replace(/\{\w+(\|[^|{}]*\|[^|{}]*)?\}/g, ""), /[{}|]/, k);
  }
});
