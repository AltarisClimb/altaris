// Dates and amounts of the subscription contracts (French code de la consommation).
// Pure, plain JS so Node's test runner covers it (tests/contract.test.js).
import { zonedInstant } from "./ics.js";

export const TZ = "Europe/Paris";
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const utc = (date) => Date.parse(date + "T00:00:00Z");
export const addDays = (date, n) => iso(utc(date) + n * DAY);

/** Calendar date in Paris of an instant (ms). */
export function parisDate(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}

/** Same day n months earlier, or the last day of that month when it is shorter. */
export function monthsBefore(date, n) {
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 - n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return first.getUTCFullYear() + "-" + pad(first.getUTCMonth() + 1) + "-" + pad(Math.min(d, last));
}

/** Easter Sunday (Gregorian calendar, Meeus/Jones/Butcher). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return y + "-" + pad(Math.floor(n / 31)) + "-" + pad((n % 31) + 1);
}
/** Public holidays in mainland France (code du travail, L3133-1). */
export function isHoliday(date) {
  if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].includes(date.slice(5))) return true;
  const e = easter(Number(date.slice(0, 4)));
  return [1, 39, 50].some((n) => addDays(e, n) === date);
}

/**
 * Last day to withdraw: 14 days, the first one being the day after the contract is formed;
 * a period ending on a Saturday, a Sunday or a public holiday runs until the next working day.
 */
export function withdrawUntil(concludedMs) {
  let d = addDays(parisDate(concludedMs), 14);
  while ([0, 6].includes(new Date(utc(d)).getUTCDay()) || isHoliday(d)) d = addDays(d, 1);
  return d;
}

/** Without the express request, the service (and the first payment) starts once the period is over.
 *  `slackMs`: how long the payment page stays open, since the contract is formed at the end of it. */
export function deferredStart(nowMs, slackMs) {
  return zonedInstant(addDays(withdrawUntil(nowMs + (slackMs || 0)), 1), "00:00", TZ);
}

/** Start and end (ms) of a Stripe subscription's current period, in old and recent API versions. */
export function periodOf(sub) {
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  const at = (k) => ((item && item[k]) || (sub && sub[k]) || 0) * 1000 || null;
  return { start: at("current_period_start"), end: at("current_period_end") };
}

/**
 * What goes back to a person who withdraws. They owe the service provided until then, in
 * proportion to the price, and only if they had expressly asked for it to start early.
 * Whole days only, and cents rounded down: any doubt is in their favour.
 */
export function refundOf({ paid, startNow, start, end, at }) {
  const total = start && end ? Math.round((end - start) / DAY) : 0;
  const used = startNow === true && total > 0 ? Math.min(total, Math.max(0, Math.floor((at - start) / DAY))) : 0;
  const owed = total ? Math.floor((paid * used) / total) : 0;
  return { owed, refund: paid - owed, used, total };
}

/** Splits a refund over the payments it comes from, latest first. */
export function spreadRefund(payments, amount) {
  const out = [];
  let left = amount;
  for (const p of payments) {
    const n = Math.min(left, p.amount);
    if (n > 0) out.push({ intent: p.intent, amount: n });
    left -= n;
  }
  return { parts: out, missing: left };
}

/** Last day to refuse a renewal: the day before it happens. */
export const renewalDeadline = (periodEndMs) => addDays(parisDate(periodEndMs), -1);

/**
 * Yearly reminder (L. 215-1): between three months and one month before the last day to refuse
 * the renewal. Sent from two months before, which leaves a month to retry. "late" = missed.
 */
export function reminderState(periodEndMs, nowMs) {
  const deadline = renewalDeadline(periodEndMs), today = parisDate(nowMs);
  return { deadline, state: today < monthsBefore(deadline, 2) ? "early" : today < monthsBefore(deadline, 1) ? "due" : "late" };
}
