import { setRenderer } from "./bus.js";
import { $ } from "./core.js";
import { Session, Store } from "./data.js";
import { EXERCISES, fromRow, setDemos, setExercises } from "./domain/exercises.js";
import { LANG, t } from "./i18n/index.js";
import { Remote } from "./remote.js";
import { toast } from "./ui/feedback.js";
import { viewAuth, viewSetPassword } from "./views/auth.js";
import { viewCalendar, viewOverview } from "./views/climber.js";
import { viewExercises, viewProfile } from "./views/library.js";
import { bindMessages, viewMessages } from "./views/messages.js";
import { bindAgenda } from "./views/agenda.js";
import { viewOnboarding } from "./views/onboarding.js";
import { proGateActive, viewProGate } from "./views/pro.js";
import { bindProDocs } from "./prodocs.js";
import { TABS, View, legalFooter, tabAllowed, tabsBar, topbar, watermark } from "./views/shell.js";
import { viewAdmin, viewAthleteFile, viewFleet, viewInbox, viewPlanning } from "./views/staff.js";
import { bindTimer, updateLiveMetric, viewTests } from "./views/testing.js";
import { bindPlayer, resumePlayer, viewPlayer } from "./views/player.js";
import { bindHang, viewHang } from "./views/hang.js";
import { bindAvailGrids } from "./views/availgrid.js";
import { bindCallTimer, timerWidget } from "./views/calls.js";
import { viewToday } from "./views/today.js";
import { openContract } from "./views/contract.js";
/* Import à effet de bord : actions.js n'exporte rien que main utilise,
   mais il enregistre tous les écouteurs d'événements de l'application.
   Sans cette ligne l'interface s'affiche et ne répond à aucun clic. */
import "./actions.js";

/* ================================================================
   24. RENDER & BOOT
   ================================================================ */
let _rt = null;
function renderDebounced(){ clearTimeout(_rt); _rt = setTimeout(render, 140); }

function body(){
  /* Session pas encore connue : des blocs de chargement, pas de flash de l'écran de connexion. */
  if (Remote.enabled() && Remote.booting) return '<main><div class="sk" aria-busy="true"><i class="h"></i><i class="card"></i><i></i><i class="half"></i><i></i></div></main>';
  if (Remote.recovery) return viewSetPassword();
  const me = Session.live();
  if (!me) return viewAuth();
  /* Inscrit comme coach : vérification des pièces avant (ou au lieu de) l'espace grimpeur. */
  if (proGateActive(me) && !View.onb) return viewProGate(me);
  if (me.role === "climber" && View.onb) return viewOnboarding();
  if (View.hang) return viewHang();                                  // minuteur de suspension : par-dessus tout
  /* Séance guidée interrompue par la fermeture de l'appli : on la rouvre. */
  if (me.role === "climber" && resumePlayer(me)) setTimeout(() => toast(t("pl.resumed"), "good"), 0);
  if (View.player) return viewPlayer();                              // séance guidée : plein écran, sans onglets
  /* En mode Supabase, attendre la synchronisation : le profil peut venir d'un autre appareil. */
  if (me.role === "climber" && !(me.profile||{}).onboarded && !View.onb && (!Remote.client || Store.remoteSynced)){
    View.onb = { step:0, data: Object.assign({ sex:"x", discipline:"both", injuries:[], availability:[], goals:[] }, me.profile||{}) };
    return viewOnboarding();
  }
  if (!View.tab || !tabAllowed(me.role, View.tab)) View.tab = TABS[me.role][0][0];
  let inner = "";
  switch (View.tab){
    case "today":     inner = viewToday(me); break;
    case "overview":  inner = viewOverview(me); break;
    case "calendar":  inner = viewCalendar(me, false); break;
    case "tests":     inner = viewTests(me); break;
    case "exercises": inner = viewExercises(); break;
    case "messages":  inner = viewMessages(me); break;
    case "profile":   inner = viewProfile(me); break;
    case "athletes":  inner = View.athlete ? viewAthleteFile(me) : viewFleet(me); break;
    case "planning":  inner = viewPlanning(me); break;
    case "inbox":     inner = viewInbox(me); break;
    case "admin":     inner = viewAdmin(); break;
    default:          inner = viewOverview(me);
  }
  return tabsBar() + '<main>' + inner + '</main>';
}

function render(){
  if (!Store.ready) return;
  const app = $("#app");
  const act = document.activeElement;
  const fk = act && act.dataset ? act.dataset.fk : null;
  const selStart = act && typeof act.selectionStart === "number" ? act.selectionStart : null;
  const sy = window.scrollY;
  app.innerHTML = watermark() + topbar() + body() + timerWidget() + legalFooter();
  if (fk){
    const el = $('[data-fk="' + fk + '"]');
    if (el){ el.focus(); if (selStart != null){ try{ el.setSelectionRange(selStart, selStart); }catch(e){} } }
  }
  window.scrollTo(0, sy);
  if (View.runner){ bindTimer(); updateLiveMetric(); }
  if (View.player) bindPlayer();
  bindHang();
  bindAvailGrids(app);
  bindCallTimer();
  bindMessages();
  bindAgenda(Session.live());
  bindProDocs(app);
}

/* Le bus relie la couche de données au rendu sans créer de cycle. */
setRenderer(render);

/* Événements d'authentification survenus après le démarrage :
   déconnexion ailleurs (jeton révoqué) ou arrivée par un lien de réinitialisation. */
function onAuthEvent(event){
  if (event === "SIGNED_OUT" && Session.user){ Session.user = null; View.tab = null; View.athlete = null; render(); }
  if (event === "PASSWORD_RECOVERY") render();
}

/* Bibliothèque d'exercices depuis Supabase, avec une copie par utilisateur
   pour le mode hors ligne (au pied du mur, sans réseau). */
async function loadExercises(){
  if (!Remote.client || !Session.user) return;
  const key = "altaris.exercises." + Session.user.id;
  try{
    const rows = await Remote.exercises();
    setExercises(rows.map(fromRow));
    try{ localStorage.setItem(key, JSON.stringify(rows)); }catch(e){}
  }catch(e){
    try{ const rows = JSON.parse(localStorage.getItem(key) || "null"); if (rows) setExercises(rows.map(fromRow)); }catch(e2){}
  }
  try{ await Remote.loadAssignments(); }catch(e){ /* hors ligne : la liste d'affectations reste vide */ }
  /* Vidéos de démonstration : par id d'exercice (slug). */
  try{
    const rows = await Remote.exerciseDemos(), map = {};
    rows.forEach(r => { const e = EXERCISES.find(x => x.uuid === r.exercise_id); if (e) map[e.id] = r.path; });
    setDemos(map);
  }catch(e){}
  render();
}

/* boot */
(async function boot(){
  document.documentElement.setAttribute("lang", LANG === "en" ? "en-US" : "fr-FR");
  /* Ouverture depuis une notification : /?tab=messages, /?tab=calendar… */
  const wantTab = new URLSearchParams(location.search).get("tab");
  const billing = new URLSearchParams(location.search).get("billing");
  /* Liens des e-mails : /?contract=withdraw, /?contract=cancel. */
  const contract = new URLSearchParams(location.search).get("contract");
  if ((wantTab || contract) && !new URLSearchParams(location.search).get("token_hash")) history.replaceState(null, "", location.pathname + location.hash);
  await Store.init();
  if (Remote.enabled()){
    setExercises([]);                    // la bibliothèque vient du serveur, pas de la banque intégrée
    try{
      await Remote.init(onAuthEvent);
      const link = await Remote.consumeEmailLink();
      if (link === "confirmed") toast(t("auth.emailConfirmed"), "good");
      if (link === "expired") toast(t("auth.linkExpired"), "crit");
      if (await Session.restoreRemote() === "suspended") toast(t("auth.suspended"), "crit");
    }catch(e){ toast(t("auth.remoteDown"), "crit"); }
    Remote.booting = false;
    loadExercises();
    if (Session.user) Store.startRemote();
    /* Retour du paiement : le webhook met la formule à jour en quelques secondes. */
    if ((billing === "ok" || billing === "later") && Session.user){
      toast(t(billing === "ok" ? "pl.thanks" : "pl.thanksLater"), "good");
      setTimeout(() => Store.syncRemote(), 4000);
      setTimeout(() => Store.syncRemote(), 12000);
    }
  } else {
    Session.restore();
  }
  const me = Session.live();
  if (me) View.tab = wantTab && tabAllowed(me.role, wantTab) ? wantTab : TABS[me.role][0][0];
  render();
  if (contract && Remote.enabled()) openContract(contract);
})();


/* Progressive Web App — real offline support, CDC §7.
   Only registers over http(s); a file:// open stays a plain page. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

/* render() est le point d'entrée du rendu : data.js, actions.js et les vues
   l'appellent toutes. Les déclarations de fonction étant hoistées, le cycle
   d'imports qui en résulte est résolu par le moteur de modules. */
export { _rt, body, loadExercises, render, renderDebounced };
