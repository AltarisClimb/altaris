/* ALTARIS™ — contrat d'abonnement : récapitulatif avant paiement, rétractation, résiliation
   © 2026 ALTARIS™. All rights reserved.

   Étapes imposées par le code de la consommation. Les libellés des boutons
   (« Renoncer au contrat ici », « Confirmer la rétractation », « Résilier votre contrat »,
   « Notification de la résiliation », « Commander avec obligation de paiement ») viennent
   de la loi : ne pas les changer sans relecture juridique (README §5). */
import { $, esc } from "../core.js";
import { Session, Store, audit } from "../data.js";
import { TERMS_VERSION } from "../config.js";
import { canCancel, canWithdraw, currentOrder, isSubscribed, noticeOf, notStarted } from "../domain/contract.js";
import { legalInline } from "../domain/legal.js";
import { LOC, t } from "../i18n/index.js";
import { render } from "../main.js";
import { Remote } from "../remote.js";
import { Modal, needField, toast } from "../ui/feedback.js";
import { ic } from "../ui/icons.js";

const PARIS = { timeZone: "Europe/Paris" };
const money = (cents, cur) => (cents / 100).toLocaleString(LOC(), { style: "currency", currency: (cur || "eur").toUpperCase() });
const LONG = { day: "numeric", month: "long", year: "numeric" };
/** Instant → « 27 décembre 2026 », et avec l'heure pour une déclaration. */
const first = (s) => LOC() === "fr-FR" ? s.replace(/^1 /, "1er ") : s;
const day = (iso) => first(new Date(iso).toLocaleDateString(LOC(), { ...LONG, ...PARIS }));
const dayOnly = (d) => first(new Date(d + "T12:00:00Z").toLocaleDateString(LOC(), { ...LONG, timeZone: "UTC" }));
const instant = (iso) => t("ct.at", { date: day(iso), time: new Date(iso).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit", ...PARIS }) });
const priceText = (o) => money(o.amount, o.currency) + t(o.period === "year" ? "pl.perYear" : "pl.perMonth");
const planText = (o) => "ALTARIS " + t("plan." + o.plan);
const line = (k, v) => '<div class="ct-l"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>';

const mine = () => currentOrder(Remote.orders.filter(x => Session.user && x.user_id === Session.user.id));
const mineNotices = () => Remote.notices;

/* ---------------- accès : pied de chaque écran, profil, e-mails ---------------- */
/** « Renoncer » pendant le délai, « Résilier » tant que le contrat court. Déconnecté : les deux, avec la marche à suivre. */
function contractLinks(){
  if (!Remote.enabled() || Remote.booting) return "";
  const me = Session.live(), o = me && mine();
  const known = !!o;
  const w = me ? canWithdraw(o, mineNotices()) : true;
  /* Abonné mais contrat pas encore chargé (hors ligne, ancien abonnement) : le lien reste. */
  const c = me ? (known ? canCancel(o, mineNotices()) : isSubscribed(me.subscriptionStatus)) : true;
  if (!w && !c) return "";
  const b = (k, label) => '<button type="button" data-act="contract" data-v="' + k + '">' + esc(t(label)) + '</button>';
  return '<nav class="lgl-links noprint" aria-label="' + esc(t("ct.title")) + '">' + (w ? b("withdraw", "ct.withdraw") : "") + (c ? b("cancel", "ct.cancel") : "") + '</nav>';
}

/** Carte du profil, quel que soit le rôle : un grimpeur devenu coach garde son contrat. */
function contractSection(){
  const o = Remote.client && mine(); if (!o) return "";
  const w = noticeOf(o, mineNotices(), "withdrawal"), c = noticeOf(o, mineNotices(), "cancellation");
  const mayW = canWithdraw(o, mineNotices()), mayC = canCancel(o, mineNotices());
  const end = o.ends_at ? line(t("ct.endsOn"), day(o.ends_at))
    : notStarted(o) ? line(t("ct.startsOn"), day(o.period_end))
    : o.period_end && !w ? line(t("ct.renewsOn"), day(o.period_end)) : "";
  return '<div class="panel pad stack sm"><span class="eyebrow">' + esc(t("ct.title")) + '</span>' +
    '<div class="ct-lines">' + line(t("ct.sub"), planText(o)) + line(t("ct.price"), priceText(o)) + line(t("ct.orderedOn"), day(o.concluded_at)) + end +
      (mayW ? line(t("ct.withdrawBy"), dayOnly(o.withdraw_until)) : "") +
      (o.start_now ? line(t("ct.askedOn"), day(o.requested_at)) : "") + '</div>' +
    (w ? statusOf(w, o) : c && (o.ends_at || !c.settled_at) ? statusOf(c, o) : "") +
    (mayW || mayC ? '<div class="row tight noprint">' +
      (mayW ? '<button class="btn sm" data-act="contract" data-v="withdraw">' + esc(t("ct.withdraw")) + '</button>' : '') +
      (mayC ? '<button class="btn sm" data-act="contract" data-v="cancel">' + esc(t("ct.cancel")) + '</button>' : '') + '</div>' : '') +
  '</div>';
}

/** Où en est une déclaration : reçue, montant, e-mail parti ou non. Rien n'est annoncé avant d'être fait. */
function statusOf(n, o){
  const p = [t(n.kind === "withdrawal" ? "ct.gotWithdraw" : "ct.gotCancel", { when: instant(n.given_at) })];
  if (n.kind === "withdrawal"){
    const by = dayOnly(new Date(Date.parse(n.given_at) + 14 * 86400000).toLocaleDateString("en-CA", PARIS));
    if (n.refund_status === "done") p.push(t("ct.refunded", { sum: money(n.refund_amount, o.currency) }));
    else if (n.settled_at) p.push(n.refund_amount > 0 ? t("ct.refundDue", { sum: money(n.refund_amount, o.currency), date: by }) : t("ct.refundNone"));
    else p.push(t("ct.refundSoon", { date: by }));
  } else if (n.settled_at) p.push(t("ct.endAt", { date: day(n.effective_at || o.ends_at) }));
  else p.push(t("ct.endSoon"));
  p.push(n.ack_sent_at ? t("ct.mailSent", { email: n.email }) : t("ct.mailWaiting", { email: n.email }));
  return '<div class="notice acc" role="status">' + ic("check") + '<span>' + p.map(esc).join("<br>") + '</span></div>';
}

/* ---------------- 1. récapitulatif avant le paiement ---------------- */
/** quote : { amount, currency, startsAt } lus chez Stripe à l'instant, jamais une copie. */
function checkoutModal(plan, period, quote, note){
  const price = money(quote.amount, quote.currency), year = period === "year", starts = day(quote.startsAt);
  Modal.open({
    title: t("ck.title"),
    body: '<div class="stack">' +
      (note ? '<div class="notice warn">' + ic("alert") + '<span>' + esc(note) + '</span></div>' : '') +
      '<div class="ct-lines">' +
        line(t("ct.sub"), "ALTARIS " + t("plan." + plan)) +
        line(t("ck.price"), price + t(year ? "pl.perYear" : "pl.perMonth")) +
        line(t("ck.term"), t(year ? "ck.termYear" : "ck.termMonth")) +
        line(t("ck.renewal"), t(year ? "ck.renewYear" : "ck.renewMonth", { price })) + '</div>' +
      '<p class="small muted">' + esc(t("plan." + plan + "D")) + '</p>' +
      '<label class="check"><input type="checkbox" id="ck-now"><span><span class="t">' + esc(t("ck.now")) + '</span></span></label>' +
      '<p class="small" id="ck-when" role="status"></p>' +
      '<div class="stack sm"><h4>' + esc(t("ck.withdrawT")) + '</h4><p class="small">' + legalInline(t("ck.withdrawD")) + '</p></div>' +
      '<div class="stack sm"><h4>' + esc(t("ck.cancelT")) + '</h4><p class="small">' + legalInline(t(year ? "ck.cancelYear" : "ck.cancelD")) + '</p></div>' +
      '<p class="small muted">' + legalInline(t("ck.terms")) + '</p>' +
      '<p class="small muted">' + esc(t("ck.promo")) + '</p>' +
    '</div>',
    footer: '<button class="btn ghost" data-c>' + esc(t("g.cancel")) + '</button>' +
            '<button class="btn pri" id="ck-ok">' + esc(t("ck.order")) + '</button>',
    onMount(root){
      const box = $("#ck-now", root), when = $("#ck-when", root), ok = $("#ck-ok", root);
      const say = () => { when.textContent = box.checked ? t("ck.whenNow", { price }) : t("ck.whenLater", { price, date: starts }); };
      box.onchange = say; say();
      $("[data-c]", root).onclick = () => Modal.close();
      ok.onclick = async () => {
        ok.disabled = true;
        try{
          const url = await Remote.checkout({ plan, period, startNow: box.checked, amount: quote.amount, termsVersion: TERMS_VERSION });
          audit("plan_checkout", plan);
          location.href = url;
        }catch(e){
          ok.disabled = false;
          if (e.message === "already") return toast(t("ck.already"), "crit");
          /* Le prix a changé entre-temps : nouveau récapitulatif, à valider de nouveau. */
          if (e.message === "price_changed") try{ return checkoutModal(plan, period, await Remote.quote(plan, period), t("ck.changed")); }catch(e2){}
          toast(t("ck.failed"), "crit");
        }
      };
    }
  });
}

/* ---------------- 2 et 3. rétractation et résiliation ---------------- */
let pending = null;                       // demandé avant d'être connecté : repris après la connexion
async function openContract(kind){
  if (kind !== "withdraw" && kind !== "cancel") return;
  const title = t(kind === "withdraw" ? "ct.withdraw" : "ct.cancel");
  const say = (msg) => Modal.open({ title,
    body: '<div class="stack"><p>' + esc(msg) + '</p><p class="small muted">' + legalInline(t("ct.other")) + '</p></div>',
    footer: '<button class="btn" data-c>' + esc(t("g.close")) + '</button>', onMount(root){ $("[data-c]", root).onclick = () => Modal.close(); } });
  const me = Session.live();
  if (!me){ pending = kind; return say(t("ct.signIn")); }
  pending = null;
  try{
    await Remote.loadOrders();
    /* Abonné avant l'existence des contrats dans l'application : on le retrouve chez Stripe. */
    if (isSubscribed(me.subscriptionStatus) && !canCancel(mine(), mineNotices()) && !(mine() && isSubscribed(mine().status))){ await Remote.syncContract(); await Remote.loadOrders(); }
  }catch(e){ return say(t("ct.unreachable")); }
  const o = mine();
  if (kind === "withdraw"){
    if (canWithdraw(o, mineNotices())) return declareModal("withdrawal", o, me);
    const n = o && noticeOf(o, mineNotices(), "withdrawal");
    return n ? receiptModal(n, o) : say(o ? t("ct.tooLate", { date: dayOnly(o.withdraw_until) }) : t("ct.none"));
  }
  if (canCancel(o, mineNotices())) return declareModal("cancellation", o, me);
  const n = o && (noticeOf(o, mineNotices(), "withdrawal") || noticeOf(o, mineNotices(), "cancellation"));
  return n ? receiptModal(n, o) : say(o && o.ends_at ? t("ct.endAt", { date: day(o.ends_at) }) : t("ct.none"));
}
/** Après la connexion : reprend la demande faite depuis l'écran de connexion ou un e-mail. */
function resumeContract(){ if (pending) openContract(pending); }

/** Formulaire (déjà rempli, modifiable), puis pour une résiliation la page récapitulative. */
function declareModal(kind, o, me, v){
  const wd = kind === "withdrawal", val = v || { name: me.name, email: me.email };
  const field = (id, k, value, extra) => '<label class="f"><span class="lb">' + esc(t(k)) + '</span><input class="inp" id="' + id + '" value="' + esc(value) + '" ' + extra + '></label>';
  Modal.open({
    title: t(wd ? "ct.withdraw" : "ct.cancel"),
    body: '<div class="stack">' +
      '<p>' + esc(wd ? t("wd.intro", { date: dayOnly(o.withdraw_until) }) : t("cn.intro")) + '</p>' +
      '<div class="ct-lines">' + line(t("ct.sub"), planText(o)) + line(t("ct.price"), priceText(o)) + line(t("ct.orderedOn"), day(o.concluded_at)) +
        line(t("ct.ref"), o.id) + (wd || !o.period_end ? '' : line(t("ct.endsOn"), day(o.period_end))) + '</div>' +
      field("ct-name", "ct.name", val.name, 'autocomplete="name" maxlength="200"') +
      field("ct-mail", "ct.mail", val.email, 'type="email" autocomplete="email" inputmode="email" maxlength="254"') +
      '<p class="small">' + esc(wd ? t(o.start_now ? "wd.owed" : "wd.full") : t("cn.effect")) + '</p>' +
      (!wd && canWithdraw(o, mineNotices()) ? '<div class="notice acc">' + ic("info") + '<span>' + esc(t("cn.orWithdraw", { date: dayOnly(o.withdraw_until) })) +
        ' <button type="button" class="link" data-wd>' + esc(t("ct.withdraw")) + '</button></span></div>' : '') +
    '</div>',
    /* « Fermer » et pas « Annuler », qui se confondrait avec la résiliation elle-même. */
    footer: '<button class="btn ghost" data-c>' + esc(t("g.close")) + '</button>' +
            '<button class="btn pri" id="ct-ok">' + esc(t(wd ? "wd.confirm" : "cn.next")) + '</button>',
    onMount(root){
      $("[data-c]", root).onclick = () => Modal.close();
      const sw = $("[data-wd]", root); if (sw) sw.onclick = () => declareModal("withdrawal", o, me);
      const ok = $("#ct-ok", root);
      ok.onclick = () => {
        const name = $("#ct-name", root), mail = $("#ct-mail", root);
        if (!name.value.trim()) return needField(name, t("ct.needName"));
        if (!/^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/.test(mail.value.trim())) return needField(mail, t("ct.needMail"));
        const x = { name: name.value.trim(), email: mail.value.trim() };
        if (wd) return send(kind, o, x, ok);
        recapModal(o, me, x);
      };
    }
  });
}

function recapModal(o, me, v){
  Modal.open({
    title: t("cn.recap"),
    body: '<div class="stack"><p>' + esc(t("cn.check")) + '</p>' +
      '<div class="ct-lines">' + line(t("ct.name"), v.name) + line(t("ct.mail"), v.email) + line(t("ct.sub"), planText(o)) + line(t("ct.ref"), o.id) +
        (o.period_end ? line(t("ct.endsOn"), day(o.period_end)) : '') + '</div>' +
      '<p class="small">' + esc(t("cn.effect")) + '</p></div>',
    footer: '<button class="btn ghost" data-e>' + esc(t("g.edit")) + '</button>' +
            '<button class="btn pri" id="cn-ok">' + esc(t("cn.confirm")) + '</button>',
    onMount(root){
      $("[data-e]", root).onclick = () => declareModal("cancellation", o, me, v);
      const ok = $("#cn-ok", root);
      ok.onclick = () => send("cancellation", o, v, ok);
    }
  });
}

async function send(kind, o, v, btn){
  btn.disabled = true;
  let n;
  try{ n = await Remote.giveNotice(o.id, kind, v.name, v.email); }
  catch(e){ btn.disabled = false; return toast(t(/period over/.test(e.message) ? "ct.over" : "ct.failed"), "crit"); }
  audit("contract_" + kind, o.id);
  try{ await Remote.loadOrders(); }catch(e){ /* la déclaration est enregistrée : l'écran se mettra à jour plus tard */ }
  receiptModal(n, currentOrder(Remote.orders.filter(x => x.id === o.id)) || o);
  render();
  Store.syncRemote();
}

function receiptModal(n, o){
  Modal.open({
    title: t(n.kind === "withdrawal" ? "wd.done" : "cn.done"),
    body: '<div class="stack">' + statusOf(n, o) +
      '<div class="ct-lines">' + line(t("ct.name"), n.name) + line(t("ct.sub"), planText(o)) + line(t("ct.ref"), o.id) + '</div>' +
      '<p class="small muted">' + esc(t("ct.kept")) + '</p></div>',
    footer: '<button class="btn pri" data-c>' + esc(t("g.close")) + '</button>',
    onMount(root){ $("[data-c]", root).onclick = () => Modal.close(); }
  });
}

/** Admin : une déclaration qui n'a pas abouti, avec ce qui bloque. */
function stuckModal(id){
  const n = Remote.notices.find(x => x.id === id), o = n && Remote.orders.find(x => x.id === n.order_id); if (!o) return;
  Modal.open({
    title: n.name,
    body: '<div class="stack"><p>' + esc(t("ct.stuckD")) + '</p>' + statusOf(n, o) +
      '<div class="ct-lines">' + line(t("ct.mail"), n.email) + line(t("ct.sub"), planText(o)) + line(t("ct.price"), priceText(o)) + line(t("ct.ref"), o.id) + '</div>' +
      (n.last_error ? '<p class="small muted">' + esc(t("ct.stuckError", { error: n.last_error })) + '</p>' : '') + '</div>',
    footer: '<button class="btn" data-c>' + esc(t("g.close")) + '</button>',
    onMount(root){ $("[data-c]", root).onclick = () => Modal.close(); }
  });
}

export { checkoutModal, contractLinks, contractSection, openContract, resumeContract, stuckModal };
