# Hosting — build notes

## Answer 27 — Stripe test signup (3 Dec 2026)

A Custom individual account was created in Stripe test mode with only the 13a–13b fields: Canada, `transfers` requested, MCC `7512`, product description “Renting my vehicle to guests on Rent Your Ride”, no `business_profile.url`, date of birth `1901-01-01`, address line 1 `address_full_match`, Winnipeg MB `R3C 0A1`, phone, email, terms accepted with a real IP and `service_agreement: full`, and the Canadian test bank (transit `11000`, institution `000`, account `000123456789`). No SIN and no ID document were sent.

Stripe’s response:

- `requirements.currently_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.eventually_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.past_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.disabled_reason`: `requirements.past_due`
- `payouts_enabled`: false

Screens 13a–13d were not built. Those two fields are due at signup, which is more than answers 18–23 and 27 allow the form to collect.

## Answer 28 — signup fields filled in (3 Dec 2026)

A second test Custom individual account was created with the same 13a–13b fields, plus `business_profile.url` `https://rentyourride.ca` and `individual.relationship.title` `Owner`. The product description stayed. No SIN and no ID document were sent.

Stripe’s response:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.disabled_reason`: `requirements.pending_verification`
- `payouts_enabled`: false

Nothing is currently due. Payouts stay off while Stripe finishes that verification. The website has no public host page, so the URL is `https://rentyourride.ca` until the host’s first listing is published, then `https://rentyourride.ca/find-your-car/<id>`. Individuals are titled Owner. A business uses the title from Your role.

Checked again the same morning, once verification had finished:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: empty
- `requirements.disabled_reason`: none
- `payouts_enabled`: true

A Custom individual account was created with the magic date of birth and `address_full_match`, and no `id_number`. Right after creation, `currently_due` was empty, `payouts_enabled` was false, and `pending_verification` listed the ID document, an extra document and the liveness check. Five minutes later:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: empty
- `requirements.disabled_reason`: none
- `payouts_enabled`: true

Stripe did not put `individual.id_number` in `currently_due`. The SIN field on 13d still appears when that field is due.

A test ID image uploaded through `POST /v1/payouts/documents` for front and back came back `201`. Stripe stored both sides on that person's `verification.document`.

The host person is now the representative (`relationship.representative` true) and `business_profile.support_phone` is their phone. A new business test account with those fields, the 13a details and the Canadian test bank came back with:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: the company document, proof of registration, and the representative’s ID, extra document and liveness check
- `requirements.disabled_reason`: `requirements.pending_verification`
- `payouts_enabled`: false

The earlier business account, before the representative flag, had `relationship.representative` false. Stripe created one person with that relationship. `payouts_enabled` was false. `requirements.currently_due`:

- `business_profile.support_phone`
- `representative.address.city`
- `representative.address.line1`
- `representative.address.postal_code`
- `representative.address.state`
- `representative.dob.day`
- `representative.dob.month`
- `representative.dob.year`
- `representative.email`
- `representative.first_name`
- `representative.last_name`
- `representative.phone`
- `representative.relationship.title`
