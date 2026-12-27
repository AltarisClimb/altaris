# ALTARIS™ Pro Platform — paquet de déploiement

© 2026 ALTARIS™. All rights reserved. Registered Trademark.
Confidential and Proprietary Systems.

---

## 1. Ce que contient ce dossier

```
index.html              coquille : métadonnées, feuilles de style, point de montage
src/
  main.js               amorçage et boucle de rendu
  bus.js                relie la couche de données au rendu sans cycle d'imports
  core.js               helpers DOM, dates, arithmétique
  config.js             URL + clé publique Supabase (vide = mode local)
  remote.js             client Supabase : connexion, profils, exercices, affectations
  data.js               persistance locale, session, RBAC côté client
  i18n/                 fr-FR.js · en-US.js · index.js
  domain/               grades.js · scoring.js · workload.js · exercises.js
  ui/                   fonts.css · tokens.css · components.css · icons · charts · brand · feedback · poses
  vendor/               supabase.js (client officiel, MIT, copié tel quel)
  views/                shell · auth · onboarding · climber · testing · library · staff
  modals.js  seed.js  export.js  actions.js
fonts/                  polices servies par le site (woff2) et leurs licences
tests/                  suite exécutable avec node --test
supabase/               migrations SQL, seed généré, tests RLS
scripts/                serve, test-db, build-seed, build-bank-v2
sw.js                   service worker (mode hors ligne)
manifest.webmanifest    manifeste PWA
vercel.json             en-têtes de sécurité et politique de cache
```

**Modules ES natifs, aucune étape de build, aucune dépendance npm** (le client Supabase est copié dans `src/vendor/`). Le
navigateur charge `src/main.js` et résout les imports lui-même. `package.json`
ne sert qu'à lancer les tests.

Aucune ressource externe au chargement : les polices (Cormorant Garamond, Barlow,
IBM Plex Mono) sont dans `fonts/` avec leurs licences (SIL OFL 1.1), déclarées
dans `src/ui/fonts.css`. Les fichiers sont mis en cache pour un an : une nouvelle
version doit porter un nouveau nom.

### Lancer les tests

```bash
npm test          # 45 tests, aucune dépendance à installer
```

Ils couvrent le calcul de charge et l'ACWR (moyenne glissante et EWMA), la
monotonie et la contrainte de Foster, la normalisation des scores, l'aiguillage
au seuil 7a/V6, les garde-fous de douleur, et un contrôle qui refuse tout
module oublié dans le pré-cache du service worker.

### Servir en local

```bash
npm run serve     # http://localhost:8080
```

Ouvrir `index.html` en `file://` ne fonctionne pas : les modules ES exigent
le protocole HTTP.

### Deux règles à respecter en modifiant le code

1. **Tout fichier ajouté sous `src/` doit être listé dans `PRECACHE` de
   `sw.js`**, sinon le mode hors ligne casse en silence. Le test
   `tests/precache.test.js` échoue si vous l'oubliez.
2. **La couche `data.js` et `domain/` ne doit jamais importer `views/` ni
   `actions.js`.** C'est ce qui permet de tester le métier sous Node sans
   navigateur. Le bus de rendu (`bus.js`) existe pour ça.

## 2. LIRE AVANT DE DÉPLOYER — où vivent les données

Tout dépend de `src/config.js` :

- **Rempli** (URL du projet + clé publique Supabase) : connexion par e-mail et
  mot de passe, comptes, rôles, rattachements coach et bibliothèque d'exercices
  sur Supabase, protégés par la RLS. Le pied de page affiche « Comptes
  synchronisés ».
- **Vide** : **mode local**, comme avant — profils à code PIN, tout dans le
  `localStorage` du navigateur. Le pied de page affiche « Mode local ». Utile
  pour une démo hors ligne.

> **Déjà sur Supabase :** comptes, bibliothèque, affectations, **séances**
> (le coach planifie, le grimpeur valide) et **messagerie** grimpeur ↔ coach,
> en direct.
>
> **Tests et journal de douleur** sont aussi sur Supabase, **seulement si le
> grimpeur a donné son accord** (données de santé, RGPD art. 9). Sans accord,
> ils restent sur son appareil et ne sont pas partagés.
>
> **Encore sur l'appareil :** routines, paramètres et journal d'audit.

---

## 3. Mise en ligne — GitHub + Vercel

```bash
cd deploy
git init
git add .
git commit -m "ALTARIS Pro Platform v1.0.0"
git branch -M main
git remote add origin git@github.com:<ton-compte>/altaris.git
git push -u origin main
```

Puis sur vercel.com :

1. **Add New… → Project → Import Git Repository**
2. Framework Preset : **Other**
3. Build Command : *(laisser vide)*
4. Output Directory : `.` *(la racine)*
5. **Deploy**

Environ 40 secondes. Tu obtiens `https://altaris-xxx.vercel.app`.
Domaine personnalisé : *Settings → Domains → Add*, puis un enregistrement
`CNAME` chez ton registrar (ou `A` vers l'IP fournie pour un domaine apex).

**Attention au plan.** La documentation Vercel est explicite : *« the Hobby plan
restricts users to non-commercial, personal use only »*. Si ALTARIS est une
activité commerciale, il faut le plan **Pro à 20 $/développeur/mois**.

Alternatives gratuites **sans** restriction commerciale, pour du statique :

- **Cloudflare Pages** — requêtes statiques illimitées, très bonne latence en Europe. Mon choix par défaut ici.
- **GitHub Pages** — gratuit, 100 Go/mois de bande passante, dépôt public ou privé selon le plan.
- **Netlify** — 100 Go/mois sur le plan gratuit.

Sur ces trois, `vercel.json` est inopérant : reporte les en-têtes dans
`_headers` (Cloudflare / Netlify) si tu y tiens.

---

## 4. Sans Git, en 30 secondes

```bash
npm i -g vercel
cd deploy
vercel --prod
```

Ou glisse-dépose le dossier sur app.netlify.com/drop.

---

## 5. Supabase — ce qui est en place

Projet en **région UE explicite** (Paris, Francfort), pas le groupe « Europe »
qui inclut Londres et Zurich.

| Élément | Où |
|---|---|
| Schéma + RLS (`profiles`, `exercises`, `assignments`) | `supabase/migrations/` |
| Tests des droits d'accès | `supabase/tests/rls.sql` — `scripts/test-db.sh`, et la CI à chaque push |
| Client (connexion, profils, exercices, affectations, séances, messages) | `src/remote.js`, client vendorisé `src/vendor/supabase.js` |
| Clé et URL du projet | `src/config.js` (clé publiable uniquement, jamais `service_role`) |
| Banque d'exercices v2 (82 exercices × 3 variantes + silhouettes) | `node scripts/build-bank-v2.mjs <outil-entrainement-escalade.html>` → migration |

**Rôles :** `admin` (coach avec super-pouvoirs : gère la plateforme ; dans ses
onglets de coach, seulement les grimpeurs qui lui sont rattachés), `teacher`
(coach : ses grimpeurs), `student` (grimpeur). Tout nouveau compte est
`student` ; un admin change le rôle dans l'onglet Comptes (recherche par nom
ou e-mail, pas de liste de tous les comptes). Le premier admin se crée depuis
le SQL Editor :

```sql
update public.profiles set role = 'admin' where email = 'vous@exemple.fr';
```

**Exercices :** `library` = visibles des coachs et admins, et d'un grimpeur
seulement une fois assignés (fiche de l'exercice → « Assigner »). `free` =
visibles de tous ; seul un admin peut publier en `free`.

**Appliquer une nouvelle migration :** SQL Editor du projet (coller le fichier),
ou `npx supabase db push` après `npx supabase link`.

**E-mails :** SMTP personnalisé (Authentication → Emails → SMTP Settings) et
modèles dont les liens pointent vers le site :
`{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=email` (inscription),
`type=recovery` (mot de passe), `type=invite` (invitation).

### Pages légales et acceptation

Mentions légales, conditions d'utilisation et de vente, politique de
confidentialité : `/#legal/notice`, `/#legal/terms`, `/#legal/privacy`, lisibles
sans compte. **Ce sont des projets à faire relire par un professionnel du droit.**

- **Compléter :** `LEGAL_INFO` dans `src/config.js`. Une information vide
  s'affiche en surligné « À compléter ». Une fois tout rempli et relu, passer
  `LEGAL_DRAFT` à `false` (un test le refuse s'il manque quelque chose).
- **Modifier un texte :** `src/i18n/legal-fr.js` et `legal-en.js`, puis changer
  `TERMS_VERSION`.
- **Preuve d'acceptation :** la migration `20261012000000_terms_acceptance.sql`
  enregistre la version, l'âge minimum déclaré (`MIN_AGE`) et la date du serveur
  dans `terms_acceptances`, à la création du compte. L'appliquer **avant** de
  mettre en ligne cette version, sinon les inscriptions ne laissent pas de trace.
- **Pas couvert :** les comptes déjà créés ou invités n'ont rien accepté, et
  une nouvelle version n'est pas redemandée. Un compte créé sans passer par
  l'application n'est pas refusé : il n'a simplement pas de ligne.

### Devenir coach (vérification des pièces)

Migration `20261011000000_coach_applications.sql`. À l'inscription, on choisit
« Grimpeur » ou « Coach (professionnel) » ; un grimpeur peut aussi demander
plus tard depuis son profil. Le pro envoie sa **carte professionnelle** et son
**attestation d'assurance** (photo ou PDF). Sur l'appareil, chaque pièce est
convertie en image (les PDF par pdf.js, `src/vendor/pdf.min.js`, Apache-2.0,
4 pages au plus) et un **filigrane daté** au nom de la personne est gravé
dessus ; seul ce JPEG part, dans le bucket privé `pro-docs`
(`<uuid>/<fichier>`, lisible par la personne et les admins seulement).

- La demande (`coach_applications`) reste `pending` jusqu'à la décision d'un
  admin (Admin → Demandes coach, et une ligne dans « À traiter »).
  `decide_coach_application()` est la seule voie : accepter passe le profil
  en `teacher` (et retire son propre coach), refuser garde un motif montré à
  la personne, qui peut renvoyer des pièces.
- Le choix « pro » à l'inscription n'est qu'une préférence d'écran
  (`user_metadata.wants_coach`) : il ne donne aucun droit.
- Les pièces sont **conservées** après la décision (preuve de la
  vérification). Elles sont effacées quand un admin, ou la personne elle-même,
  supprime le compte (Storage ne suit pas la cascade de la base).

### Supprimer son compte

Chacun peut supprimer son propre compte (Profil → Confidentialité & données).
L'Edge Function `delete-account` fait tout, dans cet ordre :

1. refus si la personne est le dernier admin actif, ou si un abonnement Stripe
   se renouvelle encore (l'appli renvoie vers l'espace de facturation). Un
   abonnement déjà résilié mais pas encore terminé est arrêté tout de suite ;
2. fichiers de `media` et `pro-docs`, par l'API Storage ;
3. `delete_my_account()` (migration `20261013000000`) : le compte de
   l'appelant, jamais un autre. Elle refait les vérifications et refuse tant
   qu'il reste un fichier.

Mise en place : appliquer la migration, puis

```bash
npx supabase functions deploy delete-account
```

**Suppression par un admin** (onglet Admin) : l'Edge Function
`admin-delete-user` suit les mêmes étapes (code commun : `_shared/account.js`
et `_shared/deletion.ts`), avec `admin_delete_user()` à la fin. Deux
différences : un admin ne peut pas supprimer son propre compte par cette voie,
et un abonnement en cours ne bloque pas, il est **résilié immédiatement** chez
Stripe, sans remboursement automatique (la fenêtre de confirmation le dit ; un
remboursement se fait à la main dans Stripe). Appelée directement,
`admin_delete_user()` refuse tant qu'il reste un fichier ou un abonnement.

Mise en place : migration `20261015000000_admin_delete_files_billing.sql`,
puis la fonction, puis l'appli. Entre la migration et la mise à jour de
l'appli, l'ancienne version refuse de supprimer un compte qui a des fichiers.

```bash
npx supabase functions deploy admin-delete-user
```

Avec Stripe, le secret `STRIPE_SECRET_KEY` (voir « Abonnement en ligne ») est
nécessaire aux deux fonctions : sans lui, un compte déjà client de Stripe ne
peut pas être supprimé. La fiche client et les factures restent chez Stripe : à traiter
dans la politique de conservation (§7).

### Notifications et abonnement d'agenda (Edge Functions)

Trois fonctions dans `supabase/functions/` :

| Fonction | Rôle | Appelée par |
|---|---|---|
| `notify` | notification « nouveau message » / « nouvelle séance » à l'autre côté | l'appli, juste après l'envoi (jeton de l'utilisateur) |
| `remind` | rappel 1 h avant chaque séance prévue avec une heure | `pg_cron` toutes les 5 min (secret partagé) |
| `calendar` | flux d'agenda privé (`webcal://…?t=<jeton>`) | l'agenda du téléphone, sans connexion |

Mise en place, une fois (depuis le dossier du dépôt) :

```bash
npx supabase init                      # crée supabase/config.toml si absent
npx supabase login
npx supabase link --project-ref bunfdvzedeosliwylbzn
npx web-push generate-vapid-keys       # note la clé publique et la clé privée
npx supabase secrets set VAPID_PUBLIC_KEY=<publique> VAPID_PRIVATE_KEY=<privée> \
  VAPID_SUBJECT=mailto:contact@altaris-climb.com CRON_SECRET=<longue chaîne aléatoire> \
  SITE_URL=https://<adresse du site>
npx supabase functions deploy notify
npx supabase functions deploy calendar --no-verify-jwt
npx supabase functions deploy remind --no-verify-jwt
```

Puis la clé **publique** dans `src/config.js` (`VAPID_PUBLIC_KEY`) — jamais la
privée. Tant qu'elle est vide, l'appli n'affiche pas les notifications.

Le rappel toutes les 5 minutes, dans le SQL Editor (remplacer le secret) :

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('altaris-remind', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://bunfdvzedeosliwylbzn.supabase.co/functions/v1/remind',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body := '{}'::jsonb)
$$);
```

À savoir :
- **iPhone** : les notifications ne marchent que si ALTARIS est ajouté à
  l'écran d'accueil (Partager → Sur l'écran d'accueil), iOS 16.4 ou plus.
- Le rappel 1 h avant ne part que pour une séance **avec une heure** (champ
  Heure de la fiche de séance), à l'heure locale du grimpeur (fuseau enregistré
  à la connexion).
- Le lien d'agenda est personnel : qui l'a voit les séances. Le grimpeur peut
  le réinitialiser depuis la fenêtre d'abonnement.

### Reste à migrer

Les séances passent par la table générique `athlete_docs` (une ligne par
document, lisible par le grimpeur, son coach et les admins, en temps réel).
La messagerie a ses propres tables (`messages`, une ligne par message,
non modifiable ; `message_reads` pour les non-lus).

**Données de santé** (`assessments`, `pain`) : dans `athlete_docs`, mais le
serveur refuse de les écrire sans consentement du grimpeur
(`profiles.health_consent_at`). Lui seul peut le donner ou le retirer ; le
retrait efface ses tests et son journal de douleur du serveur. Côté appli,
le consentement est demandé au moment de signaler une douleur ou de passer
un test, et se gère dans le profil. Texte versionné : `HEALTH_CONSENT_VERSION`
dans `src/remote.js` (à changer si le texte change).

`routines` · `config` · `audit` ne sont pas liés à un grimpeur et
demanderont leurs propres tables.

---

### Abonnement en ligne (Stripe)

Cinq fonctions : `checkout` (récapitulatif, enregistrement de la commande, page
de paiement), `billing-portal` (carte, factures), `stripe-webhook` (seule à
changer la formule d'un grimpeur, d'après Stripe), `contract` (rétractation et
résiliation) et `contract-jobs` (reprises et rappels, toutes les heures). Sans
elles, le bouton « S'abonner » envoie une demande à l'admin comme avant.

1. Dans Stripe : créer un produit par formule (Standard, Premium), chacun avec
   un prix mensuel et un prix annuel récurrents ; noter les quatre identifiants `price_…`. Activer le
   portail client (Settings → Billing → Customer portal) avec la carte et les factures, et y
   **désactiver l'annulation d'abonnement** : elle se fait dans l'application, qui envoie la
   confirmation exigée par la loi. Désactiver aussi le **changement de formule** tant qu'il ne
   passe pas par le récapitulatif (voir « À savoir » plus bas).
2. Webhook (Developers → Webhooks) vers
   `https://bunfdvzedeosliwylbzn.supabase.co/functions/v1/stripe-webhook`,
   événements `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted` ; noter le
   secret de signature `whsec_…`.
3. Secrets et déploiement (les clés secrètes ne vont jamais dans le dépôt) :

```bash
npx supabase secrets set STRIPE_SECRET_KEY=<sk_…> STRIPE_WEBHOOK_SECRET=<whsec_…> \
  STRIPE_PRICE_STANDARD=<price_… mensuel> STRIPE_PRICE_PREMIUM=<price_… mensuel>   STRIPE_PRICE_STANDARD_YEAR=<price_… annuel> STRIPE_PRICE_PREMIUM_YEAR=<price_… annuel>
npx supabase secrets set SELLER_IDENTITY="<raison sociale, adresse, e-mail>"
npx supabase functions deploy checkout
npx supabase functions deploy billing-portal
npx supabase functions deploy contract
npx supabase functions deploy stripe-webhook --no-verify-jwt
npx supabase functions deploy contract-jobs --no-verify-jwt
```

   Ces fonctions utilisent aussi `BREVO_API_KEY`, `MAIL_FROM`, `SITE_URL` et `CRON_SECRET`
   (voir « Relances » et « Notifications »). **Appliquer d'abord la migration**
   `20261014000000_subscription_contracts.sql`, puis les fonctions, puis l'application.

4. Les prix affichés dans l'appli : `PLAN_PRICES` dans `src/config.js`
   (par formule, mensuel et annuel). Le tarif de lancement se fait par un code
   promo Stripe (déjà accepté sur la page de paiement).

Tester d'abord en **mode test** Stripe (clés `sk_test_…`, carte 4242 4242 4242 4242).
Quand un abonnement se termine, le grimpeur repasse en « essai terminé » :
ses données restent, l'entraînement se ferme.

### Commande, rétractation, résiliation (droit de la consommation)

| Étape | Où | Ce que fait le serveur |
|---|---|---|
| Récapitulatif avant paiement | Profil → Voir les formules → S'abonner | `checkout` lit le prix chez Stripe et enregistre la commande dans `subscription_orders` : prix, version des conditions, demande expresse de démarrage immédiat (case non cochée) et sa date |
| « Renoncer au contrat ici » | bas de chaque écran, profil, e-mail de confirmation, `/?contract=withdraw` | `give_notice()` enregistre et date la déclaration ; `contract` arrête l'abonnement, calcule le remboursement, envoie l'accusé de réception |
| « Résilier votre contrat » | bas de chaque écran, profil, `/?contract=cancel` | même chemin ; fin à l'échéance déjà payée, e-mail avec la date de fin |
| Rappel avant un renouvellement annuel | e-mail | `contract-jobs`, dès deux mois avant la date limite, jamais à moins d'un mois |

- **Case cochée :** la formule s'ouvre au paiement. **Case non cochée :** Stripe
  démarre l'abonnement après le délai (`trial_end`), rien n'est débité avant.
  La page de Stripe présente cette attente comme une période d'essai.
- **Montant rendu :** prix payé moins la part des jours entiers écoulés, et
  seulement si la case était cochée ; sinon tout est rendu.
- **Délai :** 14 jours à partir du lendemain, reporté au jour ouvrable suivant
  (jours fériés de métropole), à l'heure de Paris.
- **En cas de panne** de Stripe ou de Brevo, la déclaration compte déjà.
  `contract-jobs` termine le reste ; au bout d'une heure, l'admin la voit dans
  « À traiter ».
- **Les preuves ne se modifient pas**, même avec la clé `service_role`, et
  restent après la suppression du compte, sans lien avec lui.

**Remboursements : automatiques** (décidé le 27/12/2026). Dès la rétractation,
l'application arrête l'abonnement et rembourse par Stripe, sur la carte
utilisée. L'admin ne voit que les échecs, dans « À traiter ». S'il rembourse
alors à la main dans Stripe (au moins le montant dû), la reprise suivante le reconnaît et ne paie pas
deux fois. Le calcul tient dans une seule fonction, `refundOf()`
(`_shared/contract.js`) : si la relecture juridique change la règle, modifier
aussi les conditions (section 9) et `wd.owed`. Un remboursement accepté puis
rejeté plus tard par la banque n'apparaît que dans Stripe.

La tâche horaire, dans le SQL Editor (remplacer le secret) :

```sql
select cron.schedule('altaris-contracts', '7 * * * *', $$
  select net.http_post(
    url := 'https://bunfdvzedeosliwylbzn.supabase.co/functions/v1/contract-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body := '{}'::jsonb)
$$);
```

À essayer en mode test Stripe avant la mise en vente : une commande avec et sans
la case, une rétractation, une résiliation, et un renouvellement annuel avec une
« test clock ».

À savoir, et à faire relire :
- **Légifrance n'a pas pu être lu** (accès automatisé refusé, le 27 décembre
  2026). Les libellés viennent de l'INC, de service-public et de cabinets
  d'avocats. À vérifier sur le texte officiel : L221-5, L221-14, L221-21,
  L221-25, L215-1, L215-1-1, D215-1 à D215-3, D221-5. En particulier, le
  délai de l'accusé de réception et la liste exacte des champs de la
  résiliation (date souhaitée ?).
- Le bouton final est celui de Stripe. « Obligation de paiement » y est rappelé
  par un texte, pas par le bouton lui-même.
- Le texte complet des conditions n'est pas joint à l'e-mail de confirmation :
  il y a un lien. Un lien peut ne pas suffire comme « support durable ».
- Changer de formule dans le portail Stripe est une nouvelle commande, sans
  récapitulatif ni demande expresse : à laisser désactivé pour l'instant.
- Si le rappel annuel n'est pas parti à temps, la personne peut arrêter à tout
  moment après le renouvellement et se faire rembourser : à traiter à la main.
- La règle du rappel ne vise pas clairement les abonnements mensuels, dont la
  durée est trop courte pour la fenêtre légale : à confirmer.

Un grimpeur accepté comme coach garde son abonnement tant qu'il ne le résilie
pas : `billing-portal` s'ouvre à toute personne déjà cliente de Stripe
(Profil → Moyen de paiement), et `stripe-webhook` suit l'abonnement quel que
soit le rôle. `checkout` reste réservé aux grimpeurs. Ces trois fonctions
n'ont pas besoin des clés de notification (VAPID).

### Relances (série en jeu, e-mail du lundi)

La fonction `remind` (toutes les 5 min) envoie aussi, à l'heure locale de
chaque grimpeur : le dimanche à 18 h une notification si sa série de semaines
est en jeu, le lundi à 8 h un e-mail récapitulatif (semaine passée, série,
séances prévues) si l'option est active dans son profil. L'e-mail part par
l'API de Brevo :

```bash
npx supabase secrets set BREVO_API_KEY=<clé API Brevo> MAIL_FROM=noreply@altaris-climb.com
npx supabase functions deploy remind --no-verify-jwt
```

L'adresse d'expédition doit appartenir au domaine validé dans Brevo.


## 6. Ce que je déconseille pour l'instant

**Ne réécris pas en Next.js maintenant.** Tu n'as aucune raison technique de le
faire avant d'avoir une cinquantaine d'utilisateurs réels. À ce stade, le fichier
unique est un avantage : zéro build, zéro dépendance à maintenir, zéro faille de
chaîne d'approvisionnement npm, déploiement instantané, et n'importe quel
développeur peut le reprendre.

Le jour où tu migres, ce sera pour de bonnes raisons — SEO d'une landing page,
rendu serveur, découpage d'équipe — pas par réflexe.

---

## 7. Avant d'ouvrir à de vrais athlètes

Rappel des points signalés lors de la livraison :

- [x] Authentification réelle (Supabase Auth, e-mail + mot de passe)
- [ ] RLS côté serveur — fait pour comptes, exercices et affectations ; reste les données d'entraînement et de santé (§5)
- [x] Consentement explicite RGPD article 9 pour les données de santé (écran de consentement, retrait avec effacement)
- [ ] AIPD (analyse d'impact) et registre des traitements
- [ ] Les messages d'alerte douleur envoyés au coach restent dans la messagerie après un retrait de consentement
- [ ] Politique de conservation et de suppression des données (durées à fixer dans `LEGAL_INFO`, puis purges automatiques à écrire)
- [ ] Compléter `LEGAL_INFO` et faire relire les pages légales par un professionnel du droit
- [x] Âge minimum : 18 ans (`MIN_AGE`), décidé le 27/12/2026. Le baisser demanderait un parcours à part : en dessous de 18 ans il faut l'accord des parents pour l'abonnement et, avant 15 ans, pour les données
- [x] Rétractation et résiliation en ligne, demande de démarrage immédiat avant paiement, rappel avant un renouvellement annuel (§5)
- [ ] Les essayer en mode test Stripe, puis comparer les libellés au texte officiel (§5, « À savoir, et à faire relire »)
- [ ] Fixer la durée de conservation des commandes, rétractations et résiliations, gardées après la suppression du compte (`keepProof`), et écrire leur purge
- [ ] Faire accepter les conditions aux comptes déjà créés ou invités
- [ ] Remplacer meet.jit.si (transfert hors UE)
- [ ] Vérifier si l'hébergement de données de santé pour le compte de tiers déclenche la certification **HDS** en France
- [ ] Unités impériales (livres, pouces) si le marché en-US est visé
- [ ] Ne réintroduire aucune revendication chiffrée de réduction du risque de blessure
