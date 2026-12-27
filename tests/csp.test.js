/* ALTARIS™ — la Content-Security-Policy de vercel.json reste cohérente avec le code
   © 2026 ALTARIS™. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { SUPABASE_URL } from "../src/config.js";

const root = new URL("..", import.meta.url);
const vercel = JSON.parse(readFileSync(new URL("vercel.json", root), "utf8"));
const csp = vercel.headers.flatMap(h => h.headers).find(h => h.key === "Content-Security-Policy").value;
const directive = (name) => (csp.split(";").map(s => s.trim()).find(s => s.startsWith(name + " ")) || "").split(/\s+/).slice(1);

test("la CSP autorise le projet Supabase de config.js (API et temps réel)", () => {
  if (!SUPABASE_URL) return;
  const host = new URL(SUPABASE_URL).host;
  const connect = directive("connect-src");
  assert.ok(connect.includes("https://" + host), "connect-src doit contenir https://" + host);
  assert.ok(connect.includes("wss://" + host), "connect-src doit contenir wss://" + host);
});

test("index.html ne contient aucun script inline (interdit par script-src 'self')", () => {
  const html = readFileSync(new URL("index.html", root), "utf8");
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(m => !/\bsrc=/.test(m[1]) || m[2].trim());
  assert.deepEqual(inline.map(m => m[0].slice(0, 60)), []);
  assert.deepEqual(directive("script-src"), ["'self'"]);
});

test("vidéos et vocaux : lecture depuis Supabase Storage, micro autorisé pour l'appli", () => {
  const media = directive("media-src");
  if (SUPABASE_URL) assert.ok(media.includes("https://" + new URL(SUPABASE_URL).host), "media-src doit contenir le projet Supabase");
  assert.ok(media.includes("blob:"), "media-src doit accepter blob: (aperçu local)");
  const perms = vercel.headers.flatMap(h => h.headers).find(h => h.key === "Permissions-Policy").value;
  assert.ok(perms.includes("microphone=(self)"), "le message vocal du coach a besoin du micro");
});

test("polices servies par le site : aucune adresse Google, fichiers et licences présents", () => {
  const read = f => readFileSync(new URL(f, root), "utf8");
  const css = read("src/ui/fonts.css");
  for (const [f, s] of Object.entries({ "index.html": read("index.html"), "sw.js": read("sw.js"), "vercel.json": csp,
    "fonts.css": css, "tokens.css": read("src/ui/tokens.css"), "components.css": read("src/ui/components.css") }))
    assert.doesNotMatch(s, /fonts\.googleapis\.com|fonts\.gstatic\.com/, f);
  assert.deepEqual(directive("font-src"), ["'self'"]);

  const dir = new URL("fonts/", root);
  const used = new Set([...css.matchAll(/url\("([^"]+)"\)/g)].map(m => new URL(m[1], new URL("src/ui/fonts.css", root)).href));
  const files = readdirSync(dir).filter(f => f.endsWith(".woff2")).map(f => new URL(f, dir).href);
  assert.deepEqual([...used].sort(), files.sort());

  // Chaque police de tokens.css est déclarée, avec sa licence
  for (const [, name] of read("src/ui/tokens.css").matchAll(/--(?:serif|sans|mono):"([^"]+)"/g)){
    assert.ok(css.includes(`font-family:"${name}"`), name);
    assert.match(read(`fonts/OFL-${name.toLowerCase().replace(/ /g, "-")}.txt`), /SIL OPEN FONT LICENSE/i);
  }
});
