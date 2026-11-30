# INVORA Privacy Notice — DRAFT, DO NOT PUBLISH

**Status:** Internal draft only. This is a planning document, not legal advice or an approved privacy notice. Replace every bracketed item and confirm every statement against the deployed product before publication.

- **Service provider / data controller:** [LEGAL COMPANY NAME]
- **Country and governing privacy laws:** [COUNTRY / JURISDICTION]
- **Contact:** [SUPPORT EMAIL]
- **Last updated:** [DATE]

## Information the service is expected to handle
- Account information used to create and secure a login, including email address and authentication records managed by Supabase.
- Workspace information, including business name, memberships, products, suppliers, orders, stock movements, and settings.
- Support messages users choose to send.
- A Gemini API key supplied by a workspace owner. The intended design is to encrypt this key server-side and never expose it to browser code; confirm this is implemented before stating it as a fact.
- AI prompts and relevant inventory context sent to Google Gemini when a user chooses to use the assistant.

## Providers and transfers
- Hosting: Vercel.
- Authentication and database: Supabase.
- AI processing: Google Gemini API, when invoked by a user.
- Payments: Stripe is not part of the first free release. Update this notice before adding payment processing.
- [LIST EMAIL, ANALYTICS, ERROR REPORTING, SUPPORT, AND OTHER PROVIDERS BEFORE LAUNCH.]
- [DESCRIBE DATA LOCATION, INTERNATIONAL TRANSFERS, AND APPLICABLE SAFEGUARDS.]

## Purposes and choices
Explain how account security, workspace operations, support, service reliability, and user-requested AI processing use the information above. Describe how users can avoid AI processing, remove a saved Gemini key, export workspace records, and request account/workspace deletion.

## Retention and security
- Retention periods: [DEFINE BY DATA CATEGORY].
- Backups and deletion timing: [DEFINE].
- Account/workspace deletion process: [DEFINE AND IMPLEMENT].
- Security controls: [DESCRIBE VERIFIED CONTROLS, INCLUDING ENCRYPTION AND ACCESS RESTRICTIONS].

## User rights and complaints
[DESCRIBE RIGHTS, REQUEST CHANNEL, RESPONSE TIMELINES, AND REGULATOR CONTACTS FOR THE APPLICABLE JURISDICTION.]

## Children and age requirements
[STATE THE SERVICE'S AGE POLICY AFTER LEGAL REVIEW.]

## Changes
[DESCRIBE HOW MATERIAL CHANGES ARE ANNOUNCED AND HOW THE EFFECTIVE DATE IS SHOWN.]
