/* ALTARIS™ — legal pages, English (en-US)
   © 2026 ALTARIS™. All rights reserved.

   DRAFTS to be reviewed by a legal professional. Same keys and markup as legal-fr.js;
   the French version prevails. Keep both files in step. */
export default {
  "lgl.pages": "Legal information",
  "lgl.notice": "Legal notice",
  "lgl.terms": "Terms of use and sale",
  "lgl.privacy": "Privacy policy",
  "lgl.s.notice": "Notice",
  "lgl.s.terms": "Terms",
  "lgl.s.privacy": "Privacy",
  "lgl.version": "Version {version}",
  "lgl.draft": "Not final: this text must be completed by the company and reviewed by a legal professional. Highlighted passages still need to be filled in.",
  "lgl.todo": "To complete: {what}",
  "lgl.accept": "I have read and accept the [terms of use and sale](#legal/terms).",
  "lgl.age": "I am {age} or older.",
  "lgl.privacyNote": "Your data is used to create and run your account. Health data needs a separate consent, which we ask for later. See the [privacy policy](#legal/privacy).",
  "lgl.needAccept": "To create an account, please accept the terms of use and sale.",
  "lgl.needAge": "ALTARIS is only for people aged {age} or older: tick the box to confirm.",

  "lgl.f.company": "company name",
  "lgl.f.form": "legal form and share capital",
  "lgl.f.address": "registered address",
  "lgl.f.registry": "SIREN / SIRET and trade register city",
  "lgl.f.vat": "VAT number, or “not applicable”",
  "lgl.f.email": "contact email",
  "lgl.f.phone": "contact phone number",
  "lgl.f.director": "publication director",
  "lgl.f.hostPhone": "hosting provider's phone number",
  "lgl.f.trademark": "trademark owner and number",
  "lgl.f.privacyContact": "data protection officer or dedicated contact",
  "lgl.f.mediator": "name, address and website of the consumer mediator",
  "lgl.f.priceTax": "VAT status of the prices shown",
  "lgl.f.withdrawWhere": "where to find the “Withdraw from contract here” function",
  "lgl.f.cancelWhere": "where to find the “Cancel your contract” function",
  "lgl.f.conformityBox": "statutory box on the conformity guarantee, to be copied from the French consumer code",
  "lgl.f.coachStatus": "status of the coaches and their role in data processing",
  "lgl.f.dbRegion": "database hosting region",
  "lgl.f.smtp": "provider of account emails",
  "lgl.f.transferCalls": "safeguard covering the transfer outside the European Union",
  "lgl.f.transferFonts": "safeguard covering the transfer outside the European Union",
  "lgl.f.keepInactive": "period",
  "lgl.f.keepMessages": "period",
  "lgl.f.keepProDocs": "period",
  "lgl.f.keepLogs": "period",
  "lgl.f.keepBackups": "period",
  "lgl.f.keepProof": "period",

  "lgl.notice.body": `## Publisher
ALTARIS is published by:
- **Name:** {company}
- **Legal form and capital:** {form}
- **Registered address:** {address}
- **Registration:** {registry}
- **VAT:** {vat}
- **Email:** {email}
- **Phone:** {phone}
- **Publication director:** {director}

## Hosting
**The website and app** are hosted by Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, United States ([vercel.com](https://vercel.com)). Phone: {hostPhone}.

**Accounts and data** are hosted with Supabase (Supabase Pte. Ltd., 65 Chulia Street #38-02/03, OCBC Centre, Singapore 049513, [supabase.com](https://supabase.com)). Database region: {dbRegion}.

## Intellectual property
The ALTARIS trademark, logo, texts, illustrations, programmes and code are protected. Copying or reusing them without written permission is forbidden, except where the law allows it. Trademark: {trademark}.

Some components come from third parties under their own licence, including supabase-js (MIT), pdf.js (Apache 2.0) and the Cormorant Garamond, Barlow and IBM Plex Mono fonts.

## Personal data
See the [privacy policy](#legal/privacy).

## Reporting content or a problem
Write to {email} and tell us which screen it concerns and why you are reporting it.

## Consumer disputes
See “Complaints and mediation” in the [terms of use and sale](#legal/terms).`,

  "lgl.terms.body": `## 1. Purpose
These terms cover the use of ALTARIS and the sale of its subscriptions, between {company} (“ALTARIS”, “we”), whose details are in the [legal notice](#legal/notice), and anyone who creates an account (“you”).

You accept them when you create your account. The accepted version and the date are recorded. You can read and print them at any time from the bottom of every screen.

## 2. The service
ALTARIS is a climbing training app: programmes and sessions, physical tests, training load, logbook, pain log and, depending on the plan, contact with a coach. It runs in a recent browser, on a phone or computer. An internet connection is needed to sync your data.

## 3. Your account
- You must be **{minAge} or older**.
- Give accurate information and keep your password secret. An account is personal.
- Tell us quickly at {email} if someone else is using your account.
- You can ask us to delete your account at any time, at {email}. Deleting an account does not replace cancelling a current subscription: see section 8.

## 4. Coaches
A coach account is opened only after an administrator has checked a professional sports instructor card and a valid insurance certificate. Coaches agree to tell us about any change and to use their climbers' data only to coach them.

Status of the coaches in relation to ALTARIS: {coachStatus}.

## 5. Free trial and plans
- **Free trial:** 7 days from the creation of the account, no bank card needed. It gives access to the basic tests and one week of programme. **It does not turn into a paid subscription.** When it ends, training closes but your history stays readable.
- **Standard:** {stdMonth} per month or {stdYear} per year. Full tests and training programmes.
- **Premium:** {preMonth} per month or {preYear} per year. Standard, plus messaging with your coach, analysis of your videos and one 30-minute video call a month. A call can be cancelled up to 24 hours before.

VAT status of the prices: {priceTax}. The full content of each plan is shown in your profile, under “See the plans”.

## 6. Ordering and payment
- Choose a plan and a period (month or year) in your profile, then “Subscribe”.
- A summary shows the plan, price, term, automatic renewal and your right of withdrawal. There you can expressly ask for the service to start right away. You can still correct your choice or leave.
- “Order with obligation to pay” opens the Stripe payment page. The contract is formed when you confirm the payment. **Confirming means you have to pay.**
- A confirmation is sent to you by email.

If you do not ask for the service to start right away, your plan opens after the end of the withdrawal period (section 9), on the date shown in the summary. The first payment is taken that day.

Payment is by bank card. Stripe stores your card; we never see or store its number. The contract is offered in French and English; if they differ, the French version prevails.

If a payment fails, it is tried again. If it remains unpaid, the subscription ends and your account goes back to “trial ended”, without losing your data.

## 7. Term and renewal
The subscription runs for one month or one year, as you choose. It **renews automatically** for the same period at the price then in force, unless you cancel before it ends.

For a yearly subscription, we email you between three months and one month before the last date for refusing the renewal, to remind you of that date. If we don't, you can end the contract free of charge at any time from the renewal onwards (article L. 215-1 of the French consumer code).

## 8. Cancellation
You can cancel at any time, free of charge and without giving a reason:
- **online:** {cancelWhere};
- **by email:** to {email}, giving your name and the account's email address.

We confirm the cancellation by email, with the end date. It takes effect at the end of the period already paid for, and you keep access until then. Your right of withdrawal (section 9) and your rights if the service is faulty (section 11) are not affected.

## 9. Right of withdrawal
**You have 14 days to change your mind**, without giving a reason. The period starts the day after the contract is formed. If it ends on a Saturday, a Sunday or a public holiday, it runs until the next working day.

To withdraw, either:
- use the free online function “Withdraw from contract here”: {withdrawWhere};
- send the form below, or any clear statement, to {email} or to {address}.

We send you an acknowledgement by email without delay. We refund you within 14 days of being told of your decision, using the same means of payment and at no cost to you.

**If you expressly asked for the service to start before the end of the 14 days**, you owe an amount in proportion to the service provided until you withdrew: the price paid, divided by the number of days in the period and multiplied by the number of full days gone. Without that express request, you owe nothing.

**Withdrawal form**
(Complete and return this form only if you wish to withdraw from the contract.)
- To {company}, {address}, {email}:
- I hereby give notice that I withdraw from my contract for the following service: ALTARIS subscription (Standard or Premium)
- Ordered on:
- Name of the consumer:
- Address of the consumer:
- Email address of the account:
- Signature (only if sent on paper):
- Date:

## 10. Changes to prices or terms
A new price never applies to a period already paid for. We tell you by email at least 30 days before; you can then cancel before it applies.

If these terms change significantly, we tell you in the app or by email before the change takes effect and, where the law requires it, ask you to accept them again.

## 11. Legal guarantee of conformity
ALTARIS is a digital service supplied continuously. For the whole term of your subscription, you are covered by the legal guarantee of conformity (articles L. 224-25-12 and following of the French consumer code). If the service is faulty, you can ask us to put it right free of charge and then, in the cases set by law, ask for a price reduction or end the contract. Necessary updates are included.

{conformityBox}

## 12. Your health and safety
Climbing and physical training involve risks, including falls and injuries.
- **ALTARIS gives no medical advice**, makes no diagnosis and replaces neither a healthcare professional nor supervision on site.
- See a doctor before you start if you have a health condition or an injury, if you are pregnant or if you are coming back after a long break.
- Stop if you feel unusual pain, faintness or abnormal breathlessness, and get medical advice.
- Check your gear and follow the safety rules of the place where you climb.
- Indicators and benchmarks (load, levels, comparisons) are estimates. They guarantee neither a result nor the absence of injury.

In an emergency in France, call 15 or 112. The pain log and messages are not monitored around the clock.

## 13. Your content and rules of conduct
Your sessions, videos, messages and notes remain yours. You allow us to host them and show them to the people the service provides for (you, your coach, administrators), only to run the service.

You may not post content that is illegal, abusive or harmful to others, film someone without their agreement, use another person's account, copy or resell the programmes, or disrupt the service.

## 14. Suspension
If these rules are seriously breached, we may suspend an account after warning you and letting you reply, except in an emergency or where the law requires otherwise. You can contest this at {email}. If we end a subscription through no fault of yours, the unused period is refunded.

## 15. Availability and liability
We do what is needed to keep the service running, but it may be interrupted for maintenance or by a failure. We are liable for the proper performance of the contract, unless the problem is due to you, to an unforeseeable and unavoidable act of a third party outside the contract, or to force majeure. **Nothing in these terms limits your rights as a consumer, or our liability for personal injury.**

## 16. Personal data
See the [privacy policy](#legal/privacy). Your health data is sent to our servers only with your explicit consent, asked for separately. Giving it is never a condition for creating an account.

## 17. Complaints and mediation
Write to {email} first. If our answer does not satisfy you, you can refer the matter free of charge to the consumer mediator, within one year of your written complaint: {mediator}.

You can also report a problem on [SignalConso](https://signal.conso.gouv.fr).

## 18. Governing law
These terms are governed by French law. If you live in another European Union country, you keep the protection of that country's mandatory rules. In a dispute, you can go to the court that has jurisdiction by law, including the one for the place where you lived when the contract was formed.`,

  "lgl.privacy.body": `## In short
- We use your data to run ALTARIS, not for advertising. **We do not sell it.**
- Your health data (pain, physical tests) leaves your device **only with your explicit consent**, which you can withdraw at any time.
- Your coach and the administrators can see your training data. Exchanges are encrypted in transit, but not end to end.

## 1. Who is responsible for your data
{company}, {address}. Contact for any question about your data: {privacyContact}.

Role of the coaches: {coachStatus}.

## 2. What we use, and why
**To provide the service you asked for** (legal basis: the contract):
- **Account:** first name, surname, email, password (stored in a form that cannot be reversed), role, coach, language, time zone, plan, dates of creation and last activity.
- **Climber profile:** sex, year of birth, height, level, discipline, years of practice, availability, goals, gear.
- **Training:** planned and completed sessions, duration, perceived effort, loads, comments, logbook, session templates, written and voice feedback from the coach.
- **Exchanges (Premium):** messages, videos sent for analysis, video call bookings.
- **Subscription:** customer identifier and subscription status at Stripe; your orders, withdrawals and cancellations (name, email, dates, amounts). The card number stays with Stripe.
- **Calendar:** a private link to your sessions, if you create one. Anyone who has this link can read them; you can reset it.

**With your consent** (legal basis: consent, which you can withdraw at any time):
- **Health data:** see section 3.
- **Notifications:** your device's technical address, if you turn them on.
- **Directory:** your first name and the initial of your surname, your role, region and languages, visible only to other people listed in the directory. The region is the one you declare; we do not track your location.

**In our legitimate interest:**
- **Monday email:** a summary of your week, on by default. You can stop it in your profile.
- **Checking coaches:** professional card and insurance certificate, watermarked on the device before sending, to protect climbers.
- **Security:** technical logs (IP address, date, type of device) and proof that you accepted the terms (version, date, minimum age declared).

**To comply with the law:** invoices and accounting records.

Your email, name and password are needed to create an account. Profile information is used to adapt the programme. The rest is optional.

## 3. Your health data
This means the **pain** you report (area, intensity, context) and the **results of your physical tests**, including the body weight entered during a test.
- We ask for your explicit consent before sending anything for the first time. Refusing does not stop you from using the app: the data then stays on your device and your coach does not see it.
- With your consent, you, your coach and the administrators can access it. It is used to follow your progress and adapt your training, never for advertising.
- You withdraw your consent in your profile. **Your tests and pain log are then erased from the server.**
- **Please note:** what you wrote elsewhere is not erased by this withdrawal, for example pain described in a message or in a session comment. Avoid putting health information there, or ask us to erase it.
- The weight and injuries entered in your profile stay on your device.

## 4. Who can access it
- **You.**
- **Your coach:** your profile, sessions, messages, videos and, with your consent, your health data.
- **ALTARIS administrators:** all the data, to run the service and help you.
- **Our service providers,** only for their task:
-- **Supabase** (Singapore): accounts, database and files. Hosting region: {dbRegion}.
-- **Vercel** (United States): website hosting; receives your IP address when you open the site.
-- **Stripe** (Stripe Payments Europe, Limited, Ireland): payment and invoices; receives your name, email and card. Stripe also uses some data for its own purposes, notably against fraud.
-- **Brevo** (France): sends the Monday email and the emails about your subscription; receives your name, email, session summary and contract details.
-- **Account emails** (confirmation, password): {smtp}.
-- **Jitsi Meet** (8x8, Inc., United States): video calls. The call opens on meet.jit.si, which receives your IP address, picture and sound, and the name you type there. We only pass on the random name of the room.
-- **Google Fonts** (Google): typefaces; Google receives your IP address and information about your browser when the page loads.
-- **Your device's notification service** (Apple, Google, Mozilla…), if you turn notifications on. Their content is encrypted.
- **Public authorities,** where the law requires it.

## 5. Transfers outside the European Union
Some providers are based outside the European Union or may process data there:
- **Vercel:** EU–US Data Privacy Framework and standard contractual clauses.
- **Supabase:** standard contractual clauses. Data stays in the chosen region; technical and support data may be processed elsewhere.
- **Stripe:** EU–US Data Privacy Framework and standard contractual clauses.
- **Jitsi Meet (8x8):** {transferCalls}.
- **Google Fonts:** {transferFonts}.

You can ask for a copy of these safeguards at {privacyContact}.

## 6. How long we keep it
- **Account, profile and training:** as long as your account exists. Inactive account: {keepInactive}.
- **Health data:** until you withdraw your consent or the account is deleted.
- **Messages, videos and voice messages:** {keepMessages}, and at the latest until the account is deleted.
- **Coaches' documents:** {keepProDocs}, and at the latest until the account is deleted.
- **Invoices and accounting records:** 10 years, as the law requires.
- **Proof of acceptance of the terms, orders, withdrawals and cancellations:** {keepProof}. Orders, withdrawals and cancellations are kept even after the account is deleted, as proof of the contract.
- **Technical and sending logs:** {keepLogs}.
- **Backups:** {keepBackups}. Erased data may remain there until they are replaced.

## 7. What is stored on your device
**ALTARIS uses no advertising cookies and no audience measurement.** The app stores in your browser what it needs to work: your sign-in, your settings, a copy of your data for offline use and the data you have not agreed to share.

Signing out erases the copy of synced data. Data that exists only on the device stays there: clear the site's data in your browser before lending or selling the device.

## 8. Programmes and automatic calculations
The app builds and adjusts your programmes from your answers, sessions and reported pain. These are suggestions: you and your coach can change them. No decision with legal effects is made automatically.

## 9. Age
ALTARIS is only for people aged {minAge} or older. If you think a younger person has created an account, write to {privacyContact} and we will delete it.

## 10. Your rights
You can ask for access to your data, its correction, its erasure, limits on its use and its portability, object to a use based on legitimate interest, withdraw a consent and give instructions about your data after your death.
- **In the app:** “Export my data”, profile editing, withdrawal of health consent, notifications, Monday email and directory.
- **In writing:** {privacyContact}. We reply within one month.

If our answer does not satisfy you, you can file a complaint with the French authority, the [CNIL](https://www.cnil.fr/fr/plaintes), 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07, France.

## 11. Security
Exchanges are encrypted in transit. The server checks access rights on every read and write. Videos, voice messages and coaches' documents are kept in private storage. If a data breach is likely to put you at high risk, we tell you.

## 12. Changes
We update this page when our practices change. If the change is significant, we tell you in the app or by email.`
};
