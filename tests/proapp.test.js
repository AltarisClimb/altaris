/* ALTARIS™ — devenir coach : pièces, filigrane, état de la demande ; l'admin encadre comme un coach
   © 2026 ALTARIS™. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applicationState, checkProFile, fitSize, latestApplication, pendingApplications, stackLayout, watermarkGrid, watermarkLabel } from "../src/domain/proapp.js";
import { Access, Session, Store } from "../src/data.js";
import { resetStore } from "./_helpers.js";

test("pièces acceptées : photo ou PDF, 20 Mo au plus", () => {
  assert.equal(checkProFile({ type: "image/jpeg", size: 1e6 }), null);
  assert.equal(checkProFile({ type: "application/pdf", size: 1e6 }), null);
  assert.equal(checkProFile({ type: "", name: "Assurance.PDF", size: 1e6 }), null);
  assert.equal(checkProFile({ type: "", name: "carte.heic", size: 1e6 }), null);
  assert.equal(checkProFile({ type: "application/msword", name: "carte.doc", size: 1e3 }), "type");
  assert.equal(checkProFile({ type: "image/png", size: 21 * 1024 * 1024 }), "size");
  assert.equal(checkProFile(null), "type");
});

test("l'image envoyée est réduite, jamais agrandie", () => {
  assert.deepEqual(fitSize(4000, 3000, 2000), { w: 2000, h: 1500 });
  assert.deepEqual(fitSize(1500, 4500, 2000), { w: 667, h: 2000 });
  assert.deepEqual(fitSize(800, 600, 2000), { w: 800, h: 600 });
});

test("les pages d'un PDF sont empilées dans l'ordre", () => {
  const lay = stackLayout([{ w: 1240, h: 1754 }, { w: 1240, h: 877 }], 16);
  assert.equal(lay.w, 1240);
  assert.equal(lay.h, 1754 + 16 + 877);
  assert.deepEqual(lay.at.map(r => r.y), [0, 1770]);
});

test("le filigrane couvre toute l'image, coins compris", () => {
  const w = 1200, h = 800, g = watermarkGrid(w, h, 20);
  const cos = Math.cos(g.angle), sin = Math.sin(g.angle);
  /* Chaque coin de l'image, ramené dans le repère tourné, a un texte à moins d'un pas. */
  for (const [x, y] of [[-w/2, -h/2], [w/2, -h/2], [-w/2, h/2], [w/2, h/2], [0, 0]]){
    const rx = x * cos + y * sin, ry = -x * sin + y * cos;
    const near = g.pts.some(p => Math.abs(p.x - rx) <= g.stepX && Math.abs(p.y - ry) <= g.stepY);
    assert.ok(near, "coin (" + x + ", " + y + ") sans filigrane");
  }
  assert.ok(g.font >= 14);
});

test("le texte du filigrane porte le nom et la date", () => {
  assert.equal(watermarkLabel("ALTARIS · vérification coach · {name} · {date}", "Léa MARTIN", "28 novembre 2026"),
    "ALTARIS · vérification coach · Léa MARTIN · 28 novembre 2026");
});

test("état de la demande : la plus récente compte", () => {
  const apps = [
    { id: "a1", user_id: "u1", status: "rejected", created_at: "2026-11-01T10:00:00Z" },
    { id: "a2", user_id: "u1", status: "pending",  created_at: "2026-11-20T10:00:00Z" },
    { id: "a3", user_id: "u2", status: "pending",  created_at: "2026-11-10T10:00:00Z" }
  ];
  assert.equal(applicationState(apps, "u1"), "pending");
  assert.equal(latestApplication(apps, "u1").id, "a2");
  assert.equal(applicationState(apps, "u3"), "none");
  assert.deepEqual(pendingApplications(apps).map(a => a.id), ["a3", "a2"]);   // premier arrivé, premier servi
});

test("l'admin ne voit dans ses onglets de coach que ses propres grimpeurs", () => {
  resetStore();
  const put = (u) => { Store.data.users[u.id] = Object.assign({ status: "active", profile: {} }, u); };
  put({ id: "adm", name: "Admin", role: "admin" });
  put({ id: "k1", name: "Coach", role: "coach" });
  put({ id: "c1", name: "Mine", role: "climber", coachId: "adm" });
  put({ id: "c2", name: "Theirs", role: "climber", coachId: "k1" });
  put({ id: "c3", name: "Nobody", role: "climber", coachId: null });
  Session.user = Store.data.users.adm;
  assert.deepEqual(Access.climbers().map(c => c.id), ["c1"]);
  assert.ok(Access.canSee("c2"), "l'admin garde l'accès à toutes les fiches");
  Session.user = Store.data.users.k1;
  assert.deepEqual(Access.climbers().map(c => c.id), ["c2"]);
  Session.user = null;
});
