/* ALTARIS™ — progression du grimpeur : semaine en cours, série de semaines actives
   © 2026 ALTARIS™. All rights reserved.

   Logique pure (aucun DOM) : l'écran « Aujourd'hui » et la fin de séance guidée
   s'en servent, les tests aussi. */
import { addDays, diffDays, today, weekStart } from "../core.js";

/** Séances d'entraînement (hors repos) d'une semaine : faites, prévues au total, minutes. */
function weekProgress(sessions, ws){
  const from = ws || weekStart(today()), to = addDays(from, 6);
  const inWeek = sessions.filter(s => s.type !== "rest" && s.date >= from && s.date <= to && s.status !== "missed");
  const done = inWeek.filter(s => s.status === "done");
  return {
    done: done.length,
    total: inWeek.length,
    minutes: done.reduce((n, s) => n + (s.actualMin || s.plannedMin || 0), 0),
    plannedMinutes: inWeek.reduce((n, s) => n + (s.status === "done" ? (s.actualMin || 0) : (s.plannedMin || 0)), 0)
  };
}

/** Nombre de semaines d'affilée avec au moins une séance faite. La semaine en
 *  cours compte si elle en a une ; sinon on part de la précédente (la série
 *  n'est pas perdue un lundi matin). */
function weekStreak(sessions, day){
  const d0 = day || today();
  const doneWeeks = new Set(sessions.filter(s => s.status === "done").map(s => weekStart(s.date)));
  let w = weekStart(d0);
  if (!doneWeeks.has(w)) w = addDays(w, -7);
  let n = 0;
  while (doneWeeks.has(w)){ n++; w = addDays(w, -7); }
  return n;
}

/** La séance à mettre en avant aujourd'hui : prévue aujourd'hui, sinon la prochaine. */
function focusSession(sessions, day){
  const d0 = day || today();
  const planned = sessions.filter(s => s.status === "planned" && s.type !== "rest")
    .sort((a, b) => (a.date + (a.time || "")) < (b.date + (b.time || "")) ? -1 : 1);
  return planned.find(s => s.date === d0) || planned.find(s => diffDays(s.date, d0) > 0) || null;
}

/** Séances passées restées « prévues » : à valider (14 derniers jours). */
function toValidate(sessions, day){
  const d0 = day || today();
  return sessions.filter(s => s.status === "planned" && s.type !== "rest" && diffDays(d0, s.date) > 0 && diffDays(d0, s.date) <= 14);
}

/* Séance guidée interrompue (appli fermée par le téléphone, page rechargée) :
   au-delà de 12 h on ne la reprend plus ; au-delà de 20 min d'absence, le temps
   passé hors de l'appli ne compte pas dans la durée de la séance. */
const RESUME_MAX = 12 * 3600000, AWAY_MIN = 20 * 60000;

/** État à reprendre à partir de la copie { savedAt, player }, ou null si elle ne sert plus. */
function resumeState(saved, now){
  const p = saved && saved.player, away = now - (saved && saved.savedAt);
  if (!p || !p.id || p.finished || !(away >= 0 && away <= RESUME_MAX)) return null;
  const tm = Object.assign({}, p.timer);
  if (tm.endAt && tm.endAt <= now){ tm.endAt = null; tm.left = tm.dur; }        // repos terminé entre-temps
  return Object.assign({}, p, { startedAt: p.startedAt + (away > AWAY_MIN ? away : 0), timer: tm });
}

/** Plus longue série de semaines d'affilée avec au moins une séance faite. */
function bestStreak(sessions){
  const weeks = [...new Set(sessions.filter(s => s.status === "done").map(s => weekStart(s.date)))].sort();
  let best = 0, run = 0, prev = null;
  for (const w of weeks){
    run = prev && addDays(prev, 7) === w ? run + 1 : 1;
    best = Math.max(best, run); prev = w;
  }
  return best;
}

/** Évolution par qualité entre le premier et le dernier bilan complet (scores 0–100). */
function qualityDeltas(assessments){
  const list = assessments.filter(a => a.status === "complete" && a.scores).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (list.length < 2) return [];
  const first = list[0], last = list[list.length - 1];
  return Object.keys(last.scores).filter(d => first.scores[d] != null)
    .map(d => ({ domain: d, from: first.scores[d], to: last.scores[d], delta: Math.round(last.scores[d] - first.scores[d]), since: first.date }))
    .sort((a, b) => b.delta - a.delta);
}

/**
 * Re-test : le dernier bilan complet date-t-il de plus de `every` jours (8 semaines par défaut) ?
 * { last (date ou null), next (date conseillée), due, days (jours depuis le dernier) }.
 * Sans aucun bilan : due, pour proposer le premier.
 */
function retestStatus(assessments, every, day){
  const d0 = day || today(), n = every || 56;
  const done = (assessments || []).filter(a => a.status === "complete").map(a => a.date).sort();
  const last = done[done.length - 1] || null;
  if (!last) return { last: null, next: d0, due: true, days: null, first: true };
  const next = addDays(last, n);
  return { last, next, due: next <= d0, days: diffDays(d0, last), first: false };
}

/* Badges : calculés à partir des données, rien n'est stocké. value/target pour
   afficher la progression de ceux qui ne sont pas encore gagnés. */
const BADGES = [
  ["first",     (x) => [x.done, 1]],
  ["ten",       (x) => [x.done, 10]],
  ["fifty",     (x) => [x.done, 50]],
  ["hours10",   (x) => [Math.floor(x.minutes / 60), 10]],
  ["fullWeek",  (x) => [x.fullWeek ? 1 : 0, 1]],
  ["streak4",   (x) => [x.best, 4]],
  ["streak12",  (x) => [x.best, 12]],
  ["guided5",   (x) => [x.guided, 5]],
  ["firstTest", (x) => [x.tests, 1]],
  ["progress",  (x) => [Math.max(0, x.bestDelta), 10]]
];
function badges(sessions, assessments){
  const done = sessions.filter(s => s.status === "done" && s.type !== "rest");
  const byWeek = {};
  sessions.filter(s => s.type !== "rest" && s.status !== "missed").forEach(s => {
    const w = weekStart(s.date); (byWeek[w] = byWeek[w] || { done: 0, total: 0 }).total++;
    if (s.status === "done") byWeek[w].done++;
  });
  const deltas = qualityDeltas(assessments || []);
  const x = {
    done: done.length,
    minutes: done.reduce((n, s) => n + (s.actualMin || s.plannedMin || 0), 0),
    fullWeek: Object.values(byWeek).some(w => w.total >= 2 && w.done === w.total),
    best: bestStreak(sessions),
    guided: done.filter(s => s.guided).length,
    tests: (assessments || []).filter(a => a.status === "complete").length,
    bestDelta: deltas.length ? deltas[0].delta : 0
  };
  return BADGES.map(([id, f]) => { const [value, target] = f(x); return { id, value: Math.min(value, target), target, earned: value >= target }; });
}

export { badges, bestStreak, focusSession, qualityDeltas, resumeState, retestStatus, toValidate, weekProgress, weekStreak };
