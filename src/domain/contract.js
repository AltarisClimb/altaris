/* ALTARIS™ — contrat d'abonnement : ce que la personne peut encore faire
   © 2026 ALTARIS™. All rights reserved.

   Logique pure, sur les lignes de subscription_orders et subscription_notices.
   Le serveur impose les mêmes règles (give_notice) et calcule les dates
   (supabase/functions/_shared/contract.js) : ici, on décide seulement quoi montrer. */

const OVER = ["canceled", "incomplete_expired"];

/** Abonnement en cours d'après le statut Stripe du profil (un ancien abonnement terminé ne compte pas). */
function isSubscribed(status){ return !!status && ![...OVER, "incomplete"].includes(status); }

/** Date du jour à Paris : c'est elle qui compte pour les délais. */
function parisToday(now){
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(now || Date.now())).map(x => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}

/** Dernière déclaration de ce type pour ce contrat, ou null. */
function noticeOf(order, notices, kind){
  return (notices || []).filter(n => n.order_id === order.id && n.kind === kind)
    .sort((a, b) => (a.given_at < b.given_at ? 1 : -1))[0] || null;
}

/** Contrat à montrer : le dernier conclu. Une commande jamais payée n'est pas un contrat. */
function currentOrder(orders){
  return (orders || []).filter(o => o.concluded_at).sort((a, b) => (a.concluded_at < b.concluded_at ? 1 : -1))[0] || null;
}

function canWithdraw(order, notices, now){
  return !!order && !!order.withdraw_until && parisToday(now) <= order.withdraw_until && !noticeOf(order, notices, "withdrawal");
}

/** Résiliable : en cours, sans date de fin déjà fixée ni déclaration en cours de traitement. */
function canCancel(order, notices){
  if (!order || OVER.includes(order.status) || order.ends_at || noticeOf(order, notices, "withdrawal")) return false;
  const n = noticeOf(order, notices, "cancellation");
  return !n || !!n.settled_at;
}

/** Commandé sans démarrage immédiat, et le délai n'est pas passé : la formule n'est pas encore ouverte. */
function notStarted(order){ return !!order && order.start_now === false && order.status === "trialing"; }

/** Déclarations qu'une panne laisse en plan depuis plus d'une heure (les reprises n'ont pas suffi). */
function stuckNotices(notices, now){
  return (notices || []).filter(n => (!n.settled_at || !n.ack_sent_at || n.refund_status === "due") && (now || Date.now()) - Date.parse(n.given_at) > 3600000);
}

export { canCancel, canWithdraw, currentOrder, isSubscribed, noticeOf, notStarted, parisToday, stuckNotices };
