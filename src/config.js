/* ALTARIS™ — connexion Supabase
   © 2026 ALTARIS™. All rights reserved.

   Renseigner les deux valeurs de Settings → API du projet Supabase.
   La clé « anon » est publique par conception : c'est la RLS qui protège
   les données. Ne jamais mettre ici la clé service_role.
   Laissées vides, l'application reste en mode local (code PIN). */
const SUPABASE_URL = "https://bunfdvzedeosliwylbzn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ncC6RsMSSBbpIeWLfD_csg_7vk_uCZh";

/* Clé publique VAPID des notifications (Web Push). Elle se génère avec
   `npx web-push generate-vapid-keys` ; la clé privée va dans les secrets
   Supabase (VAPID_PRIVATE_KEY), jamais ici. Vide = notifications désactivées. */
const VAPID_PUBLIC_KEY = "";

/* Prix affichés dans la comparaison des formules, par période (texte libre).
   Les vrais montants sont ceux de Stripe (secrets STRIPE_PRICE_*). */
const PLAN_PRICES = {
  standard: { month: "9,90 €", year: "99 €" },
  premium:  { month: "49 €",   year: "490 €" }
};

/* ---------------- Pages légales (mentions, conditions, confidentialité) ----------------
   Les textes sont dans src/i18n/legal-fr.js et legal-en.js. Ce sont des PROJETS, à faire
   relire par un professionnel du droit avant la mise en vente.

   TERMS_VERSION est enregistrée par le serveur avec la date quand une personne crée son
   compte (table terms_acceptances) : à changer à chaque modification des conditions.
   LEGAL_DRAFT affiche le bandeau « projet » ; un test refuse de le retirer tant qu'il
   reste une information vide ci-dessous. */
const TERMS_VERSION = "2026-12-27-projet-2";
const LEGAL_DRAFT = true;
/* Âge minimum déclaré à l'inscription : 18 ans, décidé le 27/12/2026. Le baisser demande
   d'abord un parcours d'accord des parents (voir README §7). */
const MIN_AGE = 18;

/* Vide = « [À compléter : …] » surligné dans les pages. Une valeur est un texte, ou
   { fr: "…", en: "…" } quand elle change selon la langue. Ne rien inventer ici. */
const LEGAL_INFO = {
  company: "",          // raison sociale (ou nom + « EI »)
  form: "",             // forme juridique et capital social
  address: "",          // siège social
  registry: "",         // SIREN / SIRET, ville du RCS
  vat: "",              // n° de TVA intracommunautaire, ou « non applicable »
  email: "",            // adresse de contact des clients
  phone: "",            // téléphone de contact
  director: "",         // directeur ou directrice de la publication
  hostPhone: "",        // téléphone de l'hébergeur (Vercel n'en publie pas)
  trademark: "",        // titulaire et numéro de la marque ALTARIS
  privacyContact: "",   // DPO, ou contact pour les données personnelles
  mediator: "",         // médiateur de la consommation : nom, adresse, site
  priceTax: "",         // « toutes taxes comprises », ou mention de TVA non applicable
  /* Où se trouvent « Renoncer au contrat ici » et « Résilier votre contrat » (src/views/contract.js). */
  withdrawWhere: { fr: "en bas de chaque écran et dans votre profil, « Mon contrat », pendant tout le délai ; le lien figure aussi dans l'e-mail de confirmation",
                   en: "at the bottom of every screen and in your profile, under “My contract”, for the whole period; the link is also in the confirmation email" },
  cancelWhere:   { fr: "« Résilier votre contrat », en bas de chaque écran et dans votre profil, « Mon contrat »",
                   en: "“Cancel your contract”, at the bottom of every screen and in your profile, under “My contract”" },
  conformityBox: "",    // encadré légal de garantie de conformité (code de la consommation)
  coachStatus: "",      // statut des coachs : salariés, indépendants… et leur rôle RGPD
  dbRegion: "",         // région du projet Supabase (Paris, Francfort…)
  smtp: "",             // prestataire des e-mails de compte (confirmation, mot de passe)
  transferCalls: "",    // garantie de transfert hors UE pour les visios (8x8, Jitsi)
  transferFonts: "",    // garantie de transfert hors UE pour les polices (Google)
  keepInactive: "",     // durée avant suppression d'un compte inactif
  keepMessages: "",     // durée de conservation des messages et fichiers
  keepProDocs: "",      // durée de conservation des pièces des coachs
  keepLogs: "",         // durée des journaux techniques et d'envoi
  keepBackups: "",      // durée des sauvegardes
  keepProof: ""         // durée de conservation de la preuve d'acceptation
};

export { LEGAL_DRAFT, LEGAL_INFO, MIN_AGE, PLAN_PRICES, SUPABASE_ANON_KEY, SUPABASE_URL, TERMS_VERSION, VAPID_PUBLIC_KEY };
