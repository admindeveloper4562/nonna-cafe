# Owner setup on iPad

This guide describes the owner-facing setup flow in the development application. It does not mean the current Cloudflare Preview is an active restaurant app.

## Access boundary

The deployed staging Preview is health-only: `/healthz` returns HTTP 200 and application routes, including `/admin/`, return HTTP 404. Do not use it for restaurant configuration. The owner flow becomes available only after the protected application activation and staging security gates are satisfied. The present CMS is available in the local synthetic development environment; its sample records are not restaurant facts.

After the protected application is explicitly activated, open its `/admin/` route on the iPad and sign in with the approved owner identity. Development PIN accounts are local-only and do not work on staging or production. The actual iPad and printer still need physical acceptance.

## Resume setup

1. Open **Settings** and use **ตั้งค่าร้านบน iPad** to continue from the first unresolved in-app setup step.
2. Open the linked existing screen for business details, pages/media, menu, employees, reservations, tables, marketing, analytics, privacy, or system health. Settings includes weekly opening hours, dated holiday/special-hour overrides, Thai/English parking instructions, and social links. Pages/Content Calendar cover published page descriptions and scheduled announcements; Digital Menu and Media Studio cover variants, photos, and item availability.
3. Enter only owner-confirmed information. Leave unknown names, hours, addresses, tax details, bank destinations, receipt settings, printer width, and fallback procedures blank.
4. Save a revisioned draft. Review and verify the exact revision, approve it, and publish only when it is ready. A new revision resumes the wizard from the saved source state; no separate progress record is created.
5. Return to **Settings** to see the next unresolved step. Readiness labels show saved, invalid, pending verification, verified, approved, or externally blocked state where evidence exists.

The CMS does not require terminal commands, direct database edits, manual JSON, source changes, or a rebuild for routine settings. Date overrides and parking instructions are revisioned settings, shown publicly only from a published revision with owner verification. Reservation-specific service windows and blackout dates remain in Reservations and must be configured there separately. Parking is optional; directions links are not treated as parking details.

## Payment, tax, and receipts

Payment destinations are stored in the existing owner-only restaurant profile revisions. The account, PromptPay, and taxpayer identifier inputs are visually masked in the owner form; managers and readiness output do not receive those values. Never enter bank login credentials. For bank transfer or PromptPay, the owner must separately attest that each selected destination was checked against its official external source; the audit stores only the methods, exact revision, and time. This is an owner-reported external check, not an automated bank connection or independent verification. The narrow public projection withholds transfer methods and destination details until that exact-revision attestation and owner verification/publication exist. In this development milestone, the projection is synthetic/local and appears as reference information on the public Visit page; it is not a customer checkout or a payment confirmation.

Cash, bank transfer, and PromptPay can be selected separately. PromptPay settlement is recorded in the financial ledger and reports as `bank_transfer`. A configured bank or PromptPay destination remains **pending verification** until an independent verification evidence source exists; publishing a revision is not proof that the bank or destination was independently checked. Cash-only settings do not require bank details.

Tax registration status and VAT rate remain unset until supplied. A blank VAT rate is unknown, not zero. Current receipts are ordinary receipts numbered `REC-YYYYMMDD-XXXX`; tax-invoice issuance remains disabled (`isTaxDocument: false`) pending owner and legal acceptance. The CMS can record receipt display details and paper fallback information, but physical printer testing remains an owner action.

## External setup and acceptance

The following work stays outside the CMS and cannot be completed by changing a readiness card:

- Complete provider dashboard, DNS, sender/channel verification, and any live-delivery qualification separately. Resend and LINE adapters are present in source but are not wired to the outbox; live delivery remains disabled. The CMS does not read or test provider credentials.
- Complete owner-approved identity and privileged-access controls, physical iPad/printer acceptance, legal/privacy approval, independent security review, tax and bank destination verification, and provider-native backup/recovery qualification.
- Confirm actual restaurant facts and publish approved brand/media only after the protected application gate is open.
- The current CMS does not have a structured parking facility/space inventory or date-specific parking rules. Parking instructions are free text only. Holiday hours are dated overrides, not an automatic provider or reservation calendar sync.
- Restaurant descriptions and announcements are edited through existing Pages and Content Calendar screens. Product variants, photos, and availability use the existing Digital Menu and Media Studio screens.
- Obtain explicit production deployment approval. This guide does not authorize production deployment.

