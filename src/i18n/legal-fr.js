/* ALTARIS™ — pages légales, français (fr-FR)
   © 2026 ALTARIS™. All rights reserved.

   PROJETS à faire relire par un professionnel du droit. Clés ajoutées au dictionnaire
   fr-FR.js, lues par t(). Mise en forme (src/domain/legal.js) : « ## » titre, « - » liste, « -- » sous-liste,
   **gras**, [texte](adresse). {nom} vient de LEGAL_INFO ou des prix, dans src/config.js.
   Le texte suit ce que fait vraiment le code : à relire quand un prestataire, une donnée
   ou une durée change. Changer aussi TERMS_VERSION. */
export default {
  "lgl.pages": "Informations légales",
  "lgl.notice": "Mentions légales",
  "lgl.terms": "Conditions d'utilisation et de vente",
  "lgl.privacy": "Politique de confidentialité",
  "lgl.s.notice": "Mentions",
  "lgl.s.terms": "Conditions",
  "lgl.s.privacy": "Confidentialité",
  "lgl.version": "Version {version}",
  "lgl.draft": "Projet non définitif : ce texte doit être complété par l'entreprise et relu par un professionnel du droit. Les passages surlignés restent à compléter.",
  "lgl.todo": "À compléter : {what}",
  "lgl.accept": "J'ai lu et j'accepte les [conditions d'utilisation et de vente](#legal/terms).",
  "lgl.age": "J'ai {age} ans ou plus.",
  "lgl.privacyNote": "Vos données servent à créer et à gérer votre compte. Vos données de santé font l'objet d'un accord séparé, demandé plus tard. Voir la [politique de confidentialité](#legal/privacy).",
  "lgl.needAccept": "Pour créer un compte, acceptez les conditions d'utilisation et de vente.",
  "lgl.needAge": "ALTARIS est réservé aux personnes de {age} ans ou plus : cochez la case pour le confirmer.",

  "lgl.f.company": "raison sociale",
  "lgl.f.form": "forme juridique et capital social",
  "lgl.f.address": "adresse du siège",
  "lgl.f.registry": "SIREN / SIRET et ville du RCS",
  "lgl.f.vat": "numéro de TVA, ou « non applicable »",
  "lgl.f.email": "e-mail de contact",
  "lgl.f.phone": "téléphone de contact",
  "lgl.f.director": "directeur ou directrice de la publication",
  "lgl.f.hostPhone": "téléphone de l'hébergeur",
  "lgl.f.trademark": "titulaire et numéro de la marque",
  "lgl.f.privacyContact": "délégué à la protection des données ou contact dédié",
  "lgl.f.mediator": "nom, adresse et site du médiateur de la consommation",
  "lgl.f.priceTax": "régime de TVA des prix affichés",
  "lgl.f.withdrawWhere": "emplacement de la fonction « Renoncer au contrat ici »",
  "lgl.f.cancelWhere": "emplacement de la fonction « Résilier votre contrat »",
  "lgl.f.conformityBox": "encadré légal sur la garantie de conformité, à recopier du code de la consommation",
  "lgl.f.coachStatus": "statut des coachs et leur rôle dans le traitement des données",
  "lgl.f.dbRegion": "région d'hébergement de la base de données",
  "lgl.f.smtp": "prestataire des e-mails de compte",
  "lgl.f.transferCalls": "garantie encadrant le transfert hors Union européenne",
  "lgl.f.transferFonts": "garantie encadrant le transfert hors Union européenne",
  "lgl.f.keepInactive": "durée",
  "lgl.f.keepMessages": "durée",
  "lgl.f.keepProDocs": "durée",
  "lgl.f.keepLogs": "durée",
  "lgl.f.keepBackups": "durée",
  "lgl.f.keepProof": "durée",

  "lgl.notice.body": `## Éditeur
ALTARIS est édité par :
- **Nom :** {company}
- **Forme juridique et capital :** {form}
- **Siège social :** {address}
- **Immatriculation :** {registry}
- **TVA :** {vat}
- **E-mail :** {email}
- **Téléphone :** {phone}
- **Direction de la publication :** {director}

## Hébergement
**Le site et l'application** sont hébergés par Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis ([vercel.com](https://vercel.com)). Téléphone : {hostPhone}.

**Les comptes et les données** sont hébergés avec Supabase (Supabase Pte. Ltd., 65 Chulia Street #38-02/03, OCBC Centre, Singapour 049513, [supabase.com](https://supabase.com)). Région de la base de données : {dbRegion}.

## Propriété intellectuelle
La marque, le logo, les textes, les illustrations, les programmes et le code d'ALTARIS sont protégés. Toute reproduction ou réutilisation sans accord écrit est interdite, sauf exceptions prévues par la loi. Marque : {trademark}.

Certains composants sont fournis par des tiers sous leur propre licence, notamment supabase-js (MIT), pdf.js (Apache 2.0) et les polices Cormorant Garamond, Barlow et IBM Plex Mono.

## Données personnelles
Voir la [politique de confidentialité](#legal/privacy).

## Signaler un contenu ou un problème
Écrivez à {email} en précisant l'écran concerné et la raison du signalement.

## Litige de consommation
Voir la partie « Réclamation et médiation » des [conditions d'utilisation et de vente](#legal/terms).`,

  "lgl.terms.body": `## 1. Objet
Ces conditions s'appliquent à l'utilisation d'ALTARIS et à la vente de ses abonnements, entre {company} (« ALTARIS », « nous »), dont les coordonnées figurent dans les [mentions légales](#legal/notice), et toute personne qui crée un compte (« vous »).

Vous les acceptez en créant votre compte. La version acceptée et la date sont enregistrées. Vous pouvez les relire et les imprimer à tout moment depuis le bas de chaque écran.

## 2. Le service
ALTARIS est une application d'entraînement à l'escalade : programmes et séances, tests physiques, suivi de la charge, carnet de croix, journal de douleur et, selon la formule, échanges avec un coach. Elle s'utilise dans un navigateur récent, sur téléphone ou ordinateur. Une connexion internet est nécessaire pour synchroniser vos données.

## 3. Votre compte
- Vous devez avoir **{minAge} ans ou plus**.
- Donnez des informations exactes et gardez votre mot de passe secret. Un compte est personnel.
- Prévenez-nous vite à {email} si quelqu'un d'autre utilise votre compte.
- Vous pouvez demander la suppression de votre compte à tout moment, à {email}. Supprimer un compte ne remplace pas la résiliation d'un abonnement en cours : voir l'article 8.

## 4. Coachs
Un compte coach n'est ouvert qu'après vérification, par un administrateur, d'une carte professionnelle d'éducateur sportif et d'une attestation d'assurance en cours de validité. Le coach s'engage à nous signaler tout changement et à n'utiliser les données de ses grimpeurs que pour les accompagner.

Statut des coachs vis-à-vis d'ALTARIS : {coachStatus}.

## 5. Essai gratuit et formules
- **Essai gratuit :** 7 jours à partir de la création du compte, sans carte bancaire. Il donne accès aux tests de base et à une semaine de programme. **Il ne se transforme pas en abonnement payant.** À la fin, l'entraînement se ferme mais votre historique reste consultable.
- **Standard :** {stdMonth} par mois ou {stdYear} par an. Tests complets et programmes d'entraînement.
- **Premium :** {preMonth} par mois ou {preYear} par an. Standard, plus la messagerie avec votre coach, l'analyse de vos vidéos et une visio de 30 minutes par mois. Une visio peut être annulée jusqu'à 24 heures avant.

Régime de TVA des prix : {priceTax}. Le contenu détaillé de chaque formule est affiché dans votre profil, « Voir les formules ».

## 6. Commande et paiement
- Choisissez une formule et une période (mois ou année) dans votre profil, puis « S'abonner ».
- Un récapitulatif affiche la formule, le prix, la durée, le renouvellement automatique et votre droit de rétractation. Vous pouvez y demander expressément que le service commence tout de suite. Vous pouvez encore corriger ou abandonner.
- « Commander avec obligation de paiement » ouvre la page de paiement de Stripe. Le contrat est conclu quand vous validez le paiement. **Cette validation vous oblige à payer.**
- Une confirmation vous est envoyée par e-mail.

Si vous ne demandez pas que le service commence tout de suite, votre formule s'ouvre après la fin du délai de rétractation (article 9), à la date indiquée dans le récapitulatif. Le premier paiement est pris ce jour-là.

Le paiement se fait par carte bancaire. Stripe conserve votre carte ; nous ne voyons ni ne stockons son numéro. Le contrat est proposé en français et en anglais ; en cas de différence, la version française prévaut.

Si un paiement échoue, il est présenté à nouveau. Sans règlement, l'abonnement prend fin et votre compte revient à l'état « essai terminé », sans perte de vos données.

## 7. Durée et renouvellement
L'abonnement est conclu pour un mois ou un an, selon votre choix. Il **se renouvelle automatiquement** pour la même durée et au prix en vigueur, sauf si vous le résiliez avant l'échéance.

Pour un abonnement annuel, nous vous écrivons par e-mail, au plus tôt trois mois et au plus tard un mois avant la date limite pour refuser le renouvellement, afin de vous rappeler cette date. Si nous ne le faisons pas, vous pouvez mettre fin au contrat gratuitement, à tout moment à partir du renouvellement (article L. 215-1 du code de la consommation).

## 8. Résiliation
Vous pouvez résilier à tout moment, gratuitement et sans motif :
- **en ligne :** {cancelWhere} ;
- **par e-mail :** à {email}, en indiquant votre nom et l'adresse e-mail du compte.

Nous confirmons la résiliation par e-mail, avec la date de fin. Elle prend effet à la fin de la période déjà payée ; vous gardez l'accès jusque-là. Votre droit de rétractation (article 9) et vos droits en cas de défaut du service (article 11) restent entiers.

## 9. Droit de rétractation
**Vous avez 14 jours pour changer d'avis**, sans donner de motif. Le délai commence le lendemain de la conclusion du contrat. S'il se termine un samedi, un dimanche ou un jour férié, il est prolongé jusqu'au premier jour ouvrable suivant.

Pour vous rétracter, au choix :
- utilisez la fonction en ligne gratuite « Renoncer au contrat ici » : {withdrawWhere} ;
- envoyez le formulaire ci-dessous, ou toute déclaration claire, à {email} ou à {address}.

Nous vous envoyons sans délai un accusé de réception par e-mail. Nous vous remboursons au plus tard 14 jours après avoir été informés de votre décision, par le même moyen de paiement et sans frais.

**Si vous avez demandé expressément que le service commence avant la fin des 14 jours**, vous devez un montant proportionnel au service fourni jusqu'à votre rétractation : le prix payé, divisé par le nombre de jours de la période et multiplié par le nombre de jours entiers écoulés. Sans cette demande expresse, vous ne devez rien.

**Formulaire de rétractation**
(À compléter et à renvoyer uniquement si vous souhaitez vous rétracter du contrat.)
- À l'attention de {company}, {address}, {email} :
- Je vous notifie par la présente ma rétractation du contrat portant sur la prestation de services suivante : abonnement ALTARIS (Standard ou Premium)
- Commandé le :
- Nom du consommateur :
- Adresse du consommateur :
- Adresse e-mail du compte :
- Signature (uniquement en cas d'envoi sur papier) :
- Date :

## 10. Changement de prix ou de conditions
Un nouveau prix ne s'applique jamais à une période déjà payée. Nous vous prévenons par e-mail au moins 30 jours avant ; vous pouvez alors résilier avant qu'il ne s'applique.

Si ces conditions changent de façon importante, nous vous prévenons dans l'application ou par e-mail avant leur entrée en vigueur et, si la loi l'exige, nous vous demandons de les accepter à nouveau.

## 11. Garantie légale de conformité
ALTARIS est un service numérique fourni en continu. Pendant toute la durée de votre abonnement, vous bénéficiez de la garantie légale de conformité (articles L. 224-25-12 et suivants du code de la consommation). En cas de défaut, vous pouvez demander la mise en conformité sans frais puis, dans les cas prévus par la loi, une réduction du prix ou la fin du contrat. Les mises à jour nécessaires sont comprises.

{conformityBox}

## 12. Votre santé et votre sécurité
L'escalade et l'entraînement physique comportent des risques, dont la chute et la blessure.
- **ALTARIS ne donne pas d'avis médical**, ne pose pas de diagnostic et ne remplace ni un professionnel de santé ni un encadrement sur place.
- Demandez l'avis d'un médecin avant de commencer si vous avez un problème de santé, une blessure, si vous êtes enceinte ou si vous reprenez après une longue pause.
- Arrêtez en cas de douleur inhabituelle, de malaise ou d'essoufflement anormal, et consultez.
- Vérifiez votre matériel et respectez les règles de sécurité du lieu où vous grimpez.
- Les indicateurs et les repères (charge, niveaux, comparaisons) sont des estimations. Ils ne garantissent ni un résultat ni l'absence de blessure.

En cas d'urgence, appelez le 15 ou le 112. Le journal de douleur et la messagerie ne sont pas surveillés en continu.

## 13. Vos contenus et les règles de conduite
Vos séances, vidéos, messages et notes restent à vous. Vous nous autorisez à les héberger et à les montrer aux personnes prévues par le service (vous, votre coach, les administrateurs), uniquement pour le fournir.

Il est interdit de publier un contenu illégal, injurieux ou qui porte atteinte à autrui, de filmer quelqu'un sans son accord, d'utiliser le compte d'une autre personne, de copier ou revendre les programmes, et de perturber le service.

## 14. Suspension
En cas de manquement grave à ces règles, nous pouvons suspendre un compte, après vous avoir averti et permis de répondre, sauf urgence ou obligation légale. Vous pouvez contester à {email}. Si nous mettons fin à un abonnement sans faute de votre part, la période non utilisée vous est remboursée.

## 15. Disponibilité et responsabilité
Nous faisons le nécessaire pour que le service fonctionne, mais il peut être interrompu pour une maintenance ou une panne. Nous répondons de la bonne exécution du contrat, sauf si le problème vient de vous, d'un tiers étranger au contrat de façon imprévisible et insurmontable, ou d'un cas de force majeure. **Rien dans ces conditions ne limite vos droits de consommateur, ni notre responsabilité en cas de dommage corporel.**

## 16. Données personnelles
Voir la [politique de confidentialité](#legal/privacy). Vos données de santé ne sont envoyées à nos serveurs qu'avec votre accord explicite, demandé séparément. L'accepter n'est jamais une condition pour créer un compte.

## 17. Réclamation et médiation
Écrivez d'abord à {email}. Si la réponse ne vous convient pas, vous pouvez saisir gratuitement le médiateur de la consommation, dans l'année qui suit votre réclamation écrite : {mediator}.

Vous pouvez aussi signaler un problème sur [SignalConso](https://signal.conso.gouv.fr).

## 18. Droit applicable
Ces conditions sont soumises au droit français. Si vous vivez dans un autre pays de l'Union européenne, vous gardez la protection des règles impératives de ce pays. En cas de litige, vous pouvez saisir le tribunal compétent selon la loi, dont celui du lieu où vous habitiez à la conclusion du contrat.`,

  "lgl.privacy.body": `## En bref
- Nous utilisons vos données pour faire fonctionner ALTARIS, pas pour de la publicité. **Nous ne les vendons pas.**
- Vos données de santé (douleurs, tests physiques) ne quittent votre appareil **qu'avec votre accord explicite**, que vous pouvez retirer à tout moment.
- Votre coach et les administrateurs voient vos données d'entraînement. Les échanges sont chiffrés pendant leur transport, mais pas de bout en bout.

## 1. Qui est responsable de vos données
{company}, {address}. Contact pour toute question sur vos données : {privacyContact}.

Rôle des coachs : {coachStatus}.

## 2. Ce que nous utilisons, et pourquoi
**Pour fournir le service que vous avez demandé** (base légale : le contrat) :
- **Compte :** prénom, nom, e-mail, mot de passe (enregistré sous forme chiffrée irréversible), rôle, coach, langue, fuseau horaire, formule, dates de création et de dernière activité.
- **Profil de grimpeur :** sexe, année de naissance, taille, niveau, discipline, années de pratique, disponibilités, objectifs, matériel.
- **Entraînement :** séances prévues et réalisées, durée, effort ressenti, charges, commentaires, carnet de croix, modèles de séance, retours écrits et vocaux du coach.
- **Échanges (Premium) :** messages, vidéos envoyées pour analyse, réservations de visio.
- **Abonnement :** identifiant client et état de l'abonnement chez Stripe ; vos commandes, rétractations et résiliations (nom, e-mail, dates, montants). Le numéro de carte reste chez Stripe.
- **Agenda :** un lien privé vers vos séances, si vous le créez. Toute personne qui a ce lien peut les lire ; vous pouvez le réinitialiser.

**Avec votre accord** (base légale : le consentement, que vous pouvez retirer à tout moment) :
- **Données de santé :** voir l'article 3.
- **Notifications :** l'adresse technique de votre appareil, si vous les activez.
- **Annuaire :** votre prénom suivi de l'initiale de votre nom, votre rôle, votre région et vos langues, visibles seulement des autres inscrits à l'annuaire. La région est celle que vous déclarez ; nous ne vous localisons pas.

**Dans notre intérêt légitime :**
- **E-mail du lundi :** le résumé de votre semaine, actif au départ. Vous pouvez l'arrêter dans votre profil.
- **Vérification des coachs :** carte professionnelle et attestation d'assurance, marquées d'un filigrane sur l'appareil avant l'envoi, pour protéger les grimpeurs.
- **Sécurité :** journaux techniques (adresse IP, date, type d'appareil) et preuve de votre acceptation des conditions (version, date, âge minimum déclaré).

**Pour respecter la loi :** factures et pièces comptables.

L'e-mail, le nom et le mot de passe sont nécessaires pour créer un compte. Les informations de profil servent à adapter le programme. Le reste est facultatif.

## 3. Vos données de santé
Il s'agit des **douleurs** que vous signalez (zone, intensité, contexte) et des **résultats de vos tests physiques**, dont le poids de corps saisi pendant un test.
- Nous demandons votre accord explicite avant le premier envoi. Refuser n'empêche pas d'utiliser l'application : ces données restent alors sur votre appareil et votre coach ne les voit pas.
- Avec votre accord, vous, votre coach et les administrateurs y avez accès. Elles servent à suivre votre progression et à adapter l'entraînement, jamais à de la publicité.
- Vous retirez votre accord dans votre profil. **Vos tests et votre journal de douleur sont alors effacés du serveur.**
- **À savoir :** ce que vous avez écrit ailleurs n'est pas effacé par ce retrait, par exemple une douleur racontée dans un message ou dans le commentaire d'une séance. Évitez d'y noter des informations de santé, ou demandez-nous de les effacer.
- Le poids et les blessures indiqués dans votre profil restent sur votre appareil.

## 4. Qui y a accès
- **Vous.**
- **Votre coach :** votre profil, vos séances, vos messages, vos vidéos et, avec votre accord, vos données de santé.
- **Les administrateurs d'ALTARIS :** l'ensemble des données, pour gérer le service et vous aider.
- **Nos prestataires,** seulement pour leur mission :
-- **Supabase** (Singapour) : comptes, base de données et fichiers. Région d'hébergement : {dbRegion}.
-- **Vercel** (États-Unis) : hébergement du site ; reçoit votre adresse IP quand vous l'ouvrez.
-- **Stripe** (Stripe Payments Europe, Limited, Irlande) : paiement et factures ; reçoit votre nom, votre e-mail et votre carte. Stripe utilise aussi certaines données pour son propre compte, notamment contre la fraude.
-- **Brevo** (France) : envoi de l'e-mail du lundi et des e-mails liés à votre abonnement ; reçoit votre nom, votre e-mail, le résumé de vos séances et les informations de votre contrat.
-- **E-mails de compte** (confirmation, mot de passe) : {smtp}.
-- **Jitsi Meet** (8x8, Inc., États-Unis) : visios. L'appel s'ouvre sur meet.jit.si, qui reçoit votre adresse IP, l'image et le son, et le nom que vous y tapez. Nous ne transmettons que le nom aléatoire de la salle.
-- **Google Fonts** (Google) : polices d'écriture ; Google reçoit votre adresse IP et des informations sur votre navigateur au chargement de la page.
-- **Services de notification** de votre appareil (Apple, Google, Mozilla…), si vous activez les notifications. Leur contenu est chiffré.
- **Les autorités,** quand la loi l'impose.

## 5. Transferts hors de l'Union européenne
Certains prestataires sont établis hors de l'Union européenne ou peuvent y traiter des données :
- **Vercel :** cadre de protection des données UE–États-Unis et clauses contractuelles types.
- **Supabase :** clauses contractuelles types. Les données restent dans la région choisie ; des données techniques et d'assistance peuvent être traitées ailleurs.
- **Stripe :** cadre de protection des données UE–États-Unis et clauses contractuelles types.
- **Jitsi Meet (8x8) :** {transferCalls}.
- **Google Fonts :** {transferFonts}.

Vous pouvez demander une copie de ces garanties à {privacyContact}.

## 6. Combien de temps
- **Compte, profil et entraînement :** tant que votre compte existe. Compte inactif : {keepInactive}.
- **Données de santé :** jusqu'au retrait de votre accord ou à la suppression du compte.
- **Messages, vidéos et messages vocaux :** {keepMessages}, et au plus tard à la suppression du compte.
- **Pièces des coachs :** {keepProDocs}, et au plus tard à la suppression du compte.
- **Factures et pièces comptables :** 10 ans, comme la loi l'impose.
- **Preuve d'acceptation des conditions, commandes, rétractations et résiliations :** {keepProof}. Les commandes, rétractations et résiliations sont gardées même après la suppression du compte, comme preuve du contrat.
- **Journaux techniques et d'envoi :** {keepLogs}.
- **Sauvegardes :** {keepBackups}. Une donnée effacée peut y rester jusqu'à leur remplacement.

## 7. Ce qui est enregistré sur votre appareil
**ALTARIS n'utilise ni cookie publicitaire ni outil de mesure d'audience.** L'application enregistre dans votre navigateur ce qui est nécessaire à son fonctionnement : votre connexion, vos réglages, une copie de vos données pour le mode hors ligne et les données que vous n'avez pas accepté de partager.

La déconnexion efface la copie des données synchronisées. Les données qui n'existent que sur l'appareil y restent : effacez les données du site dans votre navigateur avant de prêter ou de vendre l'appareil.

## 8. Programmes et calculs automatiques
L'application construit et ajuste vos programmes à partir de vos réponses, de vos séances et des douleurs signalées. Ce sont des propositions : vous et votre coach pouvez les modifier. Aucune décision produisant des effets juridiques n'est prise automatiquement.

## 9. Âge
ALTARIS est réservé aux personnes de {minAge} ans ou plus. Si vous pensez qu'une personne plus jeune a créé un compte, écrivez à {privacyContact} : nous le supprimerons.

## 10. Vos droits
Vous pouvez demander l'accès à vos données, leur correction, leur effacement, la limitation de leur utilisation et leur portabilité, vous opposer à une utilisation fondée sur l'intérêt légitime, retirer un accord et donner des consignes sur vos données après votre décès.
- **Dans l'application :** « Exporter mes données », modification du profil, retrait de l'accord santé, notifications, e-mail du lundi et annuaire.
- **Par écrit :** {privacyContact}. Nous répondons dans un délai d'un mois.

Si notre réponse ne vous convient pas, vous pouvez adresser une plainte à la [CNIL](https://www.cnil.fr/fr/plaintes), 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07.

## 11. Sécurité
Les échanges sont chiffrés pendant leur transport. Le serveur vérifie les droits d'accès à chaque lecture et à chaque écriture. Les vidéos, les messages vocaux et les pièces des coachs sont dans des espaces privés. En cas de violation de données présentant un risque élevé pour vous, nous vous prévenons.

## 12. Modifications
Nous mettons cette page à jour quand nos pratiques changent. Si le changement est important, nous vous prévenons dans l'application ou par e-mail.`
};
