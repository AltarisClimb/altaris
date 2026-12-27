// E-mails of the subscription contracts: order confirmation, acknowledgement of a withdrawal,
// confirmation of a cancellation, reminder before a yearly renewal.
// Plain JS so Node's test runner covers it. Texts to be reviewed with the legal pages.
import { addDays, parisDate, renewalDeadline, TZ } from "./contract.js";

const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LOC = { fr: "fr-FR", en: "en-GB" };

export const money = (cents, currency, lang) =>
  new Intl.NumberFormat(LOC[lang], { style: "currency", currency: (currency || "eur").toUpperCase() }).format(cents / 100);
/** "2026-12-27" → "27 décembre 2026". */
export const dayText = (date, lang) =>
  new Date(date + "T12:00:00Z").toLocaleDateString(LOC[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .replace(/^1 (?=[a-zéû])/, "1er ");
/** Instant → "27 décembre 2026 à 14:05 (heure de Paris)". */
export function instantText(value, lang) {
  const ms = typeof value === "number" ? value : Date.parse(value);
  const time = new Date(ms).toLocaleTimeString(LOC[lang], { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  return dayText(parisDate(ms), lang) + (lang === "en" ? " at " + time + " (Paris time)" : " à " + time + " (heure de Paris)");
}

const T = {
  fr: {
    hello: (n) => "Bonjour" + (n ? " " + n : "") + ",", plan: { standard: "Standard", premium: "Premium" },
    per: { month: "par mois", year: "par an" }, ref: "Référence du contrat", sub: "Abonnement", price: "Prix", name: "Nom", mail: "E-mail pour la réponse",
    ordered: "Commandé le", keep: "Conservez cet e-mail.", terms: "Conditions d'utilisation et de vente",
    order: {
      subject: "Votre abonnement ALTARIS est confirmé", intro: "Votre commande est enregistrée. En voici le récapitulatif.",
      renew: { month: "Durée : un mois, renouvelé automatiquement chaque mois au prix en vigueur, sauf résiliation.",
        year: "Durée : un an, renouvelé automatiquement chaque année au prix en vigueur, sauf résiliation. Nous vous écrirons avant la date limite pour refuser le renouvellement." },
      promo: "Si vous avez utilisé un code promotionnel, le montant réellement payé figure sur la facture.",
      now: (d) => "Le " + d + ", vous avez demandé expressément que le service commence avant la fin du délai de rétractation. Si vous vous rétractez, vous devrez un montant proportionnel au service fourni jusque-là.",
      later: (d) => "Vous n'avez pas demandé un démarrage immédiat : le service commence, et le premier paiement est pris, le " + d + ".",
      wT: "Changer d'avis : 14 jours", w: (d) => "Vous pouvez vous rétracter sans motif jusqu'au " + d + " inclus.",
      wBtn: "Renoncer au contrat ici", form: "Vous pouvez aussi envoyer ce formulaire, ou toute déclaration claire :",
      f: (s) => ["À l'attention de " + s + " :", "Je vous notifie par la présente ma rétractation du contrat portant sur la prestation de services suivante : abonnement ALTARIS",
        "Commandé le :", "Nom du consommateur :", "Adresse du consommateur :", "Signature (uniquement en cas d'envoi sur papier) :", "Date :"],
      cT: "Résilier", c: "Vous pouvez résilier à tout moment, gratuitement et sans motif. La résiliation prend effet à la fin de la période payée.", cBtn: "Résilier votre contrat",
    },
    withdrawal: {
      subject: "Accusé de réception de votre rétractation", intro: (d) => "Nous avons bien reçu votre rétractation le " + d + ".",
      what: "Contenu de votre déclaration", text: "Je renonce au contrat d'abonnement ALTARIS désigné ci-dessous.",
      due: (m, d) => "Remboursement : " + m + ", sur la carte utilisée pour le paiement, au plus tard le " + d + ".",
      soon: (d) => "Les sommes à vous rembourser le seront sur la carte utilisée pour le paiement, au plus tard le " + d + ".",
      owed: "Ce montant tient compte du service fourni jusqu'à votre rétractation, puisque vous aviez demandé un démarrage immédiat.",
      none: "Aucun paiement n'a été pris : il n'y a rien à rembourser.",
      end: "Votre abonnement est arrêté. Votre compte et votre historique sont conservés.",
    },
    cancellation: {
      subject: "Votre résiliation est confirmée", intro: (d) => "Nous avons bien reçu votre notification de résiliation le " + d + ".",
      end: (d) => "Votre contrat prend fin le " + d + ".",
      effect: "Vous gardez l'accès jusqu'à cette date. Aucun nouveau paiement ne sera pris. Ensuite, l'entraînement se ferme ; votre compte et votre historique sont conservés.",
    },
    reminder: {
      subject: (d) => "Votre abonnement annuel ALTARIS : à décider avant le " + d,
      intro: (d, m) => "Votre abonnement annuel se renouvelle automatiquement pour un an le " + d + ", au prix de " + m + ".",
      box: (d) => "Date limite pour refuser le renouvellement : " + d + " inclus.",
      how: "Si vous ne souhaitez pas le renouveler, résiliez avant cette date, gratuitement et sans motif. Si vous souhaitez continuer, vous n'avez rien à faire.",
      btn: "Résilier votre contrat",
    },
  },
  en: {
    hello: (n) => "Hello" + (n ? " " + n : "") + ",", plan: { standard: "Standard", premium: "Premium" },
    per: { month: "per month", year: "per year" }, ref: "Contract reference", sub: "Subscription", price: "Price", name: "Name", mail: "Email for the reply",
    ordered: "Ordered on", keep: "Please keep this email.", terms: "Terms of use and sale",
    order: {
      subject: "Your ALTARIS subscription is confirmed", intro: "Your order is recorded. Here is the summary.",
      renew: { month: "Term: one month, renewed automatically every month at the price then in force, unless you cancel.",
        year: "Term: one year, renewed automatically every year at the price then in force, unless you cancel. We will write to you before the last date for refusing the renewal." },
      promo: "If you used a promotion code, the amount actually paid is on the invoice.",
      now: (d) => "On " + d + ", you expressly asked for the service to start before the end of the withdrawal period. If you withdraw, you will owe an amount in proportion to the service provided until then.",
      later: (d) => "You did not ask for an immediate start: the service starts, and the first payment is taken, on " + d + ".",
      wT: "Changing your mind: 14 days", w: (d) => "You can withdraw without giving a reason until the end of " + d + ".",
      wBtn: "Withdraw from contract here", form: "You can also send this form, or any clear statement:",
      f: (s) => ["To " + s + ":", "I hereby give notice that I withdraw from my contract for the following service: ALTARIS subscription",
        "Ordered on:", "Name of the consumer:", "Address of the consumer:", "Signature (only if sent on paper):", "Date:"],
      cT: "Cancelling", c: "You can cancel at any time, free of charge and without giving a reason. Cancellation takes effect at the end of the period paid for.", cBtn: "Cancel your contract",
    },
    withdrawal: {
      subject: "We have received your withdrawal", intro: (d) => "We received your withdrawal on " + d + ".",
      what: "Content of your statement", text: "I withdraw from the ALTARIS subscription contract identified below.",
      due: (m, d) => "Refund: " + m + ", to the card used for the payment, by " + d + " at the latest.",
      soon: (d) => "Any amount due to you will be refunded to the card used for the payment, by " + d + " at the latest.",
      owed: "This amount takes into account the service provided until you withdrew, as you had asked for an immediate start.",
      none: "No payment was taken: there is nothing to refund.",
      end: "Your subscription has stopped. Your account and your history are kept.",
    },
    cancellation: {
      subject: "Your cancellation is confirmed", intro: (d) => "We received your notice of cancellation on " + d + ".",
      end: (d) => "Your contract ends on " + d + ".",
      effect: "You keep access until then. No further payment will be taken. After that, training closes; your account and your history are kept.",
    },
    reminder: {
      subject: (d) => "Your yearly ALTARIS subscription: decide before " + d,
      intro: (d, m) => "Your yearly subscription renews automatically for one year on " + d + ", at " + m + ".",
      box: (d) => "Last day to refuse the renewal: " + d + ".",
      how: "If you do not want to renew it, cancel by that date, free of charge and without giving a reason. If you want to continue, there is nothing to do.",
      btn: "Cancel your contract",
    },
  },
};

/** Blocks → { text, html }. A block is a string, or { h }, { li: [] }, { box }, { btn: [label, url] }, { small }. */
function layout(blocks) {
  const list = blocks.filter(Boolean);
  const text = list.map((b) => typeof b === "string" ? b : b.h ? b.h.toUpperCase() : b.li ? b.li.map((x) => "- " + x).join("\n")
    : b.box ? "*** " + b.box + " ***" : b.btn ? b.btn[0] + " : " + b.btn[1] : b.small).join("\n\n");
  const html = '<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;max-width:560px;margin:0 auto;color:#0B1220">' +
    '<p style="letter-spacing:.3em;font-size:12px;color:#0E7490;font-weight:700">ALTARIS</p>' +
    list.map((b) => typeof b === "string" ? "<p>" + escH(b) + "</p>"
      : b.h ? '<h2 style="font-size:17px;margin:24px 0 6px">' + escH(b.h) + "</h2>"
      : b.li ? '<ul style="padding-left:20px">' + b.li.map((x) => "<li>" + escH(x) + "</li>").join("") + "</ul>"
      : b.box ? '<p style="border:2px solid #0B1220;padding:14px 16px;font-size:17px;font-weight:700">' + escH(b.box) + "</p>"
      : b.btn ? '<p style="margin:18px 0"><a href="' + escH(b.btn[1]) + '" style="background:#0E7490;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">' + escH(b.btn[0]) + "</a></p>"
      : '<p style="font-size:13px;color:#556">' + escH(b.small) + "</p>").join("") + "</div>";
  return { text, html };
}

/**
 * kind: "order" | "withdrawal" | "cancellation" | "reminder".
 * seller: name and contact details for the withdrawal form (secret SELLER_IDENTITY).
 * price (reminder): { amount, currency } of the next period.
 */
export function contractMail(kind, { order, notice, name, lang: l, site, seller, price }) {
  const lang = l === "en" ? "en" : "fr", t = T[lang], k = t[kind], day = (v) => dayText(parisDate(Date.parse(v)), lang);
  const paid = money(order.amount, order.currency, lang) + " " + t.per[order.period];
  const contract = [t.sub + " : ALTARIS " + t.plan[order.plan] + " (" + paid + ")", t.ordered + " : " + day(order.concluded_at), t.ref + " : " + order.id];
  const links = { withdraw: site + "/?contract=withdraw", cancel: site + "/?contract=cancel" };
  let subject = k.subject, blocks;
  if (kind === "order") {
    blocks = [k.intro, { li: contract }, k.renew[order.period], k.promo,
      order.start_now ? k.now(instantText(order.requested_at, lang)) : order.start_now === false && order.period_end ? k.later(day(order.period_end)) : null,
      { h: k.wT }, k.w(dayText(order.withdraw_until, lang)), { btn: [k.wBtn, links.withdraw] }, k.form, { li: k.f(seller || "ALTARIS") },
      { h: k.cT }, k.c, { btn: [k.cBtn, links.cancel] }, { small: t.terms + " : " + site + "/#legal/terms" }];
  } else if (kind === "withdrawal") {
    const by = dayText(addDays(parisDate(Date.parse(notice.given_at)), 14), lang);
    blocks = [k.intro(instantText(notice.given_at, lang)), { h: k.what }, k.text,
      { li: [t.name + " : " + notice.name, t.mail + " : " + notice.email, ...contract] }, k.end,
      !notice.settled_at ? k.soon(by) : notice.refund_amount > 0 ? k.due(money(notice.refund_amount, order.currency, lang), by) : order.start_now ? null : k.none,
      notice.settled_at && notice.refund_amount > 0 && order.start_now ? k.owed : null];
  } else if (kind === "cancellation") {
    blocks = [k.intro(instantText(notice.given_at, lang)), { box: k.end(day(notice.effective_at)) }, k.effect,
      { li: [t.name + " : " + notice.name, ...contract] }];
  } else {
    const limit = dayText(renewalDeadline(Date.parse(order.period_end)), lang);
    subject = k.subject(limit);
    blocks = [k.intro(day(order.period_end), money(price.amount, price.currency, lang)), { box: k.box(limit) }, k.how, { btn: [k.btn, links.cancel] }, { li: contract }];
  }
  const text = lang === "en" ? (s) => s.replace(/ : /g, ": ") : (s) => s;
  const out = layout([t.hello(name), ...blocks, kind === "reminder" ? null : { small: t.keep }]);
  return { subject, text: text(out.text), html: text(out.html) };
}
