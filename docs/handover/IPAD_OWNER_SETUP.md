# NONNA owner setup on iPad

This guide describes owner tasks in the CMS. It does not mean the current Cloudflare Preview is an active restaurant application.

## Before signing in

The current staging Preview is intentionally health-only: `/healthz` returns HTTP 200 and application routes such as `/admin/` return HTTP 404. Do not enter business or employee information there. The CMS is available only in the synthetic development environment until application-side staging security and activation are qualified. Production remains unavailable pending the separate release gates.

Once an approved protected application URL is provided, open its `/admin/` route on the iPad and use the owner account issued for that environment. Development PIN accounts and the synthetic mailbox work only in the local development environment. If the account access panel is enabled for that environment, use it to verify the registered email or request account recovery. Verification links/codes expire and are single-use. Email verification is not multi-factor authentication; authenticator-app MFA was deferred by the owner and remains a security review item. Do not reuse a development password or PIN.

## Resume the guided setup

1. In **Settings**, open **ตั้งค่าร้านบน iPad**. It reads saved settings and revisions, so you can save a draft and continue later without a separate checklist record.
2. Work through each in-app step. Open the suggested existing screen from the wizard; save a draft, review the displayed revision, and use the available owner verification, approval, and publication actions only when the information is correct.
3. Read the 15 readiness cards in Settings. `Missing`, `Configured`, `Invalid`, `Pending verification`, `Verified`, `Approved`, and `Externally blocked` are distinct states. A saved value does not prove an external check or owner approval.
4. Leave unknown business facts blank. Do not use sample names, prices, hours, employees, capacities, payment destinations, or tax settings as real restaurant data.

The wizard and its linked screens use the existing revisioned settings and domain records. Routine setup does not require a terminal, source edits, direct SQL, JSON editing, rebuild, or redeployment. A provider dashboard may still be needed for provider-owned verification or credential setup.

## Configure the restaurant

1. **Business identity — Settings:** add the Thai and English business names, legal entity and address, public phone/email, directions and social links when the owner has supplied them. Add ordinary business details and announcements through the existing **Pages** and **Content Calendar** screens.
2. **Hours and contacts — Settings / Reservations:** set the seven-day schedule, dated holiday or temporary-hour overrides, reservation windows, and booking capacity from approved facts. Dated hours do not automatically change reservation windows or blackout dates; review both screens.
3. **Brand and media — Website / Pages / Media Studio:** upload approved brand artwork and restaurant media, review the asset and its rights/privacy restrictions, and publish only owner-approved derivatives. Do not publish identifiable people or private originals without the required approval. The approved logo colors are `#263B2A`, `#F4EDDF`, and `#D8AC66`; final artwork still requires approval.
4. **Zones and tables — Zones and Tables:** create zones, table identifiers and capacities; set locations, compatible combinations, closures, and reservation eligibility. Review permanent table QR exports before printing. QR ordering remains occupied-table-only; do not rotate codes or add a customer join challenge.
5. **Menu — Digital Menu:** create categories and food/beverage items with Thai and English names, descriptions, owner-supplied prices, options and variant prices, allergen information when known, preparation time, station and availability. Add only real, verified values. Use sold-out controls and review a menu revision before publication.
6. **Stations and service — Settings / Digital Menu:** name food and beverage stations, set known preparation estimates and configure service, ice and packaging policies where supported. Use station suspension or emergency ordering controls only for the intended operational scope. Do not promise customers detailed internal preparation tracking.
7. **Employees — Employees / Users and Permissions:** create a record only after the employee’s real identity and classification are confirmed. Set classification, position, contact details, employment dates and the capabilities appropriate to the role. Use the private photo workflow for optional photographs. Reset PINs and revoke sessions through the authorized employee controls; termination and role changes revoke access.
8. **Reservations and events — Reservations:** set booking rules, waiting-list preferences, event policies, deposit rules and event menus from owner-approved terms. Verify the event and table assignment before arrival. Deposits credit the final event portion once; a held deposit is not revenue until applied. Refunds and forfeitures remain manual.
9. **Operations and marketing — Reservations / Marketing / Content Calendar:** configure supported service-request rules, campaign schedules, promotions and reporting preferences. Actual voucher terms, prices, campaign claims and customer-facing content require owner review.
10. **Payment methods — Settings:** an authorized owner configures whether cash, bank transfer or PromptPay is accepted and, later, may enter the approved display name, bank, masked destination details, payment instructions and official QR image. Never store bank login credentials. Keep a method disabled until its destination is supplied, owner-checked and verified as required. Customer views receive only the approved payment details; managers verify actual funds.
11. **Tax and receipts — Settings:** enter registered business/tax information only when supplied. A blank VAT status or rate is unknown, not zero. Ordinary receipts may be configured without representing them as tax invoices. Tax-invoice issuance stays disabled until the applicable tax, business and legal requirements are configured and accepted. Existing issued receipts are immutable; configuration changes do not rewrite them. Test the actual printer and paper width separately.
12. **Privacy — Privacy & Data:** review purposes, authorized access, retention eligibility, legal holds and privacy requests. Employee-photo replacement eligibility is 30 days; former-employee photos are eligible after 90 days from termination; minimized employee account metadata is retained under the existing 365-day rule. Verified/rejected/closed payment evidence follows the 360-day eligibility rule, but deletion is owner-controlled and manual. Do not delete financial/tax records; their legal retention policy remains unresolved.
13. **Readiness and reporting — Settings / Analytics / System Health:** resolve in-app missing or invalid settings, then review externally blocked items separately. Financial dashboards and reports distinguish verified settlements, cash, transfers, deposits, refunds, discounts, tips, cancellations and recovered paper records. A configured card, local binding, queued notification, or synthetic test does not prove external delivery, backup recovery, or production readiness.

## Email and LINE

The temporary transactional sender is `NONNA Café <nonna@astarianhq.com>`. The verified domain is owner-managed; the website domain remains `nonnacafe.cc.cd`. A monitored reply-to address has not yet been supplied. Resend credentials belong only in the managed runtime secret store, never in CMS fields. The CMS does not display or test credential values.

Resend and LINE delivery are gated off by default. Current engineering adapters and synthetic/mock outbox operations do not authorize real messages or prove recipient delivery. Do not request a real verification email, send a LINE message, change DNS, or enable a provider until separate owner authorization and provider acceptance. Provider-owned DNS, sender/channel verification and credential entry may require the relevant external dashboard.

## Physical acceptance and reporting defects

After the application has been explicitly activated for owner acceptance, test the iPad login, Thai-first screens, touch targets, complete setup/save/resume flow, staff authorization, QR flow, receipts and printer, and the restaurant-day workflows with synthetic or approved test data. Record the device/browser, page, steps, expected result, actual result, and a screenshot with customer, employee, payment, and secret data removed. In Codex Cloud on the iPad, ask Codex to file or continue the issue in this repository; include the exact screen and reproducible steps. Do not paste passwords, PINs, verification codes, API keys, private payment details, or identifiable media into an issue.

## Still requires owner or external acceptance

Actual restaurant facts, menu/prices, employee enrollment, bank and tax information, receipt printer, monitored email reply-to, live Resend and LINE delivery, physical iPad, privacy/legal activation, independent security review, provider-native encrypted backup/recovery, final branding/media publication, protected staging application activation, production domain, and exact production candidate approval are still separate gates. This guide does not authorize production deployment.
