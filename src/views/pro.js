/* ALTARIS™ — devenir coach : envoi des pièces, suivi, décision de l'admin
   © 2026 ALTARIS™. All rights reserved.

   Un grimpeur (inscrit comme pro, ou plus tard depuis son profil) envoie sa
   carte professionnelle et son attestation d'assurance, filigranées sur
   l'appareil (src/prodocs.js). Un admin accepte ou refuse depuis l'onglet
   Admin ; accepter fait du compte un coach côté serveur. Mode Supabase seulement. */
import { $, esc, iso, today } from "../core.js";
import { Session, Store, audit } from "../data.js";
import { PRO_ACCEPT, PRO_DOCS, applicationState, latestApplication, pendingApplications, watermarkLabel } from "../domain/proapp.js";
import { fmtDate, relTime, t } from "../i18n/index.js";
import { render } from "../main.js";
import { bindProDocs, uploadProDoc, watermarkFile } from "../prodocs.js";
import { Remote } from "../remote.js";
import { Modal, toast } from "../ui/feedback.js";
import { ic } from "../ui/icons.js";
import { initials } from "./shell.js";

const LONG = { day: "numeric", month: "long", year: "numeric" };
const PATH = { card: "card_path", insurance: "insurance_path" };

/** La fonction est-elle disponible (Supabase configuré et migration appliquée) ? */
const proOn = () => !!Remote.client && Remote.proReady;

/** Écran « inscription coach » à montrer à la place de l'espace grimpeur ? */
function proGateActive(me){
  return !!me && me.role === "climber" && proOn() && Remote.wantsCoach();
}

function statusChip(status){
  const cls = status === "approved" ? "good" : status === "rejected" ? "crit" : "acc";
  return '<span class="chip ' + cls + '">' + esc(t("pro.st." + status)) + '</span>';
}

/* ---------------- envoi des deux pièces ---------------- */
function proApplyModal(){
  const me = Session.live(); if (!me || !proOn()) return;
  const label = watermarkLabel(t("pro.wm"), me.name, fmtDate(today(), LONG));
  const got = {};                         // card / insurance → { blob, url }
  const slot = (k) =>
    '<div class="pro-slot" data-slot="' + k + '">' +
      '<div class="between"><span class="stack" style="gap:2px"><b>' + esc(t("pro.doc." + k)) + '</b>' +
        '<span class="hint">' + esc(t("pro.doc." + k + "D")) + '</span></span>' +
        '<label class="btn sm">' + ic("plus") + '<span data-pick>' + esc(t("pro.choose")) + '</span>' +
          '<input type="file" accept="' + PRO_ACCEPT + '" data-file="' + k + '" hidden></label></div>' +
      '<div class="pro-prev" data-prev="' + k + '" hidden></div>' +
    '</div>';
  Modal.open({
    title: t("pro.applyTitle"),
    wide: true,
    body: '<div class="stack">' +
      '<p class="small muted" style="line-height:1.6">' + esc(t("pro.applyD")) + '</p>' +
      PRO_DOCS.map(slot).join("") +
      '<label class="f"><span class="lb">' + esc(t("pro.message")) + ' <span class="dim">(' + esc(t("g.optional")) + ')</span></span>' +
        '<textarea class="inp" id="pro-msg" rows="3" maxlength="1000" placeholder="' + esc(t("pro.messagePh")) + '"></textarea></label>' +
      '<div class="notice">' + ic("lock") + '<span><b>' + esc(t("pro.privacy")) + '</b><br>' + esc(t("pro.privacyD")) + '</span></div>' +
      '<div id="pro-err" class="notice crit" style="display:none">' + ic("alert") + '<span></span></div>' +
    '</div>',
    footer: '<button class="btn ghost" data-c>' + esc(t("g.cancel")) + '</button>' +
            '<button class="btn pri" id="pro-ok" disabled>' + ic("send") + esc(t("pro.send")) + '</button>',
    onMount(root){
      const ok = $("#pro-ok", root);
      const fail = (m) => { const e = $("#pro-err", root); e.style.display = m ? "flex" : "none"; $("span", e).textContent = m || ""; };
      const ready = () => { ok.disabled = !PRO_DOCS.every(k => got[k]); };
      $("[data-c]", root).onclick = () => Modal.close();
      root.querySelectorAll("[data-file]").forEach(inp => inp.onchange = async () => {
        const k = inp.dataset.file, f = inp.files && inp.files[0];
        if (!f) return;
        const prev = $('[data-prev="' + k + '"]', root), pick = $('[data-slot="' + k + '"] [data-pick]', root);
        fail(""); prev.hidden = false;
        prev.innerHTML = '<span class="dim small">' + esc(t("pro.processing")) + '</span>';
        if (got[k]) URL.revokeObjectURL(got[k].url);
        got[k] = null; ready();
        try{ got[k] = await watermarkFile(f, label); }
        catch(e){
          prev.hidden = true; inp.value = "";
          return fail(t("pro.err." + (["type", "size", "pdfLocked"].includes(e.code) ? e.code : "decode")));
        }
        /* Aperçu de ce qui sera envoyé, filigrane compris. */
        prev.innerHTML = '<img src="' + got[k].url + '" alt="' + esc(t("pro.doc." + k)) + '">' +
          '<span class="hint">' + esc(t("pro.previewD")) + '</span>';
        pick.textContent = t("pro.replace");
        ready();
      });
      ok.onclick = async () => {
        ok.disabled = true; fail("");
        ok.textContent = t("pro.sending");
        try{
          const paths = {};
          for (const k of PRO_DOCS) paths[k] = await uploadProDoc(me.id, got[k].blob);
          await Remote.applyCoach(paths.card, paths.insurance, $("#pro-msg", root).value.trim());
        }catch(e){
          ok.disabled = false; ok.innerHTML = ic("send") + esc(t("pro.send"));
          return fail(e && e.code === "23505" ? t("pro.err.pending") : t("er.saveFailed"));
        }
        PRO_DOCS.forEach(k => URL.revokeObjectURL(got[k].url));
        audit("coach_application", me.name);
        Modal.close();
        toast(t("pro.sent"), "good");
        render();
      };
    }
  });
}

/* ---------------- côté grimpeur : où en est ma demande ---------------- */
function stateText(me){
  const a = latestApplication(Remote.coachApps, me.id);
  const st = a ? a.status : "none";
  if (st === "pending") return esc(t("pro.pendingD", { date: fmtDate(iso(a.created_at), LONG) }));
  if (st === "rejected") return esc(t("pro.rejectedD")) + (a.reason ? '<br><b>' + esc(t("pro.reason")) + '</b> ' + esc(a.reason) : '');
  return esc(t("pro.noneD"));
}

/** Panneau du profil d'un grimpeur : « Devenir coach ». */
function proProfileSection(me){
  if (!proOn() || me.role !== "climber") return "";
  const st = applicationState(Remote.coachApps, me.id);
  return '<div class="panel pad stack sm">' +
    '<div class="between"><span class="eyebrow">' + esc(t("pro.title")) + '</span>' + (st === "none" ? '' : statusChip(st)) + '</div>' +
    '<p class="small muted" style="line-height:1.55">' + stateText(me) + '</p>' +
    (st === "pending" ? '' : '<div class="row tight noprint"><button class="btn sm' + (st === "none" ? ' pri' : '') + '" data-act="pro-apply">' +
      ic("shield") + esc(t(st === "rejected" ? "pro.again" : "pro.become")) + '</button></div>') +
  '</div>';
}

/** Inscrit comme pro : étapes de vérification, à la place de l'espace grimpeur. */
function viewProGate(me){
  const st = applicationState(Remote.coachApps, me.id);
  const step = (n, key, state) => '<li class="pro-step ' + state + '"><span class="pro-n">' + (state === "done" ? ic("check") : n) + '</span>' +
    '<span>' + esc(t(key)) + '</span></li>';
  return '<main><div class="stack lg" style="max-width:560px;margin:22px auto 0">' +
    '<div class="panel pad stack">' +
      '<div class="between"><span class="eyebrow acc">' + esc(t("pro.gateEyebrow")) + '</span>' + (st === "none" ? '' : statusChip(st)) + '</div>' +
      '<h2 style="margin:0">' + esc(t("pro.gateTitle", { name: me.name.split(" ")[0] })) + '</h2>' +
      '<ol class="pro-steps">' +
        step(1, "pro.step1", "done") +
        step(2, "pro.step2", st === "pending" ? "done" : "now") +
        step(3, "pro.step3", st === "pending" ? "now" : "") +
      '</ol>' +
      '<p class="small muted" style="line-height:1.6">' + stateText(me) + '</p>' +
      (st === "pending" ? '' : '<button class="btn pri wide" data-act="pro-apply">' + ic("shield") + esc(t(st === "rejected" ? "pro.again" : "pro.sendDocs")) + '</button>') +
    '</div>' +
    '<div class="panel pad stack sm"><p class="small muted" style="line-height:1.55;margin:0">' + esc(t("pro.meanwhileD")) + '</p>' +
      '<div class="row tight"><button class="btn sm" data-act="pro-skip">' + esc(t("pro.meanwhile")) + '</button>' +
      '<button class="btn sm ghost" data-act="signout">' + ic("out") + esc(t("g.signOut")) + '</button></div></div>' +
  '</div></main>';
}

/* ---------------- côté admin : demandes à examiner ---------------- */
function thumbs(a){
  return '<div class="pro-thumbs">' + PRO_DOCS.map(k =>
    '<button class="pro-thumb" data-act="pro-doc" data-v="' + esc(a[PATH[k]]) + '" title="' + esc(t("pro.doc." + k)) + '">' +
      '<img data-pro-doc="' + esc(a[PATH[k]]) + '" data-missing="' + esc(t("pro.missing")) + '" alt="' + esc(t("pro.doc." + k)) + '">' +
      '<span>' + esc(t("pro.doc." + k)) + '</span></button>').join("") + '</div>';
}

function person(a){
  const u = Store.get("users", a.user_id) || { name: "—", email: "" };
  return '<span class="row tight nowrap"><span class="avatar sm">' + esc(initials(u.name)) + '</span>' +
    '<span><b style="display:block">' + esc(u.name) + '</b><span class="dim tiny">' + esc(u.email || "") + '</span></span></span>';
}

function viewProRequests(){
  const pending = pendingApplications(Remote.coachApps);
  const done = (Remote.coachApps || []).filter(a => a.status !== "pending").slice(0, 20);
  return '<div class="stack lg">' +
    '<div class="sec-head"><div><span class="eyebrow acc">' + esc(t("role.admin.portal")) + '</span>' +
      '<h2>' + esc(t("pro.reqTitle")) + '</h2><p>' + esc(t("pro.reqD")) + '</p></div></div>' +
    (!proOn() ? '<div class="notice warn">' + ic("alert") + '<span>' + esc(t("pro.notReady")) + '</span></div>' :
    (pending.length ? pending.map(a =>
      '<div class="panel pad stack sm pro-card">' +
        '<div class="between">' + person(a) + '<span class="dim tiny">' + esc(t("pro.sentAgo", { when: relTime(Date.parse(a.created_at)) })) + '</span></div>' +
        (a.message ? '<p class="in-quote" style="margin:0">« ' + esc(a.message) + ' »</p>' : '') +
        thumbs(a) +
        '<div class="row tight noprint" style="justify-content:flex-end">' +
          '<button class="btn sm ghost" data-act="pro-reject" data-v="' + esc(a.id) + '" style="color:var(--crit)">' + ic("x") + esc(t("pro.reject")) + '</button>' +
          '<button class="btn sm pri" data-act="pro-approve" data-v="' + esc(a.id) + '">' + ic("check") + esc(t("pro.approve")) + '</button></div>' +
      '</div>').join("")
      : '<div class="panel"><div class="empty">' + ic("check") + '<div class="t">' + esc(t("pro.noneWaiting")) + '</div></div></div>') +
    (done.length ? '<div class="stack sm"><span class="eyebrow">' + esc(t("pro.history")) + '</span>' +
      '<div class="panel rows">' + done.map(a =>
        '<details class="pro-done"><summary class="rw">' + person(a) +
          '<span class="row tight">' + statusChip(a.status) + '<span class="dim tiny">' + esc(a.decided_at ? fmtDate(iso(a.decided_at), LONG) : "") + '</span></span></summary>' +
          '<div class="stack sm" style="padding:0 12px 12px">' +
            (a.reason ? '<p class="small" style="margin:0"><b>' + esc(t("pro.reason")) + '</b> ' + esc(a.reason) + '</p>' : '') +
            thumbs(a) + '</div></details>').join("") + '</div></div>' : '')) +
  '</div>';
}

/** Pièce en grand (l'admin) : téléchargée par l'API, affichée en blob:. */
function proDocModal(path){
  Modal.open({
    title: t("pro.docTitle"),
    wide: true,
    body: '<div class="pro-big"><img data-pro-doc="' + esc(path) + '" data-missing="' + esc(t("pro.missing")) + '" alt=""></div>',
    onMount(root){ bindProDocs(root); }
  });
}

async function decide(id, approve, reason){
  const a = (Remote.coachApps || []).find(x => x.id === id); if (!a) return false;
  const u = Store.get("users", a.user_id) || { name: "—" };
  try{ await Remote.decideCoach(id, approve, reason); }
  catch(e){ toast(t("er.saveFailed"), "crit"); return false; }
  audit(approve ? "coach_approved" : "coach_rejected", u.name);
  toast(t(approve ? "pro.approved" : "pro.rejected", { name: u.name }), "good");
  Store.syncRemote();                    // rôle relu depuis le serveur
  render();
  return true;
}

function proApproveModal(id){
  const a = (Remote.coachApps || []).find(x => x.id === id); if (!a) return;
  const u = Store.get("users", a.user_id) || { name: "—" };
  Modal.open({
    title: t("pro.approveTitle", { name: u.name }),
    body: '<div class="stack"><p class="small" style="line-height:1.6;margin:0">' + esc(t("pro.approveD")) + '</p></div>',
    footer: '<button class="btn ghost" data-c>' + esc(t("g.cancel")) + '</button>' +
            '<button class="btn pri" id="pa-ok">' + ic("check") + esc(t("pro.approve")) + '</button>',
    onMount(root){
      $("[data-c]", root).onclick = () => Modal.close();
      $("#pa-ok", root).onclick = async (e) => { e.currentTarget.disabled = true; if (await decide(id, true)) Modal.close(); else e.currentTarget.disabled = false; };
    }
  });
}

function proRejectModal(id){
  const a = (Remote.coachApps || []).find(x => x.id === id); if (!a) return;
  const u = Store.get("users", a.user_id) || { name: "—" };
  Modal.open({
    title: t("pro.rejectTitle", { name: u.name }),
    body: '<div class="stack">' +
      '<label class="f"><span class="lb">' + esc(t("pro.reason")) + '</span>' +
        '<textarea class="inp" id="pr-why" rows="3" maxlength="1000" placeholder="' + esc(t("pro.reasonPh")) + '"></textarea>' +
        '<span class="hint">' + esc(t("pro.reasonD")) + '</span></label></div>',
    footer: '<button class="btn ghost" data-c>' + esc(t("g.cancel")) + '</button>' +
            '<button class="btn danger" id="pr-ok">' + esc(t("pro.reject")) + '</button>',
    onMount(root){
      $("[data-c]", root).onclick = () => Modal.close();
      $("#pr-ok", root).onclick = async (e) => {
        e.currentTarget.disabled = true;
        if (await decide(id, false, $("#pr-why", root).value.trim())) Modal.close(); else e.currentTarget.disabled = false;
      };
    }
  });
}

/** Pastille de l'onglet Admin et ligne « À traiter ». */
function pendingCount(){ return proOn() ? pendingApplications(Remote.coachApps).length : 0; }

export { pendingCount, proApplyModal, proApproveModal, proDocModal, proGateActive, proOn, proProfileSection, proRejectModal, viewProGate, viewProRequests };
